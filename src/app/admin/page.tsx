"use client";

import React from "react";
import { useLibrary } from "@/components/LibraryProvider";
import { AdminShell } from "@/components/AppShell";
import LibrarianAdminView from "@/components/LibrarianAdminView";

export default function AdminPage() {
  const { allBooks, shelves, refreshAll, showToast } = useLibrary();

  return (
    <AdminShell>
      <LibrarianAdminView
        books={allBooks}
        shelves={shelves}
        onDataMutated={refreshAll}
        onNotify={showToast}
      />
    </AdminShell>
  );
}
