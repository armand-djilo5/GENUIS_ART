"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { fetchAndSave, fetchAndShare } from "@/lib/save-to-device";
import { BrandLogo } from "@/components/BrandLogo";
import { ContactButton, ContactCard } from "./ContactCard";
import { PhotoMosaic } from "@/components/ui/PhotoMosaic";

interface GalleryPhoto {
  photoId: string;
  previewUrl: string;
}

interface FullGalleryProps {
  eventSlug: string;
  eventName: string;
}

export function FullGallery({ eventSlug, eventName }: FullGalleryProps) {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [savingOne, setSavingOne] = useState<string | null>(null);
  const [sharingOne, setSharingOne] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- indicateur de chargement pour ce fetch
    setLoading(true);
    fetch(`/api/events/${eventSlug}/gallery?page=${page}`)
      .then((r) => r.json())
      .then((data: { photos: GalleryPhoto[]; total: number }) => {
        if (cancelled) return;
        setPhotos((prev) => (page === 0 ? data.photos : [...prev, ...data.photos]));
        setTotal(data.total);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [eventSlug, page]);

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

  return (
    <main className="min-h-screen bg-guest-bg pb-16 text-ink">
      <ContactButton />
      <div className="topbar">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <BrandLogo />
          <Link href={`/e/${eventSlug}`} className="button-secondary">
            <ArrowLeft size={17} aria-hidden="true" />
            Retour
          </Link>
        </div>
      </div>
      <header className="hero hero--compact">
        <div className="hero__content appear">
          <h1 className="display text-[34px] leading-[1.1] sm:text-[52px]">{eventName}</h1>
          <p className="mt-3 text-[16px] leading-6 text-white/80">
            Galerie complète{total > 0 ? `, ${total} photo${total > 1 ? "s" : ""}` : ""}
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-3 pb-16 pt-8 sm:px-5">
        {actionMessage && (
          <p role="status" className="surface-card mb-4 px-4 py-3 text-[14px] leading-5 text-muted">
            {actionMessage}
          </p>
        )}
        {loading && photos.length === 0 && (
          <p className="mb-4 text-[16px] leading-6 text-muted" role="status">
            Chargement…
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

        {photos.length === 0 && !loading && (
          <p className="surface-card mt-4 px-4 py-4 text-[16px] leading-6 text-muted">
            Aucune photo disponible pour l&apos;instant.
          </p>
        )}

        {photos.length < total && (
          <div className="mt-8 flex justify-center">
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              disabled={loading}
              className="button-secondary min-w-52"
            >
              {loading ? "Chargement…" : "Voir plus"}
            </button>
          </div>
        )}

        <div className="mx-auto mt-12 max-w-2xl">
          <ContactCard />
        </div>
      </div>
    </main>
  );
}
