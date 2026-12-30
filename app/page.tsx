import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col bg-white text-ink">
      <header className="topbar">
        <div className="mx-auto flex w-full max-w-6xl items-center px-5 py-3">
          <BrandLogo />
        </div>
      </header>

      <section className="hero flex-1">
        <div className="hero__content appear !pb-24 text-center">
          <p className="mb-5 text-[16px] leading-6 text-white/75">Photographies d’événement</p>
          <h1 className="display mx-auto max-w-3xl text-[42px] leading-[1.08] sm:text-[72px]">
            Les beaux moments, retrouvés simplement.
          </h1>
          <p className="mx-auto mt-6 max-w-lg text-[17px] leading-7 text-white/80">
            Un espace élégant pour organiser vos événements et retrouver les photos qui comptent.
          </p>
          <Link href="/admin" className="lightbox__button lightbox__button--solid mt-9 font-medium">
            Accéder à mon espace
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <footer className="mx-auto w-full max-w-6xl px-5 py-5 text-center text-[14px] leading-5 text-muted">
        GeniusArt, communication et création graphique
      </footer>
    </main>
  );
}
