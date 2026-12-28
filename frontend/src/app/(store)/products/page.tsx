'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Filter, Grid2x2, List, PackageSearch, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { CategoryDTO, ProductDTO } from '@/lib/types';
import { ProductCard } from '@/components/product/product-card';
import { Button, EmptyState, Input, Skeleton } from '@/components/ui/primitives';
import { formatINR } from '@/lib/utils';
import Link from 'next/link';

function ProductsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  const q = searchParams.get('q') || '';
  const category = searchParams.get('category') || '';
  const brand = searchParams.get('brand') || '';
  const sort = searchParams.get('sort') || 'popular';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const minRating = searchParams.get('minRating') || '';
  const inStock = searchParams.get('inStock') || '';
  const flashSale = searchParams.get('flashSale') || '';
  const page = Number(searchParams.get('page') || '1');

  const queryStr = searchParams.toString();

  const { data: categoriesRes } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<CategoryDTO[]>('/categories'),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['products', queryStr],
    queryFn: () =>
      apiFetch<{ items: ProductDTO[]; facets: { brands: string[] } }>(
        `/products${queryStr ? `?${queryStr}` : ''}`
      ),
  });

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    router.push(`/products?${next.toString()}`);
  };

  const clearAll = () => router.push('/products');

  const products = data?.data?.items || [];
  const brands = data?.data?.facets?.brands || [];
  const meta = data?.meta;

  const filterPanel = (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
          <Filter className="h-4 w-4 text-indigo-700" /> Filters
        </h2>
        <button type="button" onClick={clearAll} className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer">
          Clear all
        </button>
      </div>

      {/* Category */}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">Category</h3>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => updateParam('category', '')}
            className={`block w-full text-left rounded-lg px-2.5 py-1.5 text-sm cursor-pointer ${!category ? 'bg-indigo-50 dark:bg-indigo-950/60 font-medium text-indigo-700 dark:text-indigo-300' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
          >
            All Categories
          </button>
          {(categoriesRes?.data || []).map((c) => (
            <button
              key={c._id}
              type="button"
              onClick={() => updateParam('category', c.slug)}
              className={`block w-full text-left rounded-lg px-2.5 py-1.5 text-sm cursor-pointer ${category === c.slug ? 'bg-indigo-50 dark:bg-indigo-950/60 font-medium text-indigo-700 dark:text-indigo-300' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {/* Price range */}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">Price Range (₹)</h3>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="number"
            placeholder="Min"
            defaultValue={minPrice}
            onBlur={(e) => updateParam('minPrice', e.target.value)}
            className="h-9 text-xs"
          />
          <Input
            type="number"
            placeholder="Max"
            defaultValue={maxPrice}
            onBlur={(e) => updateParam('maxPrice', e.target.value)}
            className="h-9 text-xs"
          />
        </div>
      </div>

      {/* Brand */}
      {brands.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">Brand</h3>
          <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
            <button
              type="button"
              onClick={() => updateParam('brand', '')}
              className={`block w-full text-left rounded-lg px-2.5 py-1 text-sm cursor-pointer ${!brand ? 'font-medium text-indigo-700 dark:text-indigo-400' : 'text-slate-600 dark:text-slate-300'}`}
            >
              Any Brand
            </button>
            {brands.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => updateParam('brand', b)}
                className={`block w-full text-left rounded-lg px-2.5 py-1 text-sm cursor-pointer ${brand.toLowerCase() === b.toLowerCase() ? 'bg-indigo-50 dark:bg-indigo-950/60 font-medium text-indigo-700 dark:text-indigo-300' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
              >
                {b}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Rating */}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">Minimum Rating</h3>
        <div className="flex flex-wrap gap-1.5">
          {['4', '3', ''].map((r) => (
            <button
              key={r || 'all'}
              type="button"
              onClick={() => updateParam('minRating', r)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${minRating === r ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}
            >
              {r ? `${r}★ & up` : 'Any'}
            </button>
          ))}
        </div>
      </div>

      {/* Availability */}
      <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
        <input
          type="checkbox"
          checked={inStock === 'true'}
          onChange={(e) => updateParam('inStock', e.target.checked ? 'true' : '')}
          className="h-4 w-4 accent-indigo-700 rounded"
        />
        In stock only
      </label>

      <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
        <input
          type="checkbox"
          checked={flashSale === 'true'}
          onChange={(e) => updateParam('flashSale', e.target.checked ? 'true' : '')}
          className="h-4 w-4 accent-indigo-700 rounded"
        />
        Flash sale deals
      </label>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Header & Sort bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {q ? `Search results for "${q}"` : category ? category.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'All Products'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {meta ? `${meta.total} products found` : 'Loading catalog...'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="lg:hidden" onClick={() => setShowMobileFilters(true)}>
            <Filter className="h-4 w-4" /> Filters
          </Button>
          <select
            value={sort}
            onChange={(e) => updateParam('sort', e.target.value)}
            aria-label="Sort products"
            className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-800 dark:text-slate-200"
          >
            <option value="popular">Most Popular</option>
            <option value="newest">Newest First</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Highest Rated</option>
            <option value="discount">Biggest Discount</option>
          </select>
          <div className="hidden sm:flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`p-2 cursor-pointer ${viewMode === 'grid' ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' : 'text-slate-500'}`}
            >
              <Grid2x2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`p-2 cursor-pointer ${viewMode === 'list' ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' : 'text-slate-500'}`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-4 gap-8">
        <aside className="hidden lg:block">{filterPanel}</aside>

        {/* Mobile filter drawer */}
        {showMobileFilters && (
          <div className="fixed inset-0 z-50 lg:hidden bg-black/50 flex justify-end">
            <div className="w-80 max-w-full bg-white dark:bg-slate-950 h-full p-6 overflow-y-auto">
              <div className="flex justify-end mb-4">
                <button type="button" onClick={() => setShowMobileFilters(false)} aria-label="Close filters">
                  <X className="h-5 w-5" />
                </button>
              </div>
              {filterPanel}
            </div>
          </div>
        )}

        <div className="lg:col-span-3">
          {isLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 sm:gap-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="space-y-3">
                  <Skeleton className="aspect-square rounded-2xl" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <EmptyState
              icon={<PackageSearch className="h-7 w-7" />}
              title="No products matched your filters"
              description="Try widening your price range, clearing search keywords, or exploring another category."
              action={<Button onClick={clearAll}>Reset Filters</Button>}
            />
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 sm:gap-6">
              {products.map((p) => (
                <ProductCard key={p._id} product={p} />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {products.map((p) => (
                <Link
                  key={p._id}
                  href={`/product/${p.slug}`}
                  className="flex flex-col sm:flex-row gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:shadow-md transition-all"
                >
                  <img
                    src={p.images?.[0]?.url || ''}
                    alt={p.name}
                    className="h-36 w-full sm:w-36 rounded-xl object-cover shrink-0 bg-slate-100"
                  />
                  <div className="flex-1">
                    <p className="text-xs font-semibold uppercase text-indigo-700 dark:text-indigo-400">{p.brandName}</p>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">{p.name}</h3>
                    <p className="text-sm text-slate-500 mt-1 line-clamp-2">{p.shortDescription}</p>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-lg font-bold">{formatINR(p.sellingPrice)}</span>
                      {p.originalPrice > p.sellingPrice && (
                        <span className="text-sm text-slate-400 line-through">{formatINR(p.originalPrice)}</span>
                      )}
                      {p.discountPercentage > 0 && (
                        <span className="text-xs font-semibold text-emerald-600">{p.discountPercentage}% off</span>
                      )}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}

          {/* Pagination */}
          {meta && meta.totalPages > 1 && (
            <div className="mt-10 flex items-center justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!meta.hasPrevPage}
                onClick={() => updateParam('page', String(page - 1))}
              >
                Previous
              </Button>
              <span className="text-sm text-slate-600 dark:text-slate-400 px-3">
                Page {meta.page} of {meta.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={!meta.hasNextPage}
                onClick={() => updateParam('page', String(page + 1))}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl p-8"><Skeleton className="h-96 w-full" /></div>}>
      <ProductsContent />
    </Suspense>
  );
}
