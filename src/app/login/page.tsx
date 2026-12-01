"use client";

import React from "react";
import AuthView from "@/components/AuthView";
import { useLibrary } from "@/components/LibraryProvider";

export default function LoginPage() {
  const { loginUser } = useLibrary();

  return (
    <AuthView
      portal="USER"
      onAuthenticated={(user) => {
        loginUser(user);
        window.location.replace("/");
      }}
    />
  );
}
