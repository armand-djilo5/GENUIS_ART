import type { MatchFacesResult } from "@/types/database";

export function averageFaceEmbeddings(embeddings: number[][]): number[] {
  if (embeddings.length < 2 || embeddings.length > 3) {
    throw new Error("Deux ou trois captures sont nécessaires pour créer un invité.");
  }

  const dimensions = embeddings[0].length;
  if (dimensions === 0 || embeddings.some((embedding) => embedding.length !== dimensions)) {
    throw new Error("Les captures ne contiennent pas des empreintes compatibles.");
  }

  return Array.from({ length: dimensions }, (_, index) =>
    embeddings.reduce((sum, embedding) => sum + embedding[index], 0) / embeddings.length
  );
}

export function mergeMatchesByMinimumDistance(
  matchGroups: MatchFacesResult[][]
): MatchFacesResult[] {
  const bestDistanceByPhoto = new Map<string, number>();

  for (const matches of matchGroups) {
    for (const match of matches) {
      const currentDistance = bestDistanceByPhoto.get(match.photo_id);
      if (currentDistance === undefined || match.distance < currentDistance) {
        bestDistanceByPhoto.set(match.photo_id, match.distance);
      }
    }
  }

  return [...bestDistanceByPhoto.entries()]
    .map(([photo_id, distance]) => ({ photo_id, distance }))
    .sort((a, b) => a.distance - b.distance);
}
