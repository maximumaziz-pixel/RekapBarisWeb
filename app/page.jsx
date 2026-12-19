import HomePageClient from './HomePageClient';
import { redirect } from 'next/navigation';

export default async function HomePage({ searchParams }) {
  const params = await searchParams;
  if (params.resetToken) {
    redirect(`/login?resetToken=${encodeURIComponent(params.resetToken)}`);
  }
  return <HomePageClient />;
}
