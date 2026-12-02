import type { ReactNode } from "react";

export function Shell({
  children,
  action,
  wide = false,
}: {
  children: ReactNode;
  action?: ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className={`mx-auto flex min-h-screen w-full flex-col px-5 py-8 ${wide ? "max-w-lg" : "max-w-md"}`}
    >
      <header className="mb-8 flex items-center justify-between gap-4 text-sm text-muted">
        <span className="font-medium tracking-wide">Virtual queue</span>
        {action}
      </header>
      <div className="flex flex-1 flex-col">{children}</div>
    </div>
  );
}

export function SetupNotice() {
  return (
    <Shell>
      <h1 className="text-3xl font-semibold tracking-tight">Connect Supabase</h1>
      <p className="mt-3 leading-6 text-muted">
        Copy .env.local.example to .env.local. For a local stack, run supabase
        start and paste the URL and keys from supabase status.
      </p>
    </Shell>
  );
}
