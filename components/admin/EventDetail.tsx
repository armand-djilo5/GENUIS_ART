"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ChevronLeft, Download } from "lucide-react";
import { UploadZone } from "./UploadZone";
import { PhotoGrid } from "./PhotoGrid";
import type { EventRow, PhotoRow } from "@/types/database";

interface AdminPhoto extends PhotoRow {
  thumb_url: string | null;
}

interface Stats {
  photoCount: number;
  processedCount: number;
  guestCount: number;
  daysRemaining: number;
  matchedGuestCount: number;
  matchRate: number;
  downloadCount: number;
  averageRating: number | null;
  feedbackCount: number;
}

export function EventDetail({ eventSlug }: { eventSlug: string }) {
  const [event, setEvent] = useState<EventRow | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [photos, setPhotos] = useState<AdminPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [detailRes, photosRes] = await Promise.all([
        fetch(`/api/admin/events/${eventSlug}`),
        fetch(`/api/admin/events/${eventSlug}/photos`),
      ]);
      const detailData = await detailRes.json().catch(() => ({}));
      const photosData = await photosRes.json().catch(() => ({}));

      if (!detailRes.ok) {
        throw new Error(typeof detailData.error === "string" ? detailData.error : "Échec du chargement des statistiques.");
      }
      if (!photosRes.ok) {
        throw new Error(typeof photosData.error === "string" ? photosData.error : "Échec du chargement des photos.");
      }

      const data = detailData;
      setEvent(data.event);
      setStats(data.stats);
      setPhotos(photosData.photos ?? []);
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Erreur inconnue.");
    } finally {
      setLoading(false);
    }
  }, [eventSlug]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial au montage
    void loadAll();
  }, [loadAll]);

  // Rafraîchit la grille pendant l'analyse des visages, pour voir les
  // compteurs "processed" / "face_count" évoluer sans recharger la page.
  useEffect(() => {
    const hasUnprocessed = photos.some((p) => !p.processed);
    if (!hasUnprocessed) return;
    const id = setInterval(() => {
      fetch(`/api/admin/events/${eventSlug}/photos`)
        .then((r) => r.json())
        .then((data) => setPhotos(data.photos ?? []));
    }, 4000);
    return () => clearInterval(id);
  }, [eventSlug, photos]);

  if (loading) {
    return (
      <main className="min-h-screen bg-admin-bg p-4 text-[16px] leading-6 text-muted" role="status">
        Chargement…
      </main>
    );
  }

  if (!event || !stats) {
    return (
      <main className="min-h-screen bg-admin-bg p-4 text-[16px] leading-6 text-muted">
        {loadError ?? "Événement introuvable."}
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-8 text-ink">
      <Link
        href="/admin"
        className="mb-6 inline-flex min-h-12 items-center gap-2 text-[14px] leading-5 text-muted transition-colors hover:text-accent"
      >
        <ChevronLeft size={17} aria-hidden="true" />
        Tous les événements
      </Link>

      <div className="mb-8 flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
        <div className="pt-1">
          <p className="mb-2 text-[14px] leading-5 text-muted">Événement</p>
          <h1 className="font-sans text-[28px] font-semibold leading-10">
            {event.name}
          </h1>
          <p className="mt-2 text-[14px] leading-5 text-muted">/e/{event.slug}</p>
        </div>

        <aside className="surface-card flex w-full max-w-[264px] flex-col items-center p-4">
          <Image
            src={`/api/admin/events/${eventSlug}/qrcode`}
            alt={`QR code pour ${event.name}`}
            width={184}
            height={184}
            unoptimized
            className="h-44 w-44"
          />
          <p className="mt-4 text-center font-sans text-[20px] font-semibold leading-7">
            {event.name}
          </p>
          <a
            href={`/api/admin/events/${eventSlug}/qrcode`}
            download={`qrcode-${eventSlug}.png`}
            className="button-secondary mt-4 w-full"
          >
            <Download size={16} aria-hidden="true" />
            Télécharger le QR code
          </a>
        </aside>
      </div>

      {loadError && (
        <p className="mb-6 text-[14px] leading-5 text-error" role="alert">
          {loadError}
        </p>
      )}

      <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard label="Photos" value={stats.photoCount} />
        <StatCard label="Analysées" value={stats.processedCount} />
        <StatCard label="Invités venus" value={stats.guestCount} />
        <StatCard label="Jours restants" value={stats.daysRemaining} />
      </div>

      <section className="mb-8">
        <h2 className="mb-4 font-sans text-[20px] font-semibold leading-7">
          Activité des invités
        </h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StatCard
            label="Invités avec une photo"
            value={`${stats.matchedGuestCount} (${stats.matchRate} %)`}
          />
          <StatCard label="Téléchargements" value={stats.downloadCount} />
          <StatCard label="Avis reçus" value={stats.feedbackCount} />
          <StatCard
            label="Note moyenne"
            value={stats.averageRating === null ? "—" : `${stats.averageRating.toFixed(1)} / 5`}
          />
        </div>
      </section>

      <section className="mb-8">
        <h2 className="mb-4 font-sans text-[20px] font-semibold leading-7">
          Ajouter des photos
        </h2>
        <UploadZone eventSlug={eventSlug} onUploaded={loadAll} />
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-4">
          <h2 className="font-sans text-[20px] font-semibold leading-7">Photos</h2>
          <p className="text-[14px] leading-5 text-muted">
            {stats.photoCount} au total
          </p>
        </div>
        <PhotoGrid
          eventSlug={eventSlug}
          photos={photos}
          onDeleted={(photoId) => {
            setPhotos((prev) => prev.filter((p) => p.id !== photoId));
            setStats((s) => (s ? { ...s, photoCount: s.photoCount - 1 } : s));
          }}
        />
      </section>
    </main>
  );
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="surface-card px-4 py-3">
      <p className="font-sans text-[28px] font-semibold leading-10 text-accent">{value}</p>
      <p className="mt-2 text-[14px] leading-5 text-muted">{label}</p>
    </div>
  );
}
