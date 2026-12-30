"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Images, RefreshCw } from "lucide-react";
import { saveAllToDevice, fetchAndSave, fetchAndShare } from "@/lib/save-to-device";
import type { GuestPhotoResult } from "@/lib/guests";
import { FeedbackPrompt } from "./FeedbackPrompt";
import { ContactCard } from "./ContactCard";
import { PhotoMosaic } from "@/components/ui/PhotoMosaic";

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
    <div className="appear w-full pb-28 pt-4">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <h2 className="display text-[30px] leading-tight sm:text-[40px]">
          {photos.length === 1 ? "Votre photo" : `Vos ${photos.length} photos`}
        </h2>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={onRetry} className="button-secondary">
            <RefreshCw size={16} aria-hidden="true" />
            Refaire mon selfie
          </button>
          <Link href={`/e/${eventSlug}/gallery`} className="button-secondary">
            <Images size={16} aria-hidden="true" />
            Parcourir toutes les photos
          </Link>
        </div>
      </div>

      {actionMessage && (
        <p role="status" className="surface-card mb-4 px-4 py-3 text-[14px] leading-5 text-muted">
          {actionMessage}
        </p>
      )}

      {pendingPhotoCount > 0 && (
        <p className="surface-card mb-4 px-4 py-3 text-[14px] leading-5 text-muted" role="status">
          {pendingPhotoCount} photo{pendingPhotoCount === 1 ? "" : "s"} de l&apos;événement
          {pendingPhotoCount === 1 ? " est" : " sont"} encore en cours d&apos;analyse. Revenez
          plus tard pour voir les nouvelles correspondances.
        </p>
      )}

      <PhotoMosaic
        photos={photos}
        onShare={handleShare}
        onSave={handleSaveOne}
        sharingId={sharingOne}
        savingId={savingOne}
        message={actionMessage}
      />

      <div className="mx-auto mt-12 max-w-2xl">
        <FeedbackPrompt eventSlug={eventSlug} />
        <ContactCard />
      </div>

      <div className="fixed inset-x-0 bottom-0 z-10 flex justify-center border-t border-border bg-white/90 px-4 py-4 backdrop-blur">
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
                  className="h-full bg-brand transition-all"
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
            <Download size={17} aria-hidden="true" />
            {savingAll && progress
              ? `Enregistrement… ${progress.done}/${progress.total}`
              : "Tout enregistrer"}
          </button>
        </div>
      </div>
    </div>
  );
}
