/**
 * Copie les photos déjà stockées sur Supabase vers Cloudflare R2. Ne supprime
 * rien sur Supabase. Peut être relancé : les fichiers déjà copiés sont ignorés.
 *
 * Usage : npm run migrate-to-r2
 */
import { config } from "dotenv";
import { supabaseAdmin } from "../lib/supabase-admin";
import { isR2Enabled, r2Exists, r2Upload } from "../lib/r2";

config({ path: [".env.local", ".env"] });

const PAGE = 100;

async function listAll(bucket: string, folder: string) {
  const entries: { name: string; id: string | null }[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await supabaseAdmin.storage
      .from(bucket)
      .list(folder, { limit: PAGE, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`Lecture de ${folder} impossible : ${error.message}`);
    entries.push(...(data ?? []));
    if (!data || data.length < PAGE) return entries;
  }
}

async function main() {
  if (!isR2Enabled()) throw new Error("Renseignez d'abord les variables R2_* dans .env.local.");
  const bucket = process.env.SUPABASE_STORAGE_BUCKET ?? "event-photos";
  let copied = 0;
  let skipped = 0;
  let failed = 0;

  for (const prefix of ["original", "preview", "thumb", "download"]) {
    for (const eventFolder of await listAll(bucket, prefix)) {
      const folder = `${prefix}/${eventFolder.name}`;
      for (const file of await listAll(bucket, folder)) {
        const path = `${folder}/${file.name}`;
        try {
          if (await r2Exists(path)) {
            skipped += 1;
            continue;
          }
          const { data, error } = await supabaseAdmin.storage.from(bucket).download(path);
          if (error || !data) throw new Error(error?.message ?? "fichier vide");
          const contentType = path.endsWith(".webp") ? "image/webp" : "image/jpeg";
          await r2Upload(path, Buffer.from(await data.arrayBuffer()), contentType);
          copied += 1;
        } catch (error) {
          failed += 1;
          console.error(`${path} : ${error instanceof Error ? error.message : "erreur inconnue"}`);
        }
      }
    }
  }

  console.log(`${copied} copié(s), ${skipped} déjà présent(s), ${failed} en échec.`);
  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
