import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminSession, UnauthorizedError } from "@/lib/auth";
import { createEvent } from "@/lib/events";
import { generateEventCover } from "@/lib/image-processing";
import { deleteEventCollection } from "@/lib/rekognition";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { deleteEventCover, uploadEventCover } from "@/lib/storage";

const createSchema = z.object({
  name: z.string().min(2, "Le nom de l’événement doit contenir au moins 2 caractères."),
  slug: z
    .string()
    .min(3, "L’adresse doit contenir au moins 3 caractères.")
    .regex(/^[a-z0-9-]+$/, "Le slug ne peut contenir que des lettres minuscules, chiffres et tirets."),
  brandColor: z.string().optional(),
  ttlDays: z.number().int().positive().max(365).optional(),
});

export async function GET() {
  try {
    await requireAdminSession();
  } catch (e) {
    if (e instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
    }
    throw e;
  }

  const [{ data, error }, { count: guestCount, error: guestCountError }] = await Promise.all([
    supabaseAdmin
      .from("events")
      .select("*")
      .order("created_at", { ascending: false }),
    supabaseAdmin.from("guests").select("id", { count: "exact", head: true }),
  ]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (guestCountError) {
    return NextResponse.json({ error: guestCountError.message }, { status: 500 });
  }

  return NextResponse.json({ events: data, guestCount: guestCount ?? 0 });
}

export async function POST(req: NextRequest) {
  try {
    await requireAdminSession();
  } catch (e) {
    if (e instanceof UnauthorizedError) {
      return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
    }
    throw e;
  }

  let payload: unknown;
  let coverFile: File | null = null;
  if (req.headers.get("content-type")?.includes("multipart/form-data")) {
    const formData = await req.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json({ error: "Formulaire invalide." }, { status: 400 });
    }

    const ttlDays = formData.get("ttlDays");
    payload = {
      name: formData.get("name"),
      slug: formData.get("slug"),
      brandColor: formData.get("brandColor") ?? undefined,
      ttlDays: typeof ttlDays === "string" && ttlDays ? Number(ttlDays) : undefined,
    };
    const coverValue = formData.get("cover");
    if (coverValue !== null) {
      if (!(coverValue instanceof File)) {
        return NextResponse.json({ error: "Le fichier de couverture est invalide." }, { status: 400 });
      }
      coverFile = coverValue;
    }
  } else {
    payload = await req.json().catch(() => null);
  }

  const parsed = createSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Vérifiez les informations saisies." },
      { status: 400 }
    );
  }

  let coverBuffer: Buffer | null = null;
  if (coverFile) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(coverFile.type)) {
      return NextResponse.json(
        { error: "La couverture doit être une image JPEG, PNG ou WebP." },
        { status: 400 }
      );
    }
    if (coverFile.size === 0 || coverFile.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "La couverture doit peser 10 Mo maximum." },
        { status: 400 }
      );
    }

    try {
      coverBuffer = await generateEventCover(Buffer.from(await coverFile.arrayBuffer()));
    } catch {
      return NextResponse.json(
        { error: "Impossible de lire ou de traiter cette image de couverture." },
        { status: 400 }
      );
    }
  }

  try {
    const createdEvent = await createEvent({
      ...parsed.data,
      rekognitionCollectionId: parsed.data.slug,
    });
    if (!coverBuffer) {
      return NextResponse.json({ event: createdEvent }, { status: 201 });
    }

    try {
      const coverImageUrl = await uploadEventCover(createdEvent.id, coverBuffer);
      const { data: updatedEvent, error: updateError } = await supabaseAdmin
        .from("events")
        .update({ cover_image_url: coverImageUrl })
        .eq("id", createdEvent.id)
        .select("*")
        .single();

      if (updateError || !updatedEvent) {
        throw new Error(updateError?.message ?? "La couverture n'a pas été associée à l'événement.");
      }

      return NextResponse.json({ event: updatedEvent }, { status: 201 });
    } catch (error) {
      const cleanupErrors: string[] = [];
      try {
        await deleteEventCover(createdEvent.id);
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError instanceof Error ? cleanupError.message : "Nettoyage Storage impossible.");
      }
      const { error: deleteError } = await supabaseAdmin
        .from("events")
        .delete()
        .eq("id", createdEvent.id);
      if (deleteError) cleanupErrors.push(`Événement non supprimé : ${deleteError.message}`);
      if (!deleteError && createdEvent.rekognition_collection_id) {
        try {
          await deleteEventCollection(createdEvent.rekognition_collection_id);
        } catch (cleanupError) {
          cleanupErrors.push(
            cleanupError instanceof Error ? cleanupError.message : "Collection Rekognition non supprimée."
          );
        }
      }

      const message = error instanceof Error ? error.message : "Erreur inconnue.";
      return NextResponse.json(
        {
          error: cleanupErrors.length
            ? `${message} Nettoyage incomplet : ${cleanupErrors.join(" ")}`
            : message,
        },
        { status: 500 }
      );
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erreur inconnue.";
    const isDuplicate = message.includes("duplicate key");
    return NextResponse.json(
      { error: isDuplicate ? "Ce slug est déjà utilisé." : message },
      { status: isDuplicate ? 409 : 500 }
    );
  }
}
