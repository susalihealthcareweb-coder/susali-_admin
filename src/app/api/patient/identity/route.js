import { prisma } from "@/lib/prisma";
import { route, body, ok, ApiError } from "@/lib/api";
import { requireApi } from "@/lib/session";
import { v } from "@/lib/validators";
import { checkIdentity, hasIdentity, identitySchema, identityStatus, saveIdentity } from "@/lib/identity";

// The employee adds the photo and Aadhaar for themselves and their family.
export const GET = route(async () => {
  const me = await requireApi(["PATIENT"]);
  return ok(await identityStatus(me.employee));
});

export const POST = route(async (req) => {
  const me = await requireApi(["PATIENT"]);
  const { familyMemberId, ...input } = await body(req, identitySchema.extend({ familyMemberId: v.optObjectId }));
  if (familyMemberId && !(await prisma.familyMember.findFirst({ where: { id: familyMemberId, employeeId: me.id, isActive: true }, select: { id: true } }))) throw new ApiError(404, "Family member not found.");
  // Once saved only an admin can ask for it again, so an approved identity cannot be swapped.
  if (await hasIdentity(familyMemberId || me.id)) throw new ApiError(409, "This photo and Aadhaar are already saved. Contact SUSALI to change them.");
  const checked = await checkIdentity(input, { employeeId: me.id, familyMemberId, self: !familyMemberId });
  await saveIdentity({ actor: me, employeeId: me.id, familyMemberId, checked, req });
  return ok(await identityStatus(me.employee), { status: 201 });
});
