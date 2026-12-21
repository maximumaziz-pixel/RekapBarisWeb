import { redirect } from 'next/navigation';

export default async function ParticipantHistoryRedirect({ searchParams }) {
  const resolvedSearchParams = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(resolvedSearchParams || {})) {
    for (const entry of Array.isArray(value) ? value : [value]) {
      if (entry !== undefined) params.append(key, entry);
    }
  }
  const legacyHistoryTab = params.get('tab');
  if (!params.has('historyTab') && legacyHistoryTab) {
    params.set('historyTab', legacyHistoryTab);
  }
  params.set('tab', 'history');
  redirect(`/peserta/registrations?${params.toString()}`);
}
