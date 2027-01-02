"use client";
import Req from "./Req";
import { ask } from "./Confirm";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Dialog from "./Dialog";
import { api, run } from "./api-client";
import { toast } from "./Toaster";
import { VisitFields } from "./CompanyForm";
import { GENDERS, BLOOD_GROUPS, MOBILE } from "@/lib/constants";
import { toInputDate } from "@/lib/format";

export function LogVisit({ companyId }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [visit, setVisit] = useState({ visitedAt: new Date().toISOString().slice(0, 16), remarks: "", latitude: null, longitude: null });
  const save = async () => {
    setBusy(true);
    const ok = await run(() => api(`/api/companies/${companyId}/visits`, { method: "POST", data: { ...visit, visitedAt: new Date(visit.visitedAt).toISOString() } }), "Visit logged");
    setBusy(false);
    if (ok) { setOpen(false); router.refresh(); }
  };
  return (
    <>
      <button className="btn-secondary" onClick={() => setOpen(true)}>Log visit</button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Log a visit" wide footer={<><button className="btn-secondary" onClick={() => setOpen(false)}>Back</button><button className="btn-primary" disabled={busy} onClick={save}>Save visit</button></>}>
        <VisitFields visit={visit} setVisit={setVisit} companyId={companyId} showPhoto />
      </Dialog>
    </>
  );
}

export function CompanyStatusToggle({ id, isActive }) {
  const router = useRouter();
  return (
    <button className={isActive ? "btn-ghost text-red-700" : "btn-secondary"} onClick={async () => {
      if (isActive && !(await ask({ title: "Deactivate this company?", message: "Its employees will not be able to raise referrals.", confirmLabel: "Deactivate", danger: true }))) return;
      if (await run(() => api(`/api/companies/${id}`, { method: "PATCH", data: { isActive: !isActive } }), isActive ? "Company deactivated" : "Company activated")) router.refresh();
    }}>{isActive ? "Deactivate" : "Activate"}</button>
  );
}

const EMPTY = { employeeCode: "", fullName: "", gender: "Male", dateOfBirth: "", mobile: "", email: "", aadhaarLast4: "", department: "", designation: "", bloodGroup: "", address: "", emergencyName: "", emergencyMobile: "" };

// Add or edit an employee. Outside a company page, pass `companies` and the
// person picks which company the employee belongs to.
export function EmployeeDialog({ companyId, companies, employee, trigger }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [company, setCompany] = useState(companyId || (companies?.length === 1 ? companies[0].id : ""));
  const [busy, setBusy] = useState(false);
  const [v, setV] = useState(() => (employee ? { ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, employee[k] ?? ""])), dateOfBirth: toInputDate(employee.dateOfBirth) } : EMPTY));
  const set = (k) => (e) => { const val = e.target.value; setV((x) => ({ ...x, [k]: val })); };
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    if (!employee && !company) { setBusy(false); return toast("Choose the company first.", "error"); }
    const ok = await run(() => api(employee ? `/api/employees/${employee.id}` : `/api/companies/${company}/employees`, { method: employee ? "PATCH" : "POST", data: v }), employee ? "Employee saved" : "Employee added");
    setBusy(false);
    if (ok) { setOpen(false); if (!employee) setV(EMPTY); router.refresh(); }
  };
  const F = (k, label, props = {}) => (
    <div className={props.full ? "sm:col-span-2" : ""}><label className="block"><span className="label">{label}{props.required && <Req />}</span><input className="input" value={v[k]} onChange={set(k)} {...props} full={undefined} /></label></div>
  );
  return (
    <>
      <span onClick={() => setOpen(true)}>{trigger || <button className="btn-primary">Add employee</button>}</span>
      <Dialog open={open} onClose={() => setOpen(false)} title={employee ? "Edit employee" : "Add employee"} wide footer={<><button className="btn-secondary" onClick={() => setOpen(false)}>Back</button><button className="btn-primary" form="f-emp" disabled={busy}>{busy ? "Saving…" : "Save"}</button></>}>
        <form id="f-emp" onSubmit={save} className="grid gap-3 sm:grid-cols-2">
          {!employee && !companyId && companies && (
            <div className="sm:col-span-2">
              <label className="block"><span className="label">Company<Req /></span>
              <select className="input" required value={company} onChange={(e) => setCompany(e.target.value)}>
                <option value="">Choose the company…</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></label>
            </div>
          )}
          {F("employeeCode", "Employee ID", { required: true })}
          {F("fullName", "Full name", { required: true })}
          <div><label className="block"><span className="label">Gender<Req /></span><select className="input" value={v.gender} onChange={set("gender")}>{GENDERS.map((g) => <option key={g}>{g}</option>)}</select></label></div>
          {F("dateOfBirth", "Date of birth", { required: true, type: "date", max: toInputDate(new Date()) })}
          {F("mobile", "Mobile (used for OTP login)", { required: true, inputMode: "numeric", maxLength: 13, pattern: MOBILE, title: "Enter a valid 10-digit mobile number." })}
          {F("email", "Email", { type: "email" })}
          {F("aadhaarLast4", "Aadhaar last 4 digits", { inputMode: "numeric", maxLength: 4, pattern: "\\d{4}", title: "Enter the last 4 digits." })}
          {F("department", "Department")}
          {F("designation", "Designation")}
          <div><label className="block"><span className="label">Blood group</span><select className="input" value={v.bloodGroup} onChange={set("bloodGroup")}><option value="">—</option>{BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}</select></label></div>
          {F("address", "Address", { full: true })}
          {F("emergencyName", "Emergency contact name")}
          {F("emergencyMobile", "Emergency contact mobile", { inputMode: "numeric", pattern: MOBILE, title: "Enter a valid 10-digit mobile number." })}
        </form>
      </Dialog>
    </>
  );
}

export function EmployeeStatusToggle({ id, isActive }) {
  const router = useRouter();
  return (
    <button className={`btn-ghost btn-sm ${isActive ? "text-red-700" : ""}`} onClick={async () => {
      if (isActive && !(await ask({ title: "Mark this employee inactive?", message: "They will not be able to log in or raise referrals.", confirmLabel: "Mark inactive", danger: true }))) return;
      if (await run(() => api(`/api/employees/${id}`, { method: "PATCH", data: { isActive: !isActive } }), isActive ? "Marked inactive" : "Reactivated")) router.refresh();
    }}>{isActive ? "Deactivate" : "Reactivate"}</button>
  );
}

// Excel/CSV bulk upload with a downloadable error report.
export function BulkUpload({ companyId }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    const form = new FormData();
    form.append("file", file);
    const res = await run(() => api(`/api/companies/${companyId}/employees/bulk`, { method: "POST", form }));
    setBusy(false);
    if (res) { setResult(res); router.refresh(); }
  };
  // `result` is empty until a file is uploaded, and the React compiler reads what this uses on every render.
  const downloadErrors = () => {
    const csv = ["Row,Employee ID,Error", ...(result?.errors || []).map((e) => [e.row, e.employeeCode, e.error].map((x) => `"${String(x ?? "").replace(/"/g, '""')}"`).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "employee-upload-errors.csv";
    a.click();
  };
  return (
    <>
      <button className="btn-secondary" onClick={() => { setResult(null); setOpen(true); }}>Bulk upload</button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Bulk upload employees" footer={<button className="btn-secondary" onClick={() => setOpen(false)}>Done</button>}>
        <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-slate-600">
          <li><a className="link" href={`/api/companies/${companyId}/employees/template`}>Download the Excel template</a>.</li>
          <li>Fill one employee per row. Dates as YYYY-MM-DD.</li>
          <li>Upload the .xlsx, or a .csv with the same column headings.</li>
        </ol>
        <label className={`btn-primary cursor-pointer ${busy ? "pointer-events-none opacity-50" : ""}`}>
          {busy ? "Checking rows…" : "Choose file"}
          <input type="file" className="hidden" accept=".xlsx,.csv" onChange={(e) => { upload(e.target.files[0]); e.target.value = ""; }} />
        </label>
        {result && (
          <div className="mt-4 rounded-lg bg-slate-50 p-3 text-sm">
            <p><b className="text-green-700">{result.saved}</b> saved, <b className={result.rejected ? "text-red-700" : ""}>{result.rejected}</b> rejected, of {result.total} rows.</p>
            {result.errors.length > 0 && (
              <>
                <ul className="mt-2 max-h-40 space-y-0.5 overflow-y-auto text-xs text-red-700">
                  {result.errors.slice(0, 50).map((e) => <li key={e.row}>Row {e.row}{e.employeeCode ? ` (${e.employeeCode})` : ""}: {e.error}</li>)}
                </ul>
                <button className="btn-secondary btn-sm mt-2" onClick={downloadErrors}>Download error report</button>
              </>
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}
