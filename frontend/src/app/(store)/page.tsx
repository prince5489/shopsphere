'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Quote,
  Sparkles,
  Star,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch } from '@/lib/api';
import { BannerDTO, BrandDTO, CategoryDTO, ProductDTO } from '@/lib/types';
import { ProductCard } from '@/components/product/product-card';
import { FlashSaleTimer } from '@/components/product/flash-sale-timer';
import { Button, Input, Skeleton } from '@/components/ui/primitives';

interface HomepageData {
  announcement: string | null;
  banners: BannerDTO[];
  categories: CategoryDTO[];
  brands: BrandDTO[];
  trendingProducts: ProductDTO[];
  flashSaleProducts: ProductDTO[];
  bestSellers: ProductDTO[];
  newArrivals: ProductDTO[];
  recommendedProducts: ProductDTO[];
}

const TESTIMONIALS = [
  {
    name: 'Ritika Sen',
    city: 'Mumbai',
    quote: 'Cleanest shopping experience I have used. Multi-seller orders arrived neatly packed and tracking stayed accurate at every step.',
    rating: 5,
  },
  {
    name: 'Siddharth Rao',
    city: 'Bengaluru',
    quote: 'Prices are transparent, GST invoices download instantly, and I can trust every verified review before buying tech gear.',
    rating: 5,
  },
  {
    name: 'Neha Kulkarni',
    city: 'Pune',
    quote: 'Discovered Lumora and Solstice through ShopSphere. Shipping was fast and the return window gave me total confidence.',
    rating: 5,
  },
];

function ProductSection({
  title,
  subtitle,
  href,
  products,
  loading,
  extra,
}: {
  title: string;
  subtitle: string;
  href: string;
  products: ProductDTO[];
  loading: boolean;
  extra?: React.ReactNode;
}) {
  if (!loading && products.length === 0) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {title}
            </h2>
            {extra}
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
        <Link
          href={href}
          className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 dark:text-indigo-400 hover:underline"
        >
          View all <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-3">
              <Skeleton className="aspect-square w-full rounded-2xl" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
          {products.slice(0, 8).map((p) => (
            <ProductCard key={p._id} product={p} />
          ))}
        </div>
      )}
    </section>
  );
}

export default function HomePage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['homepage'],
    queryFn: () => apiFetch<HomepageData>('/products/homepage'),
  });

  const [slideIdx, setSlideIdx] = useState(0);
  const [newsletterEmail, setNewsletterEmail] = useState('');

  const banners = data?.data?.banners || [];

  useEffect(() => {
    if (banners.length <= 1) return;
    const id = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % banners.length);
    }, 6000);
    return () => clearInterval(id);
  }, [banners.length]);

  const activeBanner = banners[slideIdx];

  const handleNewsletter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.includes('@')) {
      toast.error('Please enter a valid email address');
      return;
    }
    toast.success('Thanks for subscribing to ShopSphere deals!');
    setNewsletterEmail('');
  };

  return (
    <div className="pb-10">
      {/* Hero Banner Carousel */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6 pb-8">
        <div className="relative overflow-hidden rounded-3xl bg-slate-900 min-h-[360px] sm:min-h-[440px] flex items-center">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeBanner?._id || 'default'}
              initial={{ opacity: 0.4, scale: 1.02 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0.4 }}
              transition={{ duration: 0.5 }}
              className="absolute inset-0"
            >
              <img
                src={
                  activeBanner?.imageUrl ||
                  'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1600&q=80'
                }
                alt={activeBanner?.title || 'ShopSphere curated marketplace'}
                className="h-full w-full object-cover opacity-55"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/60 to-transparent" />
            </motion.div>
          </AnimatePresence>

          <div className="relative z-10 max-w-2xl px-6 sm:px-12 py-12 text-white">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/25 border border-indigo-400/40 px-3 py-1 text-xs font-semibold text-indigo-100 backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5" />
              {activeBanner?.badgeText || 'Verified Multi-Vendor Marketplace'}
            </span>
            <h1 className="mt-4 text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1]">
              {activeBanner?.title || 'Curated Everyday Essentials, Direct From Trusted Sellers.'}
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-200 max-w-xl leading-relaxed">
              {activeBanner?.subtitle ||
                'Explore electronics, fashion, minimalist home decor, beauty, and fitness gear with transparent pricing and secure checkout.'}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href={activeBanner?.ctaLink || '/products'}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-indigo-600 px-6 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors shadow-lg"
              >
                {activeBanner?.ctaLabel || 'Explore Collection'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/become-seller"
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-6 text-sm font-semibold text-white hover:bg-white/20 backdrop-blur-sm transition-colors"
              >
                Become a Seller
              </Link>
            </div>
          </div>

          {banners.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous banner"
                onClick={() => setSlideIdx((slideIdx - 1 + banners.length) % banners.length)}
                className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 backdrop-blur-sm cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="Next banner"
                onClick={() => setSlideIdx((slideIdx + 1) % banners.length)}
                className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 backdrop-blur-sm cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
              <div className="absolute bottom-5 left-6 sm:left-12 flex gap-2 z-10">
                {banners.map((b, i) => (
                  <button
                    key={b._id}
                    type="button"
                    aria-label={`Go to slide ${i + 1}`}
                    onClick={() => setSlideIdx(i)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      i === slideIdx ? 'w-8 bg-white' : 'w-2 bg-white/40 hover:bg-white/70'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      {isError && (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 my-6">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800 p-4 text-sm text-amber-800 dark:text-amber-200">
            Could not reach the ShopSphere API server. Make sure the backend is running on{' '}
            <code className="font-mono font-semibold">http://localhost:5000</code> and seeded with sample data.
          </div>
        </div>
      )}

      {/* Featured Categories */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-end justify-between mb-6">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Shop by Category
            </h2>
            <p className="mt-1 text-sm text-slate-500">Handpicked departments across our marketplace</p>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 sm:gap-4">
          {isLoading
            ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />)
            : (data?.data?.categories || []).map((c) => (
                <Link
                  key={c._id}
                  href={`/products?category=${c.slug}`}
                  className="group flex flex-col items-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-center transition-all hover:border-indigo-300 dark:hover:border-indigo-700 hover:shadow-md"
                >
                  <div className="aspect-square w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800 mb-2.5">
                    <img
                      src={c.imageUrl || 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400'}
                      alt={c.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 line-clamp-1">
                    {c.name}
                  </span>
                </Link>
              ))}
        </div>
      </section>

      {/* Flash Sales */}
      <ProductSection
        title="Flash Sales"
        subtitle="Limited-quantity markdowns from verified partner stores"
        href="/products?flashSale=true"
        products={data?.data?.flashSaleProducts || []}
        loading={isLoading}
        extra={<FlashSaleTimer endsAt={data?.data?.flashSaleProducts?.[0]?.flashSaleEndsAt} />}
      />

      {/* Trending Products */}
      <ProductSection
        title="Trending Now"
        subtitle="Most viewed picks shoppers are loving this week"
        href="/products?trending=true"
        products={data?.data?.trendingProducts || []}
        loading={isLoading}
      />

      {/* Best Sellers */}
      <ProductSection
        title="Best Sellers"
        subtitle="Consistently top-rated products with proven reliability"
        href="/products?sort=popular"
        products={data?.data?.bestSellers || []}
        loading={isLoading}
      />

      {/* Featured Brands */}
      {(data?.data?.brands?.length || 0) > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-8">
            <h2 className="text-center text-sm font-semibold uppercase tracking-widest text-slate-500 mb-6">
              Featured Partner Brands
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
              {data?.data?.brands.slice(0, 10).map((b) => (
                <Link
                  key={b._id}
                  href={`/products?brand=${encodeURIComponent(b.name)}`}
                  className="flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-4 px-3 font-bold tracking-tight text-slate-700 dark:text-slate-200 hover:border-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-400 transition-colors"
                >
                  {b.name}
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* New Arrivals */}
      <ProductSection
        title="New Arrivals"
        subtitle="Fresh releases added across electronics, style, and living"
        href="/products?sort=newest"
        products={data?.data?.newArrivals || []}
        loading={isLoading}
      />

      {/* Recommended */}
      <ProductSection
        title="Recommended for You"
        subtitle="Editor-curated favorites rated 4.5 stars and above"
        href="/products?featured=true"
        products={data?.data?.recommendedProducts || []}
        loading={isLoading}
      />

      {/* Customer Testimonials */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Trusted by Modern Shoppers
          </h2>
          <p className="mt-1 text-sm text-slate-500">Real feedback on delivery speed, quality, and checkout security</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {TESTIMONIALS.map((t) => (
            <div
              key={t.name}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between"
            >
              <div>
                <Quote className="h-6 w-6 text-indigo-200 dark:text-indigo-900 mb-3" />
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">&ldquo;{t.quote}&rdquo;</p>
              </div>
              <div className="mt-5 flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{t.name}</p>
                  <p className="text-xs text-slate-500">{t.city}</p>
                </div>
                <div className="flex gap-0.5">
                  {Array.from({ length: t.rating }).map((_, idx) => (
                    <Star key={idx} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Newsletter */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6">
        <div className="rounded-3xl bg-indigo-900 dark:bg-indigo-950 px-6 sm:px-12 py-12 text-center text-white">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Unlock Exclusive Deals & Early Drops
          </h2>
          <p className="mt-2 text-sm sm:text-base text-indigo-200 max-w-lg mx-auto">
            Subscribe for flash sale alerts, curated product guides, and member-only coupon codes.
          </p>
          <form onSubmit={handleNewsletter} className="mt-6 mx-auto flex max-w-md flex-col sm:flex-row gap-3">
            <Input
              type="email"
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="Enter your email address"
              aria-label="Email for newsletter"
              className="bg-white text-slate-900 border-0 h-11"
            />
            <Button type="submit" size="lg" className="bg-white text-indigo-900 hover:bg-indigo-50 h-11">
              Subscribe
            </Button>
          </form>
        </div>
      </section>
    </div>
  );
}
