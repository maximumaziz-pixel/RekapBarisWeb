'use client';

import { useRouter } from 'next/navigation';
import TermsPage from '../../src/views/TermsPage.jsx';

export default function TermsRoutePage() {
  const router = useRouter();
  return <TermsPage onBack={() => router.push('/')} />;
}
