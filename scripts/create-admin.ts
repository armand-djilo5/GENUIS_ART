/**
 * Crée (ou met à jour) l'unique compte admin.
 * Usage : npx tsx scripts/create-admin.ts <email> <mot-de-passe>
 */
import { config } from "dotenv";
import bcrypt from "bcryptjs";
import { supabaseAdmin } from "../lib/supabase-admin";

config({ path: [".env.local", ".env"] });

async function main() {
  const [, , email, password] = process.argv;

  if (!email || !password) {
    console.error("Usage : npx tsx scripts/create-admin.ts <email> <mot-de-passe>");
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const { error } = await supabaseAdmin
    .from("admin_users")
    .upsert({ email, password_hash: passwordHash }, { onConflict: "email" });

  if (error) {
    console.error("Échec :", error.message);
    process.exit(1);
  }

  console.log(`Compte admin prêt : ${email}`);
}

main();
