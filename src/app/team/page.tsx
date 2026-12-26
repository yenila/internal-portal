import { redirect } from "next/navigation";
import { getCurrentUser } from "../../lib/authorization";
import { AppShell } from "../app-shell";
import { TeamDirectory } from "./team-directory";

export default async function TeamPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <AppShell name={user.name} role={user.role} active="/team">
      <TeamDirectory />
    </AppShell>
  );
}
