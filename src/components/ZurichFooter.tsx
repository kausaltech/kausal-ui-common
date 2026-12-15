'use client';

import dynamic from 'next/dynamic';

const ZurichFooterContent = dynamic(
  () => {
    // The wrapper reads pathMedia during module evaluation, before React mounts.
    window.stzhComponents ??= { pathMedia: '/' } as Window['stzhComponents'];
    return import('./ZurichFooterContent');
  },
  { ssr: false }
);

export default function ZurichFooter() {
  return <ZurichFooterContent />;
}
