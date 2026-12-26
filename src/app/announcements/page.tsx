import { redirect } from "next/navigation";
import { getCurrentUser } from "../../lib/authorization";
import { AppShell } from "../app-shell";
import { Workspace } from "./workspace";

export default async function AnnouncementsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <AppShell name={user.name} role={user.role} active="/announcements">
      <Workspace canCreateAnnouncements={user.canCreateAnnouncements} />
    </AppShell>
  );
}
