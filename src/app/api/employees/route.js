import { prisma } from "@/lib/prisma";
import { route, ok, pageParams } from "@/lib/api";
import { requireApi } from "@/lib/session";
import { withIdentity } from "@/lib/identity";
import { companyScope } from "@/lib/scope";
import { employeeSearch, employeeView } from "@/lib/employee-view";

// Employee search across the companies this person may see.
export const GET = route(async (req) => {
  const me = await requireApi(["SUPER_ADMIN", "SUDO_ADMIN", "SUPPORT", "CLUSTER_MANAGER"]);
  const url = new URL(req.url);
  const { take, skip, page } = pageParams(url, 30);
  const q = (url.searchParams.get("q") || "").trim();
  const companies = await prisma.company.findMany({ where: companyScope(me), select: { id: true, name: true } });
  const cname = Object.fromEntries(companies.map((c) => [c.id, c.name]));
  const companyId = url.searchParams.get("companyId");
  const status = url.searchParams.get("status"); // ACTIVE | INACTIVE | PENDING
  const ids = companies.map((c) => c.id).filter((id) => !companyId || id === companyId);
  const where = {
    AND: [
      { companyId: { in: ids } },
      url.searchParams.get("active") === "1" || status === "ACTIVE" ? { isActive: true } : {},
      status === "INACTIVE" ? { isActive: false } : {},
      status === "PENDING" ? { approvalStatus: "PENDING" } : {},
      // Employees added by a Cluster Manager have no approvalStatus at all.
      status === "ACTIVE" ? { OR: [{ approvalStatus: { isSet: false } }, { approvalStatus: null }, { approvalStatus: { in: ["APPROVED", "REJECTED"] } }] } : {},
      employeeSearch(me, q),
    ],
  };

  const [rows, total] = await Promise.all([
    prisma.employee.findMany({ where, orderBy: q ? { fullName: "asc" } : { updatedAt: "desc" }, take, skip, include: { _count: { select: { familyMembers: { where: { isActive: true } } } } } }),
    prisma.employee.count({ where }),
  ]);
  return ok({
    rows: await withIdentity(rows.map(({ _count, ...e }) => ({ ...employeeView(me, e), companyName: cname[e.companyId], familyCount: _count.familyMembers }))),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / take)),
  });
});
