"use client";

import { Download } from "lucide-react";
import { useEffect, useState } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export function PwaInstallButton() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstallPrompt(null);
      setStatus("AeroDrift is installed on this device.");
    };

    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const install = async () => {
    if (!installPrompt) return;

    const prompt = installPrompt;
    setInstallPrompt(null);
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      setStatus(outcome === "accepted"
        ? "AeroDrift is being installed."
        : "Installation was cancelled.");
    } catch (error) {
      setStatus(error instanceof Error
        ? `Installation could not start: ${error.message}`
        : "Installation could not start. Use your browser's install option instead.");
    }
  };

  return (
    <div className="mt-6">
      {installPrompt ? (
        <button type="button" onClick={install} className="btn-primary">
          Install AeroDrift
          <Download aria-hidden="true" size={15} />
        </button>
      ) : (
        <p className="max-w-xl text-xs leading-5 text-muted">
          If no install button appears, open your browser menu and choose <strong>Install AeroDrift</strong> when available.
        </p>
      )}
      {status && <p role="status" className="mt-3 text-sm text-muted">{status}</p>}
    </div>
  );
}
