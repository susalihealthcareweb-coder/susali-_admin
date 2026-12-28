// Photo and Aadhaar: compulsory switch, encryption, and who may see what.
// Run by test-e2e.mjs against the test server and the susali_test database only.
import { PrismaClient } from "@prisma/client";
import { validAadhaar } from "../src/lib/aadhaar.js";

const BASE = process.argv[2];
if (!/\/susali_test(\?|$)/.test(process.env.DATABASE_URL || "")) throw new Error("Not the test database");
const db = new PrismaClient();
let failures = 0;
const check = (label, ok, info) => { if (!ok) failures++; console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  → ${JSON.stringify(info)?.slice(0, 300)}`}`); };
async function call(token, path, { method = "GET", data } = {}) {
  const r = await fetch(BASE + path, { method, headers: { ...(data ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: data ? JSON.stringify(data) : undefined });
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
}
const login = async (email, password = "Demo@1234") => (await call(null, "/api/mobile/auth/login", { method: "POST", data: { email, password } })).token;
const aadhaar = () => { for (;;) { const n = `${2 + Math.floor(Math.random() * 8)}${String(Math.random()).slice(2, 13).padEnd(11, "0")}`; if (validAadhaar(n)) return n; } };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
async function put(token, extra = {}, buf = PNG) {
  const s = await call(token, "/api/uploads/sign", { method: "POST", data: { purpose: "identity", fileName: "p.png", mimeType: "image/png", size: buf.length, ...extra } });
  if (s.status !== 200) return s;
  const r = await fetch(new URL(s.url, BASE), { method: "PUT", headers: { "content-type": "image/png" }, body: buf });
  if (!r.ok) throw new Error("upload " + r.status);
  return s.key;
}
const pack = async (token, extra, n = aadhaar()) => { const [photoKey, frontKey, backKey] = await Promise.all([put(token, extra), put(token, extra), put(token, extra)]); return { aadhaar: n, photoKey, frontKey, backKey, consent: true }; };

const [su, sudo, sp, cm, cm2, ht] = await Promise.all([["admin@susali.in", "ChangeMe@123"], ["sudo@susali.in"], ["support@susali.in"], ["cm@susali.in"], ["cm2@susali.in"], ["hospital@susali.in"]].map((a) => login(...a)));
const { settings } = await call(su, "/api/admin/settings");
const nums = Object.fromEntries(Object.entries(settings).filter(([k]) => k !== "workingDays"));
const turn = (on) => call(su, "/api/admin/settings", { method: "PUT", data: { settings: { ...nums, identityRequired: on } } });

try {
  check("Sudo Admin cannot flip the switch", (await call(sudo, "/api/admin/settings", { method: "PUT", data: { settings: { ...nums, identityRequired: true } } })).status === 403);
  check("Super Admin turns it on", (await turn(true)).status === 200);

  const co = (await call(cm, "/api/companies")).rows.find((c) => c.isActive);
  const reg = async (name) => {
    const mobile = "6" + String(Math.random()).slice(2, 11).padEnd(9, "1");
    await call(null, "/api/auth/register/otp", { method: "POST", data: { mobile } });
    return call(null, "/api/mobile/auth/register", { method: "POST", data: { companyId: co.id, employeeCode: "ID" + mobile.slice(-6), fullName: name, gender: "Male", dateOfBirth: "1990-01-01", department: "P", designation: "O", address: "1 Test Road", emergencyName: "QA C", emergencyMobile: "9876500009", mobile, otp: "123456", consent: true } });
  };
  const a = await reg("QA Identity One"); const pa = a.token; const aid = a.me?.id;
  check("a new employee is told the photo and Aadhaar are pending", a.me?.identityOn && a.me?.identityPending, a);
  const row = async (t) => (await call(t, "/api/registrations")).rows.find((e) => e.id === aid);
  check("approvers see it is missing", (await row(sp))?.identityMissing === true);
  check("approval waits for it", (await call(cm, `/api/employees/${aid}/approval`, { method: "POST", data: { decision: "APPROVE" } })).status === 409);

  const send = (t, d) => call(t, "/api/patient/identity", { method: "POST", data: d });
  const good = await pack(pa);
  check("a wrong Aadhaar number is refused", (await send(pa, { ...good, aadhaar: good.aadhaar.slice(0, 11) + ((Number(good.aadhaar[11]) + 1) % 10) })).status === 400);
  for (const k of ["photoKey", "frontKey", "aadhaar", "consent"]) check(`${k} is compulsory`, (await send(pa, { ...good, [k]: undefined })).status === 400);
  check("a file that is not a photo is refused", (await send(pa, { ...good, photoKey: await put(pa, {}, Buffer.from("<script>alert(1)</script>")) })).status === 400);
  check("a file never uploaded is refused", (await send(pa, { ...good, photoKey: good.photoKey.replace(/.{6}\.png$/, "zzzzzz.png") })).status === 400);
  check("another card's upload is refused", (await send(pa, { ...good, photoKey: `identity/${"a".repeat(24)}/x.png` })).status === 400);
  check("PDFs are refused", (await put(pa, { mimeType: "application/pdf" })).status === 400);
  const r = await send(pa, good);
  check("photo and Aadhaar are saved", r.status === 201 && r.complete, r);
  check("they cannot be swapped afterwards", (await send(pa, await pack(pa))).status === 409);
  check("the app is no longer blocked", (await call(pa, "/api/me")).me?.identityPending === false);

  const stored = await db.identity.findUnique({ where: { personId: aid } });
  const raw = JSON.stringify([stored, await db.employee.findUnique({ where: { id: aid } }), await db.auditLog.findMany({ where: { entityId: aid } })]);
  check("the number is never stored in the clear", stored?.aadhaarEnc?.startsWith("v1.") && !raw.includes(good.aadhaar));

  const see = (t, kind, q = `personId=${aid}`) => call(t, `/api/identity?${q}&kind=${kind}`);
  for (const [who, t] of [["Super Admin", su], ["Sudo Admin", sudo]]) {
    check(`${who} reads the number`, (await see(t, "number")).number === good.aadhaar);
    for (const k of ["photo", "front", "back"]) { const x = await see(t, k); const f = x.url && await fetch(new URL(x.url, BASE)); check(`${who} opens the ${k}`, f?.ok && Buffer.from(await f.arrayBuffer()).equals(PNG), x); }
  }
  for (const [who, t] of [["Support", sp], ["Cluster Manager", cm]]) {
    check(`${who} sees the face photo while approving`, Boolean((await see(t, "photo")).url));
    for (const k of ["front", "back", "number"]) check(`${who} cannot see the Aadhaar ${k}`, (await see(t, k)).status === 403);
    const e = await row(t);
    check(`${who} gets no Aadhaar in the list`, e?.hasPhoto && !JSON.stringify(e).toLowerCase().includes("aadhaar"), e);
  }
  for (const [who, t] of [["another cluster's manager", cm2], ["hospital", ht], ["signed-out visitor", null]]) for (const k of ["photo", "front", "number"]) check(`${who} cannot see the ${k}`, [401, 403, 404].includes((await see(t, k)).status));
  check("employee sees their own Aadhaar photo", Boolean((await see(pa, "front")).url));
  check("Support approves", (await call(sp, `/api/employees/${aid}/approval`, { method: "POST", data: { decision: "APPROVE" } })).status === 200);
  for (const [who, t] of [["Support", sp], ["Cluster Manager", cm]]) check(`${who} loses the photo after approval`, (await see(t, "photo")).status === 403);

  const kid = { fullName: "QA Identity Child", relation: "Son", gender: "Male", dateOfBirth: "2015-01-01" };
  check("family cannot be added without it", (await call(pa, "/api/patient/family", { method: "POST", data: kid })).status === 400);
  check("one number cannot be used twice on a card", (await call(pa, "/api/patient/family", { method: "POST", data: { ...kid, identity: await pack(pa, {}, good.aadhaar) } })).status === 409);
  const f = await call(pa, "/api/patient/family", { method: "POST", data: { ...kid, identity: await pack(pa) } });
  check("family is added with photo and Aadhaar", f.status === 201 && !JSON.stringify(f).toLowerCase().includes("aadhaar"), f);
  check("card is complete", (await call(pa, "/api/patient/identity")).complete);
  const c = await call(cm, `/api/employees/${aid}/family`, { method: "POST", data: { ...kid, fullName: "QA Identity Niece", relation: "Other", identity: await pack(cm, { employeeId: aid }) } });
  check("Cluster Manager adds family with photo and Aadhaar", c.status === 201, c);
  check("Cluster Manager cannot look at it afterwards", (await see(cm, "photo", `personId=${c.member?.id}`)).status >= 403);
  check("other cluster cannot upload for this card", [403, 404].includes((await put(cm2, { employeeId: aid })).status));

  const b = await reg("QA Identity Two");
  check("another employee cannot see this card", (await see(b.token, "photo")).status === 404);
  check("one number cannot register two employees", (await send(b.token, await pack(b.token, {}, good.aadhaar))).status === 409);
  check("an unfinished employee cannot raise a referral", (await call(b.token, "/api/referrals", { method: "POST", data: {} })).status === 403);

  // Hospital: only the face photo, only through a referral it can open.
  const hosp = (await db.user.findFirst({ where: { email: "hospital@susali.in" } })).hospitalId;
  const emp = await db.employee.findUnique({ where: { id: aid }, include: { company: true } });
  const ref = await db.referral.create({ data: { referralNo: "QA-ID-" + Date.now(), employeeId: aid, companyId: emp.companyId, clusterId: emp.company.clusterId, hospitalId: hosp, status: "FORWARDED", patientName: emp.fullName, patientRelation: "Self" } });
  const rq = `referralId=${ref.id}`;
  check("hospital sees the patient's face photo on its referral", Boolean((await see(ht, "photo", rq)).url));
  for (const k of ["front", "number"]) check(`hospital cannot see the Aadhaar ${k}`, (await see(ht, k, rq)).status === 403);
  check("Support cannot use the referral to see the photo", (await see(sp, "photo", rq)).status === 403);
  await db.referral.delete({ where: { id: ref.id } });

  const full = await call(sudo, `/api/employees/${aid}`);
  check("admin profile lists who has it, last 4 only", full.identity?.length === 3 && full.identity.every((p) => /^\d{4}$/.test(p.last4)) && !JSON.stringify(full).includes(good.aadhaar), full.identity);
  check("Support cannot ask for it again", (await call(sp, `/api/identity?personId=${aid}`, { method: "DELETE" })).status === 403);
  const link = (await see(su, "front")).url;
  check("admin asks for it again", (await call(sudo, `/api/identity?personId=${aid}`, { method: "DELETE" })).status === 200 && (await call(pa, "/api/me")).me?.identityPending);
  check("the old photo is really deleted", (await fetch(new URL(link, BASE))).status === 404);
  check("removing a family member deletes theirs", (await call(pa, `/api/patient/family/${f.member?.id}`, { method: "DELETE" })).status === 200 && !(await db.identity.findUnique({ where: { personId: f.member.id } })));
  await call(su, `/api/employees/${aid}/erase`, { method: "POST", data: {} });
  check("erasing the employee deletes the whole card's", (await db.identity.count({ where: { employeeId: aid } })) === 0);
} finally {
  check("switched back off", (await turn(false)).status === 200);
  await db.$disconnect();
}
const off = await call(cm, "/api/employees?status=PENDING");
check("with the switch off nothing is asked for", off.rows.every((e) => !e.identityMissing));
console.log(failures ? `${failures} FAILED` : "All photo and Aadhaar checks passed");
process.exit(failures ? 1 : 0);
