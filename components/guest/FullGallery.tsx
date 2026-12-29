"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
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

  return (
    <main className="min-h-screen bg-guest-bg text-ink">
      <header className="mx-auto max-w-6xl px-4 pb-6 pt-8">
        <Link
          href={`/e/${eventSlug}`}
          className="mb-5 inline-flex min-h-10 items-center text-[14px] leading-5 text-accent hover:text-accent-dark"
        >
          ← Retour
        </Link>
        <BrandLogo className="mb-4 block" />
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
        {loading && photos.length === 0 && (
          <p className="mb-4 text-[16px] leading-6 text-muted" role="status">
            Chargement…
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:grid-cols-4">
          {photos.map((p) => (
            <div
              key={p.photoId}
              className="relative aspect-square overflow-hidden rounded-card border border-border bg-surface transition-shadow hover:shadow-quiet"
            >
              <Image
                src={p.previewUrl}
                alt=""
                fill
                sizes="(max-width: 640px) 33vw, 25vw"
                className="object-cover"
                unoptimized
              />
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
