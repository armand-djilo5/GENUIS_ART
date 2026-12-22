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

  const { data: photo } = await supabaseAdmin
    .from("photos")
    .select("storage_path")
    .eq("id", photoId)
    .eq("event_id", event.id)
    .maybeSingle();

  if (!photo) {
    return NextResponse.json({ error: "Photo introuvable." }, { status: 404 });
  }

  const url = await getSignedUrl(photo.storage_path, 300);
  return NextResponse.json({ url });
}
