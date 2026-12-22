"use client";

import { useState } from "react";
import Image from "next/image";
import { saveAllToDevice, fetchAndSave } from "@/lib/save-to-device";
import type { GuestPhotoResult } from "@/lib/guests";

interface PhotoResultsProps {
  eventSlug: string;
  photos: GuestPhotoResult[];
  onRetry: () => void;
}

export function PhotoResults({ eventSlug, photos, onRetry }: PhotoResultsProps) {
  const [savingAll, setSavingAll] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [savingOne, setSavingOne] = useState<string | null>(null);

  async function handleSaveAll() {
    setSavingAll(true);
    setProgress({ done: 0, total: photos.length });
    try {
      await saveAllToDevice(
        photos.map((p) => ({
          downloadEndpoint: `/api/events/${eventSlug}/photos/${p.photoId}/download`,
          filename: `photo-${p.photoId.slice(0, 8)}.jpg`,
        })),
        (done, total) => setProgress({ done, total })
      );
    } finally {
      setSavingAll(false);
      setProgress(null);
    }
  }

  async function handleSaveOne(photoId: string) {
    setSavingOne(photoId);
    try {
      await fetchAndSave(
        `/api/events/${eventSlug}/photos/${photoId}/download`,
        `photo-${photoId.slice(0, 8)}.jpg`
      );
    } finally {
      setSavingOne(null);
    }
  }

  if (photos.length === 0) {
    return (
      <section className="surface-card w-full max-w-xl p-4 sm:p-8">
        <p className="font-sans text-[20px] font-semibold leading-7">
          Aucune photo trouvée pour l&apos;instant.
        </p>
        <p className="mt-4 max-w-lg text-[16px] leading-6 text-muted">
          Ne vous inquiétez pas : de nouvelles photos sont ajoutées régulièrement. Vous pouvez
          réessayer, ou consulter la galerie complète en attendant.
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="button-primary button-primary-guest mt-6"
        >
          Réessayer le selfie
        </button>
        <a href={`/e/${eventSlug}/gallery`} className="ml-4 text-[14px] leading-5 text-accent underline underline-offset-4 hover:text-accent-dark">
          Voir la galerie complète
        </a>
      </section>
    );
  }

  return (
    <div className="w-full pb-28">
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 className="font-sans text-[20px] font-semibold leading-7">
          {photos.length === 1 ? "Votre photo" : `Vos ${photos.length} photos`}
        </h2>
        <p className="text-[14px] leading-5 text-muted">
          {photos.length === 1 ? "1 photo au total" : `${photos.length} photos au total`}
        </p>
      </div>

      <button
        type="button"
        onClick={onRetry}
        className="button-secondary mb-4"
      >
        Refaire mon selfie
      </button>

      <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-3">
        {photos.map((photo) => (
          <div key={photo.photoId} className="group relative aspect-square overflow-hidden rounded-card border border-border bg-surface transition-shadow hover:shadow-quiet">
            <Image
              src={photo.previewUrl}
              alt=""
              fill
              sizes="(max-width: 640px) 50vw, 33vw"
              className="object-cover"
              unoptimized
            />
            {photo.isNew && (
              <span className="absolute left-2 top-2 rounded-md bg-accent-light px-2 py-1 text-[14px] leading-5 text-accent">
                Nouveau
              </span>
            )}
            <button
              type="button"
              onClick={() => handleSaveOne(photo.photoId)}
              disabled={savingOne === photo.photoId}
              className="button-secondary absolute bottom-2 right-2 min-h-12 px-4 text-[14px] disabled:opacity-60"
            >
              {savingOne === photo.photoId ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        ))}
      </div>

      <div className="fixed inset-x-0 bottom-0 flex justify-center border-t border-border bg-white px-4 py-4">
        <button
          type="button"
          onClick={handleSaveAll}
          disabled={savingAll}
          className="button-primary button-primary-guest w-full max-w-sm"
          aria-live="polite"
        >
          {savingAll && progress
            ? `Enregistrement… ${progress.done}/${progress.total}`
            : "Tout enregistrer"}
        </button>
      </div>
    </div>
  );
}
