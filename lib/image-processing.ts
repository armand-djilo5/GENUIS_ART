import sharp from "sharp";
import { WATERMARK_LOGO_PNG_BASE64 } from "./watermark-logo";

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
 * Badge filigrane : le vrai logo GeniusArt (pictogramme + mot-dicté, voir
 * lib/watermark-logo.ts) posé sur une pastille blanche semi-transparente,
 * pour rester lisible sur n'importe quelle photo, claire ou sombre. Rendu
 * une seule fois en PNG puis mis en cache en mémoire : le composite final
 * par photo ne fait que le redimensionner et le superposer.
 */
const WATERMARK_BADGE_WIDTH = 760;
const WATERMARK_PADDING_RATIO = 0.09;

let watermarkBadgePngPromise: Promise<Buffer> | null = null;

async function buildWatermarkBadgePng(): Promise<Buffer> {
  const logoBuffer = Buffer.from(WATERMARK_LOGO_PNG_BASE64, "base64");
  const logoMeta = await sharp(logoBuffer).metadata();
  const logoAspect = (logoMeta.width ?? 900) / (logoMeta.height ?? 372);

  const padding = Math.round(WATERMARK_BADGE_WIDTH * WATERMARK_PADDING_RATIO);
  const logoWidth = WATERMARK_BADGE_WIDTH - padding * 2;
  const logoHeight = Math.round(logoWidth / logoAspect);
  const badgeHeight = logoHeight + padding * 2;

  const resizedLogo = await sharp(logoBuffer).resize({ width: logoWidth }).toBuffer();

  const pill = Buffer.from(
    `<svg width="${WATERMARK_BADGE_WIDTH}" height="${badgeHeight}" viewBox="0 0 ${WATERMARK_BADGE_WIDTH} ${badgeHeight}" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="${WATERMARK_BADGE_WIDTH}" height="${badgeHeight}" rx="${Math.round(
        badgeHeight * 0.16
      )}" fill="#ffffff" fill-opacity="0.88" />
    </svg>`
  );

  return sharp(pill)
    .composite([{ input: resizedLogo, left: padding, top: padding }])
    .png()
    .toBuffer();
}

function getWatermarkBadgePng(): Promise<Buffer> {
  if (!watermarkBadgePngPromise) {
    watermarkBadgePngPromise = buildWatermarkBadgePng();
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
