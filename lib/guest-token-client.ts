"use client";

/**
 * Jeton invité stocké sur l'appareil (localStorage), par événement, pour
 * éviter de redemander un selfie à chaque visite. Ce n'est pas un secret
 * signé : juste un identifiant opaque qui pointe vers la ligne `guests`
 * correspondante en base (voir lib/guests.ts).
 */
function storageKey(eventSlug: string): string {
  return `guest_token:${eventSlug}`;
}

export function getStoredGuestToken(eventSlug: string): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(storageKey(eventSlug));
}

export function storeGuestToken(eventSlug: string, token: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(storageKey(eventSlug), token);
}

export function clearStoredGuestToken(eventSlug: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(storageKey(eventSlug));
}
