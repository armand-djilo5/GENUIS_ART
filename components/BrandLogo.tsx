interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className = "" }: BrandLogoProps) {
  return (
    <span
      role="img"
      aria-label="GeniusArt"
      className={`inline-flex items-center gap-2 text-accent ${className}`}
    >
      <svg
        viewBox="0 0 40 40"
        className="h-9 w-9 shrink-0"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="20" cy="20" r="17" stroke="currentColor" strokeWidth="2.5" />
        <circle cx="17" cy="14" r="4" fill="currentColor" />
        <path
          d="M9.5 29c1-5 3.8-7.5 7.5-7.5 2.2 0 4 1 5.3 2.8M20 24.5l4.8 4.8 8-8"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="font-sans text-[20px] font-bold leading-7">GeniusArt</span>
    </span>
  );
}
