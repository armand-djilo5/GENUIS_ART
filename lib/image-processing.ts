import sharp from "sharp";

/**
 * Génère les trois tailles servies au navigateur, en WebP, pour limiter la
 * bande passante : c'est l'aperçu (preview) et la vignette (thumb) que les
 * invités chargent en parcourant leurs résultats ; l'original n'est renvoyé
 * qu'au moment du téléchargement explicite.
 */
export async function generateImageVariants(original: Buffer) {
  const metadata = await sharp(original).metadata();

  const [preview, thumb] = await Promise.all([
    sharp(original)
      .rotate() // applique l'orientation EXIF puis la retire
      .resize({ width: 1200, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer(),
    sharp(original)
      .rotate()
      .resize({ width: 360, withoutEnlargement: true })
      .webp({ quality: 70 })
      .toBuffer(),
  ]);

  return {
    preview,
    thumb,
    width: metadata.width ?? null,
    height: metadata.height ?? null,
  };
}

export async function generateEventCover(original: Buffer): Promise<Buffer> {
  return sharp(original, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize({
      width: 1600,
      height: 900,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 82 })
    .toBuffer();
}

/**
 * Badge "GeniusArt" (reprend le pictogramme de components/BrandLogo.tsx) sur
 * un fond sombre semi-transparent, pour rester lisible sur n'importe quelle
 * photo. Rendu une seule fois en PNG puis mis en cache en mémoire : le
 * composite final ne fait que le redimensionner et le superposer.
 */
const WATERMARK_BADGE_WIDTH = 760;
const WATERMARK_BADGE_HEIGHT = 190;

const WATERMARK_SVG = `<svg width="${WATERMARK_BADGE_WIDTH}" height="${WATERMARK_BADGE_HEIGHT}" viewBox="0 0 ${WATERMARK_BADGE_WIDTH} ${WATERMARK_BADGE_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="0" width="${WATERMARK_BADGE_WIDTH}" height="${WATERMARK_BADGE_HEIGHT}" rx="32" fill="#000000" fill-opacity="0.42" />
  <g transform="translate(36,29) scale(3.3)" fill="none" stroke="#ffffff" stroke-width="2.4">
    <circle cx="20" cy="20" r="17" />
    <circle cx="17" cy="14" r="4" fill="#ffffff" stroke="none" />
    <path d="M9.5 29c1-5 3.8-7.5 7.5-7.5 2.2 0 4 1 5.3 2.8M20 24.5l4.8 4.8 8-8" stroke-linecap="round" stroke-linejoin="round" />
  </g>
  <text x="200" y="112" font-family="Arial, Helvetica, sans-serif" font-size="56" font-weight="700" fill="#ffffff">GeniusArt</text>
</svg>`;

let watermarkBadgePngPromise: Promise<Buffer> | null = null;

function getWatermarkBadgePng(): Promise<Buffer> {
  if (!watermarkBadgePngPromise) {
    watermarkBadgePngPromise = sharp(Buffer.from(WATERMARK_SVG)).png().toBuffer();
  }
  return watermarkBadgePngPromise;
}

/**
 * Applique le filigrane GeniusArt en bas à droite, taille proportionnelle à
 * l'image (30% de la largeur, borné entre 220 et 760px). Utilisé uniquement
 * sur la variante téléchargée (voir lib/storage.ts : storagePaths().download),
 * jamais sur l'aperçu/la vignette affichés dans l'app.
 */
export async function applyWatermark(original: Buffer): Promise<Buffer> {
  const metadata = await sharp(original).rotate().metadata();
  const imageWidth = metadata.width ?? 1600;
  const imageHeight = metadata.height ?? 1200;

  const badgeTargetWidth = Math.round(Math.min(Math.max(imageWidth * 0.3, 220), 760));
  const basePng = await getWatermarkBadgePng();
  const badgeBuffer = await sharp(basePng).resize({ width: badgeTargetWidth }).toBuffer();
  const badgeMeta = await sharp(badgeBuffer).metadata();

  const margin = Math.round(imageWidth * 0.02);
  const left = Math.max(0, imageWidth - (badgeMeta.width ?? badgeTargetWidth) - margin);
  const top = Math.max(0, imageHeight - (badgeMeta.height ?? 0) - margin);

  return sharp(original)
    .rotate()
    .composite([{ input: badgeBuffer, left, top }])
    .jpeg({ quality: 92 })
    .toBuffer();
}
