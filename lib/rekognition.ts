import {
  CreateCollectionCommand,
  DeleteCollectionCommand,
  DeleteFacesCommand,
  IndexFacesCommand,
  RekognitionClient,
  ResourceAlreadyExistsException,
  ResourceNotFoundException,
  SearchFacesByImageCommand,
  SearchFacesCommand,
  type FaceMatch,
  type FaceRecord,
} from "@aws-sdk/client-rekognition";
import sharp from "sharp";
import { getRekognitionThreshold } from "./recognition-config";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const DELETE_FACES_BATCH_SIZE = 1000;

let client: RekognitionClient | null = null;

function getClient(): RekognitionClient {
  if (client) return client;
  const region = process.env.AWS_REGION?.trim();
  if (!region) {
    throw new Error("AWS_REGION doit être défini pour utiliser Amazon Rekognition.");
  }
  client = new RekognitionClient({ region });
  return client;
}

export async function createEventCollection(collectionId: string): Promise<void> {
  try {
    await getClient().send(
      new CreateCollectionCommand({ CollectionId: collectionId })
    );
  } catch (error) {
    if (error instanceof ResourceAlreadyExistsException) return;
    throw error;
  }
}

export async function deleteEventCollection(collectionId: string): Promise<void> {
  try {
    await getClient().send(
      new DeleteCollectionCommand({ CollectionId: collectionId })
    );
  } catch (error) {
    if (error instanceof ResourceNotFoundException) return;
    throw error;
  }
}

export async function prepareRekognitionImage(imageBuffer: Buffer): Promise<Buffer> {
  const metadata = await sharp(imageBuffer).metadata();
  if (
    imageBuffer.length <= MAX_IMAGE_BYTES &&
    (metadata.format === "jpeg" || metadata.format === "png")
  ) {
    return imageBuffer;
  }

  let width = 1600;
  let quality = 85;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const jpeg = await sharp(imageBuffer, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width, height: width, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality })
      .toBuffer();
    if (jpeg.length <= MAX_IMAGE_BYTES) return jpeg;
    width = Math.floor(width * 0.8);
    quality = Math.max(45, quality - 8);
  }

  throw new Error("Image trop volumineuse pour Amazon Rekognition après compression.");
}

export async function indexFaces(
  collectionId: string,
  imageBuffer: Buffer,
  externalImageId: string
): Promise<FaceRecord[]> {
  const image = await prepareRekognitionImage(imageBuffer);
  const result = await getClient().send(
    new IndexFacesCommand({
      CollectionId: collectionId,
      Image: { Bytes: image },
      ExternalImageId: externalImageId,
      DetectionAttributes: [],
      MaxFaces: 100,
    })
  );
  return result.FaceRecords ?? [];
}

export async function searchByImage(
  collectionId: string,
  imageBuffer: Buffer,
  faceMatchThreshold = getRekognitionThreshold()
): Promise<FaceMatch[]> {
  const image = await prepareRekognitionImage(imageBuffer);
  const result = await getClient().send(
    new SearchFacesByImageCommand({
      CollectionId: collectionId,
      Image: { Bytes: image },
      FaceMatchThreshold: faceMatchThreshold,
      MaxFaces: 500,
    })
  );
  return result.FaceMatches ?? [];
}

export async function searchByFaceId(
  collectionId: string,
  faceId: string,
  faceMatchThreshold = getRekognitionThreshold()
): Promise<FaceMatch[]> {
  const result = await getClient().send(
    new SearchFacesCommand({
      CollectionId: collectionId,
      FaceId: faceId,
      FaceMatchThreshold: faceMatchThreshold,
      MaxFaces: 500,
    })
  );
  return result.FaceMatches ?? [];
}

export async function deleteIndexedFaces(
  collectionId: string,
  faceIds: string[]
): Promise<void> {
  for (let offset = 0; offset < faceIds.length; offset += DELETE_FACES_BATCH_SIZE) {
    const faceIdBatch = faceIds.slice(offset, offset + DELETE_FACES_BATCH_SIZE);
    const result = await getClient().send(
      new DeleteFacesCommand({ CollectionId: collectionId, FaceIds: faceIdBatch })
    );
    if (result.UnsuccessfulFaceDeletions?.length) {
      throw new Error(
        `Amazon Rekognition n'a pas supprimé ${result.UnsuccessfulFaceDeletions.length} visage(s).`
      );
    }
  }
}
