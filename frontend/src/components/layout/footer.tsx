import Link from 'next/link';
import { ShieldCheck, ShoppingBag, Truck, RotateCcw } from 'lucide-react';

export function Footer() {
  return (
    <footer className="mt-20 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
      {/* Trust strip */}
      <div className="border-b border-slate-200 dark:border-slate-800">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="flex items-center gap-3.5">
            <div className="rounded-xl bg-indigo-100 dark:bg-indigo-950/60 p-2.5 text-indigo-700 dark:text-indigo-300">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold text-sm text-slate-900 dark:text-white">Fast Pan-India Delivery</p>
              <p className="text-xs text-slate-500">Free standard shipping on orders over ₹999</p>
            </div>
          </div>
          <div className="flex items-center gap-3.5">
            <div className="rounded-xl bg-indigo-100 dark:bg-indigo-950/60 p-2.5 text-indigo-700 dark:text-indigo-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold text-sm text-slate-900 dark:text-white">Verified Payments & Security</p>
              <p className="text-xs text-slate-500">Protected by Razorpay HMAC verification & TLS</p>
            </div>
          </div>
          <div className="flex items-center gap-3.5">
            <div className="rounded-xl bg-indigo-100 dark:bg-indigo-950/60 p-2.5 text-indigo-700 dark:text-indigo-300">
              <RotateCcw className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold text-sm text-slate-900 dark:text-white">7-Day Hassle-Free Returns</p>
              <p className="text-xs text-slate-500">Instant tracking and transparent refund ledger</p>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-2 md:grid-cols-4 gap-8">
        <div className="col-span-2 md:col-span-1 space-y-3">
          <Link href="/" className="flex items-center gap-2 font-bold text-lg text-slate-900 dark:text-white">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-700 text-white">
              <ShoppingBag className="h-4 w-4" />
            </span>
            ShopSphere
          </Link>
          <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            A modern multi-vendor marketplace connecting discerning shoppers with verified brands and independent sellers.
          </p>
        </div>

        <div>
          <h3 className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Shop</h3>
          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
            <li><Link href="/products" className="hover:text-indigo-700 dark:hover:text-indigo-400">All Products</Link></li>
            <li><Link href="/products?flashSale=true" className="hover:text-indigo-700 dark:hover:text-indigo-400">Flash Deals</Link></li>
            <li><Link href="/products?category=electronics" className="hover:text-indigo-700 dark:hover:text-indigo-400">Electronics</Link></li>
            <li><Link href="/products?category=fashion" className="hover:text-indigo-700 dark:hover:text-indigo-400">Fashion</Link></li>
            <li><Link href="/products?category=home-living" className="hover:text-indigo-700 dark:hover:text-indigo-400">Home & Living</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Accounts & Portals</h3>
          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
            <li><Link href="/dashboard" className="hover:text-indigo-700 dark:hover:text-indigo-400">Customer Dashboard</Link></li>
            <li><Link href="/become-seller" className="hover:text-indigo-700 dark:hover:text-indigo-400">Become a Seller</Link></li>
            <li><Link href="/seller/login" className="hover:text-indigo-700 dark:hover:text-indigo-400">Seller Portal</Link></li>
            <li><Link href="/admin/login" className="hover:text-indigo-700 dark:hover:text-indigo-400">Admin Console</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Support & Policies</h3>
          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
            <li><Link href="/dashboard/orders" className="hover:text-indigo-700 dark:hover:text-indigo-400">Track Your Order</Link></li>
            <li><Link href="/products?sort=newest" className="hover:text-indigo-700 dark:hover:text-indigo-400">New Arrivals</Link></li>
            <li><span>support@shopsphere.example</span></li>
            <li><span>Mon–Sat · 9 AM – 7 PM IST</span></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-200 dark:border-slate-800 py-5 pb-20 md:pb-5">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} ShopSphere Marketplace. All rights reserved.</p>
          <p>Built with Next.js, Express, MongoDB, Redis & Razorpay.</p>
        </div>
      </div>
    </footer>
  );
}
