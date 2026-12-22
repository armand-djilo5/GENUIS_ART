import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Client Supabase côté serveur UNIQUEMENT, avec la clé service_role.
 * Ce fichier ne doit JAMAIS être importé depuis un composant client
 * ("use client") ni exposé au navigateur : la clé service_role contourne
 * Row Level Security.
 *
 * Le client est créé paresseusement (au premier appel réel), pas au
 * chargement du module : Next.js évalue les modules des routes pendant la
 * collecte des métadonnées au build, avant que les variables d'environnement
 * de production ne soient nécessairement disponibles. Une erreur levée dès
 * l'import ferait échouer le build lui-même.
 */
function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error(
      "supabase-admin.ts a été importé côté client. Ce module utilise la clé " +
        "service_role et ne doit jamais s'exécuter dans le navigateur."
    );
  }
}

assertServerOnly();

let cachedClient: SupabaseClient | null = null;

function createAdminClient(): SupabaseClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Variables d'environnement Supabase manquantes : NEXT_PUBLIC_SUPABASE_URL " +
        "et SUPABASE_SERVICE_ROLE_KEY doivent être définies (voir .env.local.example)."
    );
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Proxy paresseux : se comporte comme un SupabaseClient normal
 * (`supabaseAdmin.from(...)`, `supabaseAdmin.storage...`, `supabaseAdmin.rpc(...)`),
 * mais ne construit le vrai client, et ne vérifie les variables
 * d'environnement, qu'au premier accès réel.
 */
export const supabaseAdmin: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop, receiver) {
    if (!cachedClient) {
      cachedClient = createAdminClient();
    }
    return Reflect.get(cachedClient, prop, receiver);
  },
});

export const STORAGE_BUCKET =
  process.env.SUPABASE_STORAGE_BUCKET ?? "event-photos";

export const FACE_MATCH_THRESHOLD = Number(
  process.env.FACE_MATCH_THRESHOLD ?? "0.6"
);

export const DEFAULT_EVENT_TTL_DAYS = Number(
  process.env.DEFAULT_EVENT_TTL_DAYS ?? "30"
);
