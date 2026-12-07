import { prisma } from "./prisma";

// Staff reset their password with a 6-digit code sent by SMS to the mobile
// number on their account (the same MSG91 OTP used for patient login).
export const RESET_PURPOSE = "PASSWORD_RESET";

export const findStaffByEmail = (email) =>
  prisma.user.findFirst({ where: { email: { equals: String(email || "").trim(), mode: "insensitive" }, isActive: true } });

export const maskMobile = (m) => "******" + String(m || "").slice(-4);
