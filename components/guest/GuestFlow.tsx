"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { SelfieCapture } from "./SelfieCapture";
import { PhotoResults } from "./PhotoResults";
import { ContactButton, ContactCard } from "./ContactCard";
import { BrandLogo } from "@/components/BrandLogo";
import { getStoredGuestToken, storeGuestToken, clearStoredGuestToken } from "@/lib/guest-token-client";
import type { GuestPhotoResult } from "@/lib/guests";

interface EventInfo {
  name: string;
  coverImageUrl: string | null;
  isOpen: boolean;
  daysRemaining: number;
  pendingPhotoCount: number;
}

type Step = "loading" | "closed" | "processing" | "consent" | "capture" | "results";

export function GuestFlow({ eventSlug }: { eventSlug: string }) {
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [step, setStep] = useState<Step>("loading");
  const [photos, setPhotos] = useState<GuestPhotoResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Chargement initial : infos événement + tentative de retour silencieux
  // si un jeton existe déjà sur cet appareil (pas de nouveau selfie).
  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const res = await fetch(`/api/events/${eventSlug}`);
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(
            typeof data.error === "string" ? data.error : "Impossible de charger cet événement."
          );
        }
        const info = (await res.json()) as EventInfo;
        if (cancelled) return;
        setEvent(info);
        setLoadError(null);

        if (!info.isOpen) {
          setStep("closed");
          return;
        }

        const token = getStoredGuestToken(eventSlug);
        if (token) {
          const guestRes = await fetch(`/api/events/${eventSlug}/guest/${token}`);
          if (guestRes.ok) {
            const data = (await guestRes.json()) as { photos: GuestPhotoResult[] };
            if (!cancelled) {
              setPhotos(data.photos);
              setStep("results");
            }
            return;
          }
          if (guestRes.status !== 404) {
            throw new Error("Impossible de retrouver votre galerie. Réessayez dans un instant.");
          }
          clearStoredGuestToken(eventSlug);
        }

        if (!cancelled) {
          setStep(info.pendingPhotoCount > 0 ? "processing" : "consent");
        }
      } catch (loadError) {
        if (!cancelled) {
          setLoadError(
            loadError instanceof Error
              ? loadError.message
              : "Connexion instable. Impossible de charger l'événement."
          );
          setStep("closed");
        }
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, [eventSlug]);

  const handleCapture = useCallback(
    async (blobs: Blob[]) => {
      setBusy(true);
      setError(null);
      try {
        const formData = new FormData();
        blobs.forEach((blob, index) => {
          formData.append("selfie", blob, `selfie-${index + 1}.jpg`);
        });

        const res = await fetch(`/api/events/${eventSlug}/selfie`, {
          method: "POST",
          body: formData,
        });

        const data = await res.json();

        if (!res.ok) {
          setError(data.error ?? "Une erreur est survenue. Réessayez.");
          return;
        }

        storeGuestToken(eventSlug, data.token);
        setPhotos(data.photos);
        setStep("results");
      } catch {
        setError("Connexion instable. Réessayez.");
      } finally {
        setBusy(false);
      }
    },
    [eventSlug]
  );

  if (step === "loading") {
    return <CenteredMessage>Chargement…</CenteredMessage>;
  }

  if (step === "closed") {
    return (
      <CenteredMessage>
        {loadError ??
          "Cet événement n'est plus accessible. L'accès aux photos est limité à 30 jours après la cérémonie."}
      </CenteredMessage>
    );
  }

  return (
    <div className="min-h-screen bg-guest-bg text-ink">
      {step !== "capture" && <ContactButton raised={step === "results"} />}
      <div className="topbar">
        <div className="mx-auto flex max-w-6xl justify-center px-5 py-3">
          <BrandLogo />
        </div>
      </div>
      <header className={step === "results" || step === "capture" ? "hero hero--compact" : "hero"}>
        {event?.coverImageUrl && (
          <>
            <Image
              src={event.coverImageUrl}
              alt=""
              fill
              sizes="100vw"
              className="appear object-cover"
              unoptimized
            />
            <div className="hero__shade" />
          </>
        )}
        <div className="hero__content appear">
          <h1 className="display max-w-3xl text-[38px] leading-[1.08] sm:text-[60px]">
            {event?.name}
          </h1>
          {event && event.daysRemaining <= 30 && (
            <p className="mt-4 text-[15px] leading-6 text-white/85">
              Accès disponible encore {event.daysRemaining} jour{event.daysRemaining > 1 ? "s" : ""}
            </p>
          )}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-col items-center px-4 pb-24 pt-4">
        {step === "processing" && (
          <section className="surface-card appear mt-4 w-full max-w-2xl p-6 text-center sm:p-10">
            <p className="mb-3 text-[14px] font-medium leading-5 text-brand">Préparation de la galerie</p>
            <h2 className="display text-[26px] leading-tight sm:text-[32px]">
              Les photos sont en cours d&apos;analyse.
            </h2>
            <p className="mt-4 text-[16px] leading-6 text-muted">
              {event?.pendingPhotoCount} photo{event?.pendingPhotoCount === 1 ? "" : "s"}{" "}
              {event?.pendingPhotoCount === 1 ? "est" : "sont"} encore en cours de traitement.
              Revenez dans quelques instants ou actualisez cette page.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="button-primary button-primary-guest mt-6 w-full"
            >
              Actualiser
            </button>
            <Link
              href={`/e/${eventSlug}/gallery`}
              className="button-secondary mt-3 w-full"
            >
              Parcourir toutes les photos
            </Link>
          </section>
        )}

        {step === "consent" && (
          <section className="surface-card appear mt-4 w-full max-w-2xl p-6 text-center sm:p-10">
            <p className="mb-3 text-[14px] font-medium leading-5 text-brand">Votre galerie personnelle</p>
            <h2 className="display text-[26px] leading-tight sm:text-[32px]">
              Retrouvez les moments où vous apparaissez.
            </h2>
            <p className="mt-4 text-[16px] leading-6 text-muted">
              Prenez un selfie pour retrouver vos photos. Votre empreinte faciale est conservée
              jusqu&apos;à la fermeture de l&apos;événement, puis supprimée. Le selfie lui-même
              n&apos;est jamais conservé.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => setStep("capture")}
                className="button-primary button-primary-guest"
              >
                Retrouver mes photos avec un selfie
              </button>
              <Link
                href={`/e/${eventSlug}/gallery`}
                className="button-secondary"
              >
                Parcourir toutes les photos
              </Link>
            </div>
          </section>
        )}

        {step === "capture" && (
          <SelfieCapture
            onCapture={handleCapture}
            busy={busy}
            errorMessage={error}
          />
        )}

        {step === "results" && (
          <PhotoResults
            eventSlug={eventSlug}
            photos={photos}
            pendingPhotoCount={event?.pendingPhotoCount ?? 0}
            onRetry={() => {
              clearStoredGuestToken(eventSlug);
              setPhotos([]);
              setStep("capture");
            }}
          />
        )}
        {(step === "consent" || step === "processing") && (
          <div className="mt-8 w-full max-w-2xl">
            <ContactCard />
          </div>
        )}
      </main>
    </div>
  );
}

function CenteredMessage({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center bg-mist px-4 text-[16px] leading-6 text-muted">
      <div className="surface-card appear mx-auto flex w-full max-w-lg flex-col items-center p-8 text-center">
        <BrandLogo className="mb-5" />
        {children}
      </div>
    </main>
  );
}
