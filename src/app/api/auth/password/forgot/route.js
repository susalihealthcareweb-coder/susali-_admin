import { z } from "zod";
import { route, body, ok } from "@/lib/api";
import { sendOtpTo, otpIsTemporary } from "@/lib/otp";
import { findStaffByEmail, RESET_PURPOSE } from "@/lib/password-reset";

// Step 1: send a reset code to the staff member's registered mobile.
// The answer is the same whether or not the email exists, so this cannot be
// used to find out who has an account.
export const POST = route(async (req) => {
  const { email } = await body(req, z.object({ email: z.string().trim().email("Enter a valid email address.").max(200) }));
  const user = await findStaffByEmail(email);
  // A throttled resend is skipped quietly: answering "too many attempts" only
  // for real accounts would reveal which emails exist. The earlier code still works.
  if (user?.mobile) await sendOtpTo(user.mobile, RESET_PURPOSE);
  return ok({ sent: true, resendAfter: 30, dev: otpIsTemporary() });
});
