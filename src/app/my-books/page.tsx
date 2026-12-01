"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useLibrary } from "@/components/LibraryProvider";
import { ReaderShell } from "@/components/AppShell";
import StudentDashboardView from "@/components/StudentDashboardView";

export default function MyBooksPage() {
  const {
    currentUser,
    myReservations,
    myLoans,
    myWaitlists,
    mySavedBooks,
    myStats,
    openQrTicket,
    cancelReservation,
    renewLoan,
    toggleSaveBook,
  } = useLibrary();
  const router = useRouter();

  return (
    <ReaderShell>
      {!currentUser ? null : !myStats ? (
        <div className="space-y-5 animate-pulse">
          <div className="h-20 rounded-[5px] bg-[#F3F2EE] border border-[#E2DFD5]" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-24 rounded-[5px] bg-[#F8F7F3] border border-[#E6E3D8]"
              />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="h-52 rounded-[5px] bg-[#F8F7F3] border border-[#E6E3D8]" />
            <div className="h-52 rounded-[5px] bg-[#F8F7F3] border border-[#E6E3D8]" />
          </div>
        </div>
      ) : (
        <StudentDashboardView
          user={currentUser}
          reservations={myReservations}
          loans={myLoans}
          waitlists={myWaitlists}
          savedBooks={mySavedBooks}
          stats={myStats}
          onOpenQr={(r) => openQrTicket(r)}
          onCancelReservation={cancelReservation}
          onRenewLoan={renewLoan}
          onSelectBook={(b) => router.push(`/books/${b.id}`)}
          onToggleSave={toggleSaveBook}
        />
      )}
    </ReaderShell>
  );
}
