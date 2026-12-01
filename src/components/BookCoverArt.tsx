"use client";

import React, { useState } from "react";
import { Book } from "@/lib/types";

interface CoverPalette {
  bg: string;
  border: string;
  text: string;
  subtext: string;
}

const COVER_PALETTES: CoverPalette[] = [
  { bg: "#7A7B2E", border: "#B8B468", text: "#FFFDF2", subtext: "#E8E5B5" },
  { bg: "#EFE7CE", border: "#C4B48C", text: "#3C2F23", subtext: "#6E5A47" },
  { bg: "#2A1815", border: "#8B6B4A", text: "#F3DFC1", subtext: "#C7A987" },
  { bg: "#7E2821", border: "#D39B6A", text: "#FFF7EB", subtext: "#F0D3B5" },
  { bg: "#DCE5EC", border: "#8EA6B8", text: "#1B3448", subtext: "#45637A" },
  { bg: "#1F3A52", border: "#7FA1BE", text: "#F4F8FB", subtext: "#BFD3E4" },
  { bg: "#C49537", border: "#5E3A1C", text: "#23170D", subtext: "#4A311B" },
  { bg: "#23473B", border: "#8CB3A3", text: "#F2F9F6", subtext: "#BFE0D3" },
];

function getPaletteForBook(idOrSeed: string): CoverPalette {
  let hash = 0;
  for (let i = 0; i < idOrSeed.length; i++) {
    hash = (hash * 31 + idOrSeed.charCodeAt(i)) >>> 0;
  }
  return COVER_PALETTES[hash % COVER_PALETTES.length];
}

export function BookCoverArt({
  book,
  size = "md",
  onClick,
}: {
  book: {
    id: string;
    title: string;
    author: string;
    course_codes?: string;
    cover_url?: string | null;
    cover_emoji?: string;
    publish_year?: number;
  };
  size?: "xs" | "sm" | "md" | "lg";
  onClick?: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const pal = getPaletteForBook(book.id + book.title);

  const resolvedCoverUrl = book.cover_url
    ? book.cover_url.startsWith("/covers/")
      ? `/api${book.cover_url}`
      : book.cover_url
    : null;

  const sizeDimensions = {
    xs: "w-11 h-16",
    sm: "w-14 h-20",
    md: "w-full aspect-[2/3]",
    lg: "w-full aspect-[2/3]",
  }[size];

  const Tag = onClick ? "button" : "div";
  const showRealCover = Boolean(resolvedCoverUrl && !imgFailed);

  if (showRealCover) {
    return (
      <Tag
        type={onClick ? "button" : undefined}
        onClick={onClick}
        className={`book-cover-3d rounded-[3px] bg-[#EAE6D7] overflow-hidden relative block select-none transition hover:brightness-[1.03] ${
          onClick ? "cursor-pointer" : ""
        } ${sizeDimensions}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvedCoverUrl!}
          alt={book.title}
          loading="lazy"
          onError={() => setImgFailed(true)}
          onLoad={(e) => {
            // Open Library returns a 1x1 pixel gif when an ISBN has no cover
            if (e.currentTarget.naturalWidth <= 3) {
              setImgFailed(true);
            }
          }}
          className="w-full h-full object-cover block"
        />
        {/* Subtle physical spine crease overlay */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            boxShadow:
              "inset 5px 0 8px rgba(255,255,255,0.22), inset -1px 0 3px rgba(0,0,0,0.25)",
          }}
        />
      </Tag>
    );
  }

  // Fallback classic printed typographic cover if external image unavailable
  const padText = {
    xs: "p-1.5 text-[7px]",
    sm: "p-2 text-[9px]",
    md: "p-3 text-xs",
    lg: "p-5 text-sm",
  }[size];

  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      style={{ backgroundColor: pal.bg, color: pal.text }}
      className={`book-cover-3d rounded-[3px] text-left flex flex-col justify-between overflow-hidden select-none transition hover:brightness-[1.04] ${
        onClick ? "cursor-pointer" : ""
      } ${sizeDimensions} ${padText}`}
    >
      <div
        style={{ borderColor: pal.border }}
        className="w-full h-full border p-2 flex flex-col justify-between"
      >
        <div
          style={{ color: pal.subtext }}
          className="text-[8px] uppercase tracking-wider line-clamp-1 font-medium pl-0.5"
        >
          {book.author}
        </div>
        <div className="my-auto pl-0.5">
          <div
            className={`font-library-serif font-bold leading-snug ${
              size === "lg"
                ? "text-base line-clamp-4"
                : size === "md"
                ? "text-[12px] line-clamp-4"
                : "text-[8px] line-clamp-3"
            }`}
          >
            {book.title}
          </div>
        </div>
        {size !== "xs" && book.publish_year && (
          <div
            style={{ color: pal.subtext, borderColor: pal.border }}
            className="pt-1 border-t text-[9px] flex items-center justify-between pl-0.5"
          >
            <span className="truncate font-mono">
              {book.course_codes || "LIB"}
            </span>
            <span>{book.publish_year}</span>
          </div>
        )}
      </div>
    </Tag>
  );
}

export function StackBooksIcon({
  books,
  active = false,
}: {
  books: Book[];
  active?: boolean;
}) {
  const sample = books.slice(0, 3);
  const bLeft = sample[1] || sample[0];
  const bCenter = sample[0];
  const bRight = sample[2] || sample[0];

  if (!bCenter) {
    return (
      <div className="h-[74px] w-full rounded-[6px] bg-[#F3F0E6] border border-[#E5E0D0]" />
    );
  }

  return (
    <div
      className={`relative h-[74px] w-full rounded-[6px] border overflow-hidden flex items-end justify-center pb-1 transition ${
        active
          ? "bg-white/90 border-[#BDD5D2]"
          : "bg-[#F7F5EE] border-[#E8E4D8] group-hover:bg-[#F1EFE6]"
      }`}
    >
      <div className="relative h-16 w-24 flex items-end justify-center">
        {bLeft && (
          <div className="absolute left-1.5 bottom-0.5 -rotate-9 origin-bottom-left scale-[0.76] opacity-95">
            <BookCoverArt book={bLeft} size="xs" />
          </div>
        )}
        {bRight && (
          <div className="absolute right-1.5 bottom-0.5 rotate-9 origin-bottom-right scale-[0.76] opacity-95">
            <BookCoverArt book={bRight} size="xs" />
          </div>
        )}
        <div className="relative z-10 scale-[0.86] origin-bottom shadow-sm">
          <BookCoverArt book={bCenter} size="xs" />
        </div>
      </div>
    </div>
  );
}
