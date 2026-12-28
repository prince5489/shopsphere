'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, Heart, Minus, Plus, ShoppingBag, Tag, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useCartStore } from '@/stores/cart-store';
import { formatINR } from '@/lib/utils';
import { Button, Card, EmptyState, Input, Skeleton } from '@/components/ui/primitives';

interface CartApiData {
  items: Array<{
    _id: string;
    quantity: number;
    productId: {
      _id: string;
      name: string;
      slug: string;
      brandName: string;
      sellingPrice: number;
      originalPrice: number;
      stock: number;
      images: Array<{ url: string }>;
      sellerId?: { storeName: string };
    };
  }>;
  savedForLater: Array<{
    _id: string;
    quantity: number;
    productId: { _id: string; name: string; slug: string; sellingPrice: number; images: Array<{ url: string }> };
  }>;
  itemCount: number;
  appliedCouponCode: string | null;
  pricing: { subtotal: number; discount: number; shippingCost: number; taxAmount: number; totalAmount: number };
  stockIssues: string[];
}

export default function CartPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const { guestItems, updateGuestQty, removeGuestItem, syncFromServerCart } = useCartStore();
  const [couponInput, setCouponInput] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  const { data: activeCouponsRes } = useQuery({
    queryKey: ['active-coupons'],
    queryFn: () =>
      apiFetch<Array<{ code: string; title: string; value: number; minOrderValue: number }>>('/coupons/active'),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['cart'],
    queryFn: () => apiFetch<CartApiData>('/cart'),
    enabled: Boolean(user),
  });

  const refreshCart = (next?: CartApiData) => {
    if (next) syncFromServerCart(next);
    void queryClient.invalidateQueries({ queryKey: ['cart'] });
  };

  const handleUpdateQty = async (itemId: string, quantity: number) => {
    try {
      const res = await apiFetch<CartApiData>(`/cart/items/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity }),
      });
      refreshCart(res.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleRemove = async (itemId: string) => {
    try {
      const res = await apiFetch<CartApiData>(`/cart/items/${itemId}`, { method: 'DELETE' });
      refreshCart(res.data);
      toast.success('Removed from cart');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Remove failed');
    }
  };

  const handleSaveForLater = async (itemId: string, savedForLater: boolean) => {
    try {
      const res = await apiFetch<CartApiData>(`/cart/items/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ savedForLater }),
      });
      refreshCart(res.data);
      toast.success(savedForLater ? 'Saved for later' : 'Moved back to cart');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleMoveToWishlist = async (itemId: string, productId: string) => {
    try {
      await apiFetch('/wishlist/toggle', { method: 'POST', body: JSON.stringify({ productId }) });
      const res = await apiFetch<CartApiData>(`/cart/items/${itemId}`, { method: 'DELETE' });
      refreshCart(res.data);
      toast.success('Moved to wishlist');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleApplyCoupon = async (code: string) => {
    if (!user) return toast.info('Sign in to apply coupon codes');
    setApplyingCoupon(true);
    try {
      const res = await apiFetch<CartApiData>('/cart/coupon', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      refreshCart(res.data);
      setCouponInput('');
      toast.success(code ? `Coupon ${code.toUpperCase()} applied!` : 'Coupon removed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid coupon');
    } finally {
      setApplyingCoupon(false);
    }
  };

  if (user && isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const cartData = user ? data?.data : null;
  const isEmpty = user ? (cartData?.items.length || 0) === 0 : guestItems.length === 0;
  const guestSubtotal = guestItems.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const guestTax = Math.round(guestSubtotal * 0.18);
  const guestShipping = guestSubtotal >= 999 || guestSubtotal === 0 ? 0 : 49;

  const pricing = user && cartData ? cartData.pricing : {
    subtotal: guestSubtotal,
    discount: 0,
    shippingCost: guestShipping,
    taxAmount: guestTax,
    totalAmount: guestSubtotal + guestShipping + guestTax,
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-20">
      <h1 className="text-2xl font-bold tracking-tight mb-6">Shopping Cart</h1>

      {cartData?.stockIssues && cartData.stockIssues.length > 0 && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm text-amber-800 dark:text-amber-200">
          {cartData.stockIssues.map((msg, i) => <p key={i}>{msg}</p>)}
        </div>
      )}

      {isEmpty ? (
        <EmptyState
          icon={<ShoppingBag className="h-7 w-7" />}
          title="Your shopping cart is empty"
          description="Explore electronics, fashion, and everyday essentials from verified sellers."
          action={<Link href="/products"><Button size="lg">Continue Shopping</Button></Link>}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-4">
            {user && cartData
              ? cartData.items.map((item) => (
                  <Card key={item._id} className="p-4 flex flex-col sm:flex-row gap-4">
                    <Link href={`/product/${item.productId.slug}`} className="shrink-0">
                      <img
                        src={item.productId.images?.[0]?.url || ''}
                        alt={item.productId.name}
                        className="h-28 w-full sm:w-28 rounded-xl object-cover bg-slate-100"
                      />
                    </Link>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold uppercase text-indigo-700 dark:text-indigo-400">
                        {item.productId.brandName}
                      </p>
                      <Link href={`/product/${item.productId.slug}`} className="font-semibold text-sm sm:text-base hover:text-indigo-700 line-clamp-2">
                        {item.productId.name}
                      </Link>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Sold by {item.productId.sellerId?.storeName || 'ShopSphere Seller'}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700">
                          <button type="button" onClick={() => handleUpdateQty(item._id, Math.max(1, item.quantity - 1))} className="p-1.5 cursor-pointer" aria-label="Decrease">
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-8 text-center text-sm font-medium tabular-nums">{item.quantity}</span>
                          <button type="button" onClick={() => handleUpdateQty(item._id, item.quantity + 1)} className="p-1.5 cursor-pointer" aria-label="Increase">
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="text-base font-bold">{formatINR(item.productId.sellingPrice * item.quantity)}</span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
                        <button type="button" onClick={() => handleSaveForLater(item._id, true)} className="inline-flex items-center gap-1 hover:text-indigo-700 cursor-pointer">
                          <Bookmark className="h-3.5 w-3.5" /> Save for later
                        </button>
                        <button type="button" onClick={() => handleMoveToWishlist(item._id, item.productId._id)} className="inline-flex items-center gap-1 hover:text-rose-600 cursor-pointer">
                          <Heart className="h-3.5 w-3.5" /> Move to wishlist
                        </button>
                        <button type="button" onClick={() => handleRemove(item._id)} className="inline-flex items-center gap-1 hover:text-rose-600 cursor-pointer">
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      </div>
                    </div>
                  </Card>
                ))
              : guestItems.map((item) => (
                  <Card key={item.productId} className="p-4 flex flex-col sm:flex-row gap-4">
                    <img src={item.imageUrl} alt={item.name} className="h-28 w-full sm:w-28 rounded-xl object-cover bg-slate-100 shrink-0" />
                    <div className="flex-1">
                      <p className="text-xs font-semibold uppercase text-indigo-700 dark:text-indigo-400">{item.brandName}</p>
                      <Link href={`/product/${item.slug}`} className="font-semibold text-sm sm:text-base hover:text-indigo-700">{item.name}</Link>
                      <div className="mt-3 flex items-center justify-between">
                        <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700">
                          <button type="button" onClick={() => updateGuestQty(item.productId, item.quantity - 1)} className="p-1.5 cursor-pointer"><Minus className="h-3.5 w-3.5" /></button>
                          <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
                          <button type="button" onClick={() => updateGuestQty(item.productId, item.quantity + 1)} className="p-1.5 cursor-pointer"><Plus className="h-3.5 w-3.5" /></button>
                        </div>
                        <span className="font-bold">{formatINR(item.unitPrice * item.quantity)}</span>
                      </div>
                      <button type="button" onClick={() => removeGuestItem(item.productId)} className="mt-3 inline-flex items-center gap-1 text-xs text-rose-600 cursor-pointer">
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  </Card>
                ))}

            {cartData && cartData.savedForLater.length > 0 && (
              <div className="pt-6 space-y-3">
                <h2 className="font-semibold text-sm text-slate-600">Saved for Later ({cartData.savedForLater.length})</h2>
                {cartData.savedForLater.map((item) => (
                  <Card key={item._id} className="p-3 flex items-center gap-3">
                    <img src={item.productId.images?.[0]?.url || ''} alt="" className="h-14 w-14 rounded-lg object-cover" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{item.productId.name}</p>
                      <p className="text-xs font-semibold">{formatINR(item.productId.sellingPrice)}</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => handleSaveForLater(item._id, false)}>
                      Move to Cart
                    </Button>
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* Summary sidebar */}
          <div className="lg:col-span-4">
            <Card className="p-6 sticky top-28 space-y-5">
              <h2 className="text-lg font-bold">Order Summary</h2>

              {/* Coupon input */}
              <div className="space-y-2.5">
                <div className="flex gap-2">
                  <Input
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Coupon code (e.g. WELCOME10)"
                    className="h-9 text-xs"
                  />
                  <Button
                    size="sm"
                    disabled={applyingCoupon || !couponInput.trim()}
                    onClick={() => handleApplyCoupon(couponInput)}
                  >
                    {applyingCoupon ? 'Applying...' : 'Apply Coupon'}
                  </Button>
                </div>
                {(activeCouponsRes?.data || []).length > 0 && !cartData?.appliedCouponCode && (
                  <div className="flex flex-wrap gap-1.5">
                    {(activeCouponsRes?.data || []).map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => {
                          setCouponInput(c.code);
                          void handleApplyCoupon(c.code);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50/60 dark:bg-indigo-950/40 px-2.5 py-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer"
                      >
                        <Tag className="h-3 w-3" /> {c.code} · {c.title}
                      </button>
                    ))}
                  </div>
                )}
                {cartData?.appliedCouponCode && (
                  <div className="flex items-center justify-between rounded-lg bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                    <span className="flex items-center gap-1 font-medium"><Tag className="h-3.5 w-3.5" /> {cartData.appliedCouponCode} applied</span>
                    <button type="button" onClick={() => handleApplyCoupon('')} className="underline cursor-pointer">Remove</button>
                  </div>
                )}
              </div>

              <div className="space-y-2.5 text-sm border-t border-slate-100 dark:border-slate-800 pt-4">
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal</span>
                  <span className="font-medium">{formatINR(pricing.subtotal)}</span>
                </div>
                {pricing.discount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Discount</span>
                    <span>-{formatINR(pricing.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Estimated Shipping</span>
                  <span className="font-medium">{pricing.shippingCost === 0 ? 'Free' : formatINR(pricing.shippingCost)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Estimated Tax (GST)</span>
                  <span className="font-medium">{formatINR(pricing.taxAmount)}</span>
                </div>
                <div className="flex justify-between text-base font-bold border-t border-slate-200 dark:border-slate-700 pt-3">
                  <span>Total Payable</span>
                  <span className="text-indigo-700 dark:text-indigo-400">{formatINR(pricing.totalAmount)}</span>
                </div>
              </div>

              <Button
                size="lg"
                className="w-full"
                disabled={process.env.NEXT_PUBLIC_DEMO === 'true'}
                onClick={() => router.push(user ? '/checkout' : '/login?next=/checkout')}
              >
                {process.env.NEXT_PUBLIC_DEMO === 'true' ? 'Checkout disabled in demo' : user ? 'Proceed to Checkout' : 'Sign in to Checkout'}
              </Button>
              <p className="text-[11px] text-center text-slate-400">
                Final prices & discounts are recalculated and verified on the server.
              </p>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
