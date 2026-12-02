import Link from "next/link";

import { Shell } from "@/components/shell";

export default function Home() {
  return (
    <Shell>
      <h1 className="text-4xl font-semibold tracking-tight">Take a number without the buzzer.</h1>
      <p className="mt-4 leading-7 text-muted">
        Guests join on their own phone. The counter calls them when it is their turn.
      </p>
      <div className="mt-8 flex flex-col gap-3">
        <Link
          href="/q/buna-house"
          className="inline-flex h-12 items-center justify-center rounded-full bg-ink px-5 text-sm font-medium text-paper"
        >
          Join Buna House
        </Link>
        <Link
          href="/login"
          className="inline-flex h-12 items-center justify-center rounded-full border border-line bg-card px-5 text-sm font-medium"
        >
          Staff desk
        </Link>
      </div>
    </Shell>
  );
}
