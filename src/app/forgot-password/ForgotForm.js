"use client";
import Req from "@/components/Req";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/components/api-client";
import OtpInput from "@/components/OtpInput";
import Icon from "@/components/Icon";

// Staff password reset: email → 6-digit code by SMS to the account's mobile →
// new password.
export default function ForgotForm() {
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [dev, setDev] = useState(false);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async (e) => {
    e?.preventDefault();
    setBusy(true); setError("");
    try {
      const r = await api("/api/auth/password/forgot", { method: "POST", data: { email } });
      setDev(Boolean(r.dev)); setWait(r.resendAfter || 30); setStep("code");
    } catch (err) { setError(err.message); }
    setBusy(false);
  };

  const reset = async (e) => {
    e.preventDefault();
    if (password !== confirm) { setError("The two passwords do not match."); return; }
    setBusy(true); setError("");
    try {
      await api("/api/auth/password/reset", { method: "POST", data: { email, otp, password } });
      setStep("done");
    } catch (err) { setError(err.message); }
    setBusy(false);
  };

  const err = error ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100">{error}</p> : null;

  if (step === "done") {
    return (
      <div className="space-y-4 text-center">
        <p className="rounded-lg bg-emerald-50 px-3 py-3 text-sm text-emerald-800">Your password has been changed. Log in with the new password.</p>
        <Link href="/login?mode=email" className="btn-primary w-full py-2.5">Go to log in</Link>
      </div>
    );
  }

  if (step === "email") {
    return (
      <form onSubmit={send} className="space-y-4">
        <label className="block"><span className="label">Your work email<Req /></span>
        <input className="input py-2.5 text-base" type="email" autoComplete="username" placeholder="you@company.com" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus /></label>
        <p className="text-xs text-slate-500">We&apos;ll send a 6-digit code by SMS to the mobile number on your SUSALI account.</p>
        {err}
        <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? "Sending code…" : "Send code"}</button>
        <p className="text-center text-sm"><Link href="/login?mode=email" className="link">Back to log in</Link></p>
      </form>
    );
  }

  return (
    <form onSubmit={reset} className="space-y-4">
      <div className="flex items-center justify-between text-sm">
        <span className="text-slate-600">If <b>{email}</b> has a SUSALI account, a code was sent to its mobile.</span>
        <button type="button" className="link shrink-0 text-xs" onClick={() => { setStep("email"); setError(""); setOtp(""); }}>Change</button>
      </div>
      <div>
        <span className="label" id="code-label">6-digit code<Req /></span>
        <OtpInput value={otp} onChange={(v) => { setOtp(v); setError(""); }} autoFocus error={Boolean(error)} disabled={busy} />
      </div>
      {dev && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">SMS codes are not active yet. Use the temporary code from SUSALI.</p>}
      <label className="block"><span className="label">New password<Req /></span>
        <div className="relative">
          <input className="input py-2.5 pr-11 text-base" type={show ? "text" : "password"} autoComplete="new-password" required minLength={8} maxLength={100} value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" onClick={() => setShow(!show)} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-400 hover:text-slate-700" aria-label={show ? "Hide password" : "Show password"}><Icon name={show ? "eyeOff" : "eye"} /></button>
        </div>
      </label>
      <label className="block"><span className="label">Type it again<Req /></span>
        <input className="input py-2.5 text-base" type={show ? "text" : "password"} autoComplete="new-password" required minLength={8} maxLength={100} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </label>
      <p className="text-xs text-slate-500">At least 8 characters.</p>
      {err}
      <button className="btn-primary w-full py-2.5" disabled={busy || otp.length !== 6 || password.length < 8}>{busy ? "Saving…" : "Set new password"}</button>
      <p className="text-center text-sm text-slate-500">
        Didn&apos;t get it?{" "}
        <button type="button" className="link disabled:cursor-default disabled:text-slate-400 disabled:no-underline" disabled={wait > 0 || busy} onClick={send}>{wait > 0 ? `Resend in ${wait}s` : "Resend code"}</button>
      </p>
    </form>
  );
}
