"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Download, Share2 } from "lucide-react";
import { saveAllToDevice, fetchAndSave, fetchAndShare } from "@/lib/save-to-device";
import type { GuestPhotoResult } from "@/lib/guests";
import { FeedbackPrompt } from "./FeedbackPrompt";
import { ContactCard } from "./ContactCard";

interface PhotoResultsProps {
  eventSlug: string;
  photos: GuestPhotoResult[];
  pendingPhotoCount?: number;
  onRetry: () => void;
}

export function PhotoResults({
  eventSlug,
  photos,
  pendingPhotoCount = 0,
  onRetry,
}: PhotoResultsProps) {
  const [savingAll, setSavingAll] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [savingOne, setSavingOne] = useState<string | null>(null);
  const [sharingOne, setSharingOne] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  async function handleSaveAll() {
    setSavingAll(true);
    setActionMessage(null);
    setProgress({ done: 0, total: photos.length });
    try {
      const failures = await saveAllToDevice(
        photos.map((p) => ({
          downloadEndpoint: `/api/events/${eventSlug}/photos/${p.photoId}/download`,
          filename: `photo-${p.photoId.slice(0, 8)}.jpg`,
        })),
        (done, total) => setProgress({ done, total })
      );
      if (failures.length > 0) {
        const firstFailure = failures[0];
        setActionMessage(
          `${failures.length} photo${failures.length > 1 ? "s" : ""} n'ont pas pu être enregistrée${failures.length > 1 ? "s" : ""}. ${firstFailure.filename} : ${firstFailure.message}`
        );
      } else {
        setActionMessage("Toutes les photos ont été envoyées à votre appareil.");
      }
    } catch (error) {
      setActionMessage(error instanceof Error ? error.message : "Échec de l'enregistrement.");
    } finally {
      setSavingAll(false);
    }
  }

  async function handleSaveOne(photoId: string) {
    setActionMessage(null);
    setSavingOne(photoId);
    try {
      await fetchAndSave(
        `/api/events/${eventSlug}/photos/${photoId}/download`,
        `photo-${photoId.slice(0, 8)}.jpg`
      );
    } catch (error) {
      setActionMessage(error instanceof Error ? error.message : "Échec de l'enregistrement.");
    } finally {
      setSavingOne(null);
    }
  }

  async function handleShare(photoId: string) {
    setActionMessage(null);
    setSharingOne(photoId);
    try {
      await fetchAndShare(
        `/api/events/${eventSlug}/photos/${photoId}/download`,
        `photo-${photoId.slice(0, 8)}.jpg`
      );
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) {
        setActionMessage(error instanceof Error ? error.message : "Échec du partage.");
      }
    } finally {
      setSharingOne(null);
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
        {pendingPhotoCount > 0 && (
          <p className="mt-4 text-[14px] leading-5 text-muted" role="status">
            {pendingPhotoCount} photo{pendingPhotoCount === 1 ? "" : "s"} de l&apos;événement
            {pendingPhotoCount === 1 ? " est" : " sont"} encore en cours d&apos;analyse.
          </p>
        )}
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

      <div className="mb-4 flex flex-wrap gap-3">
        <button type="button" onClick={onRetry} className="button-secondary">
          Refaire mon selfie
        </button>
        <Link href={`/e/${eventSlug}/gallery`} className="button-secondary">
          Parcourir toutes les photos
        </Link>
      </div>

      {actionMessage && (
        <p
          role="status"
          className="mb-4 rounded-card border border-border bg-white px-4 py-3 text-[14px] leading-5 text-muted"
        >
          {actionMessage}
        </p>
      )}

      <FeedbackPrompt eventSlug={eventSlug} />
      <ContactCard />

      {pendingPhotoCount > 0 && (
        <p
          className="mb-4 rounded-card border border-border bg-white px-4 py-3 text-[14px] leading-5 text-muted"
          role="status"
        >
          {pendingPhotoCount} photo{pendingPhotoCount === 1 ? "" : "s"} de l&apos;événement
          {pendingPhotoCount === 1 ? " est" : " sont"} encore en cours d&apos;analyse. Revenez
          plus tard pour voir les nouvelles correspondances.
        </p>
      )}

      <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-3">
        {photos.map((photo) => (
          <div key={photo.photoId} className="photo-card group relative aspect-square overflow-hidden rounded-card border border-border bg-surface transition-shadow hover:shadow-quiet">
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
            <div className="photo-card__actions">
              <button
                type="button"
                onClick={() => handleShare(photo.photoId)}
                disabled={sharingOne === photo.photoId}
                className="photo-card__action disabled:opacity-60"
                aria-label={
                  sharingOne === photo.photoId ? "Préparation du partage…" : "Partager cette photo"
                }
                title="Partager"
              >
                <Share2 className="photo-card__action-icon" size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleSaveOne(photo.photoId)}
                disabled={savingOne === photo.photoId}
                className="photo-card__action disabled:opacity-60"
                aria-label={
                  savingOne === photo.photoId ? "Enregistrement en cours…" : "Enregistrer cette photo"
                }
                title="Enregistrer"
              >
                <Download className="photo-card__action-icon" size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="fixed inset-x-0 bottom-0 flex justify-center border-t border-border bg-white px-4 py-4">
        <div className="w-full max-w-sm">
          {savingAll && progress && (
            <div className="mb-3" role="status" aria-live="polite">
              <p className="mb-2 text-center text-[14px] leading-5 text-muted">
                Enregistrement des photos : {progress.done}/{progress.total}
              </p>
              <div
                className="h-1 w-full overflow-hidden rounded-sm bg-page-alt"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={progress.total}
                aria-valuenow={progress.done}
              >
                <div
                  className="h-full bg-accent transition-all"
                  style={{ width: `${(progress.done / progress.total) * 100}%` }}
                />
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={savingAll}
            className="button-primary button-primary-guest w-full"
          >
            {savingAll && progress
              ? `Enregistrement… ${progress.done}/${progress.total}`
              : "Tout enregistrer"}
          </button>
        </div>
      </div>
    </div>
  );
}
