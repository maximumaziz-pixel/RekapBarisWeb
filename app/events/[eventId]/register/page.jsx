import { getExpressUser } from '../../../../lib/express-auth';
import { redirect } from 'next/navigation';

export default async function EventRegistrationRedirect({ params }) {
  const { eventId } = await params;
  const user = await getExpressUser();
  if (!user) {
    redirect(`/login?returnTo=${encodeURIComponent(`/events/${eventId}/register`)}`);
  }
  redirect(`/peserta/events?eventId=${encodeURIComponent(eventId)}`);
}
