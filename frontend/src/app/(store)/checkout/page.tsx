'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CreditCard, MapPin, Plus, ShieldCheck, Truck, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useCartStore } from '@/stores/cart-store';
import { formatDate, formatINR } from '@/lib/utils';
import { Button, Card, Input, Label } from '@/components/ui/primitives';

interface AddressDTO {
  _id: string;
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  pinCode: string;
  isDefault: boolean;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CheckoutPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const setServerCount = useCartStore((s) => s.setServerCount);

  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [deliveryOption, setDeliveryOption] = useState<'standard' | 'express'>('standard');
  const [paymentMethod, setPaymentMethod] = useState<'razorpay' | 'cod'>('razorpay');
  const [couponInput, setCouponInput] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [addrForm, setAddrForm] = useState({
    fullName: '',
    phone: '',
    addressLine1: '',
    addressLine2: '',
    city: '',
    state: '',
    pinCode: '',
    isDefault: true,
  });

  const { data: activeCouponsRes } = useQuery({
    queryKey: ['active-coupons'],
    queryFn: () =>
      apiFetch<Array<{ code: string; title: string }>>('/coupons/active'),
  });

  const { data: addressesRes } = useQuery({
    queryKey: ['addresses'],
    queryFn: () => apiFetch<AddressDTO[]>('/addresses'),
    enabled: Boolean(user),
  });

  const addresses = addressesRes?.data || [];
  const activeAddressId = selectedAddressId || addresses.find((a) => a.isDefault)?._id || addresses[0]?._id || '';

  const { data: previewRes } = useQuery({
    queryKey: ['checkout-preview', deliveryOption, couponCode],
    queryFn: () =>
      apiFetch<{
        items: Array<{ productId: string; name: string; imageUrl: string; quantity: number; unitPrice: number; lineSubtotal: number; sellerStoreName: string }>;
        pricing: { subtotal: number; discount: number; shippingCost: number; taxAmount: number; totalAmount: number };
        estimatedDeliveryDate: string;
        stockIssues: string[];
      }>('/checkout/preview', {
        method: 'POST',
        body: JSON.stringify({ deliveryOption, couponCode: couponCode.trim() || undefined }),
      }),
    enabled: Boolean(user),
  });

  const handleApplyCoupon = async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) {
      setCouponCode('');
      setCouponInput('');
      return;
    }
    setApplyingCoupon(true);
    try {
      await apiFetch('/checkout/preview', {
        method: 'POST',
        body: JSON.stringify({ deliveryOption, couponCode: clean }),
      });
      setCouponCode(clean);
      setCouponInput('');
      toast.success(`Coupon ${clean} applied!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid coupon code');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<AddressDTO>('/addresses', {
        method: 'POST',
        body: JSON.stringify(addrForm),
      });
      toast.success('Address saved');
      setSelectedAddressId(res.data._id);
      setShowNewAddress(false);
      setAddrForm({ fullName: '', phone: '', addressLine1: '', addressLine2: '', city: '', state: '', pinCode: '', isDefault: true });
      void queryClient.invalidateQueries({ queryKey: ['addresses'] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid address');
    }
  };

  const handlePlaceOrder = async () => {
    if (!activeAddressId) {
      toast.error('Please add and select a delivery address');
      return;
    }
    setPlacingOrder(true);
    try {
      const idempotencyKey = `chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const res = await apiFetch<{
        order: { _id: string; orderNumber: string; pricing: { totalAmount: number } };
        razorpay: { orderId: string; amount: number; currency: string; keyId: string; configured: boolean } | null;
      }>('/checkout/orders', {
        method: 'POST',
        body: JSON.stringify({
          addressId: activeAddressId,
          deliveryOption,
          paymentMethod,
          couponCode: couponCode.trim() || undefined,
          idempotencyKey,
        }),
      });

      const order = res.data.order;

      if (paymentMethod === 'cod') {
        setServerCount(0);
        void queryClient.invalidateQueries({ queryKey: ['cart'] });
        router.push(`/checkout/success?orderId=${order._id}&orderNumber=${order.orderNumber}`);
        return;
      }

      if (!res.data.razorpay?.configured) {
        toast.warning(
          'Razorpay credentials are not configured on the server yet. Your order is saved as Pending Payment — configure RAZORPAY_KEY_ID/SECRET to complete live test payments, or choose Cash on Delivery.'
        );
        router.push(`/dashboard/orders/${order._id}`);
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        toast.error('Failed to load Razorpay Checkout SDK.');
        return;
      }

      const rzp = new window.Razorpay({
        key: res.data.razorpay.keyId,
        amount: res.data.razorpay.amount,
        currency: res.data.razorpay.currency,
        name: 'ShopSphere',
        description: `Order ${order.orderNumber}`,
        order_id: res.data.razorpay.orderId,
        prefill: { name: user?.name, email: user?.email, contact: user?.phone },
        theme: { color: '#4338ca' },
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            await apiFetch('/payments/verify', {
              method: 'POST',
              body: JSON.stringify({ orderId: order._id, ...response }),
            });
            setServerCount(0);
            void queryClient.invalidateQueries({ queryKey: ['cart'] });
            router.push(`/checkout/success?orderId=${order._id}&orderNumber=${order.orderNumber}`);
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Payment verification failed');
            router.push(`/checkout/failed?orderId=${order._id}`);
          }
        },
        modal: {
          ondismiss: () => {
            toast.info('Payment cancelled. You can retry from your Orders page.');
          },
        },
      });
      rzp.open();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not place order');
    } finally {
      setPlacingOrder(false);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Please sign in to checkout</h1>
        <Link href="/login?next=/checkout" className="mt-4 inline-block"><Button size="lg">Sign in</Button></Link>
      </div>
    );
  }

  const preview = previewRes?.data;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-20">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight">Secure Checkout</h1>
        <p className="text-sm text-slate-500 mt-1">All pricing, tax, and inventory are validated atomically by the server.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-6">
          {/* Step 1: Delivery Address */}
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold flex items-center gap-2"><MapPin className="h-5 w-5 text-indigo-700" /> 1. Delivery Address</h2>
              <Button size="sm" variant="outline" onClick={() => setShowNewAddress(!showNewAddress)}>
                <Plus className="h-4 w-4" /> Add New
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {addresses.map((addr) => (
                <label
                  key={addr._id}
                  className={`rounded-xl border p-4 cursor-pointer transition-colors ${activeAddressId === addr._id ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30' : 'border-slate-200 dark:border-slate-700'}`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="radio"
                      name="address"
                      checked={activeAddressId === addr._id}
                      onChange={() => setSelectedAddressId(addr._id)}
                      className="mt-1 accent-indigo-700"
                    />
                    <div className="text-sm">
                      <p className="font-semibold">{addr.fullName}</p>
                      <p className="text-slate-600 dark:text-slate-300 text-xs mt-0.5">{addr.addressLine1}{addr.addressLine2 ? `, ${addr.addressLine2}` : ''}</p>
                      <p className="text-slate-600 dark:text-slate-300 text-xs">{addr.city}, {addr.state} - {addr.pinCode}</p>
                      <p className="text-slate-500 text-xs mt-1">Phone: {addr.phone}</p>
                    </div>
                  </div>
                </label>
              ))}
            </div>

            {(showNewAddress || addresses.length === 0) && (
              <form onSubmit={handleSaveAddress} className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <Label htmlFor="addr-name">Full name</Label>
                  <Input id="addr-name" name="fullname" autoComplete="name" required value={addrForm.fullName} onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="addr-phone">10-digit Mobile</Label>
                  <Input id="addr-phone" name="phone" type="tel" autoComplete="tel" required value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} placeholder="9876543210" />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="addr-line1">Street Address</Label>
                  <Input id="addr-line1" name="address-line1" autoComplete="address-line1" required value={addrForm.addressLine1} onChange={(e) => setAddrForm({ ...addrForm, addressLine1: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="addr-city">City</Label>
                  <Input id="addr-city" name="city" autoComplete="address-level2" required value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="addr-state">State</Label>
                  <Input id="addr-state" name="state" autoComplete="address-level1" required value={addrForm.state} onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="addr-pin">PIN Code (6 digits)</Label>
                  <Input id="addr-pin" name="postal-code" inputMode="numeric" autoComplete="postal-code" required value={addrForm.pinCode} onChange={(e) => setAddrForm({ ...addrForm, pinCode: e.target.value })} placeholder="560001" />
                </div>
                <div className="flex items-end">
                  <Button type="submit" className="w-full">Save Delivery Address</Button>
                </div>
              </form>
            )}
          </Card>

          {/* Step 2: Delivery Options */}
          <Card className="p-6 space-y-4">
            <h2 className="font-bold flex items-center gap-2"><Truck className="h-5 w-5 text-indigo-700" /> 2. Delivery Speed</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className={`rounded-xl border p-4 cursor-pointer flex items-start gap-3 ${deliveryOption === 'standard' ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30' : 'border-slate-200 dark:border-slate-700'}`}>
                <input type="radio" name="delivery" checked={deliveryOption === 'standard'} onChange={() => setDeliveryOption('standard')} className="mt-1 accent-indigo-700" />
                <div>
                  <p className="text-sm font-semibold">Standard Delivery</p>
                  <p className="text-xs text-slate-500">4–5 business days · Free over ₹999</p>
                </div>
              </label>
              <label className={`rounded-xl border p-4 cursor-pointer flex items-start gap-3 ${deliveryOption === 'express' ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30' : 'border-slate-200 dark:border-slate-700'}`}>
                <input type="radio" name="delivery" checked={deliveryOption === 'express'} onChange={() => setDeliveryOption('express')} className="mt-1 accent-indigo-700" />
                <div>
                  <p className="text-sm font-semibold">Express Delivery</p>
                  <p className="text-xs text-slate-500">1–2 business days · ₹129</p>
                </div>
              </label>
            </div>
          </Card>

          {/* Step 3: Payment Method */}
          <Card className="p-6 space-y-4">
            <h2 className="font-bold flex items-center gap-2"><CreditCard className="h-5 w-5 text-indigo-700" /> 3. Payment Method</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className={`rounded-xl border p-4 cursor-pointer flex items-start gap-3 ${paymentMethod === 'razorpay' ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30' : 'border-slate-200 dark:border-slate-700'}`}>
                <input type="radio" name="payment" checked={paymentMethod === 'razorpay'} onChange={() => setPaymentMethod('razorpay')} className="mt-1 accent-indigo-700" />
                <div>
                  <p className="text-sm font-semibold">Razorpay Secure Online</p>
                  <p className="text-xs text-slate-500">UPI, Cards, Net Banking, Wallets</p>
                </div>
              </label>
              <label className={`rounded-xl border p-4 cursor-pointer flex items-start gap-3 ${paymentMethod === 'cod' ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30' : 'border-slate-200 dark:border-slate-700'}`}>
                <input type="radio" name="payment" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} className="mt-1 accent-indigo-700" />
                <div>
                  <p className="text-sm font-semibold flex items-center gap-1.5"><Wallet className="h-4 w-4" /> Cash on Delivery</p>
                  <p className="text-xs text-slate-500">Pay on arrival (up to ₹25,000)</p>
                </div>
              </label>
            </div>
          </Card>
        </div>

        {/* Summary */}
        <div className="lg:col-span-4">
          <Card className="p-6 sticky top-28 space-y-4">
            <h2 className="text-lg font-bold">Order Summary</h2>
            <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
              {(preview?.items || []).map((item) => (
                <div key={item.productId} className="flex gap-3 text-sm">
                  <img src={item.imageUrl} alt="" className="h-12 w-12 rounded-lg object-cover shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="truncate font-medium">{item.name}</p>
                    <p className="text-xs text-slate-500">Qty {item.quantity} · {item.sellerStoreName}</p>
                  </div>
                  <span className="font-semibold">{formatINR(item.lineSubtotal)}</span>
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex gap-2">
                <Input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Promo code (e.g. WELCOME10)"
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
              {couponCode ? (
                <div className="flex items-center justify-between rounded-lg bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                  <span className="font-medium">{couponCode} applied</span>
                  <button type="button" onClick={() => handleApplyCoupon('')} className="underline cursor-pointer">
                    Remove
                  </button>
                </div>
              ) : (
                (activeCouponsRes?.data || []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {(activeCouponsRes?.data || []).map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => {
                          setCouponInput(c.code);
                          void handleApplyCoupon(c.code);
                        }}
                        className="rounded-lg border border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50/60 dark:bg-indigo-950/40 px-2.5 py-1 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer"
                      >
                        {c.code} · {c.title}
                      </button>
                    ))}
                  </div>
                )
              )}
            </div>

            {preview && (
              <div className="space-y-2 text-sm pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span>{formatINR(preview.pricing.subtotal)}</span></div>
                {preview.pricing.discount > 0 && (
                  <div className="flex justify-between text-emerald-600"><span>Coupon Discount</span><span>-{formatINR(preview.pricing.discount)}</span></div>
                )}
                <div className="flex justify-between"><span className="text-slate-500">Shipping</span><span>{preview.pricing.shippingCost === 0 ? 'Free' : formatINR(preview.pricing.shippingCost)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Tax (GST)</span><span>{formatINR(preview.pricing.taxAmount)}</span></div>
                <div className="flex justify-between text-base font-bold pt-2 border-t border-slate-200 dark:border-slate-700">
                  <span>Total Payable</span>
                  <span className="text-indigo-700 dark:text-indigo-400">{formatINR(preview.pricing.totalAmount)}</span>
                </div>
                <p className="text-xs text-emerald-600 flex items-center gap-1 pt-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Est. delivery by {formatDate(preview.estimatedDeliveryDate)}
                </p>
              </div>
            )}

            <Button size="lg" className="w-full" disabled={placingOrder || !preview?.items.length} onClick={handlePlaceOrder}>
              {placingOrder ? 'Processing...' : paymentMethod === 'cod' ? 'Confirm Cash on Delivery Order' : 'Proceed to Razorpay Payment'}
            </Button>

            <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" /> Server-verified payment & inventory lock
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
