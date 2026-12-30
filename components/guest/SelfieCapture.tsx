"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface SelfieCaptureProps {
  onCapture: (blobs: Blob[]) => void;
  busy: boolean;
  errorMessage: string | null;
}

const MAX_CAPTURES = 3;

/**
 * Capture caméra EN DIRECT uniquement — pas d'import depuis la galerie.
 * C'est une mesure anti-usurpation volontaire : sans ça, n'importe qui
 * pourrait utiliser la photo de profil de quelqu'un d'autre pour récupérer
 * ses images (voir la section "Confidentialité et sécurité" du cahier des
 * charges).
 */
export function SelfieCapture({ onCapture, busy, errorMessage }: SelfieCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [captures, setCaptures] = useState<Blob[]>([]);
  const [capturing, setCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;

    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          setReady(true);
        }
      } catch {
        setStreamError(
          "Impossible d'accéder à la caméra. Autorisez l'accès dans les réglages de votre navigateur."
        );
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const capture = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || capturing || captures.length >= MAX_CAPTURES) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setCaptureError("La caméra n’est pas prête. Réessayez.");
      return;
    }

    // Miroir horizontal pour que le selfie corresponde à ce que l'invité voit.
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    setCaptureError(null);
    setCapturing(true);
    canvas.toBlob(
      (blob) => {
        setCapturing(false);
        if (blob) {
          setCaptures((previous) =>
            previous.length < MAX_CAPTURES ? [...previous, blob] : previous
          );
        } else {
          setCaptureError("La capture n’a pas abouti. Réessayez.");
        }
      },
      "image/jpeg",
      0.92
    );
  }, [capturing, captures.length]);

  const submitCaptures = useCallback(
    (blobs: Blob[]) => onCapture(blobs),
    [onCapture]
  );

  const instruction =
    captures.length === 0
      ? "Centrez votre visage pour la première prise."
      : captures.length === 1
        ? "Tournez légèrement la tête pour la deuxième prise."
        : captures.length === 2
          ? "Tournez légèrement la tête pour la troisième, ou continuez avec ces deux prises."
          : "Trois prises prêtes. Vous pouvez retrouver vos photos.";

  return (
    <div className="appear mt-4 flex w-full max-w-[420px] flex-col items-center text-center">
      <div className="relative aspect-[4/5] w-full max-w-[420px] overflow-hidden rounded-[28px] bg-night shadow-xl">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="h-full w-full object-cover [transform:scaleX(-1)]"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-[8%] top-[8%] flex justify-center">
          <div className="h-full w-[68%] rounded-[50%] border border-white/80 shadow-[0_0_0_999px_rgb(23_20_15_/_30%)]" />
        </div>
        {!ready && !streamError && (
          <div className="absolute inset-0 flex items-center justify-center bg-ink/35 text-[14px] leading-5 text-white">
            Ouverture de la caméra…
          </div>
        )}
      </div>
      <canvas ref={canvasRef} className="hidden" />

      <p className="mt-4 text-[14px] leading-5 text-muted" aria-live="polite">
        {instruction} {captures.length > 0 && `(${captures.length}/${MAX_CAPTURES})`}
      </p>
      {streamError && (
        <p className="mt-4 max-w-md text-[14px] leading-5 text-error" role="alert">
          {streamError}
        </p>
      )}
      {errorMessage && (
        <p className="mt-4 max-w-md text-[14px] leading-5 text-error" role="alert">
          {errorMessage}
        </p>
      )}
      {captureError && (
        <p className="mt-4 max-w-md text-[14px] leading-5 text-error" role="alert">
          {captureError}
        </p>
      )}

      <button
        type="button"
        onClick={() =>
          captures.length < MAX_CAPTURES
            ? capture()
            : submitCaptures(captures)
        }
        disabled={!ready || busy || capturing}
        className="button-primary button-primary-guest mt-6 min-w-48"
        aria-live="polite"
      >
        {capturing
          ? "Capture…"
          : busy
            ? "Analyse…"
            : captures.length < MAX_CAPTURES
              ? `Prendre la photo ${captures.length + 1} sur ${MAX_CAPTURES}`
              : "Trouver mes photos"}
      </button>
      {captures.length === 2 && !busy && (
        <button
          type="button"
          onClick={() => submitCaptures(captures)}
          className="button-secondary mt-4 w-full"
        >
          Continuer avec ces deux prises
        </button>
      )}
      {captures.length > 0 && !busy && (
        <button
          type="button"
          onClick={() => {
            setCaptures([]);
            setCaptureError(null);
          }}
          className="mt-4 min-h-12 text-[14px] font-medium text-accent underline underline-offset-4 hover:text-accent-dark"
        >
          Recommencer les prises
        </button>
      )}
    </div>
  );
}
