import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { staffPage } from "@/lib/page";
import { APPROVER_ROLES, seesProfiles } from "@/lib/employee-view";
import { listReferrals } from "@/lib/referral-queries";
import { PageHeader, Section, Field, Badge, Empty } from "@/components/ui";
import { IdentityCard } from "@/components/Identity";
import { cardIdentity, identityRequired } from "@/lib/identity";
import FamilyManager from "@/components/FamilyManager";
import ReferralCard from "@/components/ReferralCard";
import { EmployeeDialog, EmployeeStatusToggle } from "@/components/CompanyTools";
import RegistrationActions from "@/components/RegistrationActions";
import DeleteButton from "@/components/DeleteButton";
import EraseButton from "@/components/EraseButton";
import { fmtDate, fmtDateTime, ageFrom } from "@/lib/format";

export const metadata = { title: "Employee" };

// Everything about one employee: profile, family on the card and referrals. Super Admin and Sudo Admin only;
// just the Super Admin can deactivate, delete, erase or remove family.
export default async function EmployeePage({ params }) {
  const { me, base, role } = await staffPage(params, APPROVER_ROLES);
  // Older alerts link here: send approvers to the approvals list instead.
  if (!seesProfiles(me)) redirect(`${base}/registrations`);
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/.test(id)) notFound();
  const e = await prisma.employee.findUnique({ where: { id }, include: { company: { include: { cluster: { select: { name: true } } } } } });
  if (!e) notFound();
  const [family, refs, needsId] = await Promise.all([
    prisma.familyMember.findMany({ where: { employeeId: id, isActive: true }, orderBy: { createdAt: "asc" } }),
    listReferrals(me, { extra: { employeeId: id } }, { take: 50 }),
    identityRequired(),
  ]);
  const people = await cardIdentity(e, family);
  const isSuper = role === "SUPER_ADMIN";
  const pending = e.approvalStatus === "PENDING";

  return (
    <div className="space-y-5">
      <PageHeader
        back={{ href: `${base}/companies/${e.companyId}`, label: e.company.name }}
        title={e.fullName}
        subtitle={`Emp ID ${e.employeeCode} · ${e.company.name}`}
        actions={
          <>
            <EmployeeDialog companyId={e.companyId} employee={JSON.parse(JSON.stringify(e))} trigger={<button className="btn-secondary">Edit</button>} />
            {isSuper && !pending && <EmployeeStatusToggle id={e.id} isActive={e.isActive} />}
            {isSuper && <DeleteButton url={`/api/employees/${e.id}`} what={e.fullName} back={`${base}/companies/${e.companyId}`} />}
          </>
        }
      />
      {e.deletionRequestedAt && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-50 px-4 py-3 ring-1 ring-red-200">
          <span className="text-sm text-red-800">Account deletion requested on {fmtDateTime(e.deletionRequestedAt)}. {!isSuper ? "Only the Super Admin can complete it." : refs.total ? "This employee has referrals, so erase their personal data instead of deleting." : "Delete the employee to complete it."}</span>
          {isSuper && refs.total > 0 && e.fullName !== "Erased employee" && <EraseButton url={`/api/employees/${e.id}/erase`} what={e.fullName} />}
        </div>
      )}
      {pending && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200">
          <span className="text-sm text-amber-900">This employee registered themselves and is waiting for approval.</span>
          <RegistrationActions id={e.id} name={e.fullName} />
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <Section title="Profile" className="lg:col-span-2" actions={e.approvalStatus === "REJECTED" ? <Badge tone="red">Rejected</Badge> : e.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="red">Inactive</Badge>}>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="Full name">{e.fullName}</Field>
            <Field label="Employee ID">{e.employeeCode}</Field>
            <Field label="Mobile (login)">{e.mobile}</Field>
            <Field label="Gender">{e.gender}</Field>
            <Field label="Date of birth">{fmtDate(e.dateOfBirth)} ({ageFrom(e.dateOfBirth)} yrs)</Field>
            <Field label="Blood group">{e.bloodGroup}</Field>
            <Field label="Email">{e.email}</Field>
            <Field label="Department">{e.department}</Field>
            <Field label="Designation">{e.designation}</Field>
            <Field label="Aadhaar (last 4)">{e.aadhaarLast4 ? `XXXX XXXX ${e.aadhaarLast4}` : null}</Field>
            <Field label="Address">{e.address}</Field>
            <Field label="Emergency contact">{e.emergencyName ? `${e.emergencyName}${e.emergencyMobile ? ` · ${e.emergencyMobile}` : ""}` : null}</Field>
            <Field label="Company"><Link className="link" href={`${base}/companies/${e.companyId}`}>{e.company.name}</Link></Field>
            <Field label="Cluster">{e.company.cluster?.name}</Field>
            <Field label="Last app login">{e.lastLoginAt ? fmtDateTime(e.lastLoginAt) : "Never"}</Field>
          </dl>
          {e.selfRegistered && <p className="mt-4 text-xs text-slate-500">Self-registered on {fmtDateTime(e.createdAt)}.</p>}
        </Section>
        <Section title="Referrals at a glance">
          <dl className="grid grid-cols-2 gap-3 text-center">
            {[["Total", refs.total], ["Open", refs.rows.filter((r) => !["COMPLETED", "CLOSED", "CANCELLED", "REJECTED", "DRAFT"].includes(r.status)).length], ["Completed", refs.rows.filter((r) => ["COMPLETED", "CLOSED"].includes(r.status)).length], ["Family", refs.rows.filter((r) => r.patientRelation && r.patientRelation !== "Self").length]].map(([l, n]) => (
              <div key={l} className="rounded-xl bg-gold-50/60 p-3 ring-1 ring-gold-100"><dt className="text-[11px] font-semibold uppercase tracking-wide text-gold-700">{l}</dt><dd className="font-display text-2xl font-bold text-brand-900">{n}</dd></div>
            ))}
          </dl>
        </Section>
      </div>

      {people.length > 0 && (
        <Section title="Photo and Aadhaar">
          <div className="grid gap-3 sm:grid-cols-2">
            {people.map((p) => <IdentityCard key={p.id} personId={p.id} name={p.name} relation={p.relation} last4={p.last4} hasBack={p.hasBack} />)}
          </div>
          <p className="mt-3 text-xs text-slate-500">Only the Super Admin and Sudo Admin see this. Every look at an Aadhaar is recorded in the audit log.</p>
        </Section>
      )}

      <FamilyManager members={JSON.parse(JSON.stringify(family))} apiBase={`/api/employees/${e.id}/family`} staff canRemove={isSuper} identity={needsId} employeeId={e.id} />

      <Section title={`Referrals (${refs.total})`}>
        {refs.rows.length ? (
          <div className="stagger grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            {refs.rows.map((r) => <ReferralCard key={r.id} r={r} me={me} href={`${base}/referrals/${r.id}`} />)}
          </div>
        ) : <Empty title="No referrals yet" />}
      </Section>
    </div>
  );
}
