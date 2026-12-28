import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { route, body, ok, ApiError } from "@/lib/api";
import { requireApi } from "@/lib/session";
import { getScopedCompany, isObjectId } from "@/lib/scope";
import { audit } from "@/lib/audit";
import { hasIdentity, identityRequired } from "@/lib/identity";
import { notify } from "@/lib/notify";
import { APPROVER_ROLES, employeeView } from "@/lib/employee-view";

// Cluster Manager, Support or an admin approves or rejects a self-registration.
export const POST = route(async (req, { id }) => {
  const me = await requireApi(APPROVER_ROLES);
  if (!isObjectId(id)) throw new ApiError(404, "Employee not found.");
  const emp = await prisma.employee.findUnique({ where: { id } });
  if (!emp) throw new ApiError(404, "Employee not found.");
  const company = await getScopedCompany(me, emp.companyId);
  if (emp.approvalStatus !== "PENDING") throw new ApiError(409, "This registration has already been reviewed.");
  const { decision, note } = await body(req, z.object({
    decision: z.enum(["APPROVE", "REJECT"]),
    note: z.string().trim().max(500).optional(),
  }));
  if (decision === "REJECT" && !note) throw new ApiError(400, "Add a reason for rejecting.");
  const approved = decision === "APPROVE";
  if (approved && (await identityRequired()) && !(await hasIdentity(id))) throw new ApiError(409, "They have not added their photo and Aadhaar yet.");
  const updated = await prisma.employee.update({
    where: { id },
    data: {
      approvalStatus: approved ? "APPROVED" : "REJECTED",
      isActive: approved,
      approvalNote: note || null,
      approvedById: me.id,
      approvedAt: new Date(),
    },
  });
  await audit({ actor: me, action: approved ? "REGISTRATION_APPROVED" : "REGISTRATION_REJECTED", entity: "Employee", entityId: id, after: { note }, req });
  await notify(approved ? "EMPLOYEE_APPROVED" : "EMPLOYEE_REJECTED", { employee: { ...updated, company } });
  return ok({ employee: employeeView(me, updated) });
});
