/**
 * Ferme et supprime tous les événements dont expires_at est dépassé :
 * vide leur dossier Storage puis supprime leurs lignes SQL (cascade sur
 * photos, photo_faces, guests, guest_matches).
 *
 * À planifier une fois par jour (cron système, tâche planifiée Vercel,
 * ou Supabase Edge Function + pg_cron). Usage : npx tsx scripts/close-expired-events.ts
 */
import { config } from "dotenv";
import { supabaseAdmin } from "../lib/supabase-admin";
import { deleteEventCollection } from "../lib/rekognition";
import { deleteEventFolder } from "../lib/storage";

config({ path: [".env.local", ".env"] });

async function main() {
  const { data: expired, error } = await supabaseAdmin
    .from("events")
    .select("id, slug, expires_at, rekognition_collection_id")
    .eq("status", "active")
    .lt("expires_at", new Date().toISOString());

  if (error) {
    console.error("Échec de la recherche des événements expirés :", error.message);
    process.exit(1);
  }

  if (!expired || expired.length === 0) {
    console.log("Aucun événement à fermer.");
    return;
  }

  for (const event of expired) {
    console.log(`Fermeture de "${event.slug}"…`);
    if (event.rekognition_collection_id) {
      await deleteEventCollection(event.rekognition_collection_id);
      console.log("  Collection Rekognition supprimée.");
    }
    await deleteEventFolder(event.id);
    const { error: deleteError } = await supabaseAdmin.from("events").delete().eq("id", event.id);
    if (deleteError) {
      console.error(`  Échec de la suppression SQL pour ${event.slug} :`, deleteError.message);
    } else {
      console.log(`  Supprimé (photos, visages, invités, fichiers).`);
    }
  }
}

main();
