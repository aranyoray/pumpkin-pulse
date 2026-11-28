'use client';

import { useEffect, useRef } from 'react';
import { mountApp } from '../src/main';

export default function FortunePage() {
  const appRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!appRef.current) return undefined;
    return mountApp(appRef.current, window.location.search);
  }, []);

  return <main id="app" ref={appRef} />;
}
