// Only the Super Admin sees an employee's full record. Sudo Admin, Support and
// Cluster Managers approve registrations and pick employees for referrals, so
// they get just enough to recognise the person.
export const APPROVER_ROLES = ["SUPER_ADMIN", "SUDO_ADMIN", "SUPPORT", "CLUSTER_MANAGER"];
export const seesProfiles = (me) => me.role === "SUPER_ADMIN";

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

// Name and employee ID search; only the Super Admin can also look people up by mobile.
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

// The audit log keeps full before/after values; hide them for employee records.
export function auditView(me, row) {
  if (seesProfiles(me) || !["Employee", "FamilyMember"].includes(row.entity)) return row;
  return { ...row, before: null, after: null };
}
