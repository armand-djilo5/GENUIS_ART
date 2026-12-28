import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "./supabase-admin";
import { generateImageVariants } from "./image-processing";
import { getGuestMatches as getRekognitionGuestMatches } from "./rekognition-matching";
import {
  deleteIndexedFaces,
  indexFaces,
  searchByFaceId,
} from "./rekognition";
import { storagePaths, uploadToStorage } from "./storage";

export interface ImportPhotoResult {
  photoId: string;
  faceCount: number;
}

/**
 * Importe une photo : upload des 3 variantes (original/aperçu/vignette),
 * indexe les visages dans Amazon Rekognition (ExternalImageId = photo_id),
 * stocke les FaceId, et signale aux invités déjà inscrits les photos qui
 * leur correspondent (remplace l'ancien match_guests SQL).
 *
 * Volontairement synchrone (un appel = une photo).
 */
export async function importPhoto(
  eventId: string,
  originalBuffer: Buffer,
  rekognitionCollectionId?: string
): Promise<ImportPhotoResult> {
  const photoId = randomUUID();
  const paths = storagePaths(eventId, photoId);

  const { data: photoRow, error: insertError } = await supabaseAdmin
    .from("photos")
    .insert({
      id: photoId,
      event_id: eventId,
      storage_path: paths.original,
      preview_path: paths.preview,
      thumb_path: paths.thumb,
      processed: false,
    })
    .select("id")
    .single();

  if (insertError || !photoRow) {
    throw new Error(`Échec de l'enregistrement de la photo : ${insertError?.message}`);
  }

  let indexedFaceIds: string[] = [];
  try {
    const { preview, thumb, width, height } = await generateImageVariants(originalBuffer);

    await Promise.all([
      uploadToStorage(paths.original, originalBuffer, "image/jpeg"),
      uploadToStorage(paths.preview, preview, "image/webp"),
      uploadToStorage(paths.thumb, thumb, "image/webp"),
    ]);

    const rekognitionFaces = rekognitionCollectionId
      ? await indexFaces(rekognitionCollectionId, originalBuffer, photoId)
      : [];
    indexedFaceIds = rekognitionFaces.flatMap((record) =>
      record.Face?.FaceId ? [record.Face.FaceId] : []
    );
    if (indexedFaceIds.length !== rekognitionFaces.length) {
      throw new Error("Amazon Rekognition a renvoyé un visage sans FaceId.");
    }

    if (indexedFaceIds.length > 0) {
      const { error: rekognitionFacesError } = await supabaseAdmin
        .from("photo_faces")
        .insert(
          indexedFaceIds.map((faceId) => ({
            photo_id: photoId,
            event_id: eventId,
            face_id: faceId,
            bbox: null,
          }))
        );
      if (rekognitionFacesError) {
        throw new Error(
          `Échec de l'enregistrement des identifiants Rekognition : ${rekognitionFacesError.message}`
        );
      }
    }

    await notifyMatchingGuests(
      eventId,
      photoId,
      rekognitionCollectionId,
      indexedFaceIds
    );

    await supabaseAdmin
      .from("photos")
      .update({
        processed: true,
        face_count: indexedFaceIds.length,
        width,
        height,
      })
      .eq("id", photoId);

    return { photoId, faceCount: indexedFaceIds.length };
  } catch (e) {
    const cleanupErrors: string[] = [];
    if (rekognitionCollectionId && indexedFaceIds.length > 0) {
      try {
        await deleteIndexedFaces(rekognitionCollectionId, indexedFaceIds);
      } catch (cleanupError) {
        cleanupErrors.push(
          cleanupError instanceof Error ? cleanupError.message : "Visages Rekognition non supprimés."
        );
      }
      const { error: deleteFacesError } = await supabaseAdmin
        .from("photo_faces")
        .delete()
        .in("face_id", indexedFaceIds);
      if (deleteFacesError) cleanupErrors.push(deleteFacesError.message);
    }
    const message = e instanceof Error ? e.message : "Erreur inconnue";
    const processingError = cleanupErrors.length
      ? `${message} Nettoyage Rekognition incomplet : ${cleanupErrors.join(" ")}`
      : message;
    await supabaseAdmin
      .from("photos")
      .update({
        processed: true,
        processing_error: processingError,
      })
      .eq("id", photoId);
    throw new Error(processingError);
  }
}

/**
 * Pour chaque visage d'une photo qui vient d'être importée, cherche les
 * invités déjà inscrits qui lui ressemblent (SearchFaces par FaceId, pas
 * besoin de renvoyer l'image) et enregistre la correspondance
 * (seen = false) pour qu'elle apparaisse comme "nouvelle" à leur retour.
 */
async function notifyMatchingGuests(
  eventId: string,
  photoId: string,
  rekognitionCollectionId?: string,
  rekognitionFaceIds: string[] = []
) {
  if (!rekognitionCollectionId || rekognitionFaceIds.length === 0) return;

  const rekognitionMatches = (
    await Promise.all(
      rekognitionFaceIds.map((faceId) => searchByFaceId(rekognitionCollectionId, faceId))
    )
  ).flat();
  const guestMatches = getRekognitionGuestMatches(rekognitionMatches);
  if (guestMatches.length === 0) return;

  const { data: guests, error: guestsError } = await supabaseAdmin
    .from("guests")
    .select("id")
    .eq("event_id", eventId)
    .in(
      "id",
      guestMatches.map((match) => match.guestId)
    );
  if (guestsError) {
    throw new Error(`Échec de validation des invités Rekognition : ${guestsError.message}`);
  }

  const existingGuestIds = new Set((guests ?? []).map((guest) => guest.id));
  const rekognitionRows = guestMatches
    .filter((match) => existingGuestIds.has(match.guestId))
    .map((match) => ({
      guest_id: match.guestId,
      photo_id: photoId,
      similarity: match.similarity,
      seen: false,
    }));

  if (rekognitionRows.length > 0) {
    const { error } = await supabaseAdmin
      .from("rekognition_guest_matches")
      .upsert(rekognitionRows, { onConflict: "guest_id,photo_id" });
    if (error) {
      throw new Error(`Échec d'enregistrement des correspondances Rekognition : ${error.message}`);
    }
  }
}

export async function deletePhoto(
  eventId: string,
  photoId: string,
  rekognitionCollectionId?: string
) {
  if (rekognitionCollectionId) {
    const { data: faces, error } = await supabaseAdmin
      .from("photo_faces")
      .select("face_id")
      .eq("event_id", eventId)
      .eq("photo_id", photoId)
      .not("face_id", "is", null);

    if (error) {
      throw new Error(`Échec de lecture des visages Rekognition : ${error.message}`);
    }

    const faceIds = (faces ?? []).flatMap((face) =>
      typeof face.face_id === "string" ? [face.face_id] : []
    );
    await deleteIndexedFaces(rekognitionCollectionId, faceIds);
  }

  // photo_faces et rekognition_guest_matches sont supprimés par cascade
  // (clé étrangère on delete cascade) ; il faut supprimer les fichiers
  // Storage séparément.
  const { deletePhotoFiles } = await import("./storage");
  await deletePhotoFiles(eventId, photoId);
  await supabaseAdmin.from("photos").delete().eq("id", photoId).eq("event_id", eventId);
}
