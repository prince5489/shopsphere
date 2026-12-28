'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Heart, ShoppingCart, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ProductDTO } from '@/lib/types';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useCartStore } from '@/stores/cart-store';
import { formatINR } from '@/lib/utils';

export function ProductCard({ product }: { product: ProductDTO }) {
  const user = useAuthStore((s) => s.user);
  const guestItems = useCartStore((s) => s.guestItems);
  const serverItems = useCartStore((s) => s.serverItems);
  const addGuestItem = useCartStore((s) => s.addGuestItem);
  const removeGuestItem = useCartStore((s) => s.removeGuestItem);
  const syncFromServerCart = useCartStore((s) => s.syncFromServerCart);
  const setWishlistCount = useCartStore((s) => s.setWishlistCount);
  const [busy, setBusy] = useState(false);

  const image = product.images?.[0]?.url || 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80';
  const outOfStock = product.stock <= 0;

  const serverEntry = user ? serverItems.find((i) => i.productId === product._id) : undefined;
  const guestEntry = !user ? guestItems.find((i) => i.productId === product._id) : undefined;
  const inCart = Boolean(serverEntry || guestEntry);

  const handleAddToCart = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (outOfStock) return;
    setBusy(true);
    try {
      if (user) {
        const res = await apiFetch<{
          itemCount: number;
          items: Array<{ _id: string; quantity: number; productId: { _id: string } | string }>;
        }>('/cart/items', {
          method: 'POST',
          body: JSON.stringify({ productId: product._id, quantity: 1 }),
        });
        syncFromServerCart(res.data);
      } else {
        addGuestItem({
          productId: product._id,
          quantity: 1,
          name: product.name,
          slug: product.slug,
          brandName: product.brandName,
          imageUrl: image,
          unitPrice: product.sellingPrice,
          originalPrice: product.originalPrice,
          stock: product.stock,
        });
      }
      toast.success(`Added "${product.name}" to cart`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add to cart');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveFromCart = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setBusy(true);
    try {
      if (user && serverEntry) {
        const res = await apiFetch<{
          itemCount: number;
          items: Array<{ _id: string; quantity: number; productId: { _id: string } | string }>;
        }>(`/cart/items/${serverEntry.itemId}`, { method: 'DELETE' });
        syncFromServerCart(res.data);
      } else {
        removeGuestItem(product._id);
      }
      toast.success(`Removed "${product.name}" from cart`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove from cart');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleWishlist = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      toast.info('Please sign in to save items to your wishlist');
      return;
    }
    try {
      const res = await apiFetch<{ added: boolean; count: number }>('/wishlist/toggle', {
        method: 'POST',
        body: JSON.stringify({ productId: product._id }),
      });
      setWishlistCount(res.data.count);
      toast.success(res.data.added ? 'Saved to wishlist' : 'Removed from wishlist');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Wishlist update failed');
    }
  };

  return (
    <Link
      href={`/product/${product.slug}`}
      className="group flex flex-col rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden transition-all duration-200 hover:shadow-lg hover:border-indigo-200 dark:hover:border-indigo-800/80"
    >
      <div className="relative aspect-square overflow-hidden bg-slate-100 dark:bg-slate-800">
        <img
          src={image}
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />

        {product.discountPercentage > 0 && (
          <span className="absolute left-3 top-3 rounded-full bg-indigo-700 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs">
            -{product.discountPercentage}%
          </span>
        )}

        <button
          type="button"
          onClick={handleToggleWishlist}
          aria-label="Save to wishlist"
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 dark:bg-slate-900/90 text-slate-600 dark:text-slate-300 hover:text-rose-600 shadow-xs transition-colors cursor-pointer"
        >
          <Heart className="h-4 w-4" />
        </button>

        {outOfStock && (
          <div className="absolute inset-0 bg-slate-950/50 flex items-center justify-center">
            <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-900">
              Out of Stock
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
          {product.brandName}
        </p>
        <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-700 dark:group-hover:text-indigo-400 transition-colors">
          {product.name}
        </h3>

        <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 font-medium text-slate-800 dark:text-slate-200">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            {product.ratingAverage > 0 ? product.ratingAverage.toFixed(1) : 'New'}
          </span>
          {product.ratingCount > 0 && <span>({product.ratingCount})</span>}
        </div>

        <div className="mt-auto pt-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-base font-bold text-slate-900 dark:text-white">
              {formatINR(product.sellingPrice)}
            </p>
            {product.originalPrice > product.sellingPrice && (
              <p className="text-xs text-slate-400 line-through">
                {formatINR(product.originalPrice)}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {inCart && (
              <button
                type="button"
                onClick={handleRemoveFromCart}
                disabled={busy}
                aria-label={`Remove ${product.name} from cart`}
                title="Remove from cart"
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 px-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Remove</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={outOfStock || busy}
              aria-label={`Add ${product.name} to cart`}
              title={inCart ? 'Add one more' : 'Add to cart'}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-700 hover:text-white dark:hover:bg-indigo-600 transition-colors disabled:opacity-40 cursor-pointer"
            >
              <ShoppingCart className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </Link>
  );
}
