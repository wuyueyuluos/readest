'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Readest account authentication is not part of the Android local-first app. */
export default function AuthPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/library');
  }, [router]);
  return null;
}
