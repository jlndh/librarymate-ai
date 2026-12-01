"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Book } from "@/lib/types";
import { useLibrary } from "@/components/LibraryProvider";
import { ReaderShell } from "@/components/AppShell";
import AiAssistantWorkspace from "@/components/AiAssistantWorkspace";

function AiPageContent() {
  const {
    currentUser,
    allBooks,
    reserveBook,
    joinWaitlist,
    openQrTicket,
    refreshAll,
  } = useLibrary();
  const router = useRouter();
  const searchParams = useSearchParams();

  const bookIdParam = searchParams.get("book");
  const [contextBook, setContextBook] = useState<Book | null>(null);

  useEffect(() => {
    if (bookIdParam) {
      const found = allBooks.find((b) => b.id === bookIdParam) || null;
      setContextBook(found);
    } else {
      setContextBook(null);
    }
  }, [bookIdParam, allBooks]);

  if (!currentUser) return null;

  return (
    <AiAssistantWorkspace
      currentUser={currentUser}
      contextBook={contextBook}
      onClearContextBook={() => {
        setContextBook(null);
        router.replace("/ai");
      }}
      onSelectBook={(b) => router.push(`/books/${b.id}`)}
      onReserveBookDirect={async (b) => {
        await reserveBook(b);
      }}
      onJoinWaitlistDirect={async (b) => {
        await joinWaitlist(b);
      }}
      onOpenQrModal={(r) => openQrTicket(r)}
      onDataMutated={() => {
        refreshAll();
      }}
    />
  );
}

export default function AiPage() {
  return (
    <ReaderShell>
      <Suspense
        fallback={
          <div className="py-12 text-center text-xs text-[#666]">
            Đang mở Trợ lý LibraryMate AI...
          </div>
        }
      >
        <AiPageContent />
      </Suspense>
    </ReaderShell>
  );
}
