"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { downloadTicketPdf } from "../../lib/download-ticket-pdf";
import type { TicketPdfData } from "../../lib/ticket-types";
import { PlaneLoader } from "../ui/plane-loader";

type DownloadItineraryButtonProps = {
  ticket: TicketPdfData;
  label?: string;
};

export function DownloadItineraryButton({
  ticket,
  label = "Download ticket (PDF)",
}: DownloadItineraryButtonProps) {
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState("");

  const handleDownload = async () => {
    if (isDownloading) return;
    setError("");
    setIsDownloading(true);

    try {
      await downloadTicketPdf(ticket);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "The ticket PDF could not be downloaded.");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div>
      <button
        type="button"
        onClick={() => { void handleDownload(); }}
        disabled={isDownloading}
        className="btn-secondary"
      >
        {isDownloading ? (
          <PlaneLoader size={22} decorative />
        ) : (
          <Download aria-hidden="true" size={15} />
        )}
        {isDownloading ? "Preparing PDF…" : label}
      </button>
      {error && <p role="alert" className="mt-2 max-w-sm text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}
