"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Share2, X } from "lucide-react";

interface MosaicPhoto {
  photoId: string;
  previewUrl: string;
  isNew?: boolean;
}

interface PhotoMosaicProps {
  photos: MosaicPhoto[];
  onShare: (photoId: string) => void;
  onSave: (photoId: string) => void;
  sharingId: string | null;
  savingId: string | null;
  message: string | null;
}

/**
 * Présentation seule : mosaïque dans les proportions d'origine et vue plein
 * écran. Partager et Télécharger restent gérés par la page appelante.
 */
export function PhotoMosaic(props: PhotoMosaicProps) {
  const { photos, onShare, onSave, sharingId, savingId } = props;
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <>
      <div className="mosaic">
        {photos.map((photo, index) => (
          <Tile key={photo.photoId} onOpen={() => setOpenIndex(index)} photo={photo} index={index}>
            <div className="photo-card__actions">
              <button
                type="button"
                onClick={() => onShare(photo.photoId)}
                disabled={sharingId === photo.photoId}
                className="photo-card__action disabled:opacity-60"
                aria-label={
                  sharingId === photo.photoId ? "Préparation du partage…" : "Partager cette photo"
                }
                title="Partager"
              >
                <Share2 className="photo-card__action-icon" size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onSave(photo.photoId)}
                disabled={savingId === photo.photoId}
                className="photo-card__action disabled:opacity-60"
                aria-label={
                  savingId === photo.photoId ? "Enregistrement en cours…" : "Enregistrer cette photo"
                }
                title="Enregistrer"
              >
                <Download className="photo-card__action-icon" size={16} aria-hidden="true" />
              </button>
            </div>
          </Tile>
        ))}
      </div>
      {openIndex !== null && photos[openIndex] && (
        <Lightbox
          {...props}
          index={openIndex}
          onIndex={setOpenIndex}
          onClose={() => setOpenIndex(null)}
        />
      )}
    </>
  );
}

/** Chaque tuile occupe autant de lignes de la grille que sa hauteur réelle. */
function Tile({
  photo,
  index,
  onOpen,
  children,
}: {
  photo: MosaicPhoto;
  index: number;
  onOpen: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [span, setSpan] = useState(90);

  useEffect(() => {
    const tile = ref.current;
    if (!tile) return;
    const observer = new ResizeObserver(() => {
      const gap = parseFloat(getComputedStyle(tile.parentElement!).columnGap) || 8;
      setSpan(Math.ceil((tile.offsetHeight + gap) / 2));
    });
    observer.observe(tile);
    return () => observer.disconnect();
  }, []);

  return (
    <div style={{ gridRowEnd: `span ${span}` }}>
      <div ref={ref} className="mosaic__tile appear">
        <button
          type="button"
          onClick={onOpen}
          className="mosaic__open"
          aria-label={`Agrandir la photo ${index + 1}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- URL signée, proportions d'origine */}
          <img src={photo.previewUrl} alt="" loading="lazy" className="min-h-24" />
        </button>
        {photo.isNew && (
          <span className="absolute left-2 top-2 rounded-full bg-white px-3 py-1 text-[13px] font-medium leading-5 text-accent">
            Nouveau
          </span>
        )}
        {children}
      </div>
    </div>
  );
}

function Lightbox({
  photos,
  index,
  onIndex,
  onClose,
  onShare,
  onSave,
  sharingId,
  savingId,
  message,
}: PhotoMosaicProps & { index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const touchX = useRef<number | null>(null);
  const photo = photos[index];

  const move = useCallback(
    (step: number) => onIndex((index + step + photos.length) % photos.length),
    [index, onIndex, photos.length]
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="lightbox"
      aria-label="Photo en plein écran"
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") move(-1);
        if (e.key === "ArrowRight") move(1);
      }}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const delta = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(delta) > 50) move(delta > 0 ? -1 : 1);
      }}
    >
      <div className="flex items-center justify-between px-4 py-3">
        <p className="text-[14px] text-white/70">
          {index + 1} sur {photos.length}
        </p>
        <button
          type="button"
          className="lightbox__button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Fermer"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        {/* eslint-disable-next-line @next/next/no-img-element -- URL signée déjà chargée */}
        <img key={photo.photoId} src={photo.previewUrl} alt="" className="appear h-full w-full object-contain" />
        {photos.length > 1 && (
          <>
            <button
              type="button"
              className="lightbox__button absolute left-3 top-1/2 -translate-y-1/2"
              onClick={() => move(-1)}
              aria-label="Photo précédente"
            >
              <ChevronLeft size={22} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="lightbox__button absolute right-3 top-1/2 -translate-y-1/2"
              onClick={() => move(1)}
              aria-label="Photo suivante"
            >
              <ChevronRight size={22} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
      {message && (
        <p role="status" className="px-4 pt-3 text-center text-[14px] text-white/80">
          {message}
        </p>
      )}
      <div className="flex justify-center gap-3 px-4 py-4">
        <button
          type="button"
          className="lightbox__button !px-6"
          onClick={() => onShare(photo.photoId)}
          disabled={sharingId === photo.photoId}
        >
          <Share2 size={18} aria-hidden="true" />
          {sharingId === photo.photoId ? "Préparation…" : "Partager"}
        </button>
        <button
          type="button"
          className="lightbox__button lightbox__button--solid"
          onClick={() => onSave(photo.photoId)}
          disabled={savingId === photo.photoId}
        >
          <Download size={18} aria-hidden="true" />
          {savingId === photo.photoId ? "Enregistrement…" : "Télécharger"}
        </button>
      </div>
    </dialog>
  );
}
