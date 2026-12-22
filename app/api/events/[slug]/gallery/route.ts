import { NextRequest, NextResponse } from "next/server";
import { getEventBySlug, isEventOpen } from "@/lib/events";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getSignedUrl } from "@/lib/storage";

const PAGE_SIZE = 60;

/**
 * Porte de secours : parcourir toute la galerie quand la reconnaissance
 * faciale ne trouve rien (selfie raté, invité non photographié). Volontai-
 * rement non indexée/non mise en avant dans l'interface.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const event = await getEventBySlug(slug);

  if (!event) {
    return NextResponse.json({ error: "Événement introuvable." }, { status: 404 });
  }
  if (!isEventOpen(event)) {
    return NextResponse.json({ error: "Cet événement n'est plus accessible." }, { status: 410 });
  }

  const page = Number(req.nextUrl.searchParams.get("page") ?? "0");
  const from = page * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const { data, error, count } = await supabaseAdmin
    .from("photos")
    .select("id, preview_path", { count: "exact" })
    .eq("event_id", event.id)
    .eq("processed", true)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const photos = await Promise.all(
    (data ?? [])
      .filter((p) => p.preview_path)
      .map(async (p) => ({
        photoId: p.id,
        previewUrl: await getSignedUrl(p.preview_path as string, 7200),
      }))
  );

  return NextResponse.json({ photos, total: count ?? 0, page, pageSize: PAGE_SIZE });
}
