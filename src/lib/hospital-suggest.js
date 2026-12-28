import { prisma } from "./prisma";
import { ApiError } from "./api";

const ACTIVE = ["FORWARDED", "ACCEPTED", "VISITED", "UNDER_TREATMENT"];

// The hospitals a referral may go to: those linked (Masters > Hospitals) to both
// its dispensary and its superintendent hospital. The company's dispensary counts
// when the referral names none. A dispensary or superintendent hospital with no
// hospital linked yet does not limit the list. `note` explains the list to staff.
export async function linkedHospitals(referral) {
  const [hospitals, company, superintendent] = await Promise.all([
    prisma.hospital.findMany({ where: { isActive: true }, select: { id: true, name: true, city: true, departmentIds: true, dispensaryIds: true, superintendentHospitalIds: true } }),
    prisma.company.findUnique({ where: { id: referral.companyId }, select: { city: true, dispensaryId: true } }),
    referral.superintendentHospitalId ? prisma.superintendentHospital.findUnique({ where: { id: referral.superintendentHospitalId }, select: { id: true, name: true } }) : null,
  ]);
  const dispensaryId = referral.dispensaryId || company?.dispensaryId;
  const dispensary = dispensaryId ? await prisma.dispensary.findUnique({ where: { id: dispensaryId }, select: { id: true, name: true } }) : null;
  const sources = [[dispensary, "dispensaryIds"], [superintendent, "superintendentHospitalIds"]]
    .filter(([x]) => x)
    .map(([x, key]) => ({ ...x, key, linked: hospitals.some((h) => h[key].includes(x.id)) }));
  const used = sources.filter((s) => s.linked);
  const rows = hospitals.filter((h) => used.every((s) => h[s.key].includes(s.id)));
  const names = (list) => list.map((s) => s.name).join(" and ");
  const unlinked = sources.filter((s) => !s.linked);
  const note = !sources.length ? "This referral has no dispensary or superintendent hospital, so all hospitals are shown."
    : !used.length ? `No hospital is linked to ${names(unlinked)} yet, so all hospitals are shown.`
      : !rows.length ? `No hospital is linked to both ${names(used)}. Ask an admin to link one in Masters > Hospitals.`
        : `Showing only hospitals linked to ${names(used)}.${unlinked.length ? ` No hospital is linked to ${names(unlinked)} yet.` : ""}`;
  return { rows, note, company };
}

// Stops a referral from being sent to a hospital that is not in its list.
export async function assertLinkedHospital(referral, hospital) {
  const { rows } = await linkedHospitals(referral);
  if (!rows.some((h) => h.id === hospital.id)) throw new ApiError(400, `${hospital.name} is not linked to this referral's dispensary and superintendent hospital. Choose a hospital from the list.`);
}

// Ranks the linked hospitals for a referral: offers the department first, then in the
// employee's company city, then the lightest current load. The first one is
// what SUSALI suggests; the verifier can pick any other.
export async function suggestHospitals(referral) {
  const [{ rows: hospitals, note, company }, loads] = await Promise.all([
    linkedHospitals(referral),
    prisma.referral.groupBy({ by: ["hospitalId"], where: { status: { in: ACTIVE }, hospitalId: { not: null } }, _count: { _all: true } }),
  ]);
  const load = Object.fromEntries(loads.map((l) => [l.hospitalId, l._count._all]));
  const city = (company?.city || "").trim().toLowerCase();
  const declined = (referral.declineReason || "").toLowerCase();
  const rows = hospitals.map((h) => ({
    id: h.id,
    name: h.name,
    city: h.city,
    offersDepartment: !referral.departmentId || h.departmentIds.includes(referral.departmentId),
    sameCity: Boolean(city) && h.city.trim().toLowerCase() === city,
    openReferrals: load[h.id] || 0,
    declinedBefore: Boolean(declined) && declined.startsWith(h.name.toLowerCase()),
  }));
  rows.sort((a, b) =>
    Number(a.declinedBefore) - Number(b.declinedBefore) ||
    Number(b.offersDepartment) - Number(a.offersDepartment) ||
    Number(b.sameCity) - Number(a.sameCity) ||
    a.openReferrals - b.openReferrals ||
    a.name.localeCompare(b.name)
  );
  return { note, rows: rows.map((r, i) => ({ ...r, suggested: i === 0 && r.offersDepartment && !r.declinedBefore })) };
}
