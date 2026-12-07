"use client";

import { useEffect, useState } from "react";

type PresenceState = "open" | "closed";

/**
 * Keeps a conditionally rendered overlay mounted for the exit animation.
 * The component should return null when `mounted` is false.
 */
export function usePresence(open: boolean, exitDuration = 190) {
  const [presence, setPresence] = useState({ lastOpen: open, exitVisible: false });

  // Adjust during render so a closing overlay stays mounted on the same frame
  // instead of briefly disappearing before the exit animation starts.
  if (presence.lastOpen !== open) {
    setPresence({ lastOpen: open, exitVisible: !open });
  }

  useEffect(() => {
    if (!presence.exitVisible || open) return;

    const timer = window.setTimeout(() => {
      setPresence((current) => ({ ...current, exitVisible: false }));
    }, exitDuration);
    return () => window.clearTimeout(timer);
  }, [exitDuration, open, presence.exitVisible]);

  return {
    mounted: open || presence.exitVisible,
    state: (open ? "open" : "closed") as PresenceState,
  };
}
