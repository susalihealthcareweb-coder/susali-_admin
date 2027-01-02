import { prisma } from "@/lib/prisma";
import { staffPage, qs } from "@/lib/page";
import { auditWhere } from "@/lib/audit-query";
import { PageHeader, Pagination } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Audit log" };

const ACTIONS = ["LOGIN", "LOGIN_FAILED", "CREATE", "UPDATE", "DEACTIVATE", "STATUS_CHANGE", "OVERRIDE", "REOPEN", "REASSIGN", "CHANGE_HOSPITAL", "FILE_UPLOAD", "FILE_VIEW", "FILE_DOWNLOAD", "FILE_DELETE", "BULK_UPLOAD", "REPORT_EXPORT", "SETTINGS_UPDATE", "CONSENT_GIVEN", "AUTO_CLOSE"];

export default async function Audit({ params, searchParams }) {
  const { base } = await staffPage(params, ["SUPER_ADMIN", "SUDO_ADMIN"]);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const where = auditWhere(sp);
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 50, take: 50 }),
    prisma.auditLog.count({ where }),
  ]);
  const actorIds = [...new Set(rows.map((r) => r.actorId).filter((x) => /^[a-f0-9]{24}$/.test(x || "")))];
  const [users, emps] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } }),
    prisma.employee.findMany({ where: { id: { in: actorIds } }, select: { id: true, fullName: true } }),
  ]);
  const names = Object.fromEntries([...users.map((u) => [u.id, u.name]), ...emps.map((e) => [e.id, e.fullName])]);
  return (
    <>
      <PageHeader title="Audit log" subtitle="Every create, update, status change, login and file access." />
      <form method="get" className="card card-pad mb-4 grid gap-3 sm:grid-cols-5">
        <div className="sm:col-span-2"><label className="block"><span className="label">Search (record id, user id, IP)</span><input className="input" name="q" defaultValue={sp.q} /></label></div>
        <div><label className="block"><span className="label">Action</span><select className="input" name="action" defaultValue={sp.action || ""}><option value="">All</option>{ACTIONS.map((a) => <option key={a}>{a}</option>)}</select></label></div>
        <div><label className="block"><span className="label">Entity</span><select className="input" name="entity" defaultValue={sp.entity || ""}><option value="">All</option>{["Referral", "Employee", "Company", "User", "Document", "Hospital", "Report", "Setting"].map((a) => <option key={a}>{a}</option>)}</select></label></div>
        <div className="flex items-end"><button className="btn-primary">Filter</button></div>
      </form>
      <div className="card overflow-x-auto">
        <table className="table stack">
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Details</th><th>IP</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td data-label="When" className="whitespace-nowrap text-xs">{fmtDateTime(r.createdAt)}</td>
                <td data-label="Who" className="text-xs"><div className="font-medium">{names[r.actorId] || r.actorId || "—"}</div><div className="text-slate-500">{r.actorRole}</div></td>
                <td data-label="Action" className="font-mono text-xs">{r.action}</td>
                <td data-label="Record" className="break-all text-xs xl:max-w-[11rem]">{r.entity}<div className="font-mono text-slate-500">{r.entity === "Referral" && r.entityId ? <a className="link" href={`${base}/referrals/${r.entityId}`}>{r.entityId}</a> : r.entityId}</div></td>
                <td data-label="Details" className="xl:max-w-[16rem]"><code className="line-clamp-3 break-all text-[11px] text-slate-600">{(r.after && readable(r.after)) || "—"}</code></td>
                <td data-label="IP" className="text-xs text-slate-500">{r.ipAddress || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pages={Math.max(1, Math.ceil(total / 50))} makeHref={(p) => `${base}/audit${qs(sp, { page: p })}`} />
    </>
  );
}

// "verifierNotes: null, lockedById: …" → "Verifier notes: Letter checked · Hospital: …" (empty values left out).
// Nested details (like the patient snapshot) read the same way, in brackets.
function readable(obj) {
  if (typeof obj !== "object" || obj === null) return String(obj);
  if (Array.isArray(obj)) return obj.map(readable).filter(Boolean).join(", ");
  return Object.entries(obj)
    .filter(([, v]) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && !v.length))
    .map(([k, v]) => {
      const label = k.replace(/Id$/, "").replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
      if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return `${label}: ${fmtDateTime(v)}`;
      if (typeof v !== "object") return `${label}: ${v}`;
      const inner = readable(v);
      return inner ? `${label}: ${Array.isArray(v) ? inner : `(${inner})`}` : null;
    })
    .filter(Boolean)
    .join(" · ");
}
