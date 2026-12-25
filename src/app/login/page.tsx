import { redirect } from "next/navigation";
import { getCurrentUser } from "../../lib/authorization";
import { AuthForm } from "../auth-form";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/announcements");
  return <AuthForm mode="login" />;
}
