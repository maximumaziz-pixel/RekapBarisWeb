'use client';

import { useRouter } from 'next/navigation';
import RefundPolicyPage from '../../src/views/RefundPolicyPage.jsx';

export default function RefundPolicyRoutePage() {
  const router = useRouter();
  return <RefundPolicyPage onBack={() => router.push('/')} />;
}
