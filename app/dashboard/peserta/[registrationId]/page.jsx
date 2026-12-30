import { redirect } from "next/navigation";
import { getExpressUser } from "../../../../lib/express-auth";
import RegistrationDetailPage from "./RegistrationDetailPage.jsx";

const allowedRoles = new Set(["ADMIN", "ORGANIZER", "PENYELENGGARA"]);

export default async function RegistrationDetailRoute({ params }) {
  const user = await getExpressUser();
  if (!user) redirect("/login");
  if (!allowedRoles.has(user.role)) redirect("/dashboard");

  const { registrationId } = await params;
  return <RegistrationDetailPage registrationId={registrationId} />;
}
