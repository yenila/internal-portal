import { redirect } from "next/navigation";
import { getCurrentUser } from "../../lib/authorization";
import { LogoutButton } from "../logout-button";

export default async function AnnouncementsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <>
      <h1>Announcements</h1>
      <p>Signed in as {user.name} ({user.role === "ADMIN" ? "Admin" : "Employee"}).</p>
      <p>
        {user.canCreateAnnouncements
          ? "Your account has permission to view and create announcements."
          : "Your account has permission to view announcements."}
      </p>
      <LogoutButton />
    </>
  );
}
