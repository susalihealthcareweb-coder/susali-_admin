import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { route, body, ok, ApiError } from "@/lib/api";
import { verifyOtpFor, OTP_MESSAGES } from "@/lib/otp";
import { audit } from "@/lib/audit";
import { findStaffByEmail, RESET_PURPOSE } from "@/lib/password-reset";

// Step 2: check the code and set the new password.
export const POST = route(async (req) => {
  const d = await body(req, z.object({
    email: z.string().trim().email("Enter a valid email address.").max(200),
    otp: z.string().trim(),
    password: z.string().min(8, "Password must be at least 8 characters").max(100),
  }));
  const user = await findStaffByEmail(d.email);
  // Without an account there is no code to match; give the usual wrong-code answer.
  if (!user?.mobile) throw new ApiError(400, OTP_MESSAGES.expired);
  const res = await verifyOtpFor(user.mobile, d.otp, RESET_PURPOSE);
  if (res !== "ok") throw new ApiError(400, OTP_MESSAGES[res] || "Code check failed.");
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(d.password, 10), passwordChangedAt: new Date() } });
  await audit({ actor: { id: user.id, role: user.role }, action: "PASSWORD_RESET", entity: "User", entityId: user.id, req });
  return ok({ reset: true });
});
