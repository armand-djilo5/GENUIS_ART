import { NextResponse } from "next/server";
import { getEventBySlug, isEventOpen } from "@/lib/events";
import { guestFeedbackSchema } from "@/lib/guest-feedback";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function POST(
  req: Request,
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

  const parsed = guestFeedbackSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Choisissez une note de 1 à 5 et vérifiez votre commentaire." },
      { status: 400 }
    );
  }

  const { data: guest, error: guestError } = await supabaseAdmin
    .from("guests")
    .select("id")
    .eq("event_id", event.id)
    .eq("token", parsed.data.guestToken)
    .maybeSingle();
  if (guestError) {
    return NextResponse.json({ error: guestError.message }, { status: 500 });
  }
  if (!guest) {
    return NextResponse.json({ error: "Session invité invalide." }, { status: 404 });
  }

  const { error } = await supabaseAdmin.from("guest_feedback").upsert(
    {
      event_id: event.id,
      guest_id: guest.id,
      rating: parsed.data.rating,
      comment: parsed.data.comment || null,
    },
    { onConflict: "guest_id" }
  );
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
