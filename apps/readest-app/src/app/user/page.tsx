'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Readest account profiles and plans are not part of the Android local-first app. */
export default function UserPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/library');
  }, [router]);
  return null;
}
