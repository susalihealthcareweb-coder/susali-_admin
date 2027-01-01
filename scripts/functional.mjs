// Functional tests for the features the workflow tests (e2e.mjs, api-check.mjs)
// do not reach: settings, staff users, companies, bulk employee upload, family
// edits by staff, patient profile, alerts, message retry, daily summary job,
// self-registration through the app, account deletion and data erasure.
// Run through the safe runner: npm run test:e2e   (uses the susali_test database)
const BASE = process.argv[2] || "http://localhost:3200";
const OTP = process.env.DEV_OTP || "123456";
const CRON = process.env.CRON_SECRET;
let fails = 0;
const check = (label, ok, info) => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : "  → " + String(JSON.stringify(info)).slice(0, 260)}`); };
const rnd = () => String(Math.floor(Math.random() * 1e9)).padStart(9, "0");
const newMobile = () => "7" + rnd();

async function call(token, path, { method = "GET", data, form, headers = {} } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(data ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: form || (data ? JSON.stringify(data) : undefined),
  });
  const type = res.headers.get("content-type") || "";
  if (!type.includes("json")) return { status: res.status, type, bytes: (await res.arrayBuffer()).byteLength };
  return { status: res.status, ...(await res.json().catch(() => ({}))) };
}
const login = async (email, password = "Demo@1234") => (await call(null, "/api/mobile/auth/login", { method: "POST", data: { email, password } }));
async function patientLogin(mobile) {
  await call(null, "/api/auth/otp/send", { method: "POST", data: { mobile } });
  return call(null, "/api/mobile/auth/otp", { method: "POST", data: { mobile, otp: OTP } });
}

const su = (await login("admin@susali.in", process.env.SEED_ADMIN_PASSWORD || "ChangeMe@123")).token;
const sudo = (await login("sudo@susali.in")).token;
const sp = (await login("support@susali.in")).token;
const cm = (await login("cm@susali.in")).token;
check("all staff signed in", su && sudo && sp && cm);

// ---------- Settings (Super Admin only) ----------
check("Support cannot open settings", (await call(sp, "/api/admin/settings")).status === 403);
const st = await call(su, "/api/admin/settings");
check("Super Admin reads settings and message templates", st.settings?.maxFileMb > 0 && Object.keys(st.templates || {}).length > 5, st);
const changed = { ...st.settings, maxFileMb: st.settings.maxFileMb === 20 ? 21 : 20 };
check("Super Admin changes a setting", (await call(su, "/api/admin/settings", { method: "PUT", data: { settings: changed } })).status === 200);
check("the change is saved", (await call(su, "/api/admin/settings")).settings?.maxFileMb === changed.maxFileMb);
check("an out-of-range setting is refused", (await call(su, "/api/admin/settings", { method: "PUT", data: { settings: { ...st.settings, maxFileMb: 500 } } })).status === 400);
check("Sudo Admin cannot change settings", (await call(sudo, "/api/admin/settings", { method: "PUT", data: { settings: st.settings } })).status === 403);
await call(su, "/api/admin/settings", { method: "PUT", data: { settings: st.settings } });

// ---------- Staff users ----------
const email = `qa-${rnd()}@susali.test`;
let r = await call(su, "/api/admin/users", { method: "POST", data: { name: "QA Support", email, mobile: newMobile(), role: "SUPPORT", password: "QaTest@123" } });
check("Super Admin creates a Support user", r.status === 201 && r.user?.id, r);
const qaId = r.user?.id;
check("the new user can sign in", (await login(email, "QaTest@123")).me?.role === "SUPPORT");
check("Sudo Admin cannot create a Super Admin", (await call(sudo, "/api/admin/users", { method: "POST", data: { name: "QA Boss", email: `qa-${rnd()}@susali.test`, mobile: newMobile(), role: "SUPER_ADMIN", password: "QaTest@123" } })).status === 403);
check("Support cannot create users", (await call(sp, "/api/admin/users", { method: "POST", data: { name: "QA", email: `qa-${rnd()}@susali.test`, mobile: newMobile(), role: "SUPPORT", password: "QaTest@123" } })).status === 403);
check("a duplicate email is refused", (await call(su, "/api/admin/users", { method: "POST", data: { name: "QA Dup", email, mobile: newMobile(), role: "SUPPORT", password: "QaTest@123" } })).status >= 400);
check("Sudo Admin renames the user", (await call(sudo, `/api/admin/users/${qaId}`, { method: "PATCH", data: { name: "QA Support Renamed" } })).user?.name === "QA Support Renamed");
check("Sudo Admin cannot deactivate users", (await call(sudo, `/api/admin/users/${qaId}`, { method: "PATCH", data: { isActive: false } })).status === 403);
check("Super Admin resets the password", (await call(su, `/api/admin/users/${qaId}`, { method: "PATCH", data: { password: "QaTest@456" } })).status === 200);
check("old password no longer works", (await login(email, "QaTest@123")).status === 401);
check("new password works", (await login(email, "QaTest@456")).me?.role === "SUPPORT");
check("Super Admin deactivates the user", (await call(su, `/api/admin/users/${qaId}`, { method: "PATCH", data: { isActive: false } })).user?.isActive === false);
check("a deactivated user cannot sign in", (await login(email, "QaTest@456")).status === 401);
check("Super Admin cannot erase themselves", (await call(su, `/api/admin/users/${(await call(su, "/api/me")).me?.id}/erase`, { method: "POST", data: {} })).status === 400);
check("Super Admin erases the user's personal data", (await call(su, `/api/admin/users/${qaId}/erase`, { method: "POST", data: {} })).status === 200);

// ---------- Companies ----------
const clusters = (await call(su, "/api/admin/clusters?active=1")).rows || [];
r = await call(su, "/api/companies", { method: "POST", data: { name: `QA Industries ${rnd()}`, address: "1 Test Road", city: "Hyderabad", state: "Telangana", pincode: "500001", clusterId: clusters[0]?.id } });
check("Super Admin adds a company", r.status === 201 && r.company?.id, r);
const coId = r.company?.id;
check("the company gets a SUSALI code", /^SUS-CMP-\d{4}$/.test(r.company?.code || ""), r.company?.code);
check("a bad PIN code is refused", (await call(su, "/api/companies", { method: "POST", data: { name: "QA Bad", address: "1 Test Road", city: "Hyderabad", state: "Telangana", pincode: "12" } })).status === 400);
check("Super Admin edits the company", (await call(su, `/api/companies/${coId}`, { method: "PATCH", data: { name: r.company?.name, address: "2 Test Road", city: "Secunderabad", state: "Telangana", pincode: "500003", clusterId: clusters[0]?.id } })).company?.city === "Secunderabad");
check("Support cannot edit companies", (await call(sp, `/api/companies/${coId}`, { method: "PATCH", data: { city: "X" } })).status === 403);
check("Cluster Manager cannot add companies", (await call(cm, "/api/companies", { method: "POST", data: { name: "QA CM Co", address: "1 Road", city: "Hyderabad", state: "Telangana", pincode: "500001" } })).status === 403);

// ---------- Bulk employee upload ----------
const cmCompanies = (await call(cm, "/api/companies")).rows || [];
const cmCo = cmCompanies.find((c) => c.isActive);
const tpl = await call(cm, `/api/companies/${cmCo.id}/employees/template`);
check("Cluster Manager downloads the Excel template", tpl.status === 200 && tpl.type.includes("spreadsheet") && tpl.bytes > 1000, tpl);
const goodMobile = newMobile();
const code = `QA${rnd().slice(0, 6)}`;
const csv = `Employee ID,Full Name,Gender (Male/Female/Other),Date of Birth (YYYY-MM-DD),Mobile,Email,Aadhaar Last 4,Department,Designation,Blood Group,Address,Emergency Contact Name,Emergency Contact Mobile
${code},QA Bulk Person,Female,1992-05-10,${goodMobile},,1234,Stores,Clerk,O+,Hyderabad,,
${code}X,QA Bad Row,Female,1992-05-10,12345,,,,,,,,`;
const form = new FormData();
form.append("file", new Blob([csv], { type: "text/csv" }), "employees.csv");
r = await call(cm, `/api/companies/${cmCo.id}/employees/bulk`, { method: "POST", form });
check("bulk upload saves the good row and rejects the bad one", r.saved === 1 && r.rejected === 1 && r.errors?.length === 1, r);
check("bulk upload explains a bad row in plain words", /^Mobile: /.test(r.errors?.[0]?.error || ""), r.errors);
{
  // Columns moved, some left out: values must still land in the right fields.
  const up = async (text) => { const f = new FormData(); f.append("file", new Blob([text], { type: "text/csv" }), "e.csv"); return call(cm, `/api/companies/${cmCo.id}/employees/bulk`, { method: "POST", form: f }); };
  const m2 = newMobile();
  const moved = await up(`Department,mobile,FULL NAME,Date of Birth,Gender,Employee ID\nStores,${m2},QA Moved Columns,1992-05-10,Male,${code}M\nStores,,,1992-05-10,Male,${code}N`);
  check("bulk upload accepts moved columns", moved.saved === 1 && /Full Name is missing/.test(moved.errors?.[0]?.error) && /Mobile is missing/.test(moved.errors?.[0]?.error), moved);
  const e = (await call(su, `/api/employees?q=${code}M`)).rows?.[0];
  check("moved columns land in the right fields", e?.fullName === "QA Moved Columns" && e?.mobile === m2 && e?.department === "Stores" && !e?.email, e);
  const none = await up("Name,Phone\nA,1");
  check("bulk upload names the missing headings", none.status === 400 && /Employee ID.*Mobile/.test(none.error), none);
}
const found = (await call(cm, `/api/employees?q=${code}`)).rows?.find((x) => x.employeeCode === code);
check("the uploaded employee can be found", found?.fullName === "QA Bulk Person", found);
check("Support cannot bulk upload", (await call(sp, `/api/companies/${cmCo.id}/employees/bulk`, { method: "POST", form })).status === 403);

// ---------- Employee and family edits by staff ----------
r = await call(su, `/api/employees/${found.id}`, { method: "PATCH", data: { designation: "Senior Clerk" } });
check("Super Admin edits the employee", r.status === 200 && r.employee?.designation === "Senior Clerk", r);
r = await call(sudo, `/api/employees/${found.id}`, { method: "PATCH", data: { designation: "Head Clerk" } });
check("Sudo Admin edits the employee", r.status === 200 && r.employee?.designation === "Head Clerk", r);
check("Sudo Admin cannot deactivate an employee", (await call(sudo, `/api/employees/${found.id}`, { method: "PATCH", data: { isActive: false } })).status === 403);
check("Cluster Manager cannot edit a saved employee", (await call(cm, `/api/employees/${found.id}`, { method: "PATCH", data: { designation: "X" } })).status === 403);
check("Support cannot edit employees", (await call(sp, `/api/employees/${found.id}`, { method: "PATCH", data: { designation: "X" } })).status === 403);
r = await call(cm, `/api/employees/${found.id}/family`, { method: "POST", data: { fullName: "QA Child", relation: "Son", gender: "Male", dateOfBirth: "2015-01-01" } });
check("Cluster Manager adds a family member", r.status === 201, r);
const fid = r.member?.id;
check("Cluster Manager cannot edit a family member", (await call(cm, `/api/employees/${found.id}/family/${fid}`, { method: "PATCH", data: { fullName: "X Y" } })).status === 403);
check("Sudo Admin edits the family member", (await call(sudo, `/api/employees/${found.id}/family/${fid}`, { method: "PATCH", data: { fullName: "QA Child Renamed" } })).member?.fullName === "QA Child Renamed");
check("Sudo Admin cannot remove family members", (await call(sudo, `/api/employees/${found.id}/family/${fid}`, { method: "DELETE" })).status === 403);
check("Super Admin removes the family member", (await call(su, `/api/employees/${found.id}/family/${fid}`, { method: "DELETE" })).status === 200);
check("removed member no longer listed", !((await call(cm, `/api/employees/${found.id}/family`)).rows || []).some((m) => m.id === fid));

// ---------- Employee details are for the admins only ----------
{
  const PRIVATE = ["gender", "dateOfBirth", "email", "department", "designation", "bloodGroup", "address", "aadhaarLast4", "emergencyName", "emergencyMobile", "lastLoginAt"];
  const leaks = (x, keys = PRIVATE) => keys.filter((k) => k in (x || {}));
  for (const [who, t] of [["Super Admin", su], ["Sudo Admin", sudo]]) {
    const full = await call(t, `/api/employees/${found.id}`);
    check(`${who} sees the full record`, full.employee?.mobile === goodMobile && full.employee?.address === "Hyderabad" && full.employee?.dateOfBirth, full);
  }
  for (const [who, t] of [["Support", sp], ["Cluster Manager", cm]]) {
    const one = await call(t, `/api/employees/${found.id}`);
    check(`${who} gets only the name, ID and company of an employee`, one.employee?.fullName === "QA Bulk Person" && one.employee?.company?.name && !leaks(one.employee, [...PRIVATE, "mobile"]).length, one);
    const lists = [(await call(t, "/api/employees")).rows, (await call(t, `/api/companies/${cmCo.id}/employees`)).rows, (await call(t, "/api/registrations?status=APPROVED")).rows];
    check(`${who} sees no personal details in any employee list`, lists.every(Array.isArray) && lists[0].length && lists.flat().every((e) => !leaks(e).length && (e.approvalStatus === "PENDING" || !("mobile" in e))), lists.flat().slice(0, 2));
    check(`${who} cannot look an employee up by mobile`, (await call(t, `/api/employees?q=${goodMobile}`)).rows?.length === 0);
    const refs = (await call(t, "/api/referrals")).rows || [];
    const ref = refs[0] && (await call(t, `/api/referrals/${refs[0].id}`)).referral;
    check(who === "Support" ? "Support still gets the name and number inside a referral, nothing more" : "Cluster Manager gets the name but no number inside a referral", ref?.employee?.fullName && Boolean(ref.employee.mobile) === (who === "Support") && !leaks(ref.employee).length && !leaks(ref.familyMember).length, ref?.employee);
  }
  for (const [who, t] of [["Support", sp], ["Cluster Manager", cm]]) check(`${who} cannot read the audit log`, (await call(t, "/api/admin/audit-logs")).status === 403);
}

// ---------- Patient profile and alerts ----------
const pt = (await patientLogin("9010561998")).token;
check("patient signs in", Boolean(pt));
r = await call(pt, "/api/patient/profile", { method: "PATCH", data: { address: "Kukatpally, Hyderabad (QA)", emergencyName: "Srinivas Prasad", emergencyMobile: "9876500002" } });
check("patient updates their profile", r.status === 200, r);
check("the change shows on the profile", (await call(pt, "/api/me")).me?.address === "Kukatpally, Hyderabad (QA)");
check("an invalid email is refused", (await call(pt, "/api/patient/profile", { method: "PATCH", data: { email: "not-an-email" } })).status === 400);
await call(pt, "/api/patient/profile", { method: "PATCH", data: { address: "Kukatpally, Hyderabad" } });
const alerts = (await call(pt, "/api/notifications")).rows || [];
check("patient has alerts", alerts.length > 0, alerts.length);
const unread = alerts.find((n) => !n.isRead);
if (unread) check("patient marks one alert read", (await call(pt, `/api/notifications/${unread.id}/read`, { method: "PATCH" })).status === 200);
check("patient marks all alerts read", (await call(pt, "/api/notifications/read-all", { method: "PATCH" })).status === 200);
check("no unread alerts left", !((await call(pt, "/api/notifications")).rows || []).some((n) => !n.isRead));
check("only failed messages can be retried", (await call(su, `/api/notifications/${alerts[0].id}/retry`, { method: "POST" })).status === 409);
check("Support cannot retry messages", (await call(sp, `/api/notifications/${alerts[0].id}/retry`, { method: "POST" })).status === 403);

// ---------- Daily summary job ----------
check("daily summary refuses without the secret", [401, 403].includes((await call(null, "/api/cron/daily-summary")).status));
check("daily summary runs with the secret", (await call(null, "/api/cron/daily-summary", { headers: { Authorization: `Bearer ${CRON}` } })).status === 200);

// ---------- Self-registration in the app, approval, deletion, erasure ----------
const regMobile = newMobile();
const regCode = `QR${rnd().slice(0, 6)}`;
check("registration OTP sent to a new number", (await call(null, "/api/auth/register/otp", { method: "POST", data: { mobile: regMobile } })).status === 200);
r = await call(null, "/api/mobile/auth/register", { method: "POST", data: { companyId: cmCo.id, employeeCode: regCode, fullName: "QA App Registrant", gender: "Male", dateOfBirth: "1990-03-15", department: "Production", designation: "Operator", address: "12 Test Street, Hyderabad", emergencyName: "QA Contact", emergencyMobile: "9876500009", mobile: regMobile, otp: OTP, consent: true } });
check("employee registers in the app and gets signed in", r.token && r.me?.approvalStatus === "PENDING", r);
const rt = r.token;
const regId = r.me?.id;
{
  // Read the send log directly (TEST database only); alerts are queued after the response.
  if (!/\/susali_test(\?|$)/.test(process.env.DATABASE_URL || "")) throw new Error("Not the test database");
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient();
  const staff = await db.user.findMany({ where: { isActive: true, muteWhatsapp: false, role: { in: ["SUPPORT", "SUDO_ADMIN", "SUPER_ADMIN"] } }, select: { id: true, role: true } });
  let sent = [];
  for (let i = 0; i < 20; i++) {
    const all = await db.notification.findMany({ where: { event: "EMPLOYEE_REGISTERED", createdAt: { gte: new Date(Date.now() - 5 * 60 * 1000) } } });
    sent = all.filter((n) => n.employeeId === regId || (n.body || "").includes(regCode));
    if (sent.length && sent.every((n) => n.status === "SENT")) break;
    await new Promise((ok) => setTimeout(ok, 500));
  }
  for (const role of ["SUPPORT", "SUDO_ADMIN", "SUPER_ADMIN"]) for (const ch of ["WHATSAPP", "IN_APP"]) {
    const ids = staff.filter((u) => u.role === role).map((u) => u.id);
    check(`registration alerts ${role} on ${ch}`, ids.length && ids.every((id) => sent.filter((n) => n.userId === id && n.channel === ch && n.status === "SENT").length === 1), sent);
  }
  for (const ch of ["WHATSAPP", "SMS"]) check(`new employee gets one ${ch} confirmation`, sent.filter((n) => n.employeeId === regId && n.recipient === regMobile && n.channel === ch && n.status === "SENT").length === 1, sent);
  await db.$disconnect();
}
check("a pending employee cannot raise a referral", (await call(rt, "/api/referrals", { method: "POST", data: {} })).status === 403);
for (const [who, t] of [["Support", sp], ["Cluster Manager", cm]]) {
  const row = ((await call(t, "/api/registrations")).rows || []).find((e) => e.id === regId);
  check(`${who} sees the waiting person's name, ID, company and mobile only`, row?.fullName === "QA App Registrant" && row.employeeCode === regCode && row.companyName && row.mobile === regMobile && !["gender", "dateOfBirth", "address", "department", "emergencyName"].some((k) => k in row), row);
}
r = await call(sp, `/api/employees/${regId}/approval`, { method: "POST", data: { decision: "REJECT" } });
check("rejecting needs a reason", r.status === 400, r);
check("Cluster Manager approves the registration", (await call(cm, `/api/employees/${regId}/approval`, { method: "POST", data: { decision: "APPROVE" } })).status === 200);
check("approved employee now shows as approved", (await call(rt, "/api/me")).me?.approvalStatus === "APPROVED");
r = await call(rt, "/api/me/delete-request", { method: "POST", data: { reason: "QA test" } });
check("employee asks for their account to be deleted", r.status === 200 && r.requestedAt, r);
check("Super Admin is alerted about the deletion request", ((await call(su, "/api/notifications")).rows || []).some((n) => /deletion/i.test(n.title || "")));
check("Sudo Admin cannot erase employee data", (await call(sudo, `/api/employees/${regId}/erase`, { method: "POST", data: {} })).status === 403);
await call(su, `/api/employees/${regId}/family`, { method: "POST", data: { fullName: "QA Erase Child", relation: "Son", gender: "Male", dateOfBirth: "2015-08-20", bloodGroup: "O+" } });
check("Super Admin erases the employee's personal data", (await call(su, `/api/employees/${regId}/erase`, { method: "POST", data: {} })).status === 200);
{
  if (!/\/susali_test(\?|$)/.test(process.env.DATABASE_URL || "")) throw new Error("Not the test database");
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient();
  const kids = await db.familyMember.findMany({ where: { employeeId: regId } });
  check("erasing also clears family names, birthdays and blood groups", kids.length > 0 && kids.every((k) => k.fullName === "Erased family member" && !k.bloodGroup && !k.mobile && k.dateOfBirth.toISOString().slice(5, 10) === "01-01"), kids);
  await db.$disconnect();
}
check("the erased employee is signed out and cannot sign in", (await call(rt, "/api/me")).status === 401 && !(await patientLogin(regMobile)).token);

// ---------- Change hospital / cancel after forwarding ----------
{
  const ht = (await login("hospital@susali.in")).token;
  const act = (t, id, a, data = {}) => call(t, `/api/referrals/${id}/${a}`, { method: "POST", data });
  const depts = (await call(pt, "/api/admin/departments")).rows || [];
  const hospitals = (await call(su, "/api/admin/hospitals?active=1")).rows || [];
  const deskHospital = (await call(ht, "/api/me")).me?.hospital?.id;
  const other = hospitals.find((h) => h.id !== deskHospital);
  const raise = async (no) => {
    const d = await call(pt, "/api/referrals", { method: "POST", data: { referralLetterNo: no, departmentId: depts[0]?.id } });
    await act(pt, d.referral?.id, "submit");
    await act(sp, d.referral?.id, "forward", { hospitalId: deskHospital, departmentId: depts[0]?.id, patientContacted: true });
    return d.referral?.id;
  };
  const a = await raise(`QA/CHG/${rnd().slice(0, 4)}`);
  check("the hospital accepts the forwarded referral", (await act(ht, a, "accept")).referral?.status === "ACCEPTED");
  check("changing hospital needs a reason", (await act(sp, a, "change-hospital", { hospitalId: other?.id, patientContacted: true })).status === 400);
  check("changing hospital needs the patient call", (await act(sp, a, "change-hospital", { hospitalId: other?.id, reason: "Patient moved" })).status === 400);
  check("the same hospital is refused", (await act(sp, a, "change-hospital", { hospitalId: deskHospital, reason: "Patient moved", patientContacted: true })).status === 400);
  check("the hospital cannot change the hospital", [403, 404].includes((await act(ht, a, "change-hospital", { hospitalId: other?.id, reason: "x x x", patientContacted: true })).status));
  check("the Cluster Manager cannot change the hospital", [403, 404].includes((await act(cm, a, "change-hospital", { hospitalId: other?.id, reason: "x x x", patientContacted: true })).status));
  r = await act(sp, a, "change-hospital", { hospitalId: other?.id, reason: "Patient prefers a closer hospital", patientContacted: true, callNote: "Agreed" });
  check("Support moves an accepted referral to another hospital", r.referral?.status === "FORWARDED" && r.referral?.hospitalId === other?.id && !r.referral?.acceptedAt, r);
  check("the old hospital loses access", [403, 404].includes((await call(ht, `/api/referrals/${a}`)).status));
  const tl = await call(sp, `/api/referrals/${a}`);
  check("the change is in the timeline with its reason", JSON.stringify(tl).includes("Hospital changed from"), tl.status);
  check("the patient sees the new hospital", (await call(pt, `/api/referrals/${a}`)).referral?.hospitalId === other?.id);
  check("Support cancels the moved referral", (await act(sp, a, "cancel", { reason: "QA" })).referral?.status === "CANCELLED");
  check("a cancelled referral cannot change hospital", (await act(sp, a, "change-hospital", { hospitalId: deskHospital, reason: "Patient moved", patientContacted: true })).status === 409);

  const b = await raise(`QA/CAN/${rnd().slice(0, 4)}`);
  await act(ht, b, "accept");
  check("Support cancels a referral the hospital already accepted", (await act(sp, b, "cancel", { reason: "Patient no longer needs it" })).referral?.status === "CANCELLED");

  // Alerts are written just after the response; give them a moment.
  await new Promise((res) => setTimeout(res, 2500));
  const inbox = async (t, id) => ((await call(t, "/api/notifications?pageSize=100")).rows || []).filter((n) => n.referralId === id).map((n) => n.title).join(" | ");
  const pb = await inbox(pt, b);
  check("patient is told the referral was received", /received|New referral/i.test(pb), pb);
  check("patient is told the hospital accepted", /accepted/i.test(pb), pb);
  check("patient is told it was cancelled", /cancelled/i.test(pb), pb);
  check("the hospital is told an accepted referral was cancelled", /cancelled/i.test(await inbox(ht, b)));
  check("Super Admin is alerted to the new referral", /New referral/i.test(await inbox(su, b)));
  check("Sudo Admin is alerted to the new referral", /New referral/i.test(await inbox(sudo, b)));
}

// ---------- Hospitals linked to a dispensary and superintendent hospital ----------
{
  const tag = rnd().slice(0, 5);
  const add = async (m, data) => (await call(su, `/api/admin/${m}`, { method: "POST", data })).row;
  const edit = (m, id, data) => call(su, `/api/admin/${m}/${id}`, { method: "PATCH", data });
  const post = (t, id, a, data = {}) => call(t, `/api/referrals/${id}/${a}`, { method: "POST", data });
  const depts = (await call(su, "/api/admin/departments")).rows;
  const disp = await add("dispensaries", { name: `QA Dispensary ${tag}` });
  const sup = await add("superintendent-hospitals", { name: `QA Superintendent ${tag}` });
  const sup2 = await add("superintendent-hospitals", { name: `QA Superintendent B ${tag}` });
  const base = { address: "1 Test Road", city: "Hyderabad", state: "Telangana", pincode: "500001", phone: "0401234567", email: "qa@hospital.example", departmentIds: [depts[0].id] };
  const make = (n, links) => add("hospitals", { ...base, name: `QA Hospital ${n} ${tag}`, code: `Q${n}${tag}`, ...links });
  const both = await make("A", { dispensaryIds: [disp.id], superintendentHospitalIds: [sup.id] });
  const onlyDisp = await make("B", { dispensaryIds: [disp.id], superintendentHospitalIds: [sup2.id] });
  const none = await make("C", {});
  const raise = async (extra) => {
    const d = await call(pt, "/api/referrals", { method: "POST", data: { referralLetterNo: `QA/LNK/${rnd().slice(0, 6)}`, departmentId: depts[0].id, ...extra } });
    await post(pt, d.referral?.id, "submit");
    return d.referral?.id;
  };
  const list = async (id) => { const x = await call(sp, `/api/referrals/${id}/suggestions`); return { ids: (x.rows || []).map((h) => h.id), note: x.note }; };
  const send = (id, h, extra = {}) => post(sp, id, "forward", { hospitalId: h.id, departmentId: depts[0].id, patientContacted: true, ...extra });

  const a = await raise({ dispensaryId: disp.id, superintendentHospitalId: sup.id });
  let l = await list(a);
  check("only the hospital linked to both is listed", l.ids.length === 1 && l.ids[0] === both.id, l);
  check("sending to a hospital linked to only one is refused", (await send(a, onlyDisp)).status === 400);
  check("sending to an unlinked hospital is refused", (await send(a, none)).status === 400);
  check("sending to the linked hospital works", (await send(a, both)).referral?.status === "FORWARDED");
  check("changing to an unlinked hospital is refused", (await post(sp, a, "change-hospital", { hospitalId: none.id, reason: "QA test", patientContacted: true })).status === 400);
  await post(sp, a, "cancel", { reason: "QA" });

  const b = await raise({ dispensaryId: disp.id });
  l = await list(b);
  check("with only a dispensary, its linked hospitals are listed", l.ids.length === 2 && l.ids.includes(both.id) && l.ids.includes(onlyDisp.id), l);

  await edit("hospitals", both.id, { isActive: false });
  const off = (await call(su, "/api/admin/hospitals")).rows.find((h) => h.id === both.id);
  check("deactivating a hospital keeps its departments and links", off.isActive === false && off.departmentIds.length === 1 && off.dispensaryIds.length === 1 && off.superintendentHospitalIds.length === 1, off);
  await edit("hospitals", both.id, { city: "Secunderabad" });
  check("editing an inactive hospital does not reactivate it", (await call(su, "/api/admin/hospitals")).rows.find((h) => h.id === both.id).isActive === false);
  await edit("hospitals", onlyDisp.id, { isActive: false });
  l = await list(b);
  check("a dispensary with no linked hospital shows all, with a note", l.ids.includes(none.id) && l.ids.length > 1 && /yet, so all hospitals/.test(l.note), l);
  await edit("hospitals", both.id, { isActive: true, superintendentHospitalIds: [] });
  await edit("hospitals", onlyDisp.id, { isActive: true, dispensaryIds: [], superintendentHospitalIds: [sup.id] });
  const c = await raise({ dispensaryId: disp.id, superintendentHospitalId: sup.id });
  l = await list(c);
  check("no hospital linked to both gives an empty list that says why", l.ids.length === 0 && /linked to both/.test(l.note), l);

  const gone = await call(su, `/api/admin/superintendent-hospitals/${sup2.id}`, { method: "DELETE" });
  check("an unused superintendent hospital can be deleted", gone.ok === true, gone);

  const mgr = await call(su, "/api/admin/users", { method: "POST", data: { name: "QA Manager", email: `qa-cm-${tag}@susali.test`, mobile: newMobile(), role: "CLUSTER_MANAGER", password: "QaTest@123", clusterIds: [(await call(su, "/api/admin/clusters")).rows[0].id] } });
  const offUser = await call(su, `/api/admin/users/${mgr.user?.id}`, { method: "PATCH", data: { isActive: false } });
  check("deactivating a Cluster Manager keeps their clusters", offUser.user?.isActive === false && offUser.user?.clusterIds.length === 1, offUser);

  for (const id of [b, c]) await post(sp, id, "cancel", { reason: "QA" });
  for (const h of [both, onlyDisp, none]) await edit("hospitals", h.id, { isActive: false });
  for (const [m, x] of [["dispensaries", disp], ["superintendent-hospitals", sup]]) await edit(m, x.id, { isActive: false });
}

// ---------- Forgot password (staff) ----------
{
  const em = `qa-reset-${rnd()}@susali.test`;
  await call(su, "/api/admin/users", { method: "POST", data: { name: "QA Reset", email: em, mobile: newMobile(), role: "SUPPORT", password: "QaTest@123" } });
  check("forgot password sends a code", (await call(null, "/api/auth/password/forgot", { method: "POST", data: { email: em.toUpperCase() } })).sent === true);
  check("an unknown email gets the same answer", (await call(null, "/api/auth/password/forgot", { method: "POST", data: { email: `nobody-${rnd()}@susali.test` } })).sent === true);
  check("a bad email is refused", (await call(null, "/api/auth/password/forgot", { method: "POST", data: { email: "not-an-email" } })).status === 400);
  check("a wrong code is refused", (await call(null, "/api/auth/password/reset", { method: "POST", data: { email: em, otp: "000000", password: "NewPass@789" } })).status === 400);
  check("a short new password is refused", (await call(null, "/api/auth/password/reset", { method: "POST", data: { email: em, otp: OTP, password: "short" } })).status === 400);
  check("the right code sets a new password", (await call(null, "/api/auth/password/reset", { method: "POST", data: { email: em, otp: OTP, password: "NewPass@789" } })).reset === true);
  check("the old password stops working", (await login(em, "QaTest@123")).status === 401);
  check("the new password works", (await login(em, "NewPass@789")).me?.role === "SUPPORT");
  check("the code cannot be used twice", (await call(null, "/api/auth/password/reset", { method: "POST", data: { email: em, otp: OTP, password: "Another@789" } })).status === 400);
}

// ---------- File links ----------
check("a tampered file link is refused", (await call(null, "/api/files?key=referrals/x/y.pdf&exp=9999999999&sig=bad")).status === 403);

console.log(fails ? `\n${fails} FAILED` : "\nAll functional checks passed");
process.exit(fails ? 1 : 0);
