"use client";

import { Mail, MessageCircle, Phone, X } from "lucide-react";

/**
 * Icône WhatsApp (silhouette combiné-dans-bulle, reconnaissable) : lucide-react
 * ne fournit pas de logos de marque, donc on dessine le glyphe nous-mêmes au
 * lieu d'une bulle de discussion générique.
 */
function WhatsAppIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12.04 2c-5.52 0-10 4.48-10 10 0 1.77.46 3.45 1.27 4.9L2 22l5.25-1.38a9.96 9.96 0 0 0 4.79 1.22h.01c5.52 0 10-4.48 10-10s-4.48-9.84-10.02-9.84Zm5.86 14.17c-.25.7-1.24 1.29-1.98 1.44-.53.11-1.22.2-3.55-.76-2.98-1.23-4.9-4.24-5.05-4.44-.15-.2-1.2-1.6-1.2-3.05 0-1.45.76-2.17 1.03-2.46.27-.3.6-.37.8-.37.2 0 .4 0 .57.01.18.01.43-.07.68.52.25.6.85 2.07.93 2.22.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.18-.31.4-.45.54-.15.15-.3.31-.13.6.17.3.76 1.26 1.64 2.04 1.13 1 2.08 1.32 2.38 1.47.3.15.47.13.65-.08.18-.2.76-.89.96-1.2.2-.3.4-.25.68-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.35.08.13.08.74-.17 1.44Z" />
    </svg>
  );
}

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

const CONTACT_TITLE = "Un événement à immortaliser ?";
const CONTACT_TEXT = "Contactez GeniusArt pour vos photos et vos créations graphiques.";

function getContacts() {
  const digits = CONTACT_PHONE.replace(/[^\d]/g, "");
  return {
    whatsAppHref: toWhatsAppHref(CONTACT_PHONE),
    phoneHref: digits ? `tel:+${digits}` : null,
    emailHref: CONTACT_EMAIL ? `mailto:${CONTACT_EMAIL}` : null,
  };
}

function ContactLinks() {
  const { whatsAppHref, phoneHref, emailHref } = getContacts();
  return (
    <div className="mt-4 flex flex-wrap justify-center gap-3">
      {whatsAppHref && (
        <a
          href={whatsAppHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#25D366] px-6 py-2 text-[15px] font-semibold leading-5 text-white transition-opacity hover:opacity-90"
        >
          <WhatsAppIcon size={18} />
          WhatsApp
        </a>
      )}
      {phoneHref && (
        <a href={phoneHref} className="button-secondary !border-white !bg-white">
          <Phone size={16} aria-hidden="true" />
          Appeler
        </a>
      )}
      {emailHref && (
        <a href={emailHref} className="button-secondary !border-white !bg-white">
          <Mail size={16} aria-hidden="true" />
          E-mail
        </a>
      )}
    </div>
  );
}

/**
 * Carte "contacter le photographe". Ne s'affiche que si au moins une
 * coordonnée est configurée ; invisible sinon (pas de carte vide en prod).
 */
export function ContactCard() {
  const { whatsAppHref, emailHref } = getContacts();
  if (!whatsAppHref && !emailHref) return null;

  return (
    <section
      className="mb-4 w-full rounded-2xl bg-night p-6 text-center text-white sm:p-8"
      aria-labelledby="contact-photographer-title"
    >
      <h2 id="contact-photographer-title" className="display text-[24px] leading-8">
        {CONTACT_TITLE}
      </h2>
      <p className="mt-2 text-[15px] leading-6 text-white/80">{CONTACT_TEXT}</p>
      <ContactLinks />
    </section>
  );
}

/**
 * Bouton "Contacter" toujours visible ; il ouvre les mêmes coordonnées.
 * `raised` le remonte au-dessus de la barre "Tout enregistrer".
 */
export function ContactButton({ raised = false }: { raised?: boolean }) {
  const { whatsAppHref, emailHref } = getContacts();
  if (!whatsAppHref && !emailHref) return null;

  const position = raised ? "bottom-24" : "bottom-4";

  return (
    <>
      <button
        type="button"
        popoverTarget="contact-panel"
        className={`button-primary fixed right-4 z-20 shadow-lg ${position}`}
      >
        <MessageCircle size={18} aria-hidden="true" />
        Contacter
      </button>
      <div
        id="contact-panel"
        popover="auto"
        className="m-auto w-[min(92vw,26rem)] rounded-2xl bg-night p-6 text-center text-white shadow-2xl backdrop:bg-black/50"
      >
        <button
          type="button"
          popoverTarget="contact-panel"
          popoverTargetAction="hide"
          className="lightbox__button ml-auto flex"
          aria-label="Fermer"
        >
          <X size={18} aria-hidden="true" />
        </button>
        <p className="display mt-2 text-[24px] leading-8">{CONTACT_TITLE}</p>
        <p className="mt-2 text-[15px] leading-6 text-white/80">{CONTACT_TEXT}</p>
        <ContactLinks />
      </div>
    </>
  );
}
