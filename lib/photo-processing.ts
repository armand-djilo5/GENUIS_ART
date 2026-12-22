import { randomUUID } from "node:crypto";
import { supabaseAdmin, FACE_MATCH_THRESHOLD } from "./supabase-admin";
import { generateImageVariants } from "./image-processing";
import { getFaceDescriptors } from "./face-recognition";
import { storagePaths, uploadToStorage } from "./storage";
import type { MatchFacesResult } from "@/types/database";

export interface ImportPhotoResult {
  photoId: string;
  faceCount: number;
}

/**
 * Importe une photo : upload des 3 variantes (original/aperçu/vignette),
 * détection des visages, stockage des empreintes, et mise à jour des
 * invités déjà inscrits pour leur signaler cette nouvelle photo.
 *
 * Volontairement synchrone (un appel = une photo) plutôt qu'en file de
 * tâches : plus simple pour un MVP et compatible avec un import "au fil de
 * l'eau" pendant l'événement. Pour un très gros volume en rafale, ajouter
 * une file de tâches (BullMQ + Redis, ou Supabase Edge Function + Storage
 * webhook) qui appelle cette même fonction en arrière-plan.
 */
export async function importPhoto(
  eventId: string,
  originalBuffer: Buffer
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

  try {
    const { preview, thumb, width, height } = await generateImageVariants(originalBuffer);

    await Promise.all([
      uploadToStorage(paths.original, originalBuffer, "image/jpeg"),
      uploadToStorage(paths.preview, preview, "image/webp"),
      uploadToStorage(paths.thumb, thumb, "image/webp"),
    ]);

    const faces = await getFaceDescriptors(originalBuffer);

    if (faces.length > 0) {
      const { error: facesError } = await supabaseAdmin.from("photo_faces").insert(
        faces.map((f) => ({
          photo_id: photoId,
          event_id: eventId,
          embedding: f.embedding,
          bbox: f.bbox,
        }))
      );
      if (facesError) {
        throw new Error(`Échec de l'enregistrement des visages : ${facesError.message}`);
      }

      await notifyMatchingGuests(eventId, photoId, faces.map((f) => f.embedding));
    }

    await supabaseAdmin
      .from("photos")
      .update({
        processed: true,
        face_count: faces.length,
        width,
        height,
      })
      .eq("id", photoId);

    return { photoId, faceCount: faces.length };
  } catch (e) {
    await supabaseAdmin
      .from("photos")
      .update({
        processed: true,
        processing_error: e instanceof Error ? e.message : "Erreur inconnue",
      })
      .eq("id", photoId);
    throw e;
  }
}

/**
 * Pour chaque visage d'une photo qui vient d'être importée, cherche les
 * invités déjà inscrits qui lui ressemblent et enregistre la correspondance
 * (seen = false) pour qu'elle apparaisse comme "nouvelle" à leur retour.
 */
async function notifyMatchingGuests(eventId: string, photoId: string, embeddings: number[][]) {
  const matchedGuestIds = new Set<string>();

  for (const embedding of embeddings) {
    const { data, error } = await supabaseAdmin.rpc("match_guests", {
      p_event_id: eventId,
      p_embedding: embedding,
      p_match_threshold: FACE_MATCH_THRESHOLD,
    });

    if (error) continue; // on ne bloque pas l'import pour un échec de matching
    for (const row of (data ?? []) as { guest_id: string; distance: number }[]) {
      matchedGuestIds.add(row.guest_id);
    }
  }

  if (matchedGuestIds.size === 0) return;

  const rows = Array.from(matchedGuestIds).map((guestId) => ({
    guest_id: guestId,
    photo_id: photoId,
    distance: 0, // distance exacte déjà filtrée ci-dessus ; non réutilisée pour l'affichage
    seen: false,
  }));

  await supabaseAdmin.from("guest_matches").upsert(rows, { onConflict: "guest_id,photo_id" });
}

export async function deletePhoto(eventId: string, photoId: string) {
  // photo_faces et guest_matches sont supprimés par cascade (clé étrangère
  // on delete cascade) ; il faut supprimer les fichiers Storage séparément.
  const { deletePhotoFiles } = await import("./storage");
  await deletePhotoFiles(eventId, photoId);
  await supabaseAdmin.from("photos").delete().eq("id", photoId).eq("event_id", eventId);
}

export async function findMatchesForEmbedding(
  eventId: string,
  embedding: number[]
): Promise<MatchFacesResult[]> {
  const { data, error } = await supabaseAdmin.rpc("match_faces", {
    p_event_id: eventId,
    p_embedding: embedding,
    p_match_threshold: FACE_MATCH_THRESHOLD,
  });

  if (error) throw new Error(`Échec de la recherche de correspondances : ${error.message}`);
  return (data ?? []) as MatchFacesResult[];
}
