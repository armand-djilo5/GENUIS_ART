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
