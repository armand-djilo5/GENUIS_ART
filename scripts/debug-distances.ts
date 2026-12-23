import { config } from "dotenv";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { euclideanDistance, getSingleFaceDescriptor } from "../lib/face-recognition";

config({ path: [".env.local", ".env"] });

const PAGE_SIZE = 1000;
const CONTACT_SHEET_LIMIT = 50;

function parseEmbedding(value: unknown): number[] {
  let parsed = value;

  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed) as unknown;
    } catch {
      throw new Error("Une empreinte faciale en base de données est illisible.");
    }
  }

  if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === "number")) {
    throw new Error("Une empreinte faciale en base de données a un format invalide.");
  }

  return parsed;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

async function main() {
  const [, , eventSlug, ...imagePaths] = process.argv;
  if (!eventSlug || imagePaths.length < 2 || imagePaths.length > 3) {
    console.error(
      "Usage : npx tsx scripts/debug-distances.ts <slug_evenement> <selfie1.jpg> <selfie2.jpg> [selfie3.jpg]"
    );
    process.exitCode = 1;
    return;
  }

  const [{ supabaseAdmin }, { getSignedUrl }] = await Promise.all([
    import("../lib/supabase-admin"),
    import("../lib/storage"),
  ]);

  const { data: event, error: eventError } = await supabaseAdmin
    .from("events")
    .select("id")
    .eq("slug", eventSlug)
    .maybeSingle();

  if (eventError) throw new Error(`Échec de la lecture de l'événement : ${eventError.message}`);
  if (!event) throw new Error(`Événement introuvable : ${eventSlug}`);

  const selfieEmbeddings: number[][] = [];
  for (const imagePath of imagePaths) {
    const selfie = await readFile(path.resolve(imagePath));
    const { embedding } = await getSingleFaceDescriptor(selfie);
    selfieEmbeddings.push(embedding);
  }

  const bestDistanceByPhoto = new Map<string, number>();

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data: faces, error } = await supabaseAdmin
      .from("photo_faces")
      .select("photo_id, embedding")
      .eq("event_id", event.id)
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) throw new Error(`Échec de lecture des empreintes : ${error.message}`);

    for (const face of faces ?? []) {
      if (typeof face.photo_id !== "string") {
        throw new Error("Une empreinte faciale ne contient pas d'identifiant de photo valide.");
      }

      const photoEmbedding = parseEmbedding(face.embedding);
      for (const selfieEmbedding of selfieEmbeddings) {
        const distance = euclideanDistance(selfieEmbedding, photoEmbedding);
        const previousDistance = bestDistanceByPhoto.get(face.photo_id);

        if (previousDistance === undefined || distance < previousDistance) {
          bestDistanceByPhoto.set(face.photo_id, distance);
        }
      }
    }

    if (!faces || faces.length < PAGE_SIZE) break;
  }

  const sortedPhotos = [...bestDistanceByPhoto.entries()].sort(
    ([, distanceA], [, distanceB]) => distanceA - distanceB
  );

  console.log(
    `${sortedPhotos.length} photos avec au moins un visage, triées par distance euclidienne :`
  );
  for (const [photoId, distance] of sortedPhotos) {
    console.log(`${distance.toFixed(4)}  ${photoId}`);
  }

  const contactSheetPhotos = sortedPhotos.slice(0, CONTACT_SHEET_LIMIT);
  const { data: photoRows, error: photoError } = await supabaseAdmin
    .from("photos")
    .select("id, thumb_path")
    .in(
      "id",
      contactSheetPhotos.map(([photoId]) => photoId)
    );

  if (photoError) throw new Error(`Échec de lecture des aperçus : ${photoError.message}`);

  const thumbPathByPhotoId = new Map(
    (photoRows ?? []).map((photo) => [photo.id, photo.thumb_path])
  );
  const cards: string[] = [];

  for (const [photoId, distance] of contactSheetPhotos) {
    const thumbPath = thumbPathByPhotoId.get(photoId);
    const thumbUrl = thumbPath ? await getSignedUrl(thumbPath, 3600) : null;
    const image = thumbUrl
      ? `<img src="${escapeHtml(thumbUrl)}" alt="Photo ${escapeHtml(photoId)}">`
      : "<div class=\"missing\">Aperçu indisponible</div>";

    cards.push(
      `<article class="card">${image}<p><strong>${distance.toFixed(4)}</strong><br><code>${escapeHtml(photoId)}</code></p></article>`
    );
  }

  const reportPath = path.join(process.cwd(), ".geniusart-debug-distances.html");
  const html = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Calibration des correspondances — ${escapeHtml(eventSlug)}</title>
  <style>
    body { margin: 24px; color: #1a1a1a; background: #f1f4f8; font: 16px/1.5 sans-serif; }
    h1 { font-size: 24px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; }
    .card { overflow: hidden; border: 1px solid #e2e2e2; border-radius: 8px; background: #fff; }
    .card img, .missing { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; background: #f7f7f7; }
    .missing { display: grid; place-items: center; color: #5c5c5c; }
    .card p { margin: 12px; overflow-wrap: anywhere; }
    code { font-size: 12px; color: #5c5c5c; }
  </style>
</head>
<body>
  <h1>Distances des photos — ${escapeHtml(eventSlug)}</h1>
  <p>Les ${contactSheetPhotos.length} photos les plus proches sont affichées. Les liens d’aperçu expirent dans une heure.</p>
  <main class="grid">${cards.join("\n")}</main>
</body>
</html>`;

  await writeFile(reportPath, html, { encoding: "utf8", mode: 0o600 });
  console.log(`Planche locale des ${contactSheetPhotos.length} photos les plus proches : ${reportPath}`);
}

main().catch((error: unknown) => {
  console.error("Échec de la calibration :", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
