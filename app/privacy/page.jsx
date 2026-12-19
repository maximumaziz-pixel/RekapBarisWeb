'use client';

import { useRouter } from 'next/navigation';
import PrivacyPage from '../../src/views/PrivacyPage.jsx';

export default function PrivacyRoutePage() {
  const router = useRouter();
  return <PrivacyPage onBack={() => router.push('/')} />;
}
