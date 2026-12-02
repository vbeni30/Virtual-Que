"use client";

import { useActionState } from "react";

import { signIn, type SignInState } from "@/lib/actions/auth";

export function LoginForm() {
  const [state, action, pending] = useActionState<SignInState, FormData>(
    signIn,
    null,
  );

  return (
    <form action={action} className="mt-8 flex flex-col gap-4">
      <label className="flex flex-col gap-2 text-sm font-medium">
        Email
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          defaultValue="host@example.com"
          className="h-12 rounded-2xl border border-line bg-card px-4 text-base font-normal outline-none focus:border-ink"
        />
      </label>
      <label className="flex flex-col gap-2 text-sm font-medium">
        Password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          defaultValue="host-demo-pass"
          className="h-12 rounded-2xl border border-line bg-card px-4 text-base font-normal outline-none focus:border-ink"
        />
      </label>
      {state?.error ? (
        <p className="text-sm text-pine-deep" role="alert">
          {state.error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="mt-2 inline-flex h-12 items-center justify-center rounded-full bg-ink px-5 text-sm font-medium text-paper disabled:opacity-50"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-sm leading-6 text-muted">
        Local demo account: host@example.com / host-demo-pass
      </p>
    </form>
  );
}
