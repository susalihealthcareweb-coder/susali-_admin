import { prisma } from "./prisma";
import { issueMobileToken } from "./mobile-token";
import { loadPerson } from "./session";
import { identityStatus, identityRequired } from "./identity";
import { ok } from "./api";

// What the app needs about the signed-in person, plus a fresh token.
export async function mobileSession(person) {
  // A sign-in happening now: newer than any password change.
  const me = await loadPerson({ ...person, signedInAt: Date.now() });
  const token = await issueMobileToken({ id: person.id, role: person.role });
  return ok({ token, me: await profileOf(me) });
}

export async function profileOf(me) {
  if (!me) return null;
  if (me.role === "PATIENT") {
    const e = me.employee;
    const family = await prisma.familyMember.count({ where: { employeeId: e.id, isActive: true } });
    const identity = await identityStatus(e);
    return {
      role: "PATIENT",
      identityOn: identity.required,
      identityPending: identity.required && !identity.complete,
      id: e.id,
      name: e.fullName,
      mobile: e.mobile,
      email: e.email,
      employeeCode: e.employeeCode,
      gender: e.gender,
      dateOfBirth: e.dateOfBirth,
      bloodGroup: e.bloodGroup,
      department: e.department,
      designation: e.designation,
      address: e.address,
      emergencyName: e.emergencyName,
      emergencyMobile: e.emergencyMobile,
      company: e.company ? { id: e.company.id, name: e.company.name } : null,
      approvalStatus: e.approvalStatus || "APPROVED",
      consentGiven: Boolean(e.consentAt),
      familyCount: family,
      deletionRequestedAt: e.deletionRequestedAt || null,
    };
  }
  const clusters = me.clusterIds?.length ? await prisma.cluster.findMany({ where: { id: { in: me.clusterIds } }, select: { id: true, name: true } }) : [];
  const u = await prisma.user.findUnique({ where: { id: me.id }, select: { deletionRequestedAt: true } });
  const hospital = me.hospitalId ? await prisma.hospital.findUnique({ where: { id: me.hospitalId }, select: { id: true, name: true, city: true } }) : null;
  return { identityOn: await identityRequired(), role: me.role, id: me.id, name: me.name, email: me.email, clusters, hospital, deletionRequestedAt: u?.deletionRequestedAt || null };
}
