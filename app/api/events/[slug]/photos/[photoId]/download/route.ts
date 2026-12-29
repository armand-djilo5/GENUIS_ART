import { NextResponse } from "next/server";
import { getEventBySlug, isEventOpen } from "@/lib/events";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { downloadFromStorage, getSignedUrl, storagePaths, uploadToStorage } from "@/lib/storage";
import { applyWatermark } from "@/lib/image-processing";

/**
 * Renvoie une URL signée de courte durée vers la variante FILIGRANÉE de
 * l'original (haute définition + badge GeniusArt en bas à droite). Le
 * navigateur de l'invité télécharge ensuite ce fichier directement
 * (enregistrement dans la galerie du téléphone, voir components/guest).
 *
 * La variante filigranée est générée au premier téléchargement puis mise en
 * cache dans Storage (download/<event>/<photo>.jpg) : les téléchargements
 * suivants réutilisent directement ce fichier sans refaire le filigrane.
 */
async function getOrCreateWatermarkedUrl(
  eventId: string,
  photoId: string,
  originalStoragePath: string
): Promise<string> {
  const paths = storagePaths(eventId, photoId);

  try {
    return await getSignedUrl(paths.download, 300);
  } catch {
    const original = await downloadFromStorage(originalStoragePath);
    const watermarked = await applyWatermark(original);
    await uploadToStorage(paths.download, watermarked, "image/jpeg");
    return getSignedUrl(paths.download, 300);
  }
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string; photoId: string }> }
) {
  const { slug, photoId } = await params;
  const event = await getEventBySlug(slug);

  if (!event) {
    return NextResponse.json({ error: "Événement introuvable." }, { status: 404 });
  }
  if (!isEventOpen(event)) {
    return NextResponse.json({ error: "Cet événement n'est plus accessible." }, { status: 410 });
  }

  const { data: photo, error: photoError } = await supabaseAdmin
    .from("photos")
    .select("storage_path")
    .eq("id", photoId)
    .eq("event_id", event.id)
    .maybeSingle();

  if (photoError) {
    return NextResponse.json({ error: photoError.message }, { status: 500 });
  }
  if (!photo) {
    return NextResponse.json({ error: "Photo introuvable." }, { status: 404 });
  }

  let url: string;
  try {
    url = await getOrCreateWatermarkedUrl(event.id, photoId, photo.storage_path);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur inconnue.";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  const { error: countError } = await supabaseAdmin.rpc("increment_photo_download_count", {
    p_photo_id: photoId,
  });
  if (countError) {
    return NextResponse.json({ error: countError.message }, { status: 500 });
  }

  return NextResponse.json({ url });
}
