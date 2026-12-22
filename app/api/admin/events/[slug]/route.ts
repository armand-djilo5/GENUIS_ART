import { NextResponse } from "next/server";
import { requireAdminSession, UnauthorizedError } from "@/lib/auth";
import { getEventBySlug, daysRemaining } from "@/lib/events";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function GET(
  _req: Request,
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

  const [{ count: photoCount }, { count: guestCount }, { count: processedCount }] =
    await Promise.all([
      supabaseAdmin
        .from("photos")
        .select("*", { count: "exact", head: true })
        .eq("event_id", event.id),
      supabaseAdmin
        .from("guests")
        .select("*", { count: "exact", head: true })
        .eq("event_id", event.id),
      supabaseAdmin
        .from("photos")
        .select("*", { count: "exact", head: true })
        .eq("event_id", event.id)
        .eq("processed", true),
    ]);

  return NextResponse.json({
    event,
    stats: {
      photoCount: photoCount ?? 0,
      processedCount: processedCount ?? 0,
      guestCount: guestCount ?? 0,
      daysRemaining: daysRemaining(event.expires_at),
    },
  });
}
