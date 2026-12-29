/**
 * Calibre REKOGNITION_MATCH_THRESHOLD : cherche TOUTES les correspondances
 * pour un selfie donné dans la collection Rekognition d'un événement (seuil
 * forcé à 0, donc aucun filtrage), les classe par similarité décroissante, et
 * génère une planche de contact HTML pour validation visuelle — remplace
 * l'ancien scripts/debug-distances.ts (métrique Euclidienne, obsolète depuis
 * la migration vers Amazon Rekognition).
 *
 * Usage :
 *   npx tsx scripts/debug-rekognition-matches.ts <slug-evenement> <chemin/vers/selfie.jpg>
 *
 * Repère ensuite la coupure nette entre "c'est bien cette personne" et "ce
 * n'est pas elle" dans la planche de contact générée, puis règle
 * REKOGNITION_MATCH_THRESHOLD (variable d'environnement, 0-100, défaut 90
 * dans lib/recognition-config.ts) juste en dessous du premier faux positif.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "dotenv";
import { supabaseAdmin } from "../lib/supabase-admin";
import { searchByImage } from "../lib/rekognition";
import { getPhotoMatches } from "../lib/rekognition-matching";
import { downloadFromStorage } from "../lib/storage";
import { getRekognitionThreshold } from "../lib/recognition-config";

config({ path: [".env.local", ".env"] });

async function main() {
  const [slug, selfiePath] = process.argv.slice(2);
  if (!slug || !selfiePath) {
    console.error(
      "Usage : npx tsx scripts/debug-rekognition-matches.ts <slug-evenement> <chemin/vers/selfie.jpg>"
    );
    process.exit(1);
  }

  const { data: event, error: eventError } = await supabaseAdmin
    .from("events")
    .select("id, slug, rekognition_collection_id")
    .eq("slug", slug)
    .maybeSingle();

  if (eventError || !event) {
    console.error(`Événement "${slug}" introuvable :`, eventError?.message ?? "");
    process.exit(1);
  }
  if (!event.rekognition_collection_id) {
    console.error(`L'événement "${slug}" n'a pas (ou plus) de collection Amazon Rekognition.`);
    process.exit(1);
  }

  const selfieBuffer = readFileSync(resolve(selfiePath));

  console.log(
    `Seuil actuellement configuré (REKOGNITION_MATCH_THRESHOLD) : ${getRekognitionThreshold()}`
  );
  console.log("Recherche de TOUTES les correspondances (seuil forcé à 0)…\n");

  const matches = await searchByImage(event.rekognition_collection_id, selfieBuffer, 0);
  const photoMatches = getPhotoMatches(matches);

  if (photoMatches.length === 0) {
    console.log(
      "Aucun visage indexé ne correspond à ce selfie (aucune photo importée pour cet événement ?)."
    );
    return;
  }

  console.log(`${photoMatches.length} photo(s) avec un visage détecté, triées par similarité :\n`);
  for (const match of photoMatches) {
    console.log(`  ${match.similarity.toFixed(2).padStart(6)}  ${match.photoId}`);
  }

  const { data: photos, error: photosError } = await supabaseAdmin
    .from("photos")
    .select("id, preview_path")
    .in(
      "id",
      photoMatches.map((m) => m.photoId)
    );

  if (photosError) {
    console.error("\nÉchec de la lecture des photos (planche de contact ignorée) :", photosError.message);
    return;
  }

  const previewPathById = new Map(
    (photos ?? []).map((p) => [p.id as string, p.preview_path as string | null])
  );

  const cards = await Promise.all(
    photoMatches.map(async (match) => {
      const previewPath = previewPathById.get(match.photoId);
      let dataUrl = "";
      if (previewPath) {
        try {
          const buffer = await downloadFromStorage(previewPath);
          dataUrl = `data:image/webp;base64,${buffer.toString("base64")}`;
        } catch {
          // Vignette manquante ou illisible : la carte s'affichera sans image.
        }
      }
      return { ...match, dataUrl };
    })
  );

  const escapedSlug = slug.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] ?? c));

  const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<title>Planche de contact — ${escapedSlug}</title>
<style>
  body { font-family: system-ui, sans-serif; background: #111; color: #eee; margin: 0; padding: 24px; }
  h1 { font-size: 18px; margin: 0 0 16px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 16px; }
  .card { background: #1c1c1c; border-radius: 10px; overflow: hidden; }
  .card img { width: 100%; aspect-ratio: 1; object-fit: cover; display: block; background: #000; }
  .card .sim { padding: 8px 10px; font-size: 14px; font-weight: 600; }
  .card .id { padding: 0 10px 8px; font-size: 11px; color: #999; word-break: break-all; }
</style>
</head>
<body>
<h1>Planche de contact — ${escapedSlug} (triée par similarité décroissante)</h1>
<div class="grid">
${cards
  .map(
    (c) => `  <div class="card">
    <img src="${c.dataUrl}" alt="" />
    <div class="sim">${c.similarity.toFixed(2)}</div>
    <div class="id">${c.photoId}</div>
  </div>`
  )
  .join("\n")}
</div>
</body>
</html>
`;

  const outputPath = resolve(`contact-sheet-${slug}.html`);
  writeFileSync(outputPath, html, "utf8");
  console.log(`\nPlanche de contact générée : ${outputPath}`);
  console.log(
    "Ouvre ce fichier dans un navigateur : repère la coupure nette entre vraies et fausses " +
      "correspondances, puis règle REKOGNITION_MATCH_THRESHOLD juste en dessous du premier faux positif."
  );
}

main();
