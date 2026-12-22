import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { setSessionCookie } from "@/lib/auth";

const bodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Identifiants invalides." }, { status: 400 });
  }

  const { email, password } = parsed.data;

  const { data: admin, error } = await supabaseAdmin
    .from("admin_users")
    .select("id, email, password_hash")
    .eq("email", email)
    .maybeSingle();

  if (error || !admin) {
    // Réponse volontairement identique à un mauvais mot de passe :
    // ne pas révéler si l'email existe.
    return NextResponse.json({ error: "Email ou mot de passe incorrect." }, { status: 401 });
  }

  const valid = await bcrypt.compare(password, admin.password_hash);
  if (!valid) {
    return NextResponse.json({ error: "Email ou mot de passe incorrect." }, { status: 401 });
  }

  await setSessionCookie({ adminId: admin.id, email: admin.email });

  return NextResponse.json({ ok: true });
}
