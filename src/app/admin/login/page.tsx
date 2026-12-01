"use client";

import React from "react";
import AuthView from "@/components/AuthView";
import { useLibrary } from "@/components/LibraryProvider";

export default function AdminLoginPage() {
  const { loginUser } = useLibrary();

  return (
    <AuthView
      portal="ADMIN"
      onAuthenticated={(user) => {
        loginUser(user);
        window.location.replace("/admin");
      }}
    />
  );
}
