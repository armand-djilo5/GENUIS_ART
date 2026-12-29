import { supabaseAdmin, DEFAULT_EVENT_TTL_DAYS } from "./supabase-admin";
import { createEventCollection, deleteEventCollection } from "./rekognition";
import { deleteEventFolder } from "./storage";
import type { EventRow } from "@/types/database";

export async function getEventBySlug(slug: string): Promise<EventRow | null> {
  const { data, error } = await supabaseAdmin
    .from("events")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data as EventRow | null;
}

export async function createEvent(input: {
  slug: string;
  name: string;
  brandColor?: string;
  ttlDays?: number;
  rekognitionCollectionId?: string;
}): Promise<EventRow> {
  const ttlDays = input.ttlDays ?? DEFAULT_EVENT_TTL_DAYS;
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

  const { data, error } = await supabaseAdmin
    .from("events")
    .insert({
      slug: input.slug,
      name: input.name,
      brand_color: input.brandColor ?? "#111827",
      expires_at: expiresAt.toISOString(),
      rekognition_collection_id: null,
    })
    .select("*")
    .single();

  if (error) throw new Error(error.message);
  if (!input.rekognitionCollectionId) return data as EventRow;

  let collectionReady = false;
  try {
    await createEventCollection(input.rekognitionCollectionId);
    collectionReady = true;

    const { data: updatedEvent, error: updateError } = await supabaseAdmin
      .from("events")
      .update({ rekognition_collection_id: input.rekognitionCollectionId })
      .eq("id", data.id)
      .select("*")
      .single();

    if (updateError || !updatedEvent) {
      throw new Error(updateError?.message ?? "Impossible d'associer la collection Rekognition.");
    }

    return updatedEvent as EventRow;
  } catch (error) {
    const cleanupErrors: string[] = [];
    if (collectionReady) {
      try {
        await deleteEventCollection(input.rekognitionCollectionId);
      } catch (cleanupError) {
        cleanupErrors.push(
          cleanupError instanceof Error ? cleanupError.message : "Collection non supprimée."
        );
      }
    }
    const { error: deleteError } = await supabaseAdmin.from("events").delete().eq("id", data.id);
    if (deleteError) cleanupErrors.push(`Événement non supprimé : ${deleteError.message}`);

    const message = error instanceof Error ? error.message : "Erreur inconnue.";
    throw new Error(
      cleanupErrors.length ? `${message} Nettoyage incomplet : ${cleanupErrors.join(" ")}` : message
    );
  }
}

export interface EventStats {
  photoCount: number;
  processedCount: number;
  guestCount: number;
  matchedGuestCount: number;
  matchRate: number;
  downloadCount: number;
  averageRating: number | null;
  feedbackCount: number;
}

export async function getEventStats(eventId: string): Promise<EventStats> {
  const [photoResult, processedResult, engagementResult] = await Promise.all([
    supabaseAdmin
      .from("photos")
      .select("*", { count: "exact", head: true })
      .eq("event_id", eventId),
    supabaseAdmin
      .from("photos")
      .select("*", { count: "exact", head: true })
      .eq("event_id", eventId)
      .eq("processed", true),
    supabaseAdmin.rpc("get_event_engagement_stats", { p_event_id: eventId }),
  ]);

  if (photoResult.error) throw new Error(photoResult.error.message);
  if (processedResult.error) throw new Error(processedResult.error.message);
  if (engagementResult.error) throw new Error(engagementResult.error.message);

  const engagement = engagementResult.data?.[0];
  if (!engagement) {
    throw new Error("Les statistiques de l'événement sont indisponibles.");
  }

  const guestCount = Number(engagement.guest_count);
  const matchedGuestCount = Number(engagement.matched_guest_count);
  const averageRating =
    engagement.average_rating === null ? null : Number(engagement.average_rating);

  return {
    photoCount: photoResult.count ?? 0,
    processedCount: processedResult.count ?? 0,
    guestCount,
    matchedGuestCount,
    matchRate: guestCount === 0 ? 0 : Math.round((matchedGuestCount / guestCount) * 1000) / 10,
    downloadCount: Number(engagement.download_count),
    averageRating,
    feedbackCount: Number(engagement.feedback_count),
  };
}

/**
 * Supprime définitivement un événement : fichiers Storage (originaux,
 * aperçus, vignettes, téléchargements filigranés, couverture), collection
 * Rekognition, puis la ligne SQL (les photos/invités/correspondances
 * associés sont supprimés en cascade par la base, voir
 * supabase/migrations/0001_init.sql). Best-effort sur le nettoyage externe :
 * une erreur de Storage ou de Rekognition ne doit pas empêcher la
 * suppression de l'événement, mais est renvoyée pour information.
 */
export async function deleteEvent(event: EventRow): Promise<{ warnings: string[] }> {
  const warnings: string[] = [];

  try {
    await deleteEventFolder(event.id);
  } catch (error) {
    warnings.push(
      `Fichiers non entièrement supprimés : ${error instanceof Error ? error.message : "erreur inconnue"}`
    );
  }

  if (event.rekognition_collection_id) {
    try {
      await deleteEventCollection(event.rekognition_collection_id);
    } catch (error) {
      warnings.push(
        `Collection Rekognition non supprimée : ${error instanceof Error ? error.message : "erreur inconnue"}`
      );
    }
  }

  const { error: deleteError } = await supabaseAdmin.from("events").delete().eq("id", event.id);
  if (deleteError) {
    throw new Error(`Échec de la suppression de l'événement : ${deleteError.message}`);
  }

  return { warnings };
}

export function daysRemaining(expiresAt: string): number {
  const ms = new Date(expiresAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (24 * 60 * 60 * 1000)));
}

export function isEventOpen(event: EventRow): boolean {
  return event.status === "active" && new Date(event.expires_at).getTime() > Date.now();
}
