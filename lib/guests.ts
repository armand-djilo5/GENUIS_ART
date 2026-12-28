import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "./supabase-admin";
import {
  getPhotoMatches,
} from "./rekognition-matching";
import { deleteIndexedFaces, indexFaces, searchByImage } from "./rekognition";
import { getSignedUrl } from "./storage";
import type { PhotoRow } from "@/types/database";

export interface GuestPhotoResult {
  photoId: string;
  previewUrl: string;
  similarity?: number;
  isNew: boolean;
}

export class FaceDetectionError extends Error {
  code: "no_face" | "multiple_faces";

  constructor(code: "no_face" | "multiple_faces", message: string) {
    super(message);
    this.code = code;
    this.name = "FaceDetectionError";
  }
}

export interface RegisterGuestResult {
  token: string;
  photos: GuestPhotoResult[];
}

/**
 * Premier passage d'un invité : crée son jeton, indexe chacun de ses selfies
 * dans Amazon Rekognition (ExternalImageId = "guest:<guestId>"), puis cherche
 * les photos déjà importées qui lui correspondent (SearchFacesByImage).
 */
export async function registerGuestAndMatch(
  eventId: string,
  selfieBuffers: Buffer[],
  rekognitionCollectionId?: string
): Promise<RegisterGuestResult> {
  if (!rekognitionCollectionId) {
    throw new Error("Amazon Rekognition n'est pas configuré pour cet événement.");
  }
  if (selfieBuffers.length < 2 || selfieBuffers.length > 3) {
    throw new Error("Deux ou trois selfies sont nécessaires pour créer un invité.");
  }

  const token = randomUUID();
  const guestId = randomUUID();

  const { data: guest, error } = await supabaseAdmin
    .from("guests")
    .insert({ id: guestId, event_id: eventId, token })
    .select("id")
    .single();

  if (error || !guest) {
    throw new Error(`Échec de la création de l'invité : ${error?.message}`);
  }

  const indexedFaceIds: string[] = [];
  try {
    const bestSimilarityByPhoto = new Map<string, number>();

    for (const selfieBuffer of selfieBuffers) {
      const indexedFaces = await indexFaces(
        rekognitionCollectionId,
        selfieBuffer,
        `guest:${guest.id}`
      );
      if (indexedFaces.length === 0) {
        throw new FaceDetectionError(
          "no_face",
          "Amazon Rekognition n'a détecté aucun visage dans l'un des selfies."
        );
      }
      if (indexedFaces.length > 1) {
        throw new FaceDetectionError(
          "multiple_faces",
          "Amazon Rekognition a détecté plusieurs visages dans l'un des selfies."
        );
      }

      const faceId = indexedFaces[0].Face?.FaceId;
      if (!faceId) {
        throw new Error("Amazon Rekognition a renvoyé un visage sans FaceId.");
      }
      indexedFaceIds.push(faceId);

      const { error: guestFaceError } = await supabaseAdmin
        .from("guests")
        .update({ face_id: faceId })
        .eq("id", guest.id);
      if (guestFaceError) {
        throw new Error(`Échec d'enregistrement du FaceId invité : ${guestFaceError.message}`);
      }

      const imageMatches = getPhotoMatches(await searchByImage(rekognitionCollectionId, selfieBuffer));
      for (const match of imageMatches) {
        const current = bestSimilarityByPhoto.get(match.photoId);
        if (current === undefined || match.similarity > current) {
          bestSimilarityByPhoto.set(match.photoId, match.similarity);
        }
      }
    }

    const rekognitionMatches = [...bestSimilarityByPhoto.entries()]
      .map(([photoId, similarity]) => ({ photoId, similarity }))
      .sort((a, b) => b.similarity - a.similarity);

    if (rekognitionMatches.length > 0) {
      const { error: rekognitionMatchesError } = await supabaseAdmin
        .from("rekognition_guest_matches")
        .upsert(
          rekognitionMatches.map((match) => ({
            guest_id: guest.id,
            photo_id: match.photoId,
            similarity: match.similarity,
            seen: true,
          })),
          { onConflict: "guest_id,photo_id" }
        );
      if (rekognitionMatchesError) {
        throw new Error(
          `Échec d'enregistrement des correspondances Rekognition : ${rekognitionMatchesError.message}`
        );
      }
    }

    return {
      token,
      photos: await attachPreviewUrls(
        rekognitionMatches.map((match) => ({
          photoId: match.photoId,
          similarity: match.similarity,
          isNew: false,
        }))
      ),
    };
  } catch (error) {
    const cleanupErrors: string[] = [];
    if (rekognitionCollectionId && indexedFaceIds.length > 0) {
      try {
        await deleteIndexedFaces(rekognitionCollectionId, indexedFaceIds);
      } catch (cleanupError) {
        cleanupErrors.push(
          cleanupError instanceof Error ? cleanupError.message : "Visages Rekognition non supprimés."
        );
      }
    }

    const { error: guestDeleteError } = await supabaseAdmin
      .from("guests")
      .delete()
      .eq("id", guest.id);
    if (guestDeleteError) cleanupErrors.push(`Invité non supprimé : ${guestDeleteError.message}`);

    const message = error instanceof Error ? error.message : "Erreur inconnue.";
    throw new Error(
      cleanupErrors.length ? `${message} Nettoyage incomplet : ${cleanupErrors.join(" ")}` : message
    );
  }
}

/**
 * Retour d'un invité déjà enregistré (pas de nouveau selfie) : renvoie
 * toutes ses correspondances Rekognition, avec un marqueur "isNew" pour
 * celles ajoutées depuis sa dernière visite, puis les marque comme vues.
 */
export async function getGuestMatches(
  eventId: string,
  token: string
): Promise<{ photos: GuestPhotoResult[]; guestFound: boolean }> {
  const { data: guest } = await supabaseAdmin
    .from("guests")
    .select("id, face_id")
    .eq("event_id", eventId)
    .eq("token", token)
    .maybeSingle();

  if (!guest) {
    return { photos: [], guestFound: false };
  }

  const { error: updateGuestError } = await supabaseAdmin
    .from("guests")
    .update({ last_seen_at: new Date().toISOString() })
    .eq("id", guest.id);
  if (updateGuestError) {
    throw new Error(`Échec de mise à jour de l'invité : ${updateGuestError.message}`);
  }

  if (!guest.face_id) {
    return { photos: [], guestFound: true };
  }

  const { data: rekognitionMatches, error: rekognitionMatchesError } = await supabaseAdmin
    .from("rekognition_guest_matches")
    .select("photo_id, similarity, seen")
    .eq("guest_id", guest.id)
    .order("matched_at", { ascending: false });

  if (rekognitionMatchesError) {
    throw new Error(`Échec de lecture des correspondances Rekognition : ${rekognitionMatchesError.message}`);
  }

  const photos = await attachPreviewUrls(
    (rekognitionMatches ?? []).map((match) => ({
      photoId: match.photo_id,
      similarity: match.similarity,
      isNew: !match.seen,
    }))
  );
  const unseenPhotoIds = (rekognitionMatches ?? [])
    .filter((match) => !match.seen)
    .map((match) => match.photo_id);
  if (unseenPhotoIds.length > 0) {
    const { error } = await supabaseAdmin
      .from("rekognition_guest_matches")
      .update({ seen: true })
      .eq("guest_id", guest.id)
      .in("photo_id", unseenPhotoIds);
    if (error) {
      throw new Error(`Échec de mise à jour des correspondances Rekognition : ${error.message}`);
    }
  }

  return { photos, guestFound: true };
}

async function attachPreviewUrls(
  matches: {
    photoId: string;
    similarity?: number;
    isNew: boolean;
  }[]
): Promise<GuestPhotoResult[]> {
  if (matches.length === 0) return [];

  const { data: photos, error } = await supabaseAdmin
    .from("photos")
    .select("id, preview_path")
    .in("id", matches.map((m) => m.photoId));

  if (error) throw new Error(`Échec de la lecture des photos : ${error.message}`);

  const pathById = new Map(
    (photos as Pick<PhotoRow, "id" | "preview_path">[]).map((photo) => [
      photo.id,
      photo.preview_path,
    ])
  );

  const results: GuestPhotoResult[] = [];
  for (const m of matches) {
    const previewPath = pathById.get(m.photoId);
    if (!previewPath) continue;
    results.push({
      photoId: m.photoId,
      previewUrl: await getSignedUrl(previewPath, 7200), // 2h, le temps d'une session de consultation
      similarity: m.similarity,
      isNew: m.isNew,
    });
  }

  return results;
}
