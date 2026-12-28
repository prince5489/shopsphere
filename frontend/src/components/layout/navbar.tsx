'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronDown,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  User,
  X,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { CategoryDTO } from '@/lib/types';
import { useAuthStore } from '@/stores/auth-store';
import { useCartStore } from '@/stores/cart-store';
import { formatINR } from '@/lib/utils';
import { ThemeToggle } from './theme-toggle';

export function Navbar({ announcement }: { announcement?: string | null }) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const guestCount = useCartStore((s) => s.guestItems.reduce((sum, i) => sum + i.quantity, 0));
  const serverCount = useCartStore((s) => s.serverCount);
  const wishlistCount = useCartStore((s) => s.wishlistCount);
  const cartCount = user ? serverCount : guestCount;

  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [showSuggest, setShowSuggest] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSuggest(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const { data: categoriesRes } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<CategoryDTO[]>('/categories'),
  });

  const { data: suggestRes } = useQuery({
    queryKey: ['suggest', debounced],
    queryFn: () =>
      apiFetch<{
        products: Array<{ _id: string; name: string; slug: string; sellingPrice: number; brandName: string; images: Array<{ url: string }> }>;
        categories: Array<{ _id: string; name: string; slug: string }>;
        brands: Array<{ _id: string; name: string; slug: string }>;
      }>(`/products/suggest?q=${encodeURIComponent(debounced)}`),
    enabled: debounced.length >= 2,
  });

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggest(false);
    const q = search.trim();
    router.push(q ? `/products?q=${encodeURIComponent(q)}` : '/products');
  };

  const handleLogout = async () => {
    setAccountOpen(false);
    await logout();
    router.push('/');
  };

  const categories = categoriesRes?.data || [];

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
      {announcement && (
        <div className="bg-indigo-800 text-white text-xs sm:text-sm py-2 px-4 text-center font-medium">
          <span>{announcement}</span>
        </div>
      )}

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Logo */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link href="/" className="flex items-center gap-2 font-bold text-xl tracking-tight text-slate-900 dark:text-white">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-700 text-white">
                <ShoppingBag className="h-4.5 w-4.5" />
              </span>
              <span>
                Shop<span className="text-indigo-700 dark:text-indigo-400">Sphere</span>
              </span>
            </Link>
          </div>

          {/* Search bar with autocomplete */}
          <div ref={searchRef} className="relative flex-1 max-w-xl hidden md:block">
            <form onSubmit={handleSearchSubmit} role="search">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onFocus={() => setShowSuggest(true)}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setShowSuggest(true);
                  }}
                  enterKeyHint="search"
                  placeholder="Search products, brands, and categories..."
                  aria-label="Search products"
                  className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-10 pr-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </form>

            {showSuggest && debounced.length >= 2 && suggestRes?.data && (
              <div className="absolute left-0 right-0 top-12 z-50 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-2">
                {suggestRes.data.products.length === 0 && suggestRes.data.categories.length === 0 ? (
                  <p className="p-3 text-sm text-slate-500">No matches for &ldquo;{debounced}&rdquo;</p>
                ) : (
                  <div className="space-y-1">
                    {suggestRes.data.categories.length > 0 && (
                      <div className="px-2 py-1">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">Categories</p>
                        <div className="flex flex-wrap gap-1.5">
                          {suggestRes.data.categories.map((c) => (
                            <Link
                              key={c._id}
                              href={`/products?category=${c.slug}`}
                              onClick={() => setShowSuggest(false)}
                              className="rounded-lg bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100"
                            >
                              {c.name}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                    {suggestRes.data.products.map((p) => (
                      <Link
                        key={p._id}
                        href={`/product/${p.slug}`}
                        onClick={() => setShowSuggest(false)}
                        className="flex items-center gap-3 rounded-xl p-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                      >
                        <img
                          src={p.images?.[0]?.url || ''}
                          alt={p.name}
                          className="h-10 w-10 rounded-lg object-cover bg-slate-100 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{p.name}</p>
                          <p className="text-xs text-slate-500">{p.brandName}</p>
                        </div>
                        <span className="text-sm font-semibold text-indigo-700 dark:text-indigo-400">
                          {formatINR(p.sellingPrice)}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/become-seller"
              className="hidden xl:inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Store className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Become a Seller
            </Link>

            <ThemeToggle />

            <Link
              href="/wishlist"
              aria-label="Wishlist"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Heart className="h-4.5 w-4.5" />
              {wishlistCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {wishlistCount}
                </span>
              )}
            </Link>

            <Link
              href="/cart"
              aria-label="Shopping cart"
              className="relative inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <ShoppingBag className="h-4 w-4 text-indigo-700 dark:text-indigo-400" />
              <span className="hidden sm:inline">Cart</span>
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-700 px-1.5 text-[11px] font-bold text-white">
                {cartCount}
              </span>
            </Link>

            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAccountOpen(!accountOpen)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-950 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    {user.name.charAt(0).toUpperCase()}
                  </span>
                  <span className="hidden lg:inline max-w-[100px] truncate">{user.name.split(' ')[0]}</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </button>

                {accountOpen && (
                  <div className="absolute right-0 top-11 z-50 w-56 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1.5">
                    <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 mb-1">
                      <p className="text-sm font-semibold truncate">{user.name}</p>
                      <p className="text-xs text-slate-500 truncate">{user.email}</p>
                    </div>
                    <Link href="/dashboard" onClick={() => setAccountOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800">
                      <User className="h-4 w-4" /> My Account
                    </Link>
                    <Link href="/dashboard/orders" onClick={() => setAccountOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800">
                      <Package className="h-4 w-4" /> My Orders
                    </Link>
                    {user.role === 'seller' && (
                      <Link href="/seller" onClick={() => setAccountOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-indigo-700 dark:text-indigo-400 font-medium hover:bg-indigo-50 dark:hover:bg-indigo-950/50">
                        <LayoutDashboard className="h-4 w-4" /> Seller Dashboard
                      </Link>
                    )}
                    {user.role === 'admin' && (
                      <Link href="/admin" onClick={() => setAccountOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-indigo-700 dark:text-indigo-400 font-medium hover:bg-indigo-50 dark:hover:bg-indigo-950/50">
                        <ShieldCheck className="h-4 w-4" /> Admin Console
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer mt-1"
                    >
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                className="inline-flex h-9 items-center rounded-lg bg-indigo-700 px-3.5 text-sm font-medium text-white hover:bg-indigo-800 transition-colors"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>

        {/* Category nav row */}
        <nav aria-label="Product categories" className="hidden lg:flex items-center gap-6 py-2.5 text-sm border-t border-slate-100 dark:border-slate-800/80 overflow-x-auto no-scrollbar">
          <Link href="/products" className="font-medium text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
            All Products
          </Link>
          <Link href="/products?flashSale=true" className="font-medium text-rose-600 dark:text-rose-400 whitespace-nowrap">
            Flash Deals
          </Link>
          {categories.slice(0, 8).map((c) => (
            <Link
              key={c._id}
              href={`/products?category=${c.slug}`}
              className="text-slate-600 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-400 transition-colors whitespace-nowrap"
            >
              {c.name}
            </Link>
          ))}
        </nav>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden pb-4 space-y-3 border-t border-slate-100 dark:border-slate-800 pt-3">
            <form onSubmit={handleSearchSubmit}>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search ShopSphere..."
                  className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-9 pr-4 text-sm"
                />
              </div>
            </form>
            <div className="flex flex-wrap gap-2">
              <Link href="/products" onClick={() => setMobileMenuOpen(false)} className="rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-sm">All Products</Link>
              <Link href="/become-seller" onClick={() => setMobileMenuOpen(false)} className="rounded-lg bg-indigo-50 dark:bg-indigo-950/60 px-3 py-1.5 text-sm text-indigo-700 dark:text-indigo-300 font-medium">Become a Seller</Link>
              {categories.slice(0, 6).map((c) => (
                <Link key={c._id} href={`/products?category=${c.slug}`} onClick={() => setMobileMenuOpen(false)} className="rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-sm">
                  {c.name}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
