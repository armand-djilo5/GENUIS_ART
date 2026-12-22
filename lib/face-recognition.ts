import path from "node:path";
import { readFile } from "node:fs/promises";
import { Canvas, Image, ImageData, loadImage } from "canvas";
import * as faceapi from "face-api.js";

/**
 * Moteur de reconnaissance faciale — module isolé.
 *
 * Choix actuel : face-api.js (TensorFlow.js), auto-hébergé, pas de clé API,
 * descripteurs 128 dimensions. Pour passer à un service managé (AWS
 * Rekognition, Azure Face) ou à un modèle plus précis (InsightFace/ArcFace,
 * 512 dim), seul ce fichier change : adapter `getFaceDescriptors()` et
 * mettre à jour `vector(128)` → `vector(512)` dans le schéma SQL.
 */

let modelsLoaded = false;
let loadingPromise: Promise<void> | null = null;

const MODELS_PATH = path.join(process.cwd(), "models", "face-api");

async function ensureModelsLoaded(): Promise<void> {
  if (modelsLoaded) return;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    // face-api.js est pensé pour le navigateur ; on lui fournit les
    // primitives Canvas/Image côté Node via le package "canvas". Fait ici
    // (au premier appel réel) plutôt qu'au chargement du module : Next.js
    // évalue les modules des routes pendant la collecte des métadonnées au
    // build, hors de tout environnement Node/navigateur attendu par
    // face-api.js, ce qui ferait échouer le build lui-même.
    // Next.js peut masquer les globals CJS utilisés par face-api.js pour
    // détecter Node ; initialiser explicitement son environnement serveur.
    faceapi.env.setEnv({
      ...faceapi.env.createNodejsEnv(),
      readFile: (filePath) => readFile(filePath),
    });

    // @ts-expect-error - les types DOM de face-api.js ne décrivent pas node-canvas
    faceapi.env.monkeyPatch({ Canvas, Image, ImageData });

    await faceapi.nets.ssdMobilenetv1.loadFromDisk(MODELS_PATH);
    await faceapi.nets.faceLandmark68Net.loadFromDisk(MODELS_PATH);
    await faceapi.nets.faceRecognitionNet.loadFromDisk(MODELS_PATH);
    modelsLoaded = true;
  })();

  return loadingPromise;
}

export interface DetectedFace {
  embedding: number[]; // 128 dimensions
  bbox: { x: number; y: number; width: number; height: number };
}

/**
 * Détecte tous les visages d'une image et renvoie leur empreinte (descripteur)
 * ainsi que leur position (utile pour debug/affichage, pas indispensable au
 * matching).
 */
export async function getFaceDescriptors(
  imageBuffer: Buffer
): Promise<DetectedFace[]> {
  await ensureModelsLoaded();

  const image = await loadImage(imageBuffer);
  const detections = await faceapi
    .detectAllFaces(image as unknown as faceapi.TNetInput)
    .withFaceLandmarks()
    .withFaceDescriptors();

  return detections.map((d) => ({
    embedding: Array.from(d.descriptor),
    bbox: {
      x: Math.round(d.detection.box.x),
      y: Math.round(d.detection.box.y),
      width: Math.round(d.detection.box.width),
      height: Math.round(d.detection.box.height),
    },
  }));
}

/**
 * Cas du selfie invité : on s'attend à un seul visage net, de face. On
 * renvoie une erreur explicite si 0 ou plusieurs visages sont détectés,
 * pour pouvoir guider l'invité ("réessayez, un seul visage à la fois").
 */
export async function getSingleFaceDescriptor(
  imageBuffer: Buffer
): Promise<DetectedFace> {
  const faces = await getFaceDescriptors(imageBuffer);

  if (faces.length === 0) {
    throw new FaceDetectionError(
      "no_face",
      "Aucun visage détecté. Rapprochez-vous et assurez une bonne luminosité."
    );
  }

  if (faces.length > 1) {
    throw new FaceDetectionError(
      "multiple_faces",
      "Plusieurs visages détectés. Assurez-vous d'être seul dans le cadre."
    );
  }

  return faces[0];
}

export class FaceDetectionError extends Error {
  code: "no_face" | "multiple_faces";

  constructor(code: "no_face" | "multiple_faces", message: string) {
    super(message);
    this.code = code;
    this.name = "FaceDetectionError";
  }
}

/**
 * Distance euclidienne entre deux descripteurs — utile pour des vérifications
 * ponctuelles côté serveur (ex. tests). La recherche à grande échelle passe
 * par pgvector (fonction SQL match_faces), pas par cette fonction.
 */
export function euclideanDistance(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += (a[i] - b[i]) ** 2;
  }
  return Math.sqrt(sum);
}
