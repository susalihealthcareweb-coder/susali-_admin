"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ask } from "./Confirm";
import Icon from "./Icon";
import { api, run } from "./api-client";

// Face photo loaded through a permission check and a short-lived link.
export function PersonPhoto({ personId, referralId, name, className = "h-16 w-16" }) {
  const [url, setUrl] = useState(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let live = true;
    api(`/api/identity?${referralId ? `referralId=${referralId}` : `personId=${personId}`}&kind=photo`).then((r) => live && setUrl(r.url)).catch(() => live && setMissing(true));
    return () => { live = false; };
  }, [personId, referralId]);
  if (missing) return null;
  return url
    // eslint-disable-next-line @next/next/no-img-element -- private signed link, must not go through the image cache
    ? <a href={url} target="_blank" rel="noopener noreferrer" className="shrink-0"><img src={url} alt={`Photo of ${name}`} className={`${className} rounded-xl object-cover ring-1 ring-gold-200`} /></a>
    : <span className={`${className} shrink-0 animate-pulse rounded-xl bg-slate-100`} />;
}

// Admins only: photo, Aadhaar images and the number (each look is recorded).
export function IdentityCard({ personId, name, relation, last4, hasBack }) {
  const router = useRouter();
  const [number, setNumber] = useState("");
  const show = async () => { const r = await run(() => api(`/api/identity?personId=${personId}&kind=number`)); if (r) setNumber(r.number.replace(/(\d{4})(?=\d)/g, "$1 ")); };
  const open = async (kind) => {
    const tab = window.open("", "_blank");
    const r = await run(() => api(`/api/identity?personId=${personId}&kind=${kind}`));
    if (r && tab) { tab.opener = null; tab.location = r.url; } else tab?.close();
  };
  const again = async () => {
    if (!(await ask({ title: `Ask ${name} to add these again?`, message: "The current photo and Aadhaar are deleted.", confirmLabel: "Delete and ask again", danger: true }))) return;
    if (await run(() => api(`/api/identity?personId=${personId}`, { method: "DELETE" }), "Deleted")) router.refresh();
  };
  return (
    <div className="flex gap-3 rounded-xl border border-[#efe7d6] p-3">
      {last4 ? <PersonPhoto personId={personId} name={name} className="h-20 w-20" /> : <span className="grid h-20 w-20 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-400"><Icon name="user" size={26} /></span>}
      <div className="min-w-0 flex-1 text-sm">
        <div className="font-medium">{name} <span className="text-xs font-normal text-slate-500">{relation}</span></div>
        {last4 ? (
          <>
            <div className="mt-0.5 tabular-nums text-slate-600">{number || `XXXX XXXX ${last4}`} {!number && <button className="link text-xs" onClick={show}>Show</button>}</div>
            <div className="mt-2 flex flex-wrap gap-1">
              <button className="btn-secondary btn-sm" onClick={() => open("front")}>Aadhaar front</button>
              {hasBack && <button className="btn-secondary btn-sm" onClick={() => open("back")}>Back</button>}
              <button className="btn-ghost btn-sm text-red-700" onClick={again}>Ask again</button>
            </div>
          </>
        ) : <div className="mt-0.5 text-slate-500">Not added yet</div>}
      </div>
    </div>
  );
}
