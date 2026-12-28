import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth";
import { BrandLogo } from "@/components/BrandLogo";

/** Protège tout /admin/* (sauf /admin/login) : un seul accès, réservé au photographe. */
export default async function ProtectedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAdminSession();
  if (!session) {
    redirect("/admin/login");
  }

  return (
    <div className="min-h-screen bg-admin-bg text-ink">
      <header className="border-b border-border bg-white">
        <div className="mx-auto max-w-6xl px-4 py-4">
          <BrandLogo />
        </div>
      </header>
      {children}
    </div>
  );
}
