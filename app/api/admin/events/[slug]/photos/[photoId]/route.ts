import { NextResponse } from "next/server";
import { requireAdminSession, UnauthorizedError } from "@/lib/auth";
import { getEventBySlug } from "@/lib/events";
import { deletePhoto } from "@/lib/photo-processing";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ slug: string; photoId: string }> }
) {
  try {
    await requireAdminSession();
  } catch (e) {
    if (e instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
    }
    throw e;
  }

  const { slug, photoId } = await params;
  const event = await getEventBySlug(slug);
  if (!event) {
    return NextResponse.json({ error: "Événement introuvable." }, { status: 404 });
  }

  await deletePhoto(event.id, photoId, event.rekognition_collection_id ?? undefined);

  return NextResponse.json({ ok: true });
}
