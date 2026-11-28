import type { Metadata, Viewport } from 'next';
import { Cinzel } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

const cinzel = Cinzel({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-cinzel',
});

export const metadata: Metadata = {
  title: 'Pumpkin Pulse',
  description: 'A webcam palm reader with a cloudy crystal ball and a beat-driven candle.',
};

export const viewport: Viewport = {
  themeColor: '#08070a',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body className={cinzel.variable}>{children}</body>
    </html>
  );
}
