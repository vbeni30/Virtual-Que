import { GuestServiceWorker } from "@/components/guest-service-worker";

export default function GuestLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <GuestServiceWorker />
      {children}
    </>
  );
}