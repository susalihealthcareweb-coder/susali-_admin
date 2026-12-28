import { prisma } from "@/lib/prisma";
import { route, ok } from "@/lib/api";
import { requireApi } from "@/lib/session";
import { withIdentity } from "@/lib/identity";
import { companyScope } from "@/lib/scope";
import { APPROVER_ROLES, employeeView } from "@/lib/employee-view";

// Self-registrations for this person's companies (PENDING by default).
export const GET = route(async (req) => {
  const me = await requireApi(APPROVER_ROLES);
  const status = new URL(req.url).searchParams.get("status") || "PENDING";
  const companies = await prisma.company.findMany({ where: companyScope(me), select: { id: true, name: true } });
  const cname = Object.fromEntries(companies.map((c) => [c.id, c.name]));
  const rows = await prisma.employee.findMany({
    where: { companyId: { in: companies.map((c) => c.id) }, selfRegistered: true, approvalStatus: status },
    orderBy: { createdAt: status === "PENDING" ? "asc" : "desc" },
    take: 100,
  });
  return ok({ rows: await withIdentity(rows.map((e) => ({ ...employeeView(me, e), companyName: cname[e.companyId] }))) });
});
