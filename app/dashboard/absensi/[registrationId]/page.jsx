import { redirect } from "next/navigation";
import { getExpressUser } from "../../../../lib/express-auth";
import AttendanceDetailPage from "./AttendanceDetailPage.jsx";

const allowedRoles = new Set(["ADMIN", "ORGANIZER", "PENYELENGGARA"]);

export default async function AttendanceDetailRoute({ params, searchParams }) {
  const user = await getExpressUser();
  if (!user) redirect("/login");
  if (!allowedRoles.has(user.role)) redirect("/dashboard");

  const [{ registrationId }, query] = await Promise.all([params, searchParams]);
  const value = (key) => typeof query?.[key] === "string" ? query[key] : "";
  return <AttendanceDetailPage
    registrationId={registrationId}
    eventId={value("eventId")}
    tierId={value("tierId")}
    page={value("page")}
  />;
}
