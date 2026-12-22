import { NextRequest, NextResponse } from "next/server";
import { getEventBySlug, isEventOpen } from "@/lib/events";
import { getSingleFaceDescriptor, FaceDetectionError } from "@/lib/face-recognition";
import { registerGuestAndMatch } from "@/lib/guests";

export const maxDuration = 120;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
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

  const formData = await req.formData().catch(() => null);
  const selfies = formData?.getAll("selfie") ?? [];

  if (
    selfies.length < 2 ||
    selfies.length > 3 ||
    selfies.some((selfie) => !(selfie instanceof File))
  ) {
    return NextResponse.json(
      { error: "Prenez deux ou trois selfies en direct pour continuer." },
      { status: 400 }
    );
  }

  try {
    const embeddings: number[][] = [];
    for (const selfie of selfies) {
      if (!(selfie instanceof File)) {
        return NextResponse.json({ error: "Un selfie reçu est invalide." }, { status: 400 });
      }

      const buffer = Buffer.from(await selfie.arrayBuffer());
      const face = await getSingleFaceDescriptor(buffer);
      embeddings.push(face.embedding);
    }

    const { token, photos } = await registerGuestAndMatch(event.id, embeddings);

    return NextResponse.json({ token, photos, count: photos.length });
  } catch (e) {
    if (e instanceof FaceDetectionError) {
      return NextResponse.json({ error: e.message, code: e.code }, { status: 422 });
    }
    const message = e instanceof Error ? e.message : "Erreur inconnue.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
