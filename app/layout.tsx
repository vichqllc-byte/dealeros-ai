import './globals.css';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: { default: 'DealerOS AI', template: '%s | DealerOS AI' },
  description: 'Know your max bid before you raise your hand. Buying, inventory, customers and sales for independent car dealers.'
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#131417' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
