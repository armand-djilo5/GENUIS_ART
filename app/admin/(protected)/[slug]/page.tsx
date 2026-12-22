import { EventDetail } from "@/components/admin/EventDetail";

export default async function AdminEventPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <EventDetail eventSlug={slug} />;
}
