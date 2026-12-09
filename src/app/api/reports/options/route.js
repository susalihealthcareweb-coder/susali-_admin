import { prisma } from "@/lib/prisma";
import { route, ok } from "@/lib/api";
import { requireApi } from "@/lib/session";
import { companyScope } from "@/lib/scope";

// Filter choices for the Reports screen in the app (same lists as the website's Reports page).
export const GET = route(async () => {
  const me = await requireApi(["SUPER_ADMIN", "SUDO_ADMIN", "SUPPORT", "HOSPITAL_USER"]);
  const admin = me.role !== "HOSPITAL_USER";
  const [clusters, companies, hospitals] = await Promise.all([
    admin ? prisma.cluster.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
    admin ? prisma.company.findMany({ where: companyScope(me), select: { id: true, name: true }, orderBy: { name: "asc" }, take: 1000 }) : [],
    admin ? prisma.hospital.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
  ]);
  return ok({ clusters, companies, hospitals });
});
