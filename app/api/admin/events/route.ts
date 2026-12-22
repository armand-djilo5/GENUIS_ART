import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminSession, UnauthorizedError } from "@/lib/auth";
import { createEvent } from "@/lib/events";
import { supabaseAdmin } from "@/lib/supabase-admin";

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

  const { data, error } = await supabaseAdmin
    .from("events")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ events: data });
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

  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Vérifiez les informations saisies." },
      { status: 400 }
    );
  }

  try {
    const event = await createEvent(parsed.data);
    return NextResponse.json({ event }, { status: 201 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erreur inconnue.";
    const isDuplicate = message.includes("duplicate key");
    return NextResponse.json(
      { error: isDuplicate ? "Ce slug est déjà utilisé." : message },
      { status: isDuplicate ? 409 : 500 }
    );
  }
}
