import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col bg-admin-bg text-ink">
      <header className="w-full border-b border-border bg-white">
        <div className="mx-auto flex w-full max-w-6xl items-center px-4 py-4">
          <span className="font-sans text-[20px] font-bold leading-[28px] text-accent">
            GeniusArt
          </span>
        </div>
      </header>

      <section className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-16">
        <div className="max-w-xl">
          <p className="mb-4 text-[14px] font-medium leading-5 text-muted">
            Photographies d’événement
          </p>
          <h1 className="font-sans text-[36px] font-semibold leading-[52px]">
            Les beaux moments, retrouvés simplement.
          </h1>
          <p className="mt-6 max-w-lg text-[16px] leading-6 text-muted">
            Un espace élégant pour organiser vos événements et retrouver les photos qui comptent.
          </p>
          <Link href="/admin" className="button-primary mt-8">
            Accéder à mon espace
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <footer className="mx-auto w-full max-w-6xl border-t border-border px-4 pt-4 text-[14px] leading-5 text-muted">
        GeniusArt
      </footer>
    </main>
  );
}
