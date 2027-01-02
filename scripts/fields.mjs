// Required fields: for every form the website and app send, leave out each compulsory
// field (missing, empty and only spaces) and expect a clear refusal naming it. Optional
// fields left empty must still save. Run through: npm run test:e2e (susali_test only).
const BASE = process.argv[2] || "http://localhost:3200";
const OTP = process.env.DEV_OTP || "123456";
let fails = 0;
const check = (label, ok, info) => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : "  → " + String(JSON.stringify(info)).slice(0, 400)}`); };
const rnd = () => String(Math.floor(Math.random() * 1e9)).padStart(9, "0");
const mob = () => "7" + rnd();
async function call(token, path, method = "GET", data) {
  const res = await fetch(BASE + path, { method, headers: { ...(data ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: data ? JSON.stringify(data) : undefined });
  return { status: res.status, ...(await res.json().catch(() => ({}))) };
}
const login = async (email, password = "Demo@1234") => (await call(null, "/api/mobile/auth/login", "POST", { email, password })).token;
const su = await login("admin@susali.in", process.env.SEED_ADMIN_PASSWORD || "ChangeMe@123");
const [sp, cm, ht] = await Promise.all(["support@susali.in", "cm@susali.in", "hospital@susali.in"].map((e) => login(e)));
await call(null, "/api/auth/otp/send", "POST", { mobile: "9010561998" });
const pt = (await call(null, "/api/mobile/auth/otp", "POST", { mobile: "9010561998", otp: OTP })).token;
check("everyone signs in", su && sp && cm && ht && pt);

// Words a person should never see in an error.
const TECHNICAL = /invalid input|expected|received|undefined|null|regex|zod|NaN|invalid id|[a-z][A-Z][a-z]/;
async function required(form, token, path, method, good, fields) {
  const bad = [];
  for (const [key, blanks] of Object.entries(fields)) {
    for (const blank of blanks || [undefined, "", "   "]) {
      const r = await call(token, path, method, { ...good(), [key]: blank });
      const how = `${key}=${JSON.stringify(blank)}`;
      if (r.status !== 400) bad.push(`${how} → ${r.status}`);
      else if (!r.error || TECHNICAL.test(r.error)) bad.push(`${how} says "${r.error}"`);
    }
  }
  check(`${form}: each of ${Object.keys(fields).length} compulsory fields is enforced with a clear message`, !bad.length, bad);
}
const PICK = [undefined, "", "Nonsense"]; // choices
const ID = [undefined, ""]; // chosen from a list

const co = (await call(cm, "/api/companies")).rows.find((c) => c.isActive);
const [deps, hosps, clusters] = await Promise.all(["departments", "hospitals", "clusters"].map(async (t) => (await call(su, `/api/admin/${t}`)).rows));
const person = () => ({ employeeCode: "FLD" + rnd(), fullName: "QA Field Check", gender: "Male", dateOfBirth: "1990-01-01", mobile: mob() });

await required("Registration", null, "/api/auth/register", "POST", () => ({ ...person(), companyId: co.id, department: "Stores", designation: "Clerk", address: "1 Test Road", emergencyName: "QA", emergencyMobile: "9876500009", otp: "000000", consent: true }),
  { companyId: ID, employeeCode: null, fullName: null, gender: PICK, dateOfBirth: ID, mobile: null, department: null, designation: null, address: null, emergencyName: null, emergencyMobile: null, otp: null, consent: [undefined, false] });
await required("App registration", null, "/api/mobile/auth/register", "POST", () => ({ ...person(), companyId: co.id, department: "Stores", designation: "Clerk", address: "1 Test Road", emergencyName: "QA", emergencyMobile: "9876500009", otp: "000000", consent: true }),
  { companyId: ID, employeeCode: null, fullName: null, gender: PICK, dateOfBirth: ID, mobile: null, department: null, designation: null, address: null, emergencyName: null, emergencyMobile: null, otp: null, consent: [undefined, false] });
await required("Add employee", cm, `/api/companies/${co.id}/employees`, "POST", person, { employeeCode: null, fullName: null, gender: PICK, dateOfBirth: ID, mobile: null });
let r = await call(cm, `/api/companies/${co.id}/employees`, "POST", { ...person(), email: "", department: "", bloodGroup: "", address: "", emergencyMobile: "", aadhaarLast4: "" });
check("Add employee: optional fields can stay empty", r.status === 201, r);

await required("Family member", pt, "/api/patient/family", "POST", () => ({ fullName: "QA Field Kid", relation: "Son", gender: "Male", dateOfBirth: "2015-01-01" }), { fullName: null, relation: PICK, gender: PICK, dateOfBirth: ID });
const company = () => ({ name: "QA Field Co " + rnd(), address: "1 Test Road", city: "Hyderabad", state: "Telangana", pincode: "500001", clusterId: clusters[0].id, visit: { visitedAt: new Date().toISOString() } });
await required("Add company", su, "/api/companies", "POST", company, { name: null, address: null, city: null, state: null, pincode: null, clusterId: ID });
await required("Log visit", cm, `/api/companies/${co.id}/visits`, "POST", () => ({ visitedAt: new Date().toISOString() }), { visitedAt: ID });
const user = () => ({ name: "QA Field User", email: `qa-field-${rnd()}@susali.test`, mobile: mob(), role: "SUPPORT", password: "Demo@1234" });
await required("Add staff user", su, "/api/admin/users", "POST", user, { name: null, email: null, mobile: null, role: PICK, password: [undefined, "", "short"] });
await required("Cluster Manager user", su, "/api/admin/users", "POST", () => ({ ...user(), role: "CLUSTER_MANAGER", clusterIds: [clusters[0].id] }), { clusterIds: [undefined, []] });
await required("Hospital user", su, "/api/admin/users", "POST", () => ({ ...user(), role: "HOSPITAL_USER", hospitalId: hosps[0].id }), { hospitalId: ID });
const code = () => "Q" + rnd();
await required("Cluster", su, "/api/admin/clusters", "POST", () => ({ name: "QA Field", code: code() }), { name: null, code: null });
await required("Hospital", su, "/api/admin/hospitals", "POST", () => ({ name: "QA Field", code: code(), address: "1 Test Road", city: "Hyderabad", state: "Telangana", pincode: "500001", phone: "04012345678", email: "qa@susali.test" }), { name: null, code: null, address: null, city: null, state: null, pincode: null, phone: null, email: null });
for (const t of ["dispensaries", "superintendent-hospitals", "departments"]) await required(t, su, `/api/admin/${t}`, "POST", () => ({ name: "QA Field" }), { name: null });
const settings = (await call(su, "/api/admin/settings")).settings;
const LIMITS = ["submittedLimitWorkingHours", "forwardedLimitHours", "acceptedLimitHours", "visitedLimitDays", "followUpForwardedHours", "autoCloseDays", "maxFileMb", "workdayStartHour", "workdayEndHour"];
{
  const bad = [];
  for (const k of LIMITS) for (const blank of ["", null, undefined]) { const x = await call(su, "/api/admin/settings", "PUT", { settings: { ...settings, [k]: blank } }); if (x.status !== 400 || TECHNICAL.test(x.error || "")) bad.push(`${k}=${blank} → ${x.status} ${x.error || ""}`); }
  check("Settings: an empty limit is refused, never saved as 0", !bad.length, bad);
  await call(su, "/api/admin/settings", "PUT", { settings });
}

// ---------- A referral from start to finish: each step's own compulsory fields ----------
const dep = deps.find((d) => d.name === "Cardiology");
const draft = async (data) => (await call(pt, "/api/referrals", "POST", data)).referral.id;
for (const [what, data, word] of [["letter number", { departmentId: dep.id }, /letter number/i], ["letter number (spaces)", { departmentId: dep.id, referralLetterNo: "   " }, /letter number/i], ["department", { referralLetterNo: "FLD/1" }, /department/i]]) {
  const id = await draft(data);
  r = await call(pt, `/api/referrals/${id}/submit`, "POST", {});
  check(`Referral: cannot submit without the ${what}`, r.status === 400 && word.test(r.error), r);
  await call(pt, `/api/referrals/${id}/cancel`, "POST", {});
}
const ready = async () => { const id = await draft({ departmentId: dep.id, referralLetterNo: "FLD/" + rnd() }); await call(pt, `/api/referrals/${id}/submit`, "POST", {}); return id; };
const A = await ready(), B = await ready();
const act = (id, a) => `/api/referrals/${id}/${a}`;
await required("Reject", sp, act(A, "reject"), "POST", () => ({ reason: "Not eligible", remarks: "Field check" }), { reason: PICK, remarks: null });
await required("Ask for details", sp, act(A, "request-info"), "POST", () => ({ note: "Please add the letter" }), { note: null });
const demoHospital = hosps.find((h) => h.name.startsWith("Care Multi"));
await required("Forward", sp, act(A, "forward"), "POST", () => ({ hospitalId: demoHospital.id, departmentId: dep.id, patientContacted: true }), { hospitalId: ID, patientContacted: [undefined, false] });
r = await call(sp, act(A, "forward"), "POST", { hospitalId: demoHospital.id, departmentId: dep.id, patientContacted: true });
check("Forward works once complete", r.referral?.status === "FORWARDED", r);
await required("Change hospital", sp, act(A, "change-hospital"), "POST", () => ({ hospitalId: hosps.find((h) => h.id !== demoHospital.id).id, reason: "Closer to home", patientContacted: true }), { hospitalId: ID, reason: null, patientContacted: [undefined, false] });
await required("Decline", ht, act(A, "decline"), "POST", () => ({ reason: "Other", remarks: "Field check" }), { reason: PICK, remarks: null });
await call(ht, act(A, "accept"), "POST", {});
await required("Mark visited", ht, act(A, "visit"), "POST", () => ({ referralNo: "", method: "OTP", otp: "" }), { method: PICK, referralNo: null });
const no = (await call(ht, `/api/referrals/${A}`)).referral.referralNo;
r = await call(ht, act(A, "visit"), "POST", { referralNo: no, method: "OTP", otp: "" });
check("Mark visited: an empty OTP is refused", r.status === 400, r);
r = await call(ht, act(A, "visit"), "POST", { referralNo: no, method: "ID_CARD" });
check("Mark visited works once complete", r.referral?.status === "VISITED", r);
await required("Treatment", ht, act(A, "treatment"), "POST", () => ({ visitType: "ADMISSION", admissionDate: "2026-12-01" }), { visitType: PICK, admissionDate: ID });
r = await call(ht, act(A, "complete"), "POST", {});
check("Complete needs a prescription", r.status === 400 && /prescription/i.test(r.error), r);
r = await call(ht, `/api/referrals/${A}/documents`, "POST", { key: `referrals/${A}/x.pdf`, category: "BILL", fileName: "b.pdf", mimeType: "application/pdf", size: 10, amount: "" });
check("A bill needs its amount", r.status === 400 && /amount/i.test(r.error), r);
await call(su, act(A, "override"), "POST", { status: "CANCELLED", remarks: "Field check done" });
await required("Override", su, act(B, "override"), "POST", () => ({ status: "CANCELLED", remarks: "Field check" }), { status: PICK, remarks: null });
await call(pt, act(B, "cancel"), "POST", {});

// ---------- Contact details that registration asks for cannot be emptied later ----------
const me = (await call(pt, "/api/me")).me;
const mine = { email: me.email || "", address: me.address || "1 Test Road", emergencyName: me.emergencyName || "QA Contact", emergencyMobile: me.emergencyMobile || "9876500009" };
r = await call(pt, "/api/patient/profile", "PATCH", mine);
check("Profile saves when complete", r.status === 200, r);
await required("Profile", pt, "/api/patient/profile", "PATCH", () => mine, { address: ["", "   ", null], emergencyName: ["", "   ", null], emergencyMobile: ["", null] });
console.log(fails ? `\n${fails} FAILED` : "\nAll required-field checks passed");
process.exit(fails ? 1 : 0);
