"use client";

import { Mail, MessageCircle } from "lucide-react";

// Coordonnées publiques du photographe, affichées aux invités. Variables
// "NEXT_PUBLIC_" car ce composant tourne côté navigateur : elles doivent
// être définies dans Vercel (Production/Preview/Development) avec ce
// préfixe pour être incluses au build, puis le site redéployé.
const CONTACT_PHONE = process.env.NEXT_PUBLIC_ADMIN_CONTACT_PHONE ?? "";
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_ADMIN_CONTACT_EMAIL ?? "";

function toWhatsAppHref(rawPhone: string): string | null {
  const digits = rawPhone.replace(/[^\d]/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits}`;
}

/**
 * Carte "contacter le photographe", affichée aux invités après la
 * récupération de leurs photos : certains peuvent vouloir proposer une
 * collaboration. Ne s'affiche que si au moins une coordonnée est
 * configurée ; invisible sinon (pas de carte vide en prod).
 */
export function ContactCard() {
  const whatsAppHref = toWhatsAppHref(CONTACT_PHONE);
  const hasEmail = CONTACT_EMAIL.length > 0;

  if (!whatsAppHref && !hasEmail) return null;

  return (
    <section className="surface-card mb-4 p-4 sm:p-6" aria-labelledby="contact-photographer-title">
      <h2
        id="contact-photographer-title"
        className="font-sans text-[16px] font-semibold leading-6"
      >
        Envie de collaborer avec le photographe ?
      </h2>
      <p className="mt-1 text-[14px] leading-5 text-muted">
        N&apos;hésitez pas à le contacter directement pour toute question ou proposition.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {whatsAppHref && (
          <a
            href={whatsAppHref}
            target="_blank"
            rel="noopener noreferrer"
            className="button-secondary inline-flex items-center gap-2"
          >
            <MessageCircle size={16} aria-hidden="true" />
            WhatsApp
          </a>
        )}
        {hasEmail && (
          <a href={`mailto:${CONTACT_EMAIL}`} className="button-secondary inline-flex items-center gap-2">
            <Mail size={16} aria-hidden="true" />
            Email
          </a>
        )}
      </div>
    </section>
  );
}
