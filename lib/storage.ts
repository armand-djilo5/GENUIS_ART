import { supabaseAdmin, STORAGE_BUCKET } from "./supabase-admin";
import { isR2Enabled, r2Download, r2List, r2Remove, r2SignedUrl, r2Upload } from "./r2";

const EVENT_COVERS_BUCKET = "event-covers";

/**
 * Chemins de stockage, regroupés par événement pour que la suppression
 * d'un événement (fermeture à J+30) puisse vider tout son dossier d'un coup.
 */
export function storagePaths(eventId: string, photoId: string) {
  return {
    original: `original/${eventId}/${photoId}.jpg`,
    preview: `preview/${eventId}/${photoId}.webp`,
    thumb: `thumb/${eventId}/${photoId}.webp`,
    // Variante filigranée, générée paresseusement au premier téléchargement
    // (voir app/api/events/[slug]/photos/[photoId]/download) puis réutilisée.
    // "-v3" : à changer quand le filigrane change, pour ne pas resservir
    // les anciennes versions en cache.
    download: `download/${eventId}/${photoId}-v3.jpg`,
  };
}

function eventCoverPath(eventId: string): string {
  return `cover/${eventId}.webp`;
}

export async function uploadEventCover(eventId: string, buffer: Buffer): Promise<string> {
  const path = eventCoverPath(eventId);
  const { error } = await supabaseAdmin.storage
    .from(EVENT_COVERS_BUCKET)
    .upload(path, buffer, { contentType: "image/webp", upsert: true });

  if (error) {
    throw new Error(`Échec de l'upload de la couverture : ${error.message}`);
  }

  return supabaseAdmin.storage.from(EVENT_COVERS_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function deleteEventCover(eventId: string): Promise<void> {
  const { error } = await supabaseAdmin.storage
    .from(EVENT_COVERS_BUCKET)
    .remove([eventCoverPath(eventId)]);

  if (error) {
    throw new Error(`Échec de la suppression de la couverture : ${error.message}`);
  }
}

export async function uploadToStorage(path: string, buffer: Buffer, contentType: string) {
  if (isR2Enabled()) return r2Upload(path, buffer, contentType);

  const { error } = await supabaseAdmin.storage
    .from(STORAGE_BUCKET)
    .upload(path, buffer, { contentType, upsert: true });

  if (error) {
    throw new Error(`Échec de l'upload Storage (${path}) : ${error.message}`);
  }
}

export async function downloadFromStorage(path: string): Promise<Buffer> {
  if (isR2Enabled()) return r2Download(path);

  const { data, error } = await supabaseAdmin.storage
    .from(STORAGE_BUCKET)
    .download(path);

  if (error || !data) {
    throw new Error(`Échec du téléchargement Storage (${path}) : ${error?.message}`);
  }

  return Buffer.from(await data.arrayBuffer());
}

export function getPublicUrl(path: string): string {
  const { data } = supabaseAdmin.storage.from(STORAGE_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

/**
 * URL signée temporaire pour le téléchargement de l'original (pas d'accès
 * public permanent aux originaux haute définition).
 */
export async function getSignedUrl(path: string, expiresInSeconds = 300): Promise<string> {
  if (isR2Enabled()) return r2SignedUrl(path, expiresInSeconds);

  const { data, error } = await supabaseAdmin.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(path, expiresInSeconds);

  if (error || !data) {
    throw new Error(`Échec de la signature d'URL (${path}) : ${error?.message}`);
  }

  return data.signedUrl;
}

/** Supprime tous les fichiers d'un événement (appelé avant la suppression SQL à J+30). */
export async function deleteEventFolder(eventId: string) {
  for (const prefix of ["original", "preview", "thumb", "download"]) {
    const folder = `${prefix}/${eventId}`;
    if (isR2Enabled()) {
      await r2Remove(await r2List(`${folder}/`));
      continue;
    }
    const { data: files } = await supabaseAdmin.storage.from(STORAGE_BUCKET).list(folder);
    if (files && files.length > 0) {
      const paths = files.map((f) => `${folder}/${f.name}`);
      await supabaseAdmin.storage.from(STORAGE_BUCKET).remove(paths);
    }
  }
  await deleteEventCover(eventId);
}

export async function deletePhotoFiles(eventId: string, photoId: string) {
  const paths = storagePaths(eventId, photoId);
  const files = [
    paths.original,
    paths.preview,
    paths.thumb,
    paths.download,
    `download/${eventId}/${photoId}.jpg`,
    `download/${eventId}/${photoId}-v2.jpg`,
  ];
  if (isR2Enabled()) return r2Remove(files);

  await supabaseAdmin.storage.from(STORAGE_BUCKET).remove(files);
}
