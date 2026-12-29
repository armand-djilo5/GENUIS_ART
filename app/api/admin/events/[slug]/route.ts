import { NextResponse } from "next/server";
import { requireAdminSession, UnauthorizedError } from "@/lib/auth";
import { getEventBySlug, daysRemaining, getEventStats, deleteEvent, type EventStats } from "@/lib/events";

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

  let stats: EventStats;
  try {
    stats = await getEventStats(event.id);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur inconnue.";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  return NextResponse.json({
    event,
    stats: {
      ...stats,
      daysRemaining: daysRemaining(event.expires_at),
    },
  });
}

export async function DELETE(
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

  try {
    const { warnings } = await deleteEvent(event);
    return NextResponse.json({ ok: true, warnings });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur inconnue.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
