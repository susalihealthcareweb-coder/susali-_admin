"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ask } from "./Confirm";
import Icon from "./Icon";
import IdentityFields, { EMPTY_IDENTITY, identityProblem, uploadIdentity } from "./IdentityFields";
import { api, run } from "./api-client";

// Shown instead of the app until everyone on the card has a photo and Aadhaar.
export default function IdentityGate({ people }) {
  const router = useRouter();
  const [saved, setSaved] = useState([]);
  const isDone = (p) => p.done || saved.includes(p.id);
  const current = people.find((p) => !isDone(p));
  const [form, setForm] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const v = (current && form[current.id]) || EMPTY_IDENTITY;

  // `current` is empty once everyone is done, and these are still built on that render.
  const save = async (e) => {
    e.preventDefault();
    if (!current) return;
    const problem = identityProblem(v);
    if (problem) return setError(problem);
    setError("");
    setBusy(true);
    try {
      await api("/api/patient/identity", { method: "POST", data: { familyMemberId: current?.familyMemberId, ...(await uploadIdentity(v)) } });
      setSaved((x) => [...x, current?.id]);
      setForm({});
      router.refresh();
      window.scrollTo({ top: 0 });
    } catch (err) { setError(err.message); }
    setBusy(false);
  };
  const remove = async () => {
    if (!(await ask({ title: `Remove ${current?.name} from your card?`, message: "You can add them again later. Their past referrals stay on record.", confirmLabel: "Remove", danger: true }))) return;
    if (await run(() => api(`/api/patient/family/${current?.familyMemberId}`, { method: "DELETE" }), "Removed")) router.refresh();
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-3xl text-brand-900">Add photo and Aadhaar</h1>
        <p className="mt-1 text-sm text-slate-600">SUSALI needs a photo and the Aadhaar of everyone on your card before you continue.</p>
      </div>
      <ul className="flex flex-wrap gap-2">
        {people.map((p) => (
          <li key={p.id} className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ${isDone(p) ? "bg-brand-50 text-brand-700 ring-brand-200" : p === current ? "bg-gold-50 text-gold-800 ring-gold-300" : "bg-white text-slate-500 ring-[#e2d8c4]"}`}>
            {isDone(p) && <Icon name="check" size={12} strokeWidth={3} />}{p.name}{p.relation === "Self" ? " (you)" : ""}
          </li>
        ))}
      </ul>
      {current ? (
        <form key={current.id} onSubmit={save} className="card card-pad space-y-4">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-brand-900">{current.name}<span className="ml-2 font-sans text-sm font-normal text-slate-500">{current.relation === "Self" ? "You" : current.relation}</span></h2>
            {current.familyMemberId && <button type="button" className="btn-ghost btn-sm text-red-700" disabled={busy} onClick={remove}>Remove from card</button>}
          </div>
          <IdentityFields value={v} onChange={(x) => { setForm({ [current.id]: x }); setError(""); }} name={current.name} self={current.relation === "Self"} />
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button className="btn-primary w-full" disabled={busy}>{busy ? "Uploading…" : "Save"}</button>
        </form>
      ) : <p className="text-sm text-slate-600">All done. Opening SUSALI…</p>}
    </div>
  );
}
