import { supabaseAdmin, DEFAULT_EVENT_TTL_DAYS } from "./supabase-admin";
import type { EventRow } from "@/types/database";

export async function getEventBySlug(slug: string): Promise<EventRow | null> {
  const { data, error } = await supabaseAdmin
    .from("events")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data as EventRow | null;
}

export async function createEvent(input: {
  slug: string;
  name: string;
  brandColor?: string;
  ttlDays?: number;
}): Promise<EventRow> {
  const ttlDays = input.ttlDays ?? DEFAULT_EVENT_TTL_DAYS;
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

  const { data, error } = await supabaseAdmin
    .from("events")
    .insert({
      slug: input.slug,
      name: input.name,
      brand_color: input.brandColor ?? "#111827",
      expires_at: expiresAt.toISOString(),
    })
    .select("*")
    .single();

  if (error) throw new Error(error.message);
  return data as EventRow;
}

export function daysRemaining(expiresAt: string): number {
  const ms = new Date(expiresAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (24 * 60 * 60 * 1000)));
}

export function isEventOpen(event: EventRow): boolean {
  return event.status === "active" && new Date(event.expires_at).getTime() > Date.now();
}
