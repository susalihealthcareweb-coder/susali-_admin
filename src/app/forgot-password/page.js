import AuthLayout from "@/components/AuthLayout";
import ForgotForm from "./ForgotForm";

export const metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <AuthLayout title="Reset your password" subtitle="For admins, support, Cluster Managers and hospital staff.">
      <ForgotForm />
    </AuthLayout>
  );
}
