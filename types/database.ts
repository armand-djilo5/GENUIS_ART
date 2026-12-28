// Types correspondant au schéma supabase/migrations/ (écrits à la main ;
// régénérables plus tard avec `supabase gen types typescript`).

export type EventStatus = "active" | "closed";

export interface EventRow {
  id: string;
  slug: string;
  name: string;
  cover_image_url: string | null;
  rekognition_collection_id: string | null;
  brand_color: string;
  status: EventStatus;
  created_at: string;
  expires_at: string;
  closed_at: string | null;
}

export interface PhotoRow {
  id: string;
  event_id: string;
  storage_path: string;
  preview_path: string | null;
  thumb_path: string | null;
  width: number | null;
  height: number | null;
  processed: boolean;
  processing_error: string | null;
  face_count: number;
  download_count: number;
  created_at: string;
}

export interface PhotoFaceRow {
  id: string;
  photo_id: string;
  event_id: string;
  face_id: string | null;
  bbox: { x: number; y: number; width: number; height: number } | null;
  created_at: string;
}

export interface GuestRow {
  id: string;
  event_id: string;
  token: string;
  face_id: string | null;
  created_at: string;
  last_seen_at: string;
}

export interface RekognitionGuestMatchRow {
  guest_id: string;
  photo_id: string;
  similarity: number;
  seen: boolean;
  matched_at: string;
}

export interface GuestFeedbackRow {
  id: string;
  event_id: string;
  guest_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

export interface AdminUserRow {
  id: string;
  email: string;
  password_hash: string;
  created_at: string;
}
