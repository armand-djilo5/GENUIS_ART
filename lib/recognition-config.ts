const DEFAULT_REKOGNITION_THRESHOLD = 90;

/**
 * Seuil de similarité Amazon Rekognition (0 à 100, plus haut = plus strict).
 * Valeur de départ : 90. À calibrer sur un événement de test avec un petit
 * script listant les scores obtenus, car l'échelle Rekognition n'a rien à
 * voir avec les anciennes distances face-api.js (0.37 / 0.55 / 0.6).
 */
export function getRekognitionThreshold(): number {
  const value = Number(process.env.REKOGNITION_MATCH_THRESHOLD ?? DEFAULT_REKOGNITION_THRESHOLD);
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error("REKOGNITION_MATCH_THRESHOLD doit être compris entre 0 et 100.");
  }
  return value;
}
