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
 * Logo filigrane : le vrai logo GeniusArt (fond transparent, voir
 * lib/watermark-logo.ts), posé nu sur la photo — sans pastille derrière —
 * avec une ombre portée douce pour rester lisible sur n'importe quel fond,
 * clair ou sombre. Rendu une seule fois en PNG (logo + ombre déjà fusionnés,
 * à une largeur de référence confortable) puis mis en cache en mémoire : le
 * composite final par photo ne fait que le redimensionner et le superposer.
 */
const WATERMARK_LOGO_REFERENCE_WIDTH = 900;
const WATERMARK_SHADOW_BLUR = 10;
const WATERMARK_SHADOW_OFFSET = 4;
const WATERMARK_SHADOW_OPACITY = 0.45;

// Luminosité moyenne (0-255) sous le logo en dessous de laquelle les couleurs
// se lisent mal : on passe alors à la version blanche.
const WATERMARK_LIGHT_BACKGROUND_MIN = 170;

type WatermarkVariant = "color" | "white";

const watermarkLogoPngPromises: Partial<Record<WatermarkVariant, Promise<Buffer>>> = {};

async function buildWatermarkLogoPng(variant: WatermarkVariant): Promise<Buffer> {
  const logoBuffer = Buffer.from(WATERMARK_LOGO_PNG_BASE64, "base64");
  let resizedLogo = await sharp(logoBuffer)
    .resize({ width: WATERMARK_LOGO_REFERENCE_WIDTH })
    .ensureAlpha()
    .png()
    .toBuffer();
  if (variant === "white") {
    // Même forme (canal alpha conservé), toutes les couleurs passées en blanc.
    resizedLogo = await sharp(resizedLogo)
      .linear([0, 0, 0, 1], [255, 255, 255, 0])
      .png()
      .toBuffer();
  }
  const logoMeta = await sharp(resizedLogo).metadata();
  const logoWidth = logoMeta.width ?? WATERMARK_LOGO_REFERENCE_WIDTH;
  const logoHeight = logoMeta.height ?? Math.round(WATERMARK_LOGO_REFERENCE_WIDTH * 0.41);

  // Silhouette noire opaque ayant exactement la forme du logo (son canal
  // alpha réutilisé comme masque), floutée puis assombrie à ~45% : une ombre
  // portée légère, sans jamais ajouter de fond/pastille visible.
  const logoAlpha = await sharp(resizedLogo).ensureAlpha().extractChannel("alpha").raw().toBuffer();
  const blackSilhouette = await sharp({
    create: { width: logoWidth, height: logoHeight, channels: 3, background: { r: 0, g: 0, b: 0 } },
  })
    .joinChannel(logoAlpha, { raw: { width: logoWidth, height: logoHeight, channels: 1 } })
    .png()
    .toBuffer();

  const blurredShadow = await sharp(blackSilhouette)
    .blur(WATERMARK_SHADOW_BLUR)
    .composite([
      {
        input: Buffer.from(
          `<svg width="${logoWidth}" height="${logoHeight}"><rect width="100%" height="100%" fill="black" fill-opacity="${WATERMARK_SHADOW_OPACITY}"/></svg>`
        ),
        blend: "dest-in",
      },
    ])
    .png()
    .toBuffer();

  const pad = WATERMARK_SHADOW_BLUR;
  const canvasWidth = logoWidth + WATERMARK_SHADOW_OFFSET + pad * 2;
  const canvasHeight = logoHeight + WATERMARK_SHADOW_OFFSET + pad * 2;

  return sharp({
    create: {
      width: canvasWidth,
      height: canvasHeight,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: blurredShadow, left: pad + WATERMARK_SHADOW_OFFSET, top: pad + WATERMARK_SHADOW_OFFSET },
      { input: resizedLogo, left: pad, top: pad },
    ])
    .png()
    .toBuffer();
}

function getWatermarkLogoPng(variant: WatermarkVariant): Promise<Buffer> {
  return (watermarkLogoPngPromises[variant] ??= buildWatermarkLogoPng(variant).catch(async (err) => {
    // Si le rendu de l'ombre échoue pour une raison quelconque, on retombe
    // sur le logo nu sans ombre plutôt que de casser le téléchargement.
    console.error("watermark shadow render failed, falling back to flat logo", err);
    return sharp(Buffer.from(WATERMARK_LOGO_PNG_BASE64, "base64"))
      .resize({ width: WATERMARK_LOGO_REFERENCE_WIDTH })
      .png()
      .toBuffer();
  }));
}

/**
 * Applique le filigrane GeniusArt en bas à droite : le logo nu (fond
 * transparent), sans pastille, à une taille discrète proportionnelle à
 * l'image (18% de la largeur). Utilisé
 * uniquement sur la variante téléchargée (voir lib/storage.ts :
 * storagePaths().download), jamais sur l'aperçu/la vignette affichés dans
 * l'app.
 */
export async function applyWatermark(original: Buffer): Promise<Buffer> {
  const metadata = await sharp(original).rotate().metadata();
  // metadata() décrit le fichier avant rotation : les orientations EXIF 5 à 8
  // (photo prise en portrait) inversent largeur et hauteur.
  const swapped = (metadata.orientation ?? 1) >= 5;
  const imageWidth = (swapped ? metadata.height : metadata.width) ?? 1600;
  const imageHeight = (swapped ? metadata.width : metadata.height) ?? 1200;

  const basePng = await getWatermarkLogoPng("color");
  // Le logo lui-même doit faire 18 % de la largeur : on compense la marge
  // transparente ajoutée autour de lui pour l'ombre.
  const canvasWidth = (await sharp(basePng).metadata()).width ?? WATERMARK_LOGO_REFERENCE_WIDTH;
  const logoTargetWidth = Math.round(
    (imageWidth * 0.18 * canvasWidth) / WATERMARK_LOGO_REFERENCE_WIDTH
  );
  const logoBuffer = await sharp(basePng).resize({ width: logoTargetWidth }).toBuffer();
  const logoMeta = await sharp(logoBuffer).metadata();

  const margin = Math.round(imageWidth * 0.025);
  const left = Math.max(0, imageWidth - (logoMeta.width ?? logoTargetWidth) - margin);
  const top = Math.max(0, imageHeight - (logoMeta.height ?? 0) - margin);

  // Luminosité de la zone de la photo que le logo va recouvrir.
  const upright = await sharp(original).rotate().toBuffer();
  const region = await sharp(upright)
    .extract({
      left,
      top,
      width: Math.min(logoMeta.width ?? logoTargetWidth, imageWidth - left),
      height: Math.min(logoMeta.height ?? 1, imageHeight - top),
    })
    .greyscale()
    .toBuffer();
  const brightness = (await sharp(region).stats()).channels[0].mean;
  const finalLogo =
    brightness >= WATERMARK_LIGHT_BACKGROUND_MIN
      ? logoBuffer
      : await sharp(await getWatermarkLogoPng("white"))
          .resize({ width: logoTargetWidth })
          .toBuffer();

  return sharp(original)
    .rotate()
    .composite([{ input: finalLogo, left, top }])
    .jpeg({ quality: 92 })
    .toBuffer();
}
