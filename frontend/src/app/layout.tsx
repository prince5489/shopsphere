import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { Providers } from '@/components/providers';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'ShopSphere — Curated Multi-Vendor Marketplace',
    template: '%s | ShopSphere',
  },
  description:
    'Discover electronics, fashion, home essentials, beauty, and fitness gear from verified sellers across India with fast delivery and secure Razorpay checkout.',
  openGraph: {
    title: 'ShopSphere — Curated Multi-Vendor Marketplace',
    description: 'Shop verified brands and independent sellers on ShopSphere.',
    type: 'website',
    siteName: 'ShopSphere',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var s=localStorage.getItem("color-scheme");var m=document.querySelector('meta[name="color-scheme"]');if(m){m.content=s||"light dark";}if(s==="dark"||(!s&&window.matchMedia("(prefers-color-scheme: dark)").matches)){document.documentElement.classList.add("dark");}}catch(e){}`,
          }}
        />
      </head>
      <body className="font-sans antialiased min-h-screen flex flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
