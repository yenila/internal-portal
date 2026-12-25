import { redirect } from "next/navigation";
import { getCurrentUser } from "../lib/authorization";

export default async function Home() {
  const user = await getCurrentUser();
  redirect(user ? "/announcements" : "/login");
}
