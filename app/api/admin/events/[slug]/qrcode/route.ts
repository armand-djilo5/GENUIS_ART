import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { requireAdminSession, UnauthorizedError } from "@/lib/auth";
import { getEventBySlug } from "@/lib/events";

/** QR code PNG prêt à imprimer, pointant vers la page publique de l'événement. */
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

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const guestUrl = `${siteUrl}/e/${event.slug}`;

  const png = await QRCode.toBuffer(guestUrl, {
    type: "png",
    width: 1024,
    margin: 2,
    color: { dark: "#1A1A1A", light: "#FFFFFF" },
  });

  return new NextResponse(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `inline; filename="qrcode-${event.slug}.png"`,
    },
  });
}
