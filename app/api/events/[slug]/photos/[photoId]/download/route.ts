import { NextResponse } from "next/server";
import { getEventBySlug, isEventOpen } from "@/lib/events";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getSignedUrl } from "@/lib/storage";

/**
 * Renvoie une URL signée de courte durée vers l'ORIGINAL (haute définition).
 * Le navigateur de l'invité télécharge ensuite ce fichier directement
 * (enregistrement dans la galerie du téléphone, voir components/guest).
 */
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
    url = await getSignedUrl(photo.storage_path, 300);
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
