"use client";

/**
 * Enregistrement dans la galerie du téléphone, sans application à installer.
 *
 * - Sur Android/desktop, un simple lien de téléchargement suffit.
 * - Sur iPhone, l'API Web Share avec fichiers ouvre le menu de partage, où
 *   l'invité appuie sur "Enregistrer l'image" (Safari ne permet pas un
 *   enregistrement direct sans ce geste).
 */
export async function saveImageToDevice(blob: Blob, filename: string): Promise<void> {
  const file = new File([blob], filename, { type: blob.type || "image/jpeg" });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch {
      // L'invité a annulé le partage, ou le navigateur a refusé : on retombe
      // sur le téléchargement classique plutôt que de bloquer.
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function fetchAndSave(downloadEndpoint: string, filename: string): Promise<void> {
  const res = await fetch(downloadEndpoint);
  if (!res.ok) throw new Error("Échec du téléchargement.");
  const { url } = (await res.json()) as { url: string };
  const imageRes = await fetch(url);
  const blob = await imageRes.blob();
  await saveImageToDevice(blob, filename);
}

/**
 * Enregistre plusieurs photos par petits lots (10 à la fois) pour ne pas
 * bloquer les téléphones modestes sur un très gros import d'un coup.
 */
export async function saveAllToDevice(
  items: { downloadEndpoint: string; filename: string }[],
  onProgress: (done: number, total: number) => void
): Promise<void> {
  const BATCH_SIZE = 10;
  let done = 0;

  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const batch = items.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (item) => {
        try {
          await fetchAndSave(item.downloadEndpoint, item.filename);
        } finally {
          done += 1;
          onProgress(done, items.length);
        }
      })
    );
  }
}
