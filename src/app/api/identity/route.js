import { prisma } from "@/lib/prisma";
import { route, ok, ApiError } from "@/lib/api";
import { requireApi } from "@/lib/session";
import { getScopedReferral, isObjectId } from "@/lib/scope";
import { scopedEmployee } from "@/lib/family-staff";
import { PROFILE_ROLES, seesProfiles } from "@/lib/employee-view";
import { decryptAadhaar, deleteIdentities } from "@/lib/identity";
import { signDownload } from "@/lib/storage";
import { audit } from "@/lib/audit";

const NONE = () => new ApiError(404, "No photo or Aadhaar on file.");
async function find(personId) {
  if (!isObjectId(personId)) throw NONE();
  const row = await prisma.identity.findUnique({ where: { personId } });
  if (!row) throw NONE();
  return row;
}

// ?personId=…&kind=photo|front|back|number, or ?referralId=…&kind=photo.
//   Super and Sudo Admin: everything.
//   Support and Cluster Manager: the face photo while the employee waits for approval.
//   Hospital: the patient's face photo on a referral sent to it.
//   Employee: the photos on their own card.
export const GET = route(async (req) => {
  const me = await requireApi();
  const q = new URL(req.url).searchParams;
  const kind = q.get("kind") || "photo";
  if (!["photo", "front", "back", "number"].includes(kind)) throw new ApiError(400, "Unknown file.");
  let row;
  if (q.get("referralId")) {
    if (kind !== "photo" || !(seesProfiles(me) || me.role === "HOSPITAL_USER")) throw new ApiError(403, "You do not have access to this photo.");
    const r = await getScopedReferral(me, q.get("referralId"));
    row = await find(r.familyMemberId || r.employeeId);
  } else if (seesProfiles(me)) {
    row = await find(q.get("personId"));
  } else if (me.role === "PATIENT") {
    row = await find(q.get("personId"));
    if (row.employeeId !== me.id) throw NONE();
    if (kind === "number") throw new ApiError(403, "You do not have access to this number.");
  } else if (["SUPPORT", "CLUSTER_MANAGER"].includes(me.role)) {
    const e = await scopedEmployee(me, q.get("personId"));
    if (kind !== "photo" || e.approvalStatus !== "PENDING") throw new ApiError(403, "You do not have access to this photo.");
    row = await find(e.id);
  } else throw new ApiError(403, "You do not have access to this photo.");

  if (kind !== "photo") await audit({ actor: me, action: "FILE_VIEW", entity: "Identity", entityId: row.personId, after: { viewed: kind === "number" ? "Aadhaar number" : `Aadhaar ${kind}` }, req });
  if (kind === "number") return ok({ number: decryptAadhaar(row.aadhaarEnc, row.personId) });
  const key = row[`${kind}Key`];
  if (!key) throw NONE();
  return ok({ url: await signDownload(key, `${kind}.${key.endsWith(".png") ? "png" : "jpg"}`, key.endsWith(".png") ? "image/png" : "image/jpeg") });
});

// An admin clears a wrong or unreadable photo or Aadhaar; the person is asked again.
export const DELETE = route(async (req) => {
  const me = await requireApi(PROFILE_ROLES);
  const row = await find(new URL(req.url).searchParams.get("personId"));
  await deleteIdentities({ personId: row.personId });
  await audit({ actor: me, action: "DELETE", entity: "Identity", entityId: row.personId, req });
  return ok({ ok: true });
});
