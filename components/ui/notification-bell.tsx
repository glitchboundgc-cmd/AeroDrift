"use client";

import { Bell, Check } from "lucide-react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";

const syncSubscription = async (subscription: PushSubscription, method: "POST" | "DELETE") => {
  const response = await fetch("/api/push-subscriptions", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(method === "POST" ? subscription.toJSON() : { endpoint: subscription.endpoint }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Push notification settings could not be saved.");
};

const decodeVapidKey = (key: string) => {
  const base64 = key.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")), (character) => character.charCodeAt(0));
};

const getPushErrorMessage = (error: unknown) => {
  const message = error instanceof Error ? error.message : "";
  const permissionDenied = error instanceof Error && (
    error.name === "NotAllowedError" || /registration failed.*permission denied/i.test(message)
  );
  if (
    permissionDenied
    && typeof window !== "undefined"
    && "Notification" in window
    && Notification.permission === "granted"
  ) {
    return "Your browser blocked push registration even though notifications are allowed. Private or incognito windows may block web push. Open AeroDrift in a regular browser window and retry.";
  }
  return message || "Flight reminders could not be enabled.";
};

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState("");
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>("default");
  const { status } = useSession();
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";

  useEffect(() => {
    if (!open) return;
    const updatePermission = () => {
      if ("Notification" in window) setNotificationPermission(Notification.permission);
    };
    updatePermission();
    window.addEventListener("focus", updatePermission);
    document.addEventListener("visibilitychange", updatePermission);
    return () => {
      window.removeEventListener("focus", updatePermission);
      document.removeEventListener("visibilitychange", updatePermission);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open || status !== "authenticated" || !("serviceWorker" in navigator)) return;
    let active = true;
    navigator.serviceWorker.getRegistration("/sw.js")
      .then(async (registration) => {
        const subscription = await registration?.pushManager.getSubscription();
        if (!subscription) return;
        await syncSubscription(subscription, "POST");
        if (active) setSubscribed(true);
      })
      .catch((error: unknown) => {
        if (active) setPushError(error instanceof Error ? error.message : "Push notification status could not be loaded.");
      });
    return () => { active = false; };
  }, [open, status]);

  const enablePush = async () => {
    setPushError("");
    setPushBusy(true);
    try {
      if (status !== "authenticated") throw new Error("Sign in to enable flight reminders.");
      if (!vapidPublicKey) throw new Error("Flight reminders are not configured on this deployment.");
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        throw new Error("This browser does not support web push notifications.");
      }

      const permission = Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
      setNotificationPermission(permission);
      if (permission !== "granted") {
        throw new Error(permission === "denied"
          ? "Notifications are blocked for this site. Change this site's notification permission in your browser settings, then return and retry."
          : "Allow notifications in your browser to receive flight reminders.");
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      const subscription = await registration.pushManager.getSubscription()
        || await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeVapidKey(vapidPublicKey),
        });
      await syncSubscription(subscription, "POST");
      setSubscribed(true);
    } catch (error) {
      setPushError(getPushErrorMessage(error));
    } finally {
      setPushBusy(false);
    }
  };

  const disablePush = async () => {
    setPushError("");
    setPushBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration("/sw.js");
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await syncSubscription(subscription, "DELETE");
        await subscription.unsubscribe();
      }
      setSubscribed(false);
    } catch (error) {
      setPushError(error instanceof Error ? error.message : "Flight reminders could not be disabled.");
    } finally {
      setPushBusy(false);
    }
  };

  return (
    <div className="relative">
      <button type="button" aria-label="Notifications" aria-expanded={open} aria-controls="notification-panel"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink transition hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest">
        <Bell aria-hidden="true" size={18} />
      </button>
      {open && (
        <section id="notification-panel" aria-label="Notifications"
          className="absolute right-0 top-12 z-[60] w-[min(21rem,calc(100vw-2rem))] animate-dropdown rounded-xl border border-line bg-paper p-4 text-ink shadow-xl">
          <div className="flex items-center gap-2">
            {subscribed
              ? <Check aria-hidden="true" size={16} className="text-success" />
              : <Bell aria-hidden="true" size={16} className="text-forest" />}
            <h2 className="text-sm font-bold">Flight reminders</h2>
          </div>
          <p className="mt-2 text-xs leading-5 text-muted">
            {subscribed
              ? "We’ll send one browser notification on your flight’s departure day, up to three hours before takeoff."
              : "Enable web push to receive a reminder on your flight’s departure day."}
          </p>
          {!subscribed && notificationPermission === "denied" && !pushError && (
            <p role="status" className="mt-2 text-xs leading-5 text-danger">
              Notifications are blocked for this site. Update the permission in your browser settings, return here, and retry.
            </p>
          )}
          {status === "unauthenticated" ? (
            <Link href="/Login" className="btn-secondary mt-3 min-h-9 w-full justify-center text-xs">Sign in to enable reminders</Link>
          ) : status === "loading" ? (
            <p role="status" className="mt-3 text-xs text-muted">Checking your account…</p>
          ) : (
            <button
              type="button"
              onClick={() => void (subscribed ? disablePush() : enablePush())}
              disabled={pushBusy}
              className="btn-secondary mt-3 min-h-9 w-full justify-center text-xs disabled:opacity-60"
            >
              {pushBusy ? "Saving…" : subscribed ? "Turn off reminders on this browser" : notificationPermission === "denied" ? "Retry enabling notifications" : "Enable flight reminders"}
            </button>
          )}
          {pushError && <p role="alert" className="mt-2 text-xs leading-5 text-danger">{pushError}</p>}
        </section>
      )}
    </div>
  );
}
