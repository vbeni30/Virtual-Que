"use client";

import { useEffect, useState } from "react";

import { LoginForm } from "./login-form";

export function LoginFormGate({ localInbox }: { localInbox: boolean }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
  }, []);

  if (!ready) {
    return <div className="mt-8 h-40" suppressHydrationWarning />;
  }

  return <LoginForm localInbox={localInbox} />;
}
