'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Heart,
  Minus,
  Plus,
  RotateCcw,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Star,
  Store,
  ThumbsUp,
  Truck,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch } from '@/lib/api';
import { ProductDTO, SellerDTO } from '@/lib/types';
import { useAuthStore } from '@/stores/auth-store';
import { useCartStore } from '@/stores/cart-store';
import { formatDate, formatINR } from '@/lib/utils';
import { ProductCard } from '@/components/product/product-card';
import { Button, Input, Label, Skeleton, Textarea } from '@/components/ui/primitives';

interface ReviewDTO {
  _id: string;
  rating: number;
  title: string;
  comment: string;
  isVerifiedPurchase: boolean;
  helpfulCount: number;
  createdAt: string;
  userId?: { name: string };
  sellerResponse?: { text: string; respondedAt: string };
}

export default function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const addGuestItem = useCartStore((s) => s.addGuestItem);
  const setServerCount = useCartStore((s) => s.setServerCount);

  const [activeImage, setActiveImage] = useState(0);
  const [qty, setQty] = useState(1);
  const [reviewForm, setReviewForm] = useState({ rating: 5, title: '', comment: '' });
  const [submittingReview, setSubmittingReview] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['product', slug],
    queryFn: () =>
      apiFetch<{ product: ProductDTO; variants: unknown[]; related: ProductDTO[] }>(
        `/products/${slug}`
      ),
  });

  const product = data?.data?.product;
  const related = data?.data?.related || [];
  const seller = typeof product?.sellerId === 'object' ? (product.sellerId as SellerDTO) : null;

  const { data: reviewsRes } = useQuery({
    queryKey: ['reviews', product?._id],
    queryFn: () => apiFetch<ReviewDTO[]>(`/reviews/product/${product!._id}`),
    enabled: Boolean(product?._id),
  });

  const handleAddToCart = async (goToCheckout = false) => {
    if (!product || product.stock <= 0) return;
    try {
      if (user) {
        const res = await apiFetch<{ itemCount: number }>('/cart/items', {
          method: 'POST',
          body: JSON.stringify({ productId: product._id, quantity: qty }),
        });
        setServerCount(res.data.itemCount);
      } else {
        addGuestItem({
          productId: product._id,
          quantity: qty,
          name: product.name,
          slug: product.slug,
          brandName: product.brandName,
          imageUrl: product.images?.[0]?.url || '',
          unitPrice: product.sellingPrice,
          originalPrice: product.originalPrice,
          stock: product.stock,
        });
      }
      toast.success('Added to your shopping cart');
      if (goToCheckout) router.push(user ? '/checkout' : '/cart');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add item');
    }
  };

  const handleWishlist = async () => {
    if (!user || !product) {
      toast.info('Sign in to save items to your wishlist');
      return;
    }
    try {
      const res = await apiFetch<{ added: boolean }>('/wishlist/toggle', {
        method: 'POST',
        body: JSON.stringify({ productId: product._id }),
      });
      toast.success(res.data.added ? 'Saved to wishlist' : 'Removed from wishlist');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed');
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Product link copied to clipboard');
    } catch {
      toast.info('Copy the URL from your browser address bar');
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    setSubmittingReview(true);
    try {
      await apiFetch('/reviews', {
        method: 'POST',
        body: JSON.stringify({ productId: product._id, ...reviewForm }),
      });
      toast.success('Thank you! Your verified review has been posted.');
      setReviewForm({ rating: 5, title: '', comment: '' });
      void queryClient.invalidateQueries({ queryKey: ['reviews', product._id] });
      void queryClient.invalidateQueries({ queryKey: ['product', slug] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not submit review');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 lg:grid-cols-2 gap-10">
        <Skeleton className="aspect-square rounded-3xl" />
        <div className="space-y-4">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (isError || !product) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Product not found</h1>
        <p className="mt-2 text-slate-500">This item may have been archived or moved.</p>
        <Link href="/products" className="mt-6 inline-block text-indigo-700 font-semibold hover:underline">
          Browse all products
        </Link>
      </div>
    );
  }

  const images = product.images?.length ? product.images : [{ url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800' }];
  const inStock = product.stock > 0;
  const reviews = reviewsRes?.data || [];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-xs text-slate-500 mb-6 flex items-center gap-2">
        <Link href="/" className="hover:text-indigo-700">Home</Link>
        <span>/</span>
        <Link href="/products" className="hover:text-indigo-700">Products</Link>
        <span>/</span>
        <span className="text-slate-800 dark:text-slate-200 truncate">{product.name}</span>
      </nav>

      {/* Main split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Image gallery */}
        <div className="lg:col-span-6 space-y-4">
          <div className="aspect-square overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
            <img
              src={images[activeImage]?.url}
              alt={product.name}
              className="h-full w-full object-cover transition-transform duration-500 hover:scale-110 cursor-zoom-in"
            />
          </div>
          {images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {images.map((img, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActiveImage(i)}
                  className={`h-20 w-20 shrink-0 overflow-hidden rounded-xl border-2 cursor-pointer ${i === activeImage ? 'border-indigo-700' : 'border-transparent'}`}
                >
                  <img src={img.url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Product details */}
        <div className="lg:col-span-6 space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-indigo-700 dark:text-indigo-400">
              {product.brandName}
            </p>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {product.name}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {product.ratingAverage > 0 ? product.ratingAverage.toFixed(1) : 'New'}
              </span>
              <span className="text-slate-500">{product.ratingCount} ratings</span>
              <span className="text-slate-300">•</span>
              <span className={inStock ? 'text-emerald-600 font-medium' : 'text-rose-600 font-medium'}>
                {inStock ? `In Stock (${product.stock} left)` : 'Out of Stock'}
              </span>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5">
            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-bold text-slate-900 dark:text-white">
                {formatINR(product.sellingPrice)}
              </span>
              {product.originalPrice > product.sellingPrice && (
                <>
                  <span className="text-lg text-slate-400 line-through">
                    {formatINR(product.originalPrice)}
                  </span>
                  <span className="rounded-full bg-emerald-100 dark:bg-emerald-950 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Save {product.discountPercentage}%
                  </span>
                </>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">Tax calculated transparently at checkout</p>
          </div>

          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {product.shortDescription}
          </p>

          {/* Quantity & Actions */}
          <div className="space-y-4 pt-2">
            <div className="flex items-center gap-4">
              <span className="text-sm font-medium">Quantity</span>
              <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="p-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-l-xl cursor-pointer"
                  aria-label="Decrease quantity"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-10 text-center text-sm font-semibold tabular-nums">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(product.stock || 1, 20, q + 1))}
                  className="p-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-r-xl cursor-pointer"
                  aria-label="Increase quantity"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                size="lg"
                className="flex-1 min-w-[160px]"
                disabled={!inStock}
                onClick={() => handleAddToCart(false)}
              >
                <ShoppingCart className="h-4 w-4" /> Add to Cart
              </Button>
              <Button
                size="lg"
                variant="secondary"
                className="flex-1 min-w-[140px]"
                disabled={!inStock}
                onClick={() => handleAddToCart(true)}
              >
                Buy Now
              </Button>
              <Button size="icon" variant="outline" className="h-12 w-12" onClick={handleWishlist} aria-label="Add to wishlist">
                <Heart className="h-5 w-5" />
              </Button>
              <Button size="icon" variant="outline" className="h-12 w-12" onClick={handleShare} aria-label="Share product">
                <Share2 className="h-5 w-5" />
              </Button>
            </div>
          </div>

          {/* Seller & Delivery promises */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <Truck className="h-4 w-4 text-indigo-700 mt-0.5 shrink-0" />
              <div className="text-xs">
                <p className="font-semibold">Delivery in {product.shippingInfo?.estimatedDaysMin || 2}–{product.shippingInfo?.estimatedDaysMax || 5} days</p>
                <p className="text-slate-500">Express available</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <RotateCcw className="h-4 w-4 text-indigo-700 mt-0.5 shrink-0" />
              <div className="text-xs">
                <p className="font-semibold">{product.returnPolicy?.returnWindowDays || 7}-Day Returns</p>
                <p className="text-slate-500">Easy replacement</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <ShieldCheck className="h-4 w-4 text-indigo-700 mt-0.5 shrink-0" />
              <div className="text-xs">
                <p className="font-semibold">Genuine Product</p>
                <p className="text-slate-500">Verified seller</p>
              </div>
            </div>
          </div>

          {seller && (
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 flex items-center justify-center text-indigo-700 dark:text-indigo-300">
                  <Store className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Sold & fulfilled by</p>
                  <p className="text-sm font-semibold">{seller.storeName}</p>
                </div>
              </div>
              <span className="text-xs font-medium text-amber-600 flex items-center gap-1">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {seller.ratingAverage?.toFixed(1) || '4.7'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Description & Specs */}
      <div className="mt-14 grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          <h2 className="text-xl font-bold">Product Overview</h2>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
            {product.description}
          </div>
        </div>
        <div className="space-y-4">
          <h2 className="text-xl font-bold">Specifications</h2>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {(product.specifications || []).map((s, idx) => (
              <div key={idx} className="flex justify-between gap-4 px-5 py-3 text-sm">
                <span className="text-slate-500">{s.label}</span>
                <span className="font-medium text-right">{s.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Reviews */}
      <section className="mt-14 pt-10 border-t border-slate-200 dark:border-slate-800">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-4 space-y-5">
            <h2 className="text-xl font-bold">Customer Reviews</h2>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-6">
              <div className="flex items-center gap-3">
                <span className="text-4xl font-bold">{product.ratingAverage?.toFixed(1) || '0.0'}</span>
                <div>
                  <div className="flex gap-0.5">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <Star
                        key={i}
                        className={`h-4 w-4 ${i <= Math.round(product.ratingAverage || 0) ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
                      />
                    ))}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{product.ratingCount} verified ratings</p>
                </div>
              </div>
            </div>

            {user && (
              <form onSubmit={handleReviewSubmit} className="rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <h3 className="font-semibold text-sm">Write a Verified Review</h3>
                <p className="text-xs text-slate-500">Available after your order is delivered.</p>
                <div>
                  <Label htmlFor="review-rating">Rating</Label>
                  <select
                    id="review-rating"
                    value={reviewForm.rating}
                    onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
                    className="h-10 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                  >
                    {[5, 4, 3, 2, 1].map((r) => (
                      <option key={r} value={r}>{r} Stars</option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="review-title">Title</Label>
                  <Input
                    id="review-title"
                    required
                    value={reviewForm.title}
                    onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })}
                    placeholder="Headline summary"
                  />
                </div>
                <div>
                  <Label htmlFor="review-comment">Your experience</Label>
                  <Textarea
                    id="review-comment"
                    required
                    value={reviewForm.comment}
                    onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                    placeholder="Share quality, fit, and delivery details..."
                  />
                </div>
                <Button type="submit" disabled={submittingReview} className="w-full">
                  {submittingReview ? 'Submitting...' : 'Submit Review'}
                </Button>
              </form>
            )}
          </div>

          <div className="lg:col-span-8 space-y-4">
            {reviews.length === 0 ? (
              <p className="text-sm text-slate-500 py-8">No customer reviews yet. Be the first verified buyer to share feedback!</p>
            ) : (
              reviews.map((rev) => (
                <div key={rev._id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">{rev.userId?.name || 'Customer'}</span>
                      {rev.isVerifiedPurchase && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" /> Verified Purchase
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-400">{formatDate(rev.createdAt)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star key={s} className={`h-3.5 w-3.5 ${s <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                      ))}
                    </div>
                    <h4 className="font-semibold text-sm">{rev.title}</h4>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{rev.comment}</p>
                  {rev.sellerResponse && (
                    <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 p-3 text-xs border border-indigo-100 dark:border-indigo-900">
                      <p className="font-semibold text-indigo-800 dark:text-indigo-300 mb-0.5">Seller Response</p>
                      <p className="text-slate-700 dark:text-slate-300">{rev.sellerResponse.text}</p>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      if (!user) return toast.info('Sign in to vote');
                      await apiFetch(`/reviews/${rev._id}/helpful`, { method: 'POST' });
                      void queryClient.invalidateQueries({ queryKey: ['reviews', product._id] });
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-700 cursor-pointer pt-1"
                  >
                    <ThumbsUp className="h-3.5 w-3.5" /> Helpful ({rev.helpfulCount || 0})
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Related products */}
      {related.length > 0 && (
        <section className="mt-16">
          <h2 className="text-xl font-bold mb-6">Related Products</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
            {related.slice(0, 4).map((p) => (
              <ProductCard key={p._id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
