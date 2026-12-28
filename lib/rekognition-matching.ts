export interface RekognitionMatchLike {
  Similarity?: number;
  Face?: {
    ExternalImageId?: string;
  };
}

export interface RekognitionPhotoMatch {
  photoId: string;
  similarity: number;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getPhotoMatches(matches: RekognitionMatchLike[]): RekognitionPhotoMatch[] {
  const bestSimilarityByPhoto = new Map<string, number>();

  for (const match of matches) {
    const externalImageId = match.Face?.ExternalImageId;
    const similarity = match.Similarity;
    if (
      !externalImageId ||
      externalImageId.startsWith("guest:") ||
      !UUID_PATTERN.test(externalImageId) ||
      typeof similarity !== "number" ||
      !Number.isFinite(similarity) ||
      similarity < 0 ||
      similarity > 100
    ) {
      continue;
    }

    const current = bestSimilarityByPhoto.get(externalImageId);
    if (current === undefined || similarity > current) {
      bestSimilarityByPhoto.set(externalImageId, similarity);
    }
  }

  return [...bestSimilarityByPhoto.entries()]
    .map(([photoId, similarity]) => ({ photoId, similarity }))
    .sort((a, b) => b.similarity - a.similarity);
}

export function getGuestMatches(matches: RekognitionMatchLike[]): Array<{
  guestId: string;
  similarity: number;
}> {
  const bestSimilarityByGuest = new Map<string, number>();

  for (const match of matches) {
    const externalImageId = match.Face?.ExternalImageId;
    const similarity = match.Similarity;
    if (
      !externalImageId?.startsWith("guest:") ||
      !UUID_PATTERN.test(externalImageId.slice("guest:".length)) ||
      typeof similarity !== "number" ||
      !Number.isFinite(similarity) ||
      similarity < 0 ||
      similarity > 100
    ) {
      continue;
    }

    const guestId = externalImageId.slice("guest:".length);
    const current = bestSimilarityByGuest.get(guestId);
    if (current === undefined || similarity > current) {
      bestSimilarityByGuest.set(guestId, similarity);
    }
  }

  return [...bestSimilarityByGuest.entries()]
    .map(([guestId, similarity]) => ({ guestId, similarity }))
    .sort((a, b) => b.similarity - a.similarity);
}
