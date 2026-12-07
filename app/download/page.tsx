import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Download, Monitor } from "lucide-react";
import appIcon from "../icon.png";
import { PwaInstallButton } from "../../components/pwa/pwa-install-button";
import { SiteFooter } from "../../components/ui/site-footer";
import { SiteHeader } from "../../components/ui/site-header";

export default function DownloadPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <SiteHeader active="download" />
      <main className="flex-1">
        <section className="mx-auto w-full max-w-[1240px] px-5 py-12 sm:px-8 sm:py-16 lg:py-24">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)] lg:items-center lg:gap-16">
            <div className="max-w-3xl">
              <div className="flex items-center gap-4">
                <Image src={appIcon} alt="AeroDrift app icon" width={64} height={64} className="rounded-2xl shadow-sm" priority />
                <p className="eyebrow">Installable web app · PC first</p>
              </div>
              <h1 className="mt-6 max-w-2xl font-display text-4xl font-bold leading-[1.05] tracking-[-0.06em] text-ink sm:text-5xl lg:text-6xl">
                AeroDrift on your PC
              </h1>
              <p className="mt-5 max-w-2xl text-sm leading-6 text-muted sm:text-base sm:leading-7">
                Install the web app from a supported browser for a focused, app-style desktop experience. Windows is first; Android and iOS can follow later.
              </p>
              <div role="status" className="mt-7 max-w-2xl rounded-2xl border border-line bg-paper p-5 sm:p-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint text-forest">
                    <Monitor aria-hidden="true" size={19} />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-ink">This is a PWA, not a Windows .exe</p>
                    <p className="mt-1 text-xs leading-5 text-muted">
                      The installed app uses the live web service and needs an internet connection for bookings and account features. A separate .exe is not available yet.
                    </p>
                  </div>
                </div>
              </div>
              <PwaInstallButton />
              <div className="mt-5">
                <Link href="/" className="btn-primary">
                  Open AeroDrift
                  <ArrowRight aria-hidden="true" size={15} />
                </Link>
              </div>
            </div>

            <aside className="rounded-2xl border border-line bg-paper p-6 sm:p-8">
              <p className="eyebrow">Release order</p>
              <h2 className="mt-3 font-display text-2xl font-bold tracking-[-0.04em] text-ink sm:text-3xl">
                PC first. Native apps later.
              </h2>
              <ol className="mt-6 space-y-5">
                <li className="flex gap-4">
                  <span className="font-mono text-xs font-bold text-coral">01</span>
                  <div>
                    <p className="text-sm font-bold text-ink">Install the PC web app</p>
                    <p className="mt-1 text-xs leading-5 text-muted">Use the browser install prompt when available to test AeroDrift on desktop.</p>
                  </div>
                </li>
                <li className="flex gap-4 border-t border-line pt-5">
                  <span className="font-mono text-xs font-bold text-muted">02</span>
                  <div>
                    <p className="text-sm font-bold text-ink">Windows .exe, Android, and iOS</p>
                    <p className="mt-1 text-xs leading-5 text-muted">Separate native packages come after the web app and PC PWA are tested.</p>
                  </div>
                </li>
              </ol>
              <p className="mt-6 flex items-center gap-2 border-t border-line pt-5 text-xs leading-5 text-muted">
                <Download aria-hidden="true" size={15} className="shrink-0 text-forest" />
                PWA updates arrive through the website; a signed desktop updater is a separate future feature.
              </p>
            </aside>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
