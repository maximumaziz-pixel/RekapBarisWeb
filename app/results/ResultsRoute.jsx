'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';

const ResultsPage = dynamic(() => import('../../src/components/ResultsPage.jsx'), {
  ssr: false,
  loading: () => <main className="min-h-screen bg-brand-bg p-8 text-brand-muted">Memuat hasil...</main>,
});

export default function ResultsRoute() {
  const router = useRouter();
  return <ResultsPage onHome={() => router.push('/')} />;
}
