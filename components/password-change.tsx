"use client";
import { useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";

export function PasswordChange({ onChanged }: { onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get("currentPassword") || "");
    const newPassword = String(data.get("newPassword") || "");
    setError("");
    if (newPassword !== data.get("confirmPassword")) { setError("Die neuen Passwörter stimmen nicht überein."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentPassword, newPassword }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Passwort konnte nicht geändert werden.");
      form.reset();
      onChanged();
    } catch (e) { setError(e instanceof Error ? e.message : "Passwort konnte nicht geändert werden."); }
    finally { setBusy(false); }
  }
  return <section className="fek-stock-panel max-w-lg">
    <div className="flex items-center gap-3"><ShieldCheck className="text-signal shrink-0" size={24}/><h2 className="text-xl font-black">Passwort ändern</h2></div>
    <p className="mt-2 text-sm text-steel">Alle Sitzungen werden aus Sicherheitsgründen beendet. Melden Sie sich anschließend mit dem neuen Passwort an.</p>
    <form className="mt-5 grid gap-4" onSubmit={submit}>
      <label className="fek-form-label">Aktuelles Passwort<input name="currentPassword" type="password" autoComplete="current-password" required maxLength={256}/></label>
      <label className="fek-form-label">Neues Passwort (mind. 12 Zeichen)<input name="newPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={256}/></label>
      <label className="fek-form-label">Neues Passwort bestätigen<input name="confirmPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={256}/></label>
      {error && <p role="alert" className="text-sm font-bold text-red-600">{error}</p>}
      <button className="fek-action primary w-full" disabled={busy}>{busy ? "Wird gespeichert…" : "Passwort ändern"}</button>
    </form>
  </section>;
}
