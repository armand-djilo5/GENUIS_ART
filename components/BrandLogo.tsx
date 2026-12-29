import Image from "next/image";

interface BrandLogoProps {
  className?: string;
}

// Logo officiel fourni par l'utilisateur (public/brand/image.png), affiché tel
// quel et agrandi pour être très visible par l'admin et les invités.
export function BrandLogo({ className = "" }: BrandLogoProps) {
  return (
    <span
      role="img"
      aria-label="GeniusArt"
      className={`inline-flex items-center ${className}`}
    >
      <Image
        src="/brand/image.png"
        alt="GeniusArt"
        width={1307}
        height={924}
        className="h-12 w-auto shrink-0 sm:h-16"
        priority
      />
    </span>
  );
}
