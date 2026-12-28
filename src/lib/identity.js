import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "./prisma";
import { ApiError } from "./api";
import { getSettings } from "./settings";
import { readStart, deleteFile } from "./storage";
import { audit } from "./audit";
import { validAadhaar } from "./aadhaar";

// Photo and Aadhaar of employees and their family. The Aadhaar number is
// encrypted with AADHAAR_KEY (32 bytes, base64), which lives only in the
// environment: a copy of the database alone does not reveal any number.
export const IDENTITY_MAX_MB = 10;
export const identityPrefix = (employeeId) => `identity/${employeeId}`;

function masterKey() {
  const k = Buffer.from(process.env.AADHAAR_KEY || "", "base64");
  return k.length === 32 ? k : null;
}
export const identityReady = () => Boolean(masterKey());
function subKey(purpose) {
  const k = masterKey();
  if (!k) throw new ApiError(503, "Aadhaar storage is not set up yet. Please contact SUSALI support.");
  return Buffer.from(crypto.hkdfSync("sha256", k, "susali", purpose, 32));
}

export function encryptAadhaar(number, personId) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", subKey("aadhaar-encrypt"), iv);
  c.setAAD(Buffer.from(String(personId))); // ties the value to this person's record
  const data = Buffer.concat([c.update(number, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), data.toString("base64")].join(".");
}
export function decryptAadhaar(value, personId) {
  const [, iv, tag, data] = value.split(".").map((x, i) => (i ? Buffer.from(x, "base64") : x));
  const d = crypto.createDecipheriv("aes-256-gcm", subKey("aadhaar-encrypt"), iv);
  d.setAAD(Buffer.from(String(personId)));
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString("utf8");
}
const hashAadhaar = (n) => crypto.createHmac("sha256", subKey("aadhaar-match")).update(n).digest("hex");

export const identitySchema = z.object({
  aadhaar: z.string().transform((x) => x.replace(/\D/g, "")).refine(validAadhaar, "Check the Aadhaar number. It must be the 12 digits on the card."),
  photoKey: z.string().min(5, "Add a photo of the person."),
  frontKey: z.string().min(5, "Add a photo of the front of the Aadhaar card."),
  backKey: z.string().min(5).optional().nullable(),
  consent: z.literal(true, { message: "Please agree to SUSALI keeping the photo and Aadhaar." }),
});
export const familyIdentitySchema = identitySchema.optional().nullable();

export const identityRequired = async () => Boolean((await getSettings()).identityRequired);
export const hasIdentity = async (personId) => Boolean(await prisma.identity.findUnique({ where: { personId }, select: { id: true } }));

// Who on this card still has to add a photo and Aadhaar.
export async function identityStatus(employee) {
  const required = await identityRequired();
  if (!required) return { required, complete: true, people: [] };
  const [family, saved] = await Promise.all([
    prisma.familyMember.findMany({ where: { employeeId: employee.id, isActive: true }, select: { id: true, fullName: true, relation: true }, orderBy: { createdAt: "asc" } }),
    prisma.identity.findMany({ where: { employeeId: employee.id }, select: { personId: true } }),
  ]);
  const have = new Set(saved.map((x) => x.personId));
  const people = [
    { id: employee.id, familyMemberId: null, name: employee.fullName, relation: "Self", done: have.has(employee.id) },
    ...family.map((m) => ({ id: m.id, familyMemberId: m.id, name: m.fullName, relation: m.relation, done: have.has(m.id) })),
  ];
  return { required, complete: people.every((p) => p.done), people };
}

// For admins: everyone on a card with the last 4 digits, never the full number.
export async function cardIdentity(employee, family) {
  const rows = await prisma.identity.findMany({ where: { employeeId: employee.id }, select: { personId: true, aadhaarLast4: true, backKey: true } });
  if (!rows.length && !(await identityRequired())) return [];
  const of = Object.fromEntries(rows.map((x) => [x.personId, x]));
  return [{ id: employee.id, name: employee.fullName, relation: "Employee" }, ...family.map((m) => ({ id: m.id, name: m.fullName, relation: m.relation }))]
    .map((p) => ({ ...p, last4: of[p.id]?.aadhaarLast4 || null, hasBack: Boolean(of[p.id]?.backKey) }));
}

export async function assertIdentityComplete(employeeId) {
  const s = await identityStatus({ id: employeeId });
  if (!s.complete) throw new ApiError(403, "Add the photo and Aadhaar of everyone on your card first. If you don't see where, update the SUSALI app or use the website.");
}

// Marks people waiting for approval, so approvers see the photo or that it is missing.
export async function withIdentity(rows) {
  const waiting = rows.filter((e) => e.approvalStatus === "PENDING").map((e) => e.id);
  if (!waiting.length) return rows;
  const [required, saved] = await Promise.all([identityRequired(), prisma.identity.findMany({ where: { personId: { in: waiting } }, select: { personId: true } })]);
  const have = new Set(saved.map((x) => x.personId));
  return rows.map((e) => (e.approvalStatus === "PENDING" ? { ...e, hasPhoto: have.has(e.id), identityMissing: required && !have.has(e.id) } : e));
}

const isImage = (b) => Boolean(b && ((b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) || b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))));

// Validates before anything is written. Returns null when nothing was sent and nothing is required.
export async function checkIdentity(input, { employeeId, familyMemberId = null, self = false }) {
  if (!input) {
    if (await identityRequired()) throw new ApiError(400, "Add their photo and Aadhaar. If you don't see where, update the SUSALI app or use the website.");
    return null;
  }
  const keys = [input.photoKey, input.frontKey, input.backKey].filter(Boolean);
  if (new Set(keys).size !== keys.length) throw new ApiError(400, "Use a different photo for the person and each side of the Aadhaar card.");
  if (!keys.every((k) => k.startsWith(identityPrefix(employeeId) + "/") && !k.includes(".."))) throw new ApiError(400, "That upload does not belong to this card.");
  if (await prisma.identity.findFirst({ where: { OR: [{ photoKey: { in: keys } }, { frontKey: { in: keys } }, { backKey: { in: keys } }] }, select: { id: true } })) throw new ApiError(409, "That photo is already used. Take a new one.");
  const hash = hashAadhaar(input.aadhaar);
  // The same person may be an employee and also family on a spouse's card, so only
  // the same card, or two employees, count as a duplicate.
  const personId = self ? employeeId : familyMemberId;
  const same = await prisma.identity.findMany({ where: { aadhaarHash: hash }, select: { personId: true, employeeId: true, familyMemberId: true } });
  if (same.some((x) => x.personId !== personId && (x.employeeId === employeeId || (self && !x.familyMemberId)))) throw new ApiError(409, "This Aadhaar number is already registered for someone else.");
  const starts = await Promise.all(keys.map((k) => readStart(k)));
  if (!starts.every(isImage)) throw new ApiError(400, "One of the photos did not upload properly. Please add it again as a JPG or PNG.");
  return { ...input, hash };
}

export async function saveIdentity({ actor, employeeId, familyMemberId = null, checked, req }) {
  const personId = familyMemberId || employeeId;
  const old = await prisma.identity.findUnique({ where: { personId } });
  const data = {
    employeeId, familyMemberId,
    aadhaarEnc: encryptAadhaar(checked.aadhaar, personId), aadhaarHash: checked.hash, aadhaarLast4: checked.aadhaar.slice(-4),
    photoKey: checked.photoKey, frontKey: checked.frontKey, backKey: checked.backKey || null, consentAt: new Date(),
  };
  await prisma.identity.upsert({ where: { personId }, create: { personId, ...data }, update: data });
  if (!familyMemberId) await prisma.employee.update({ where: { id: employeeId }, data: { aadhaarLast4: data.aadhaarLast4 } });
  if (old) await removeFiles(old);
  await audit({ actor, action: old ? "UPDATE" : "CREATE", entity: "Identity", entityId: personId, after: { employeeId, familyMemberId }, req });
}

async function removeFiles(row) {
  await Promise.all([row.photoKey, row.frontKey, row.backKey].filter(Boolean).map((k) => deleteFile(k).catch((e) => console.error("identity file delete failed", e?.name))));
}

// Used when a person is erased, deleted, taken off a card or asked to add it again.
export async function deleteIdentities(where) {
  const rows = await prisma.identity.findMany({ where });
  await Promise.all(rows.map(removeFiles));
  await prisma.identity.deleteMany({ where });
  return rows.length;
}
