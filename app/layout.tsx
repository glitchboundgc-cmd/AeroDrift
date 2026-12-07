import type { Metadata } from "next";
import localFont from "next/font/local";
import { AuthSessionProvider } from "../components/auth/auth-session-provider";
import { ServiceWorkerRegistration } from "../components/pwa/service-worker-registration";
import { ThemeInitializer } from "../components/ui/theme-initializer";
import "./globals.css";

const dmSans = localFont({
  src: "./fonts/dm-sans-latin.woff2",
  variable: "--font-dm-sans",
  weight: "100 1000",
  display: "swap",
});

const playfairDisplay = localFont({
  src: "./fonts/playfair-display-latin.woff2",
  variable: "--font-playfair-display",
  weight: "400 900",
  display: "swap",
});

const geistMono = localFont({
  src: "./fonts/geist-mono-latin.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AeroDrift | Where winds and travel meet",
  description: "Flight search, saved traveler details, and booking history in one account.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${dmSans.variable} ${playfairDisplay.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <ThemeInitializer />
        <ServiceWorkerRegistration />
        <AuthSessionProvider>{children}</AuthSessionProvider>
      </body>
    </html>
  );
}
