"use client";

import { useState } from "react";
import Image from "next/image";
import { Trash2 } from "lucide-react";
import type { PhotoRow } from "@/types/database";

interface AdminPhoto extends PhotoRow {
  thumb_url: string | null;
}

interface PhotoGridProps {
  eventSlug: string;
  photos: AdminPhoto[];
  onDeleted: (photoId: string) => void;
}

export function PhotoGrid({ eventSlug, photos, onDeleted }: PhotoGridProps) {
  const [deleting, setDeleting] = useState<string | null>(null);

  async function handleDelete(photoId: string) {
    if (!confirm("Supprimer cette photo ? Les visages liés seront aussi effacés.")) return;
    setDeleting(photoId);
    try {
      const res = await fetch(`/api/admin/events/${eventSlug}/photos/${photoId}`, {
        method: "DELETE",
      });
      if (res.ok) onDeleted(photoId);
    } finally {
      setDeleting(null);
    }
  }

  if (photos.length === 0) {
    return (
      <p className="surface-card px-4 py-4 text-[16px] leading-6 text-muted">
        Aucune photo importée pour l&apos;instant.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
      {photos.map((photo) => (
        <div key={photo.id} className="group relative aspect-square overflow-hidden rounded-card border border-border bg-admin-bg">
          {photo.thumb_url && (
            <Image src={photo.thumb_url} alt="" fill sizes="200px" className="object-cover" unoptimized />
          )}

          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-ink/75 px-2 py-2 text-[14px] leading-5 text-white">
            {photo.processed ? (
              photo.processing_error ? (
                <span className="text-white" title={photo.processing_error}>
                  Erreur
                </span>
              ) : (
                <span>
                  {photo.face_count} visage{photo.face_count > 1 ? "s" : ""}
                </span>
              )
            ) : (
              <span role="status">Analyse…</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleDelete(photo.id)}
            disabled={deleting === photo.id}
            className="absolute right-2 top-2 flex h-12 w-12 items-center justify-center rounded-md border border-border bg-white text-accent opacity-100 transition hover:bg-accent-light md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 disabled:opacity-60"
            aria-label="Supprimer la photo"
            title="Supprimer"
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
