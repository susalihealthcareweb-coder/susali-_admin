"use client";
import Req from "./Req";
import { useEffect, useState } from "react";
import Icon from "./Icon";
import { formatAadhaar, validAadhaar } from "@/lib/aadhaar";
import { uploadFile } from "./api-client";

export const EMPTY_IDENTITY = { photo: null, front: null, back: null, aadhaar: "", consent: false };

// What is still missing, in words, or "" when ready to save.
export function identityProblem(x) {
  if (!x.photo) return "Add a photo of the person.";
  if (!validAadhaar(x.aadhaar.replace(/\D/g, ""))) return "Enter the 12-digit Aadhaar number as printed on the card.";
  if (!x.front) return "Add a photo of the front of the Aadhaar card.";
  if (!x.consent) return "Tick the box to agree.";
  return "";
}

// Phone photos are large; a 1600 px JPG is plenty to read a card.
async function shrink(file) {
  try {
    const img = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    return new File([blob], "photo.jpg", { type: "image/jpeg" });
  } catch {
    if (["image/jpeg", "image/png"].includes(file.type)) return file;
    throw new Error("That photo could not be read. Choose a JPG or PNG.");
  }
}

// Uploads the photos and returns what the API expects.
export async function uploadIdentity(x, employeeId) {
  const send = async (f) => (f ? uploadFile(await shrink(f), { purpose: "identity", ...(employeeId ? { employeeId } : {}) }) : null);
  const [photoKey, frontKey, backKey] = await Promise.all([send(x.photo), send(x.front), send(x.back)]);
  return { aadhaar: x.aadhaar.replace(/\D/g, ""), photoKey, frontKey, backKey, consent: x.consent };
}

export default function IdentityFields({ value, onChange, name, self }) {
  const set = (k, v) => onChange({ ...value, [k]: v });
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Pick label={self ? "Your photo *" : "Their photo *"} hint="Clear face, no cap or mask" icon="user" file={value.photo} onPick={(f) => set("photo", f)} />
        <Pick label="Aadhaar front *" hint="All four corners visible" icon="folder" file={value.front} onPick={(f) => set("front", f)} />
        <Pick label="Aadhaar back" hint="Optional" icon="folder" file={value.back} onPick={(f) => set("back", f)} />
      </div>
      <label className="block"><span className="label">Aadhaar number<Req /></span>
        <input className="input max-w-xs text-base tabular-nums tracking-wider" inputMode="numeric" autoComplete="off" placeholder="0000 0000 0000" value={formatAadhaar(value.aadhaar)} onChange={(e) => set("aadhaar", e.target.value.replace(/\D/g, "").slice(0, 12))} />
      </label>
      <label className="flex items-start gap-2 text-sm text-slate-600">
        <input type="checkbox" className="mt-1" checked={value.consent} onChange={(e) => set("consent", e.target.checked)} />
        <span>{self ? "I agree" : `I agree, on behalf of ${name || "this person"},`} to SUSALI keeping this photo and Aadhaar to confirm who is being referred to a hospital. Only SUSALI administrators can see the Aadhaar.</span>
      </label>
    </div>
  );
}

function Pick({ label, hint, icon, file, onPick }) {
  const [url, setUrl] = useState(null);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return (
    <label className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed p-3 text-center transition focus-within:ring-2 focus-within:ring-gold-300 hover:border-gold-400 ${file ? "border-brand-300 bg-brand-50/40" : "border-[#e2d8c4] bg-white"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a local preview, not a served image */}
      {file && url ? <img src={url} alt={`${label} preview`} className="h-24 w-full rounded-lg object-contain" /> : <span className="grid h-24 w-full place-items-center text-gold-600"><Icon name={icon} size={26} /></span>}
      <span className="text-sm font-semibold text-brand-900">{label.replace(/ \*$/, "")}{/ \*$/.test(label) && <Req />}</span>
      <span className="text-xs text-slate-500">{file ? "Tap to change" : hint}</span>
      <input type="file" accept="image/*" className="sr-only" aria-label={label} onChange={(e) => { const f = e.target.files?.[0]; if (f) { setUrl(URL.createObjectURL(f)); onPick(f); } e.target.value = ""; }} />
    </label>
  );
}
