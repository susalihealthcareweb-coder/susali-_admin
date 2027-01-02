"use client";
import Req from "./Req";
import { MOBILE } from "@/lib/constants";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, run } from "./api-client";

export default function ProfileForm({ initial }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { const val = e.target.value; setV((x) => ({ ...x, [k]: val })); };
  return (
    <form className="card card-pad space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      if (await run(() => api("/api/patient/profile", { method: "PATCH", data: v }), "Profile saved")) router.refresh();
      setBusy(false);
    }}>
      <h2 className="text-sm font-semibold">Contact details you can change</h2>
      <div><label className="block"><span className="label">Email (optional)</span><input className="input" type="email" value={v.email} onChange={set("email")} /></label></div>
      <div><label className="block"><span className="label">Address<Req /></span><textarea required className="input" rows={2} value={v.address} onChange={set("address")} /></label></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="block"><span className="label">Emergency contact name<Req /></span><input required className="input" value={v.emergencyName} onChange={set("emergencyName")} /></label></div>
        <div><label className="block"><span className="label">Emergency contact mobile<Req /></span><input required className="input" inputMode="numeric" pattern={MOBILE} title="Enter a valid 10-digit mobile number." value={v.emergencyMobile} onChange={set("emergencyMobile")} /></label></div>
      </div>
      <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
    </form>
  );
}
