"use client";
import Req from "./Req";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, run } from "./api-client";

const NUMS = [
  ["submittedLimitWorkingHours", "Escalate if Submitted longer than (working hours)"],
  ["forwardedLimitHours", "Escalate if Forwarded but not accepted after (hours)"],
  ["acceptedLimitHours", "Escalate if Accepted but not visited after (hours)"],
  ["visitedLimitDays", "Escalate if Visited but not completed after (days)"],
  ["followUpForwardedHours", "Support follow-up: forwarded but not visited after (hours)"],
  ["autoCloseDays", "Auto-close completed referrals after (days)"],
  ["maxFileMb", "Maximum upload size (MB)"],
  ["workdayStartHour", "Working day starts (hour, IST)"],
  ["workdayEndHour", "Working day ends (hour, IST)"],
];

export default function SettingsForm({ settings, templates }) {
  const router = useRouter();
  const [s, setS] = useState(settings);
  const [t, setT] = useState(templates);
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const tpl = Object.fromEntries(t.map((x) => [x.key, { whatsappTemplate: x.whatsappTemplate, emailSubject: x.emailSubject }]));
    const ok = await run(() => api("/api/admin/settings", { method: "PUT", data: { settings: { ...Object.fromEntries(NUMS.map(([k]) => [k, Number(s[k])])), identityRequired: Boolean(s.identityRequired) }, templates: tpl } }), "Settings saved");
    setBusy(false);
    if (ok) router.refresh();
  };
  return (
    <form onSubmit={save} className="space-y-5">
      <section className="card card-pad">
        <h2 className="mb-3 text-sm font-semibold">Time limits and files</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {NUMS.map(([k, l]) => <div key={k}><label className="block"><span className="label">{l}<Req /></span><input type="number" required className="input" min={k === "workdayStartHour" ? 0 : 1} value={s[k]} onChange={(e) => { const val = e.target.value; setS((x) => ({ ...x, [k]: val })); }} /></label></div>)}
        </div>
        <p className="mt-2 text-xs text-slate-500">Working days are Monday to Saturday.</p>
      </section>
      <section className="card card-pad">
        <h2 className="mb-2 text-sm font-semibold">Photo and Aadhaar</h2>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={Boolean(s.identityRequired)} onChange={(e) => { const on = e.target.checked; setS((x) => ({ ...x, identityRequired: on })); }} /> Make the photo and Aadhaar of every employee and family member compulsory</label>
        <p className="mt-2 text-xs text-slate-500">Employees must add these at their next login, and approvals wait until they do. Turn this on only after app version 1.0.1 (build 12) is in both stores: older apps cannot add photos.</p>
      </section>
      <section className="card card-pad">
        <h2 className="mb-1 text-sm font-semibold">Notification templates</h2>
        <p className="mb-3 text-xs text-slate-500">WhatsApp messages use templates approved in MSG91. Leave blank to use the default name. Messages never include diagnosis or report contents.</p>
        <div className="overflow-x-auto">
          <table className="table stack">
            <thead><tr><th>Event</th><th>MSG91 WhatsApp template</th><th>Email subject (use {"{{no}}"}, {"{{name}}"}, {"{{hospital}}"})</th></tr></thead>
            <tbody>
              {t.map((x, i) => (
                <tr key={x.key}>
                  <td className="text-sm font-medium">{x.label}</td>
                  <td data-label="WhatsApp"><input className="input" aria-label={`${x.label}: WhatsApp template`} placeholder={x.defaultTemplate} value={x.whatsappTemplate} onChange={(e) => { const val = e.target.value; setT((cur) => cur.map((y, j) => (j === i ? { ...y, whatsappTemplate: val } : y))); }} /></td>
                  <td data-label="Email subject"><input className="input" aria-label={`${x.label}: email subject`} placeholder="Default subject" value={x.emailSubject} onChange={(e) => { const val = e.target.value; setT((cur) => cur.map((y, j) => (j === i ? { ...y, emailSubject: val } : y))); }} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save settings"}</button>
    </form>
  );
}
