"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Download, Share2 } from "lucide-react";
import { fetchAndSave, fetchAndShare } from "@/lib/save-to-device";
import { BrandLogo } from "@/components/BrandLogo";
import { ContactCard } from "./ContactCard";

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
    <main className="min-h-screen bg-guest-bg text-ink">
      <header className="mx-auto max-w-6xl px-4 pb-6 pt-8">
        <Link
          href={`/e/${eventSlug}`}
          className="mb-5 inline-flex min-h-10 items-center text-[14px] leading-5 text-accent hover:text-accent-dark"
        >
          ← Retour
        </Link>
        <div className="mb-4">
          <BrandLogo />
        </div>
        <p className="mb-2 text-[14px] leading-5 text-muted">{eventName}</p>
        <h1 className="font-sans text-[28px] font-semibold leading-10">
          Galerie complète
        </h1>
        <p className="mt-2 text-[16px] leading-6 text-muted">
          Parcourez l&apos;ensemble des photos de l&apos;événement.
        </p>
      </header>

      <div className="mx-auto max-w-6xl px-4 pb-10">
        <ContactCard />
        {actionMessage && (
          <p
            role="status"
            className="mb-4 rounded-card border border-border bg-white px-4 py-3 text-[14px] leading-5 text-muted"
          >
            {actionMessage}
          </p>
        )}
        {loading && photos.length === 0 && (
          <p className="mb-4 text-[16px] leading-6 text-muted" role="status">
            Chargement…
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-4">
          {photos.map((p) => (
            <div
              key={p.photoId}
              className="photo-card relative aspect-square overflow-hidden rounded-card border border-border bg-surface transition-shadow hover:shadow-quiet"
            >
              <Image
                src={p.previewUrl}
                alt=""
                fill
                sizes="(max-width: 640px) 33vw, 25vw"
                className="object-cover"
                unoptimized
              />
              <div className="photo-card__actions">
                <button
                  type="button"
                  onClick={() => handleShare(p.photoId)}
                  disabled={sharingOne === p.photoId}
                  className="photo-card__action disabled:opacity-60"
                  aria-label={
                    sharingOne === p.photoId ? "Préparation du partage…" : "Partager cette photo"
                  }
                  title="Partager"
                >
                  <Share2 className="photo-card__action-icon" size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveOne(p.photoId)}
                  disabled={savingOne === p.photoId}
                  className="photo-card__action disabled:opacity-60"
                  aria-label={
                    savingOne === p.photoId ? "Enregistrement en cours…" : "Enregistrer cette photo"
                  }
                  title="Enregistrer"
                >
                  <Download className="photo-card__action-icon" size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {photos.length === 0 && !loading && (
          <p className="surface-card mt-4 px-4 py-4 text-[16px] leading-6 text-muted">
            Aucune photo disponible pour l&apos;instant.
          </p>
        )}

        {photos.length < total && (
          <div className="mt-6 flex justify-start">
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              disabled={loading}
              className="button-secondary"
            >
              {loading ? "Chargement…" : "Voir plus"}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
