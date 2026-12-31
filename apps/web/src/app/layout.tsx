import type { Metadata } from 'next';
import { Instrument_Sans, Red_Hat_Text, Source_Code_Pro } from 'next/font/google';
import './globals.css';

const redHatText = Red_Hat_Text({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-red-hat-text',
});

const instrumentSans = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-instrument-sans',
});

const sourceCodePro = Source_Code_Pro({
  subsets: ['latin'],
  weight: ['500', '600'],
  variable: '--font-source-code-pro',
});

export const metadata: Metadata = {
  title: 'DropCode — Share files securely with a private access code',
  description:
    'Share up to 5 GB of files securely with an 80-bit private access code, optional numeric PIN, 24-hour expiry, Google Drive, and DropCode-owned Cloudflare R2.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${redHatText.variable} ${instrumentSans.variable} ${sourceCodePro.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
