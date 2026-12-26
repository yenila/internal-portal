import { redirect } from "next/navigation";
import { allowDemoAdminSignup } from "../../lib/auth-env";
import { getCurrentUser } from "../../lib/authorization";
import { AuthForm } from "../auth-form";

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/announcements");
  return <AuthForm mode="register" allowAdmin={allowDemoAdminSignup()} />;
}
