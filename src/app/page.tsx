import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { LogoutButton } from "./logout-button";

export default async function Home() {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/login");

  return (
    <>
      <h1>Welcome, {session.user.name}</h1>
      <p>Signed in as {session.user.role === "ADMIN" ? "an admin" : "an employee"}.</p>
      <LogoutButton />
    </>
  );
}
