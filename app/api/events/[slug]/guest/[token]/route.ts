import { NextResponse } from "next/server";
import { getEventBySlug, isEventOpen } from "@/lib/events";
import { getGuestMatches } from "@/lib/guests";

/** Retour d'un invité déjà enregistré : pas de nouveau selfie. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string; token: string }> }
) {
  const { slug, token } = await params;
  const event = await getEventBySlug(slug);

  if (!event) {
    return NextResponse.json({ error: "Événement introuvable." }, { status: 404 });
  }
  if (!isEventOpen(event)) {
    return NextResponse.json(
      { error: "Cet événement n'est plus accessible." },
      { status: 410 }
    );
  }

  const { photos, guestFound } = await getGuestMatches(event.id, token);

  if (!guestFound) {
    // Le jeton ne correspond à aucun invité connu : le client doit relancer
    // un selfie (première visite sur ce navigateur, ou jeton effacé).
    return NextResponse.json({ error: "Jeton inconnu.", code: "unknown_token" }, { status: 404 });
  }

  return NextResponse.json({ photos, count: photos.length });
}
