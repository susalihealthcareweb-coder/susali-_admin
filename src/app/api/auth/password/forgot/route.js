import { z } from "zod";
import { route, body, ok, ApiError } from "@/lib/api";
import { sendOtpTo, OTP_MESSAGES, otpIsTemporary } from "@/lib/otp";
import { findStaffByEmail, RESET_PURPOSE } from "@/lib/password-reset";

// Step 1: send a reset code to the staff member's registered mobile.
// The answer is the same whether or not the email exists, so this cannot be
// used to find out who has an account.
export const POST = route(async (req) => {
  const { email } = await body(req, z.object({ email: z.string().trim().email("Enter a valid email address.").max(200) }));
  const user = await findStaffByEmail(email);
  if (user?.mobile) {
    const res = await sendOtpTo(user.mobile, RESET_PURPOSE);
    if (res !== "ok") throw new ApiError(429, OTP_MESSAGES[res]);
  }
  return ok({ sent: true, resendAfter: 30, dev: otpIsTemporary() });
});
