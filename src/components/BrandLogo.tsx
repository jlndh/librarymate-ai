import React from "react";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  showTag?: boolean;
}

export function BrandLogo({ size = "md", showTag = true }: BrandLogoProps) {
  const iconDim = size === "lg" ? "w-10 h-10" : size === "sm" ? "w-8 h-8" : "w-9 h-9";
  const textPrimary = size === "lg" ? "text-2xl" : "text-xl";
  const textSerif = size === "lg" ? "text-[25px]" : "text-[22px]";

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        className={`${iconDim} shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.12)]`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="lm-logo-bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4D8883" />
            <stop offset="100%" stopColor="#2B5450" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#lm-logo-bg)" />
        <rect
          x="2.75"
          y="2.75"
          width="58.5"
          height="58.5"
          rx="13.25"
          stroke="#FFFFFF"
          strokeOpacity="0.18"
          strokeWidth="1.5"
        />
        <path
          d="M14 23.5C14 21.8 15.3 20.5 17 20.5H27.5C29.9 20.5 31.8 22.1 32 24.4C32.2 22.1 34.1 20.5 36.5 20.5H47C48.7 20.5 50 21.8 50 23.5V43.5C50 45.1 48.7 46.3 47.1 46.2C42.8 45.9 36.2 46.2 32 48.5C27.8 46.2 21.2 45.9 16.9 46.2C15.3 46.3 14 45.1 14 43.5V23.5Z"
          fill="#FAF8F2"
        />
        <path d="M32 24.2V48.2" stroke="#477C78" strokeWidth="2" strokeLinecap="round" />
        <path
          d="M19 27.5H27.5M19 32.5H27.5M19 37.5H25.5"
          stroke="#477C78"
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M36.5 27.5H45M36.5 32.5H45M38.5 37.5H45"
          stroke="#477C78"
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M46.5 9.5L48.2 14.3L53 16L48.2 17.7L46.5 22.5L44.8 17.7L40 16L44.8 14.3L46.5 9.5Z"
          fill="#FCD34D"
        />
        <circle cx="38" cy="11.5" r="1.7" fill="#FDE68A" />
      </svg>

      <span className="inline-flex items-baseline gap-1">
        <span className={`font-sans font-extrabold tracking-tight ${textPrimary} text-[#477C78]`}>
          LIBRARY
        </span>
        <span className={`font-library-serif tracking-[0.14em] ${textSerif} text-[#333333] font-normal`}>
          MATE
        </span>
      </span>

      {showTag && (
        <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-[4px] bg-[#477C78]/12 border border-[#477C78]/25 text-[10px] font-bold tracking-wider text-[#2F5955]">
          AI
        </span>
      )}
    </span>
  );
}
