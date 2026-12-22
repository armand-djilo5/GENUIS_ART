import { GuestFlow } from "@/components/guest/GuestFlow";

export default async function EventGuestPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <GuestFlow eventSlug={slug} />;
}
