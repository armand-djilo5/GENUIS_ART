"use client";

import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { getStoredGuestToken } from "@/lib/guest-token-client";

type FeedbackStatus = "checking" | "visible" | "submitting" | "submitted" | "hidden";

function feedbackKey(eventSlug: string, guestToken: string): string {
  return `guest_feedback:${eventSlug}:${guestToken}`;
}

export function FeedbackPrompt({ eventSlug }: { eventSlug: string }) {
  const [status, setStatus] = useState<FeedbackStatus>("checking");
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = getStoredGuestToken(eventSlug);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- vérifie le stockage local du navigateur
    setStatus(
      !token || window.localStorage.getItem(feedbackKey(eventSlug, token))
        ? "hidden"
        : "visible"
    );
  }, [eventSlug]);

  function dismiss() {
    const token = getStoredGuestToken(eventSlug);
    if (token) window.localStorage.setItem(feedbackKey(eventSlug, token), "1");
    setStatus("hidden");
  }

  async function submitFeedback() {
    const token = getStoredGuestToken(eventSlug);
    if (!token || rating < 1 || rating > 5) return;

    setStatus("submitting");
    setError(null);
    try {
      const response = await fetch(`/api/events/${eventSlug}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guestToken: token, rating, comment }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string" ? data.error : "Impossible d'envoyer votre avis."
        );
      }

      window.localStorage.setItem(feedbackKey(eventSlug, token), "1");
      setStatus("submitted");
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Connexion instable. Votre avis n'a pas été envoyé."
      );
      setStatus("visible");
    }
  }

  if (status === "checking" || status === "hidden") return null;

  return (
    <section className="surface-card mb-4 p-4 sm:p-6" aria-labelledby="guest-feedback-title">
      {status === "submitted" ? (
        <p className="text-[16px] leading-6 text-muted" role="status">
          Merci, votre avis a bien été envoyé.
        </p>
      ) : (
        <>
          <h2 id="guest-feedback-title" className="font-sans text-[20px] font-semibold leading-7">
            Votre avis nous aide à nous améliorer
          </h2>
          <p className="mt-2 text-[14px] leading-5 text-muted">
            Votre réponse reste privée et n&apos;est pas publiée.
          </p>
          <div
            className="mt-4 flex gap-2"
            role="group"
            aria-label="Note de 1 à 5 étoiles"
            onMouseLeave={() => setHoverRating(0)}
          >
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setRating(value)}
                onMouseEnter={() => setHoverRating(value)}
                disabled={status === "submitting"}
                aria-label={`${value} étoile${value > 1 ? "s" : ""}`}
                aria-pressed={rating === value}
                className="flex h-10 w-10 items-center justify-center rounded-full text-accent focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
              >
                <Star
                  size={32}
                  fill={value <= (hoverRating || rating) ? "currentColor" : "none"}
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
          <label htmlFor="guest-feedback-comment" className="field-label mt-4">
            Commentaire (facultatif)
          </label>
          <textarea
            id="guest-feedback-comment"
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={1000}
            rows={3}
            disabled={status === "submitting"}
            className="input-control mt-2"
            placeholder="Qu'avez-vous pensé de votre expérience ?"
          />
          {error && (
            <p className="mt-3 text-[14px] leading-5 text-error" role="alert">
              {error}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={submitFeedback}
              disabled={rating === 0 || status === "submitting"}
              className="button-primary button-primary-guest"
            >
              {status === "submitting" ? "Envoi…" : "Envoyer mon avis"}
            </button>
            <button type="button" onClick={dismiss} className="button-secondary">
              Plus tard
            </button>
          </div>
        </>
      )}
    </section>
  );
}
