'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Grid2x2, Heart, Home, ShoppingBag, User } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { useCartStore } from '@/stores/cart-store';
import { cn } from '@/lib/utils';

export function MobileBottomNav() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const guestCount = useCartStore((s) => s.guestItems.reduce((sum, i) => sum + i.quantity, 0));
  const serverCount = useCartStore((s) => s.serverCount);
  const cartCount = user ? serverCount : guestCount;

  const items = [
    { href: '/', label: 'Home', icon: Home },
    { href: '/products', label: 'Explore', icon: Grid2x2 },
    { href: '/wishlist', label: 'Saved', icon: Heart },
    { href: '/cart', label: 'Cart', icon: ShoppingBag, badge: cartCount },
    { href: user ? '/dashboard' : '/login', label: 'Account', icon: User },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-16">
        {items.map((item) => {
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors',
                active ? 'text-indigo-700 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
              )}
            >
              <span className="relative">
                <Icon className="h-5 w-5" />
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-700 px-1 text-[10px] font-bold text-white">
                    {item.badge}
                  </span>
                )}
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
