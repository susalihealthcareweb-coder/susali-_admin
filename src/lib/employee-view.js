import { PATIENT_DOC_CATEGORIES } from "./constants";

// Only the Super Admin and Sudo Admin see and edit an employee's full record.
// Support and Cluster Managers approve registrations and pick employees for referrals, so
// they get just enough to recognise the person.
export const APPROVER_ROLES = ["SUPER_ADMIN", "SUDO_ADMIN", "SUPPORT", "CLUSTER_MANAGER"];
export const PROFILE_ROLES = ["SUPER_ADMIN", "SUDO_ADMIN"];
export const seesProfiles = (me) => PROFILE_ROLES.includes(me.role);

// Name, employee ID, company and status; the mobile only while they wait for approval.
export function employeeView(me, e) {
  if (seesProfiles(me)) return e;
  return {
    id: e.id,
    fullName: e.fullName,
    employeeCode: e.employeeCode,
    companyId: e.companyId,
    ...(e.company ? { company: e.company } : {}),
    isActive: e.isActive,
    approvalStatus: e.approvalStatus ?? null,
    approvalNote: e.approvalNote ?? null,
    selfRegistered: e.selfRegistered,
    createdAt: e.createdAt,
    ...(e.approvalStatus === "PENDING" ? { mobile: e.mobile } : {}),
  };
}

// Family on the card: the name and relation are enough to choose the patient.
export function familyView(me, m) {
  return seesProfiles(me) ? m : { id: m.id, fullName: m.fullName, relation: m.relation };
}

// Name and employee ID search; only the admins can also look people up by mobile.
export function employeeSearch(me, q) {
  const term = String(q || "").trim();
  if (!term) return {};
  const rx = { contains: term, mode: "insensitive" };
  const digits = term.replace(/\D/g, "");
  return { OR: [{ fullName: rx }, { employeeCode: rx }, ...(seesProfiles(me) && digits ? [{ mobile: { contains: digits } }] : [])] };
}

// Inside a referral staff still need the name and the number to call.
export function referralEmployeeView(me, e) {
  if (!e || seesProfiles(me) || me.role === "PATIENT") return e;
  return {
    id: e.id,
    fullName: e.fullName,
    employeeCode: e.employeeCode,
    mobile: e.mobile,
    isActive: e.isActive,
    ...(e.company ? { company: e.company } : {}),
  };
}

// A Cluster Manager follows a referral's progress; the Privacy policy promises no medical
// details, mobile, age or blood group. Only what is listed here is sent, so a new field stays
// private until someone adds it. Whoever raised the referral also gets back what they entered.
const CM_FIELDS = ["id", "referralNo", "employeeId", "familyMemberId", "patientName", "patientRelation", "raisedById", "raisedBy", "companyId", "companyName", "clusterId", "urgency", "status", "submittedAt", "forwardedAt", "acceptedAt", "visitedAt", "completedAt", "closedAt", "createdAt", "updatedAt"];
const CM_RAISER_FIELDS = ["dispensaryId", "dispensary", "dispensaryVisitDate", "superintendentHospitalId", "superintendentHospital", "superintendentName", "referralLetterNo", "referralDate", "departmentId", "department", "infoRequestNote", "rejectReason"];
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

export function referralView(me, r) {
  if (!r || me.role !== "CLUSTER_MANAGER") return r;
  const raised = r.raisedById === me.id;
  return {
    ...pick(r, CM_FIELDS),
    ...(raised ? pick(r, CM_RAISER_FIELDS) : {}),
    ...(r.hospital !== undefined ? { hospital: r.hospital && pick(r.hospital, ["id", "name", "address", "city", "phone"]) } : {}),
    ...(r.employee ? { employee: pick(r.employee, ["id", "fullName", "employeeCode", "isActive", "company"]) } : {}),
    ...(r.familyMember ? { familyMember: pick(r.familyMember, ["id", "fullName", "relation"]) } : {}),
    // Remarks are free text and can mention the illness.
    ...(r.history ? { history: r.history.map((h) => ({ ...h, remarks: null })) } : {}),
    ...(r.documents ? { documents: raised ? r.documents.filter((d) => PATIENT_DOC_CATEGORIES.includes(d.category)) : [] } : {}),
  };
}
