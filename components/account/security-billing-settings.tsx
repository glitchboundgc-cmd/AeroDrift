"use client";

import { Download, LockKeyhole, LockKeyholeOpen, Save, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { COUNTRY_OPTIONS } from "../../lib/profile-options";

type BillingAddress = {
  line1: string;
  line2: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
};

const EMPTY_ADDRESS: BillingAddress = {
  line1: "",
  line2: "",
  city: "",
  region: "",
  postalCode: "",
  country: "",
};

const inputClass = "mt-1.5 w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm text-ink outline-none transition focus:border-forest focus:ring-2 focus:ring-forest/15";

async function readError(response: Response, fallback: string) {
  const result = await response.json().catch(() => null) as { error?: string } | null;
  return result?.error || fallback;
}

export function SecurityBillingSettings({ initialPinConfigured }: { initialPinConfigured: boolean }) {
  const [pinConfigured, setPinConfigured] = useState(initialPinConfigured);
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [backupDownloaded, setBackupDownloaded] = useState(false);
  const [backupAcknowledged, setBackupAcknowledged] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [pinMessage, setPinMessage] = useState("");
  const [pinError, setPinError] = useState("");

  const [billingUnlocked, setBillingUnlocked] = useState(false);
  const [billingPin, setBillingPin] = useState("");
  const [billing, setBilling] = useState<BillingAddress>(EMPTY_ADDRESS);
  const [hasSavedAddress, setHasSavedAddress] = useState(false);
  const [billingBusy, setBillingBusy] = useState(false);
  const [billingError, setBillingError] = useState("");
  const [billingMessage, setBillingMessage] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const lockTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (lockTimer.current !== null) window.clearTimeout(lockTimer.current);
  }, []);

  const downloadPinBackup = () => {
    if (!/^\d{6}$/.test(newPin) || newPin !== confirmPin) {
      setPinError("Enter matching six-digit PINs before downloading the file.");
      return;
    }

    const contents = [
      "AeroDrift billing access PIN",
      "",
      `PIN: ${newPin}`,
      `Created: ${new Date().toLocaleString()}`,
      "",
      "Keep this file somewhere private. Anyone who finds it can unlock your saved billing address.",
      "AeroDrift stores only a protected PIN verifier, not this text file.",
    ].join("\n");
    const url = URL.createObjectURL(new Blob([contents], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "aerodrift-billing-pin.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setBackupDownloaded(true);
    setBackupAcknowledged(false);
    setPinError("");
    setPinMessage("The PIN backup file was downloaded. Confirm that you saved it privately to continue.");
  };

  const savePin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPinError("");
    setPinMessage("");
    if (!/^\d{6}$/.test(newPin) || newPin !== confirmPin) {
      setPinError("Enter matching six-digit PINs.");
      return;
    }
    if (!backupDownloaded || !backupAcknowledged) {
      setPinError("Download the PIN text file and confirm you saved it privately first.");
      return;
    }

    setPinBusy(true);
    try {
      const response = await fetch("/api/account/security/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          currentPin: pinConfigured ? currentPin : undefined,
          pin: newPin,
          confirmPin,
          backupDownloaded,
          backupAcknowledged,
        }),
      });
      if (!response.ok) throw new Error(await readError(response, "The billing PIN could not be saved."));

      setPinConfigured(true);
      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");
      setBackupDownloaded(false);
      setBackupAcknowledged(false);
      setPinMessage("Your billing PIN is set. Enter it below to view or edit your saved billing address.");
      await lockBilling(false);
    } catch (error) {
      setPinError(error instanceof Error ? error.message : "The billing PIN could not be saved.");
    } finally {
      setPinBusy(false);
    }
  };

  const lockBilling = async (announce = true) => {
    if (lockTimer.current !== null) window.clearTimeout(lockTimer.current);
    lockTimer.current = null;
    setBillingUnlocked(false);
    setBillingPin("");
    setBilling(EMPTY_ADDRESS);
    setBillingError("");
    setBillingMessage(announce ? "Billing details are locked." : "");
    setConfirmDelete(false);
    await fetch("/api/account/billing-address/verify", { method: "DELETE", cache: "no-store" }).catch(() => undefined);
  };

  const unlockBilling = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBillingBusy(true);
    setBillingError("");
    setBillingMessage("");
    try {
      const verifyResponse = await fetch("/api/account/billing-address/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ pin: billingPin }),
      });
      if (!verifyResponse.ok) throw new Error(await readError(verifyResponse, "The billing PIN could not be verified."));

      const access = await verifyResponse.json() as { expiresIn?: number };
      const addressResponse = await fetch("/api/account/billing-address", { cache: "no-store" });
      if (!addressResponse.ok) throw new Error(await readError(addressResponse, "Saved billing details could not be read."));
      const result = await addressResponse.json() as { address?: BillingAddress | null };
      setBilling(result.address || EMPTY_ADDRESS);
      setHasSavedAddress(Boolean(result.address));
      setBillingPin("");
      setBillingUnlocked(true);
      const expiresIn = Math.max(30, Math.min(300, access.expiresIn || 300));
      lockTimer.current = window.setTimeout(() => {
        setBillingUnlocked(false);
        setBilling(EMPTY_ADDRESS);
        setBillingMessage("Billing details were locked after five minutes.");
      }, expiresIn * 1000);
      setBillingMessage(result.address ? "Billing details unlocked for five minutes." : "No billing address is saved yet. Add one below.");
    } catch (error) {
      setBillingError(error instanceof Error ? error.message : "The billing address could not be unlocked.");
    } finally {
      setBillingBusy(false);
    }
  };

  const saveBilling = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBillingBusy(true);
    setBillingError("");
    setBillingMessage("");
    try {
      const response = await fetch("/api/account/billing-address", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ address: billing }),
      });
      if (!response.ok) throw new Error(await readError(response, "Billing details could not be saved."));
      setHasSavedAddress(true);
      setBillingMessage("Billing address saved in encrypted form.");
    } catch (error) {
      setBillingError(error instanceof Error ? error.message : "Billing details could not be saved.");
    } finally {
      setBillingBusy(false);
    }
  };

  const deleteBilling = async () => {
    setBillingBusy(true);
    setBillingError("");
    try {
      const response = await fetch("/api/account/billing-address", { method: "DELETE", cache: "no-store" });
      if (!response.ok) throw new Error(await readError(response, "The saved billing address could not be deleted."));
      setBilling(EMPTY_ADDRESS);
      setHasSavedAddress(false);
      setConfirmDelete(false);
      setBillingMessage("Saved billing address deleted.");
    } catch (error) {
      setBillingError(error instanceof Error ? error.message : "The saved billing address could not be deleted.");
    } finally {
      setBillingBusy(false);
    }
  };

  const canDownloadBackup = /^\d{6}$/.test(newPin) && newPin === confirmPin;

  return (
    <section className="mt-6 space-y-5" aria-label="Security and billing details">
      <section className="rounded-2xl border border-line bg-paper p-5 sm:p-6" aria-labelledby="billing-pin-title">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest/10 text-forest"><ShieldCheck aria-hidden="true" size={19} /></span>
          <div>
            <p className="eyebrow">Private details</p>
            <h2 id="billing-pin-title" className="mt-1 font-display text-xl font-bold tracking-[-0.04em] text-ink">
              {pinConfigured ? "Update billing PIN" : "Set a billing PIN"}
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-5 text-muted">
              Your PIN is required to unlock the saved billing address. The PIN is stored as a one-way verifier, and the address is encrypted in the account database.
            </p>
          </div>
        </div>

        <form onSubmit={savePin} className="mt-5 space-y-4">
          {pinConfigured && (
            <label className="block max-w-sm">
              <span className="text-xs font-bold text-ink">Current PIN</span>
              <input value={currentPin} onChange={(event) => setCurrentPin(event.target.value.replace(/\D/g, "").slice(0, 6))} type="password" inputMode="numeric" autoComplete="current-password" maxLength={6} required className={inputClass} aria-label="Current billing PIN" />
            </label>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-bold text-ink">New six-digit PIN</span>
              <input value={newPin} onChange={(event) => { setNewPin(event.target.value.replace(/\D/g, "").slice(0, 6)); setBackupDownloaded(false); setBackupAcknowledged(false); setPinMessage(""); }} type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} required className={inputClass} aria-label="New six-digit billing PIN" />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-ink">Confirm new PIN</span>
              <input value={confirmPin} onChange={(event) => { setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 6)); setBackupDownloaded(false); setBackupAcknowledged(false); setPinMessage(""); }} type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} required className={inputClass} aria-label="Confirm new billing PIN" />
            </label>
          </div>

          <div className="rounded-xl border border-line bg-canvas p-4">
            <p className="text-xs font-bold text-ink">PIN backup required</p>
            <p className="mt-1 text-xs leading-5 text-muted">The text file contains your PIN in plain text. Keep it somewhere private; anyone who finds it can unlock your billing address.</p>
            <button type="button" onClick={downloadPinBackup} disabled={!canDownloadBackup} className="btn-secondary mt-3 min-h-10 disabled:cursor-not-allowed disabled:opacity-50">
              <Download aria-hidden="true" size={15} /> Download PIN text file
            </button>
            {backupDownloaded && (
              <label className="mt-3 flex items-start gap-2 text-xs leading-5 text-ink">
                <input type="checkbox" checked={backupAcknowledged} onChange={(event) => setBackupAcknowledged(event.target.checked)} className="mt-1 accent-forest" />
                I downloaded the PIN file and saved it in a private place.
              </label>
            )}
          </div>

          <button type="submit" disabled={pinBusy || !backupDownloaded || !backupAcknowledged || !canDownloadBackup || (pinConfigured && currentPin.length !== 6)} className="btn-primary min-h-11 disabled:cursor-not-allowed disabled:opacity-50">
            <Save aria-hidden="true" size={15} /> {pinBusy ? "Saving…" : pinConfigured ? "Save new PIN" : "Set billing PIN"}
          </button>
          {pinError && <p role="alert" className="text-xs font-semibold text-danger">{pinError}</p>}
          {pinMessage && <p role="status" className="text-xs font-medium text-forest">{pinMessage}</p>}
        </form>
      </section>

      <section className="rounded-2xl border border-line bg-paper p-5 sm:p-6" aria-labelledby="saved-billing-title">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest/10 text-forest">
            {billingUnlocked ? <LockKeyholeOpen aria-hidden="true" size={19} /> : <LockKeyhole aria-hidden="true" size={19} />}
          </span>
          <div>
            <p className="eyebrow">Saved account detail</p>
            <h2 id="saved-billing-title" className="mt-1 font-display text-xl font-bold tracking-[-0.04em] text-ink">Billing address</h2>
            <p className="mt-1 max-w-xl text-xs leading-5 text-muted">Enter your PIN to view, update, or delete the address. The screen locks automatically after five minutes.</p>
          </div>
        </div>

        {!pinConfigured ? (
          <p className="mt-4 rounded-xl bg-surface-muted px-4 py-3 text-xs leading-5 text-muted">Set a billing PIN above to unlock this section and save an address.</p>
        ) : !billingUnlocked ? (
          <form onSubmit={unlockBilling} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="block w-full max-w-sm">
              <span className="text-xs font-bold text-ink">Billing PIN</span>
              <input value={billingPin} onChange={(event) => setBillingPin(event.target.value.replace(/\D/g, "").slice(0, 6))} type="password" inputMode="numeric" autoComplete="current-password" maxLength={6} required className={inputClass} aria-label="Billing PIN to unlock address" />
            </label>
            <button type="submit" disabled={billingBusy || billingPin.length !== 6} className="btn-secondary min-h-11 shrink-0 disabled:cursor-not-allowed disabled:opacity-50">
              <LockKeyhole aria-hidden="true" size={15} /> {billingBusy ? "Checking…" : "Unlock address"}
            </button>
          </form>
        ) : (
          <div className="mt-4">
            <form onSubmit={saveBilling} className="grid gap-3 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="text-xs font-bold text-ink">Address line 1</span>
                <input value={billing.line1} onChange={(event) => setBilling({ ...billing, line1: event.target.value })} autoComplete="address-line1" maxLength={120} required className={inputClass} />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-bold text-ink">Address line 2 <span className="font-normal text-muted">Optional</span></span>
                <input value={billing.line2} onChange={(event) => setBilling({ ...billing, line2: event.target.value })} autoComplete="address-line2" maxLength={120} className={inputClass} />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-ink">City</span>
                <input value={billing.city} onChange={(event) => setBilling({ ...billing, city: event.target.value })} autoComplete="address-level2" maxLength={80} required className={inputClass} />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-ink">State or region <span className="font-normal text-muted">Optional</span></span>
                <input value={billing.region} onChange={(event) => setBilling({ ...billing, region: event.target.value })} autoComplete="address-level1" maxLength={80} className={inputClass} />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-ink">Postal code</span>
                <input value={billing.postalCode} onChange={(event) => setBilling({ ...billing, postalCode: event.target.value })} autoComplete="postal-code" maxLength={24} required className={inputClass} />
              </label>
              <label className="block">
                <span className="text-xs font-bold text-ink">Country</span>
                <select value={billing.country} onChange={(event) => setBilling({ ...billing, country: event.target.value })} autoComplete="country" required className={inputClass}>
                  <option value="">Choose a country</option>
                  {COUNTRY_OPTIONS.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
                </select>
              </label>
              <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                <button type="submit" disabled={billingBusy} className="btn-primary min-h-11 disabled:cursor-not-allowed disabled:opacity-50">
                  <Save aria-hidden="true" size={15} /> {billingBusy ? "Saving…" : hasSavedAddress ? "Update billing address" : "Save billing address"}
                </button>
                <button type="button" onClick={() => { void lockBilling(); }} className="btn-secondary min-h-11">Lock details</button>
                {hasSavedAddress && !confirmDelete && (
                  <button type="button" onClick={() => setConfirmDelete(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-xs font-bold text-danger transition hover:bg-danger/5">
                    <Trash2 aria-hidden="true" size={14} /> Delete saved address
                  </button>
                )}
                {hasSavedAddress && confirmDelete && (
                  <span className="flex flex-wrap items-center gap-2 text-xs text-danger">
                    Delete this address?
                    <button type="button" onClick={() => { void deleteBilling(); }} disabled={billingBusy} className="font-bold underline">Yes, delete</button>
                    <button type="button" onClick={() => setConfirmDelete(false)} className="font-bold underline">Cancel</button>
                  </span>
                )}
              </div>
            </form>
          </div>
        )}

        {billingError && <p role="alert" className="mt-3 text-xs font-semibold text-danger">{billingError}</p>}
        {billingMessage && <p role="status" className="mt-3 text-xs font-medium text-forest">{billingMessage}</p>}
      </section>
    </section>
  );
}
