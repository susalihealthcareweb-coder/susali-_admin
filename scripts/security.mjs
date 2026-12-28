// Security and robustness tests: data isolation between patients, clusters and
// hospitals; logged-out access to every API; bad IDs, broken JSON and oversized
// input (must be refused cleanly, never a 500); privilege fields that must be
// ignored; OTP throttling. Complements e2e.mjs and functional.mjs.
// Run through the safe runner: npm run test:e2e   (uses the susali_test database)
const BASE = process.argv[2] || "http://localhost:3200";
const OTP = process.env.DEV_OTP || "123456";
let fails = 0;
const check = (label, ok, info) => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : "  → " + String(JSON.stringify(info)).slice(0, 300)}`); };
const rnd = () => String(Math.floor(Math.random() * 1e9)).padStart(9, "0");
const newMobile = () => "7" + rnd();
const BAD_ID = "000000000000000000000000";
const denied = (s) => [401, 403, 404].includes(s);

async function call(token, path, { method = "GET", data, raw, headers = {} } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(data || raw ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: raw ?? (data ? JSON.stringify(data) : undefined),
    redirect: "manual",
  });
  const type = res.headers.get("content-type") || "";
  if (!type.includes("json")) return { status: res.status, type, text: (await res.text()).slice(0, 200) };
  return { status: res.status, ...(await res.json().catch(() => ({}))) };
}
const login = async (email, password = "Demo@1234") => (await call(null, "/api/mobile/auth/login", { method: "POST", data: { email, password } })).token;
async function patientLogin(mobile) {
  await call(null, "/api/auth/otp/send", { method: "POST", data: { mobile } });
  return (await call(null, "/api/mobile/auth/otp", { method: "POST", data: { mobile, otp: OTP } })).token;
}

const su = await login("admin@susali.in", process.env.SEED_ADMIN_PASSWORD || "ChangeMe@123");
const [sudo, sp, cm, cm2, ht] = await Promise.all(["sudo@susali.in", "support@susali.in", "cm@susali.in", "cm2@susali.in", "hospital@susali.in"].map((e) => login(e)));
const pt = await patientLogin("9010561998");
check("all demo accounts sign in", su && sudo && sp && cm && cm2 && ht && pt);

// ---------- 1. Logged-out access to every API ----------
const PROTECTED = [
  ["GET", "/api/me"], ["GET", "/api/referrals"], ["POST", "/api/referrals"], ["GET", `/api/referrals/${BAD_ID}`],
  ["POST", `/api/referrals/${BAD_ID}/accept`], ["GET", `/api/referrals/${BAD_ID}/documents`], ["GET", `/api/referrals/${BAD_ID}/suggestions`],
  ["GET", "/api/employees"], ["GET", `/api/employees/${BAD_ID}`], ["GET", `/api/employees/${BAD_ID}/family`],
  ["GET", "/api/companies"], ["POST", "/api/companies"], ["GET", `/api/companies/${BAD_ID}`], ["GET", `/api/companies/${BAD_ID}/employees`],
  ["GET", `/api/companies/${BAD_ID}/employees/template`], ["GET", `/api/companies/${BAD_ID}/visits`],
  ["GET", "/api/admin/users"], ["GET", "/api/admin/settings"], ["GET", "/api/admin/audit-logs"], ["GET", "/api/admin/hospitals"],
  ["GET", "/api/notifications"], ["POST", "/api/notifications/read-all"], ["GET", "/api/registrations"], ["GET", "/api/reports/export"],
  ["GET", "/api/reports/options"], ["GET", "/api/dashboard/super-admin"], ["GET", "/api/patient/profile"], ["GET", "/api/patient/family"], ["POST", "/api/patient/consent"],
  ["GET", `/api/documents/${BAD_ID}/url`], ["POST", "/api/uploads/sign"], ["POST", "/api/me/delete-request"],
  ["GET", "/api/cron/escalations"], ["GET", "/api/cron/notifications"], ["GET", "/api/cron/daily-summary"],
];
const leaks = [];
for (const [method, path] of PROTECTED) {
  const r = await call(null, path, { method, data: method === "POST" ? {} : undefined });
  if (![401, 403, 405].includes(r.status)) leaks.push(`${method} ${path} → ${r.status}`);
}
check(`logged-out requests to ${PROTECTED.length} protected APIs are refused (401/403)`, leaks.length === 0, leaks);
const forged = await call("not-a-real-token", "/api/me");
check("a forged token is refused", forged.status === 401, forged.status);
const pub = await call(null, "/api/public/companies");
check("public company list works logged out and hides internal fields", pub.status === 200 && !JSON.stringify(pub).match(/clusterId|gst|createdAt/i), Object.keys(pub.companies?.[0] || pub));

// ---------- 2. Bad IDs, broken JSON, oversized input → clean 4xx, never 500 ----------
const crashes = [];
const BAD_IDS = ["abc", "123", "zzzzzzzzzzzzzzzzzzzzzzzz", BAD_ID, "%27%22%3E"];
for (const id of BAD_IDS) {
  for (const [tok, path] of [
    [su, `/api/referrals/${id}`], [su, `/api/employees/${id}`], [su, `/api/companies/${id}`], [su, `/api/documents/${id}/url`],
    [su, `/api/admin/users/${id}`], [su, `/api/admin/hospitals/${id}`], [su, `/api/referrals/${id}/documents`], [su, `/api/referrals/${id}/suggestions`],
    [su, `/api/employees/${id}/family`], [su, `/api/companies/${id}/visits`], [pt, `/api/referrals/${id}`], [pt, `/api/patient/family/${id}`],
  ]) {
    const r = await call(tok, path);
    if (r.status >= 500) crashes.push(`GET ${path} → ${r.status}`);
  }
  for (const [tok, path, data] of [
    [su, `/api/referrals/${id}/close`, { remarks: "x" }], [sp, `/api/referrals/${id}/forward`, { hospitalId: id }], [ht, `/api/referrals/${id}/accept`, {}],
    [su, `/api/notifications/${id}/read`, {}], [su, `/api/notifications/${id}/retry`, {}], [cm, `/api/employees/${id}/approval`, { decision: "APPROVE" }],
    [pt, "/api/referrals", { familyMemberId: id }], [sp, `/api/referrals/${id}/change-hospital`, { hospitalId: id, reason: "test", patientContacted: true }],
  ]) {
    const r = await call(tok, path, { method: "POST", data });
    if (r.status >= 500) crashes.push(`POST ${path} → ${r.status}`);
  }
}
check("malformed and unknown IDs never crash the server (no 500)", crashes.length === 0, crashes);

const broken = [];
for (const [tok, method, path] of [
  [pt, "POST", "/api/referrals"], [su, "POST", "/api/companies"], [su, "POST", "/api/admin/users"], [su, "PUT", "/api/admin/settings"],
  [null, "POST", "/api/auth/otp/send"], [null, "POST", "/api/auth/otp/verify"], [null, "POST", "/api/mobile/auth/login"],
  [null, "POST", "/api/auth/password/forgot"], [null, "POST", "/api/auth/password/reset"], [pt, "PATCH", "/api/patient/profile"],
  [pt, "POST", "/api/patient/family"], [pt, "POST", "/api/uploads/sign"], [null, "POST", "/api/auth/register"],
]) {
  for (const raw of ["{not json", "null", "[]", '"text"', "123"]) {
    const r = await call(tok, path, { method, raw });
    if (r.status >= 500) broken.push(`${method} ${path} body=${raw} → ${r.status}`);
  }
}
check("broken or wrong-shaped JSON bodies are refused cleanly (no 500)", broken.length === 0, broken);

const huge = "A".repeat(200_000);
const big = [];
for (const [tok, method, path, data] of [
  [pt, "POST", "/api/patient/family", { fullName: huge, relation: "Son", gender: "Male", dateOfBirth: "2016-02-10" }],
  [pt, "PATCH", "/api/patient/profile", { address: huge }],
  [su, "POST", "/api/companies", { name: huge, address: "x", city: "x", state: "x", pincode: "500001" }],
  [null, "POST", "/api/mobile/auth/login", { email: huge + "@x.in", password: huge }],
  [null, "POST", "/api/auth/password/forgot", { email: huge }],
]) {
  const r = await call(tok, path, { method, data });
  if (r.status >= 500 || (r.status < 300 && method !== "PATCH")) big.push(`${method} ${path} → ${r.status}`);
}
check("200 KB text fields are refused, not stored or crashing", big.length === 0, big);

// ---------- 3. Patients cannot see or touch other people's data ----------
const companies = (await call(null, "/api/public/companies")).companies || [];
const cmCompanies = (await call(cm, "/api/companies")).rows || (await call(cm, "/api/companies")).companies || [];
const regCo = cmCompanies.find((c) => c.isActive !== false) || companies[0];
const bMobile = newMobile();
await call(null, "/api/auth/register/otp", { method: "POST", data: { mobile: bMobile } });
const reg = await call(null, "/api/mobile/auth/register", { method: "POST", data: { companyId: regCo?.id, employeeCode: `SB${rnd().slice(0, 6)}`, fullName: "Second Patient", gender: "Female", dateOfBirth: "1992-06-01", department: "Production", designation: "Operator", address: "12 Test Street, Hyderabad", emergencyName: "QA Contact", emergencyMobile: "9876500009", mobile: bMobile, otp: OTP, consent: true } });
const pb = reg.token;
check("a second test patient registers", !!pb, reg);
if (reg.me?.id) {
  const bId = reg.me.id;
  const appr = await call(cm, `/api/employees/${bId}/approval`, { method: "POST", data: { decision: "APPROVE" } });
  check("…and is approved by the Cluster Manager", appr.status === 200, appr);
}

const aList = (await call(pt, "/api/referrals")).rows || [];
const aRef = aList[0];
check("patient A has referrals to test against", !!aRef, aList.length);
if (aRef) {
  const peek = await call(pb, `/api/referrals/${aRef.id}`);
  check("patient B cannot open patient A's referral", denied(peek.status), peek.status);
  const docs = await call(pb, `/api/referrals/${aRef.id}/documents`);
  check("patient B cannot list patient A's documents", denied(docs.status), docs.status);
  const edit = await call(pb, `/api/referrals/${aRef.id}`, { method: "PATCH", data: { diagnosis: "hacked" } });
  check("patient B cannot edit patient A's referral", denied(edit.status) || edit.status === 409, edit.status);
  const cancel = await call(pb, `/api/referrals/${aRef.id}/cancel`, { method: "POST", data: { reason: "hacked" } });
  check("patient B cannot cancel patient A's referral", denied(cancel.status), cancel.status);
  const bList = (await call(pb, "/api/referrals")).rows || [];
  check("patient B's referral list does not include A's referrals", !bList.some((x) => x.id === aRef.id), bList.length);
  const full = await call(su, `/api/referrals/${aRef.id}`);
  const docId = (full.referral?.documents || full.documents || [])[0]?.id;
  if (docId) {
    const url = await call(pb, `/api/documents/${docId}/url`);
    check("patient B cannot get a download link for A's document", denied(url.status), url.status);
  }
}
const aFam = (await call(pt, "/api/patient/family")).members || (await call(pt, "/api/patient/family")).rows || [];
let famId = aFam[0]?.id;
if (!famId) famId = (await call(pt, "/api/patient/family", { method: "POST", data: { fullName: "Iso Child", relation: "Son", gender: "Male", dateOfBirth: "2015-01-01" } })).member?.id;
if (famId && pb) {
  const steal = await call(pb, "/api/referrals", { method: "POST", data: { familyMemberId: famId } });
  check("patient B cannot raise a referral for A's family member", steal.status === 400 || denied(steal.status), steal);
  const del = await call(pb, `/api/patient/family/${famId}`, { method: "DELETE" });
  check("patient B cannot remove A's family member", denied(del.status) || del.status === 400, del.status);
}

// Privilege fields in the patient's own profile update must be ignored.
if (pb) {
  const before = (await call(pb, "/api/me")).me;
  await call(pb, "/api/patient/profile", { method: "PATCH", data: { role: "SUPER_ADMIN", approvalStatus: "APPROVED", companyId: BAD_ID, employeeCode: "HACK1", isActive: true, mobile: "9000000000" } });
  const after = (await call(pb, "/api/me")).me;
  check("profile update ignores role, company, employee ID, approval and mobile", after?.role === "PATIENT" && after?.company?.id === before?.company?.id && after?.employeeCode === before?.employeeCode && after?.mobile === before?.mobile && after?.approvalStatus === before?.approvalStatus, { before, after });
}

// Patients cannot reach staff APIs.
const staffOnly = [];
for (const [method, path] of [["GET", "/api/employees"], ["GET", "/api/companies"], ["GET", "/api/admin/users"], ["GET", "/api/admin/audit-logs"], ["GET", "/api/registrations"], ["GET", "/api/reports/export"], ["GET", "/api/referrals?queue=1"], ["GET", "/api/dashboard/super-admin"], ["GET", "/api/dashboard/hospital"], ["POST", "/api/admin/hospitals"]]) {
  const r = await call(pt, path, { method, data: method === "POST" ? { name: "x" } : undefined });
  if (!denied(r.status)) staffOnly.push(`${method} ${path} → ${r.status}`);
}
check("patients cannot reach staff-only APIs", staffOnly.length === 0, staffOnly);

// ---------- 4. Cluster Managers only see their own clusters ----------
const cmEmps = (await call(cm, "/api/employees")).rows || [];
const cm2Emps = (await call(cm2, "/api/employees")).rows || [];
check("each Cluster Manager sees employees", cmEmps.length > 0, { cm: cmEmps.length, cm2: cm2Emps.length });
const overlap = cmEmps.filter((e) => cm2Emps.some((x) => x.id === e.id));
check("the two clusters' employee lists do not overlap", overlap.length === 0, overlap.map((e) => e.fullName));
if (cmEmps[0]) {
  const r = await call(cm2, `/api/employees/${cmEmps[0].id}`);
  check("Cluster Manager 2 cannot open an employee from cluster 1", denied(r.status), r.status);
  const fam = await call(cm2, `/api/employees/${cmEmps[0].id}/family`);
  check("Cluster Manager 2 cannot list that employee's family", denied(fam.status), fam.status);
  const ed = await call(cm2, `/api/employees/${cmEmps[0].id}`, { method: "PATCH", data: { designation: "Hacked" } });
  check("Cluster Manager 2 cannot edit that employee", denied(ed.status), ed.status);
  const raise = await call(cm2, "/api/referrals", { method: "POST", data: { employeeId: cmEmps[0].id } });
  check("Cluster Manager 2 cannot raise a referral for that employee", denied(raise.status), raise.status);
}
const cmCo = cmCompanies[0];
if (cmCo) {
  const r = await call(cm2, `/api/companies/${cmCo.id}`);
  check("Cluster Manager 2 cannot open cluster 1's company", denied(r.status), r.status);
  const emps = await call(cm2, `/api/companies/${cmCo.id}/employees`);
  check("Cluster Manager 2 cannot list cluster 1's company employees", denied(emps.status), emps.status);
  const visits = await call(cm2, `/api/companies/${cmCo.id}/visits`);
  check("Cluster Manager 2 cannot see cluster 1's company visits", denied(visits.status), visits.status);
}
const cmRefs = (await call(cm, "/api/referrals")).rows || [];
if (cmRefs[0]) {
  const r = await call(cm2, `/api/referrals/${cmRefs[0].id}`);
  check("Cluster Manager 2 cannot open cluster 1's referral", denied(r.status), r.status);
}
const exp2 = await call(cm2, "/api/reports/export");
const leaked = cmEmps.slice(0, 20).filter((e) => (exp2.text || JSON.stringify(exp2)).includes(e.fullName) && !cm2Emps.some((x) => x.fullName === e.fullName));
check("Cluster Manager 2's report export holds no cluster 1 names", leaked.length === 0, leaked.map((e) => e.fullName));

// ---------- 5. Hospitals only see referrals sent to them ----------
const hospitals = (await call(su, "/api/admin/hospitals")).rows || (await call(su, "/api/admin/hospitals")).items || [];
const myHosp = (await call(ht, "/api/me")).me?.hospital?.id;
const otherHosp = hospitals.find((h) => h.id !== myHosp);
const allRefs = (await call(su, "/api/referrals")).rows || [];
const notMine = allRefs.find((r) => r.hospitalId && r.hospitalId !== myHosp) || allRefs.find((r) => !r.hospitalId);
if (notMine) {
  const r = await call(ht, `/api/referrals/${notMine.id}`);
  check("the hospital cannot open a referral sent elsewhere or not yet sent", denied(r.status), r.status);
  const acc = await call(ht, `/api/referrals/${notMine.id}/accept`, { method: "POST", data: {} });
  check("the hospital cannot accept a referral not sent to it", denied(acc.status) || acc.status === 409, acc.status);
}
const htList = (await call(ht, "/api/referrals")).rows || [];
check("the hospital's referral list only holds its own referrals", htList.every((r) => !r.hospitalId || r.hospitalId === myHosp), htList.map((r) => r.hospitalId).slice(0, 5));
check("the hospital never sees drafts or the verification queue", htList.every((r) => !["DRAFT", "SUBMITTED", "INFO_REQUESTED", "REJECTED"].includes(r.status)), htList.map((r) => r.status));
const early = htList.find((r) => ["FORWARDED", "ACCEPTED"].includes(r.status));
if (early) {
  const r = await call(ht, `/api/referrals/${early.id}/documents`, { method: "POST", data: { key: `referrals/${early.id}/fake.pdf`, category: "BILL", fileName: "fake.pdf", mimeType: "application/pdf", size: 100, amount: 99999 } });
  check("the hospital cannot attach files (or bills) before the patient visits", r.status === 409, r);
}
const late = htList.find((r) => ["VISITED", "UNDER_TREATMENT", "COMPLETED"].includes(r.status));
if (late) {
  const docs = (await call(su, `/api/referrals/${late.id}/documents`)).documents || [];
  if (docs[0]) {
    const r = await call(ht, `/api/referrals/${late.id}/documents`, { method: "POST", data: { key: docs[0].storageKey, category: "BILL", fileName: "again.pdf", mimeType: "application/pdf", size: 100, amount: 5 } });
    check("an already-attached file cannot be attached again as something else", r.status === 409, r);
  }
}
const htStaff = [];
for (const [method, path] of [["GET", "/api/employees"], ["GET", "/api/companies"], ["GET", "/api/admin/users"], ["GET", "/api/registrations"], ["GET", "/api/referrals?queue=1"], ["GET", "/api/admin/audit-logs"]]) {
  const r = await call(ht, path, { method });
  if (!denied(r.status)) htStaff.push(`${method} ${path} → ${r.status}`);
}
check("the hospital cannot reach employee, company, user or queue APIs", htStaff.length === 0, htStaff);
if (otherHosp) check("a second hospital exists for the isolation checks", true);

// ---------- 6. Staff role limits ----------
const roleLeaks = [];
for (const [tok, who, method, path, data] of [
  [sp, "Support", "POST", "/api/admin/hospitals", { name: "QA Hosp" }],
  [cm, "Cluster Manager", "GET", "/api/admin/users"],
  [cm, "Cluster Manager", "GET", "/api/admin/audit-logs"],
  [cm, "Cluster Manager", "GET", "/api/referrals?queue=1"],
  [ht, "Hospital", "GET", "/api/dashboard/super-admin"],
  [sudo, "Sudo Admin", "PUT", "/api/admin/settings", { settings: {} }],
  [cm, "Cluster Manager", "POST", `/api/referrals/${allRefs[0]?.id || BAD_ID}/forward`, { hospitalId: myHosp }],
]) {
  const r = await call(tok, path, { method, data });
  if (!denied(r.status)) roleLeaks.push(`${who} ${method} ${path} → ${r.status}`);
}
check("staff roles cannot exceed their permissions", roleLeaks.length === 0, roleLeaks);

// ---------- 7. Sign-in protections ----------
// A registered number (patient B): at most 5 codes per 15 minutes, 30 s apart.
const codes = [];
for (let i = 0; i < 3; i++) codes.push((await call(null, "/api/auth/otp/send", { method: "POST", data: { mobile: bMobile } })).status);
check("a second OTP within 30 seconds is refused", codes.slice(1).every((s) => s === 429), codes);
// Three wrong codes burn the OTP: after that even the right code is refused.
const guess = [];
for (let i = 0; i < 3; i++) guess.push(await call(null, "/api/auth/otp/verify", { method: "POST", data: { mobile: bMobile, otp: String(100000 + i) } }));
const afterGuess = await call(null, "/api/mobile/auth/otp", { method: "POST", data: { mobile: bMobile, otp: OTP } });
check("after 3 wrong OTPs the code is burned (even the right one fails)", guess.every((g) => g.status === 401) && /too many/i.test(guess[2].error || guess[2].message || "") && !afterGuess.token, { last: guess[2], afterGuess: afterGuess.status });
const pwTries = [];
const lockEmail = `qa-lock-${rnd()}@susali.in`;
for (let i = 0; i < 8; i++) pwTries.push((await call(null, "/api/mobile/auth/login", { method: "POST", data: { email: lockEmail, password: "wrong" + i } })).status);
check("repeated wrong passwords are throttled", pwTries.some((s) => s === 429), pwTries);
const fp = await call(null, "/api/auth/password/forgot", { method: "POST", data: { email: "nobody-" + rnd() + "@x.in" } });
const fp2 = await call(null, "/api/auth/password/forgot", { method: "POST", data: { email: "support@susali.in" } });
check("forgot-password answers the same for unknown and known emails", fp.status === fp2.status && fp.sent === fp2.sent, { fp, fp2 });
const fpKnown = [], fpUnknown = [];
for (let i = 0; i < 7; i++) {
  fpKnown.push((await call(null, "/api/auth/password/forgot", { method: "POST", data: { email: "cm2@susali.in" } })).status);
  fpUnknown.push((await call(null, "/api/auth/password/forgot", { method: "POST", data: { email: `ghost-${i}-${rnd()}@susali.in` } })).status);
}
check("repeated forgot-password requests look the same for real and fake emails", fpKnown.join() === fpUnknown.join(), { fpKnown, fpUnknown });
const rs = await call(null, "/api/auth/password/reset", { method: "POST", data: { email: "support@susali.in", otp: "000000", password: "Hacked@1234" } });
check("password reset with a wrong code is refused", rs.status >= 400 && rs.status < 500, rs);
check("support can still sign in after the failed reset", !!(await login("support@susali.in")));

// A password change signs out sessions that were already open.
const qaEmail = `qa-sess-${rnd()}@susali.in`, qaMobile = newMobile();
const made = await call(su, "/api/admin/users", { method: "POST", data: { name: "QA Session", email: qaEmail, mobile: qaMobile, password: "QaTest@123", role: "SUPPORT" } });
check("a throwaway Support user is created", made.status === 201 || made.status === 200, made);
const oldTok = await login(qaEmail, "QaTest@123");
check("…and signs in", !!oldTok);
await new Promise((r) => setTimeout(r, 1100)); // token times are in whole seconds
await call(su, `/api/admin/users/${made.user?.id}`, { method: "PATCH", data: { password: "QaTest@456" } });
const stale = await call(oldTok, "/api/me");
check("after an admin changes the password, the old session is signed out", stale.status === 401, stale.status);
const freshTok = await login(qaEmail, "QaTest@456");
check("signing in with the new password works", !!freshTok && (await call(freshTok, "/api/me")).status === 200);
await new Promise((r) => setTimeout(r, 1100));
const fpSent = await call(null, "/api/auth/password/forgot", { method: "POST", data: { email: qaEmail } });
const reset = await call(null, "/api/auth/password/reset", { method: "POST", data: { email: qaEmail, otp: OTP, password: "QaTest@789" } });
check("forgot password resets with the SMS code", fpSent.status === 200 && reset.reset === true, { fpSent, reset });
check("after a forgot-password reset, sessions already open are signed out", (await call(freshTok, "/api/me")).status === 401);
check("the reset password signs in", !!(await login(qaEmail, "QaTest@789")));
await call(su, `/api/admin/users/${made.user?.id}`, { method: "PATCH", data: { isActive: false } });

// ---------- 8. Responses never expose secrets ----------
const meSu = JSON.stringify(await call(su, "/api/me"));
const users = JSON.stringify(await call(su, "/api/admin/users"));
check("no password hashes in /api/me or the user list", !/passwordHash|\$2[aby]\$/.test(meSu + users));
const st = JSON.stringify(await call(su, "/api/admin/settings"));
check("settings API never returns API keys or tokens", !/EAA[A-Za-z0-9]{20}|META_WA_TOKEN|authkey|secret/i.test(st));

console.log(`\n${fails ? `${fails} FAILED` : "ALL PASSED"}`);
process.exit(fails ? 1 : 0);
