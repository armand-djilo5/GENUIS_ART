import { FullGallery } from "@/components/guest/FullGallery";
import { getEventBySlug } from "@/lib/events";

export default async function GalleryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await getEventBySlug(slug);
  return (
    <FullGallery
      eventSlug={slug}
      eventName={event?.name ?? "Galerie complète"}
    />
  );
}
