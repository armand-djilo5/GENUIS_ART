"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Plus, X } from "lucide-react";
import type { EventRow } from "@/types/database";

function daysLeft(expiresAt: string): number {
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86_400_000));
}

export function EventsDashboard() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [guestCount, setGuestCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  function reload() {
    setLoading(true);
    setLoadError(null);
    fetch("/api/admin/events")
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(typeof data.error === "string" ? data.error : "Impossible de charger les événements.");
        }
        setEvents(Array.isArray(data.events) ? data.events : []);
        setGuestCount(typeof data.guestCount === "number" ? data.guestCount : 0);
      })
      .catch((error: unknown) => {
        setLoadError(
          error instanceof Error ? error.message : "Impossible de charger les événements."
        );
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial au montage
    reload();
  }, []);

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-10 text-ink">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="display text-[32px] leading-tight sm:text-[42px]">
            Vos événements
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className={showForm ? "button-secondary" : "button-primary"}
        >
          {showForm ? <X size={17} aria-hidden="true" /> : <Plus size={17} aria-hidden="true" />}
          {showForm ? "Annuler" : "Nouvel événement"}
        </button>
      </header>

      {showForm && (
        <CreateEventForm
          onCreated={() => {
            setShowForm(false);
            reload();
          }}
        />
      )}

      {loadError && (
        <p className="mb-4 text-[14px] leading-5 text-error" role="alert">
          {loadError}
        </p>
      )}

      {loading ? (
        <p className="text-[16px] leading-6 text-muted" role="status">Chargement…</p>
      ) : events.length === 0 ? (
        <div className="surface-card px-4 py-6">
          <p className="font-medium">Aucun événement pour l&apos;instant.</p>
          <p className="mt-2 text-[14px] leading-5 text-muted">
            Créez un événement pour commencer à organiser vos photos.
          </p>
        </div>
      ) : (
        <>
          <section className="mb-8 grid grid-cols-2 gap-6 rounded-2xl bg-night p-6 text-white sm:p-8" aria-label="Vue d’ensemble">
            <div>
              <p className="text-[14px] leading-5 text-white/70">Événements actifs</p>
              <p className="display mt-2 text-[44px] leading-none">
                {events.filter((event) => event.status === "active").length}
              </p>
            </div>
            <div>
              <p className="text-[14px] leading-5 text-white/70">Invités sur tous vos événements</p>
              <p className="display mt-2 text-[44px] leading-none">
                {guestCount}
              </p>
            </div>
          </section>
          <ul className="grid gap-4 sm:grid-cols-2">
            {events.map((event) => (
              <li key={event.id}>
                <Link
                  href={`/admin/${event.slug}`}
                  className="surface-card flex h-full min-h-28 items-center justify-between gap-4 border-l-4 !border-l-brand px-5 py-5 transition-colors hover:!border-accent"
                >
                  <div className="min-w-0 break-words">
                    <p className="display text-[22px] leading-7">
                      {event.name}
                    </p>
                    <p className="mt-2 text-[14px] leading-5 text-muted">/e/{event.slug}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-4">
                    <span
                      className={`whitespace-nowrap rounded-full px-3 py-1 text-[13px] leading-5 ${
                        event.status === "active"
                          ? "bg-accent-light text-accent"
                          : "bg-admin-bg text-muted"
                      }`}
                    >
                      {event.status === "active"
                        ? `${daysLeft(event.expires_at)} j restants`
                        : "Fermé"}
                    </span>
                    <ChevronRight size={18} className="text-muted" aria-hidden="true" />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}

function CreateEventForm({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const formData = new FormData();
    formData.set("name", name);
    formData.set("slug", slug);
    if (coverFile) formData.set("cover", coverFile);

    try {
      const res = await fetch("/api/admin/events", {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        onCreated();
        return;
      }

      const data = await res.json().catch(() => ({}));
      setError(typeof data.error === "string" ? data.error : "Échec de la création.");
    } catch {
      setError("Connexion instable. Vérifiez votre réseau puis réessayez.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="surface-card mb-6 grid gap-4 p-4 sm:grid-cols-2">
      <div>
        <label htmlFor="event-name" className="field-label">Nom de l&apos;événement</label>
        <input
          id="event-name"
          required
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!slugEdited) {
              setSlug(
                e.target.value
                  .toLowerCase()
                  .normalize("NFD")
                  .replace(/[\u0300-\u036f]/g, "")
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/(^-|-$)/g, "")
              );
            }
          }}
          className="input-control"
          placeholder="Mariage Awa & Junior"
        />
        <p className="mt-2 text-[14px] leading-5 text-muted">
          Ce nom sera visible par vos invités.
        </p>
      </div>
      <div>
        <label htmlFor="event-slug" className="field-label">Adresse (slug)</label>
        <input
          id="event-slug"
          required
          value={slug}
          onChange={(e) => {
            setSlug(e.target.value);
            setSlugEdited(true);
          }}
          minLength={3}
          pattern="[a-z0-9-]+"
          title="Utilisez uniquement des lettres minuscules, chiffres et tirets."
          aria-describedby="event-slug-help"
          autoCapitalize="none"
          spellCheck={false}
          className="input-control"
          placeholder="mariage-awa-junior"
        />
        <p id="event-slug-help" className="mt-2 text-[14px] leading-5 text-muted">
          Lettres minuscules, chiffres et tirets uniquement. Exemple : armands-wedding.
        </p>
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="event-cover" className="field-label">Photo de couverture (facultative)</label>
        <input
          id="event-cover"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
          className="input-control"
        />
        <p className="mt-2 text-[14px] leading-5 text-muted">
          JPEG, PNG ou WebP, 10 Mo maximum. Cette image sera visible publiquement sur la page de l&apos;événement.
        </p>
        {coverFile && (
          <p className="mt-2 text-[14px] leading-5 text-muted">
            Image sélectionnée : {coverFile.name}
          </p>
        )}
      </div>
      {error && <p className="text-[14px] leading-5 text-error sm:col-span-2">{error}</p>}
      <button
        type="submit"
        disabled={loading}
        className="button-primary sm:col-span-2 sm:w-fit"
      >
        {loading ? "Création…" : "Créer"}
      </button>
    </form>
  );
}
