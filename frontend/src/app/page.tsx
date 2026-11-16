"use client";

import { useEffect, useState } from "react";
import { KanbanBoard } from "@/components/KanbanBoard";
import { LoginForm } from "@/components/LoginForm";
import { fetchCurrentUser, logout } from "@/lib/auth";

export default function Home() {
  // undefined = still checking the session, null = signed out
  const [user, setUser] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    fetchCurrentUser().then(setUser);
  }, []);

  const handleLogout = async () => {
    await logout();
    setUser(null);
  };

  if (user === undefined) {
    return null;
  }
  if (user === null) {
    return <LoginForm onLogin={setUser} />;
  }
  return <KanbanBoard onLogout={handleLogout} />;
}
