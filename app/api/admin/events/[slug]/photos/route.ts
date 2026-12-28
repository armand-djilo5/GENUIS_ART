import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession, UnauthorizedError } from "@/lib/auth";
import { getEventBySlug } from "@/lib/events";
import { importPhoto } from "@/lib/photo-processing";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getSignedUrl } from "@/lib/storage";

// Chaque appel traite UNE photo : le client envoie un fichier à la fois et
// affiche une barre de progression ; en cas de coupure réseau, seul ce
// fichier est à renvoyer (voir parcours "import en masse" côté dashboard).
export const maxDuration = 60;

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    await requireAdminSession();
  } catch (e) {
    if (e instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
    }
    throw e;
  }

  const { slug } = await params;
  const event = await getEventBySlug(slug);
  if (!event) {
    return NextResponse.json({ error: "Événement introuvable." }, { status: 404 });
  }

  const { data, error } = await supabaseAdmin
    .from("photos")
    .select("*")
    .eq("event_id", event.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const photos = await Promise.all(
    (data ?? []).map(async (p) => ({
      ...p,
      thumb_url: p.thumb_path ? await getSignedUrl(p.thumb_path, 3600) : null,
    }))
  );

  return NextResponse.json({ photos });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    await requireAdminSession();
  } catch (e) {
    if (e instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
    }
    throw e;
  }

  const { slug } = await params;
  const event = await getEventBySlug(slug);
  if (!event) {
    return NextResponse.json({ error: "Événement introuvable." }, { status: 404 });
  }

  const formData = await req.formData().catch(() => null);
  const file = formData?.get("file");

  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "Aucun fichier reçu." }, { status: 400 });
  }

  if (!file.type.startsWith("image/")) {
    return NextResponse.json({ error: "Le fichier doit être une image." }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  try {
    const result = await importPhoto(
      event.id,
      buffer,
      event.rekognition_collection_id ?? undefined
    );
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erreur inconnue lors de l'import.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
