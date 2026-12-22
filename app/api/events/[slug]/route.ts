import { NextResponse } from "next/server";
import { getEventBySlug, daysRemaining, isEventOpen } from "@/lib/events";

/** Information publique d'un événement, affichée sur la page d'atterrissage du QR code. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const event = await getEventBySlug(slug);

  if (!event) {
    return NextResponse.json({ error: "Événement introuvable." }, { status: 404 });
  }

  return NextResponse.json({
    name: event.name,
    coverImageUrl: event.cover_image_url,
    brandColor: event.brand_color,
    isOpen: isEventOpen(event),
    daysRemaining: daysRemaining(event.expires_at),
  });
}
