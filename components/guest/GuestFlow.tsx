"use client";

import { useCallback, useEffect, useState } from "react";
import { SelfieCapture } from "./SelfieCapture";
import { PhotoResults } from "./PhotoResults";
import { getStoredGuestToken, storeGuestToken, clearStoredGuestToken } from "@/lib/guest-token-client";
import type { GuestPhotoResult } from "@/lib/guests";

interface EventInfo {
  name: string;
  isOpen: boolean;
  daysRemaining: number;
}

type Step = "loading" | "closed" | "consent" | "capture" | "results";

export function GuestFlow({ eventSlug }: { eventSlug: string }) {
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [step, setStep] = useState<Step>("loading");
  const [photos, setPhotos] = useState<GuestPhotoResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Chargement initial : infos événement + tentative de retour silencieux
  // si un jeton existe déjà sur cet appareil (pas de nouveau selfie).
  useEffect(() => {
    let cancelled = false;

    async function init() {
      const res = await fetch(`/api/events/${eventSlug}`);
      if (!res.ok) {
        if (!cancelled) setStep("closed");
        return;
      }
      const info = (await res.json()) as EventInfo;
      if (cancelled) return;
      setEvent(info);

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
        // Jeton inconnu (événement réinitialisé, etc.) : on efface et on
        // repart sur le parcours normal.
        clearStoredGuestToken(eventSlug);
      }

      if (!cancelled) setStep("consent");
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
        Cet événement n&apos;est plus accessible. L&apos;accès aux photos est limité à 30 jours
        après la cérémonie.
      </CenteredMessage>
    );
  }

  return (
    <div className="min-h-screen bg-guest-bg text-ink">
      <header className="mx-auto w-full max-w-6xl border-b border-border bg-white px-4 pb-6 pt-8">
        <p className="mb-2 text-[20px] font-bold leading-7 text-accent">GeniusArt</p>
        <h1 className="font-sans text-[28px] font-semibold leading-10">
          {event?.name}
        </h1>
        {event && event.daysRemaining <= 30 && (
          <p className="mt-2 text-[14px] leading-5 text-muted">
            Accès disponible encore {event.daysRemaining} jour{event.daysRemaining > 1 ? "s" : ""}
          </p>
        )}
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-col px-4 pb-10">
        {step === "consent" && (
          <section className="surface-card mt-6 w-full max-w-xl p-4 sm:p-8">
            <p className="mb-4 text-[14px] leading-5 text-accent">Votre galerie personnelle</p>
            <h2 className="font-sans text-[20px] font-semibold leading-7">
              Retrouvez les moments où vous apparaissez.
            </h2>
            <p className="mt-4 text-[16px] leading-6 text-muted">
              Prenez un selfie pour retrouver vos photos. Votre empreinte faciale est conservée
              jusqu&apos;à la fermeture de l&apos;événement, puis supprimée. Le selfie lui-même
              n&apos;est jamais conservé.
            </p>
            <button
              type="button"
              onClick={() => setStep("capture")}
              className="button-primary button-primary-guest mt-6"
            >
              Prendre mon selfie
            </button>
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
            onRetry={() => {
              clearStoredGuestToken(eventSlug);
              setPhotos([]);
              setStep("capture");
            }}
          />
        )}
      </main>
    </div>
  );
}

function CenteredMessage({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center bg-guest-bg px-4 text-[16px] leading-6 text-muted">
      <div className="surface-card mx-auto w-full max-w-lg p-6">{children}</div>
    </main>
  );
}
