import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "./supabase-admin";
import { findMatchesForEmbedding } from "./photo-processing";
import { averageFaceEmbeddings, mergeMatchesByMinimumDistance } from "./face-matching";
import { getSignedUrl } from "./storage";
import type { PhotoRow } from "@/types/database";

export interface GuestPhotoResult {
  photoId: string;
  previewUrl: string;
  distance: number;
  isNew: boolean;
}

/**
 * Premier passage d'un invité : crée son jeton + enregistre l'empreinte
 * moyenne de ses captures, puis fusionne les correspondances de chaque prise.
 */
export async function registerGuestAndMatch(
  eventId: string,
  embeddings: number[][]
): Promise<{ token: string; photos: GuestPhotoResult[] }> {
  const meanEmbedding = averageFaceEmbeddings(embeddings);
  const token = randomUUID();

  const { data: guest, error } = await supabaseAdmin
    .from("guests")
    .insert({ event_id: eventId, token, embedding: meanEmbedding })
    .select("id")
    .single();

  if (error || !guest) {
    throw new Error(`Échec de la création de l'invité : ${error?.message}`);
  }

  const matches = await findMatchesAcrossEmbeddings(eventId, embeddings);

  if (matches.length > 0) {
    await supabaseAdmin.from("guest_matches").upsert(
      matches.map((m) => ({
        guest_id: guest.id,
        photo_id: m.photo_id,
        distance: m.distance,
        seen: true, // montrées immédiatement dans cette réponse
      })),
      { onConflict: "guest_id,photo_id" }
    );
  }

  const photos = await attachPreviewUrls(
    matches.map((m) => ({ photoId: m.photo_id, distance: m.distance, isNew: false }))
  );

  return { token, photos };
}

async function findMatchesAcrossEmbeddings(
  eventId: string,
  embeddings: number[][]
): Promise<{ photo_id: string; distance: number }[]> {
  const matchesByEmbedding = await Promise.all(
    embeddings.map((embedding) => findMatchesForEmbedding(eventId, embedding))
  );
  return mergeMatchesByMinimumDistance(matchesByEmbedding);
}

/**
 * Retour d'un invité déjà enregistré (pas de nouveau selfie) : renvoie
 * toutes ses correspondances, avec un marqueur "isNew" pour celles ajoutées
 * depuis sa dernière visite, puis les marque comme vues.
 */
export async function getGuestMatches(
  eventId: string,
  token: string
): Promise<{ photos: GuestPhotoResult[]; guestFound: boolean }> {
  const { data: guest } = await supabaseAdmin
    .from("guests")
    .select("id")
    .eq("event_id", eventId)
    .eq("token", token)
    .maybeSingle();

  if (!guest) {
    return { photos: [], guestFound: false };
  }

  await supabaseAdmin
    .from("guests")
    .update({ last_seen_at: new Date().toISOString() })
    .eq("id", guest.id);

  const { data: matches, error } = await supabaseAdmin
    .from("guest_matches")
    .select("photo_id, distance, seen")
    .eq("guest_id", guest.id)
    .order("matched_at", { ascending: false });

  if (error) {
    throw new Error(`Échec de la lecture des correspondances : ${error.message}`);
  }

  const photos = await attachPreviewUrls(
    (matches ?? []).map((m) => ({
      photoId: m.photo_id,
      distance: m.distance,
      isNew: !m.seen,
    }))
  );

  const unseenIds = (matches ?? []).filter((m) => !m.seen).map((m) => m.photo_id);
  if (unseenIds.length > 0) {
    await supabaseAdmin
      .from("guest_matches")
      .update({ seen: true })
      .eq("guest_id", guest.id)
      .in("photo_id", unseenIds);
  }

  return { photos, guestFound: true };
}

async function attachPreviewUrls(
  matches: { photoId: string; distance: number; isNew: boolean }[]
): Promise<GuestPhotoResult[]> {
  if (matches.length === 0) return [];

  const { data: photos, error } = await supabaseAdmin
    .from("photos")
    .select("id, preview_path")
    .in(
      "id",
      matches.map((m) => m.photoId)
    );

  if (error) throw new Error(`Échec de la lecture des photos : ${error.message}`);

  const pathById = new Map((photos as Pick<PhotoRow, "id" | "preview_path">[]).map((p) => [p.id, p.preview_path]));

  const results = await Promise.all(
    matches.map(async (m) => {
      const previewPath = pathById.get(m.photoId);
      if (!previewPath) return null;
      return {
        photoId: m.photoId,
        previewUrl: await getSignedUrl(previewPath, 7200), // 2h, le temps d'une session de consultation
        distance: m.distance,
        isNew: m.isNew,
      };
    })
  );

  return results.filter((r): r is GuestPhotoResult => r !== null);
}
