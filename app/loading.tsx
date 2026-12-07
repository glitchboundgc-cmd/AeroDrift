import { PlaneLoader } from "../components/ui/plane-loader";

export default function Loading() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-canvas px-5 text-ink">
      <PlaneLoader size={160} label="Loading AeroDrift" />
      <p className="text-sm font-semibold text-muted">Getting your trip ready…</p>
    </main>
  );
}
