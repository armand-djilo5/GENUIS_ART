import Image from "next/image";

interface BrandLogoProps {
  className?: string;
}

// Pictogramme recadré depuis le vrai logo GeniusArt (fourni par l'utilisateur),
// fond rendu transparent. Remplace l'ancienne icône SVG dessinée à la main.
export function BrandLogo({ className = "" }: BrandLogoProps) {
  return (
    <span
      role="img"
      aria-label="GeniusArt"
      className={`inline-flex items-center gap-2 text-accent ${className}`}
    >
      <Image
        src="/brand/geniusart-icon.png"
        alt=""
        width={68}
        height={36}
        className="h-9 w-auto shrink-0"
        priority
      />
      <span className="font-sans text-[20px] font-bold leading-7">GeniusArt</span>
    </span>
  );
}
