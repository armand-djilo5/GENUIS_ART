import Image from "next/image";

interface BrandLogoProps {
  className?: string;
}

// Logo officiel fourni par l'utilisateur (public/brand/logo.png, marges
// transparentes rognées), agrandi pour être très visible par l'admin et les invités.
export function BrandLogo({ className = "" }: BrandLogoProps) {
  return (
    <span
      role="img"
      aria-label="GeniusArt"
      className={`inline-flex items-center ${className}`}
    >
      <Image
        src="/brand/logo.png"
        alt="GeniusArt"
        width={1874}
        height={890}
        className="h-14 w-auto shrink-0 sm:h-20"
        priority
      />
    </span>
  );
}
