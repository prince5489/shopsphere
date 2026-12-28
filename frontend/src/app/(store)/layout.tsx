'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';
import { MobileBottomNav } from '@/components/layout/mobile-bottom-nav';

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  const { data } = useQuery({
    queryKey: ['homepage'],
    queryFn: () => apiFetch<{ announcement: string | null }>('/products/homepage'),
    staleTime: 5 * 60 * 1000,
  });

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar announcement={data?.data?.announcement} />
      <main className="flex-1">{children}</main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}
