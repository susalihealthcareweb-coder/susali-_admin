import { requirePage } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import PatientShell from "@/components/PatientShell";
import Consent from "@/components/Consent";
import IdentityGate from "@/components/IdentityGate";
import { identityStatus } from "@/lib/identity";

export const metadata = { title: { default: "My SUSALI", template: "%s · SUSALI" } };

export default async function PatientLayout({ children }) {
  const me = await requirePage(["PATIENT"]);
  const [unread, identity] = await Promise.all([
    prisma.notification.count({ where: { employeeId: me.id, channel: "IN_APP", isRead: false } }),
    identityStatus(me.employee),
  ]);
  return (
    <PatientShell name={me.name} unread={unread}>
      {!me.employee.consentAt ? <Consent /> : identity.complete ? children : <IdentityGate people={identity.people} />}
    </PatientShell>
  );
}
