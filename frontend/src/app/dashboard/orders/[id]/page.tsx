'use client';

import { use } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileDown, Heart, LayoutDashboard, Package } from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch, API_URL } from '@/lib/api';
import { formatDate, formatINR, humanize, statusColor } from '@/lib/utils';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Badge, Button, Card, Skeleton } from '@/components/ui/primitives';

export default function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['order', id],
    queryFn: () =>
      apiFetch<{
        order: {
          _id: string;
          orderNumber: string;
          orderStatus: string;
          paymentStatus: string;
          paymentMethod: string;
          createdAt: string;
          shippingAddress: { fullName: string; addressLine1: string; city: string; state: string; pinCode: string; phone: string };
          pricing: { subtotal: number; discount: number; shippingCost: number; taxAmount: number; totalAmount: number };
          items: Array<{ productId: string; name: string; imageUrl: string; quantity: number; unitPrice: number; lineSubtotal: number; sellerStoreName: string }>;
          statusHistory: Array<{ status: string; note?: string; timestamp: string }>;
        };
        subOrders: Array<{ _id: string; subOrderNumber: string; status: string; trackingNumber?: string; courierName?: string }>;
      }>(`/orders/${id}`),
  });

  const order = data?.data?.order;
  const subOrders = data?.data?.subOrders || [];
  const canCancel = order && ['pending_payment', 'confirmed', 'processing', 'packed'].includes(order.orderStatus);

  return (
    <DashboardShell
      title={order ? `Order ${order.orderNumber}` : 'Order Details'}
      badge="Customer"
      navItems={[
        { label: 'Overview', href: '/dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
        { label: 'My Orders', href: '/dashboard/orders', icon: <Package className="h-4 w-4" /> },
        { label: 'Wishlist', href: '/wishlist', icon: <Heart className="h-4 w-4" /> },
      ]}
    >
      {isLoading || !order ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Badge className={statusColor(order.orderStatus)}>{humanize(order.orderStatus)}</Badge>
              <Badge className={statusColor(order.paymentStatus)}>Payment: {humanize(order.paymentStatus)}</Badge>
            </div>
            <div className="flex gap-2">
              <a href={`${API_URL}/orders/${order._id}/invoice`} target="_blank" rel="noreferrer">
                <Button size="sm" variant="outline"><FileDown className="h-4 w-4" /> Download Invoice</Button>
              </a>
              {canCancel && (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={async () => {
                    try {
                      await apiFetch(`/orders/${order._id}/cancel`, { method: 'POST', body: JSON.stringify({ reason: 'Customer cancelled' }) });
                      void queryClient.invalidateQueries({ queryKey: ['order', id] });
                      toast.success('Order cancelled');
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : 'Cancel failed');
                    }
                  }}
                >
                  Cancel Order
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <Card className="p-6 space-y-4">
                <h2 className="font-bold">Items Ordered</h2>
                {order.items.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-4 border-b border-slate-100 dark:border-slate-800 last:border-0 pb-3 last:pb-0">
                    <img src={item.imageUrl} alt={item.name} className="h-16 w-16 rounded-xl object-cover bg-slate-100" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate">{item.name}</p>
                      <p className="text-xs text-slate-500">Sold by {item.sellerStoreName} · Qty {item.quantity}</p>
                    </div>
                    <span className="font-bold text-sm">{formatINR(item.lineSubtotal)}</span>
                  </div>
                ))}
              </Card>

              <Card className="p-6 space-y-3">
                <h2 className="font-bold">Tracking Timeline</h2>
                <ol className="space-y-3 border-l-2 border-indigo-200 dark:border-indigo-900 pl-4 ml-1">
                  {order.statusHistory.map((h, i) => (
                    <li key={i} className="text-sm">
                      <p className="font-semibold">{humanize(h.status)}</p>
                      {h.note && <p className="text-xs text-slate-500">{h.note}</p>}
                      <p className="text-[11px] text-slate-400">{formatDate(h.timestamp)}</p>
                    </li>
                  ))}
                </ol>
                {subOrders.some((so) => so.trackingNumber) && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs space-y-1">
                    {subOrders.map((so) => (
                      so.trackingNumber && (
                        <p key={so._id}>
                          Shipment <strong>{so.subOrderNumber}</strong>: {so.courierName || 'Courier'} — Tracking <strong>{so.trackingNumber}</strong>
                        </p>
                      )
                    ))}
                  </div>
                )}
              </Card>
            </div>

            <div className="space-y-6">
              <Card className="p-6 space-y-2 text-sm">
                <h2 className="font-bold mb-2">Delivery Address</h2>
                <p className="font-semibold">{order.shippingAddress.fullName}</p>
                <p className="text-slate-600 dark:text-slate-300">{order.shippingAddress.addressLine1}</p>
                <p className="text-slate-600 dark:text-slate-300">{order.shippingAddress.city}, {order.shippingAddress.state} - {order.shippingAddress.pinCode}</p>
                <p className="text-xs text-slate-500">Phone: {order.shippingAddress.phone}</p>
              </Card>
              <Card className="p-6 space-y-2 text-sm">
                <h2 className="font-bold mb-2">Payment Breakdown</h2>
                <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span>{formatINR(order.pricing.subtotal)}</span></div>
                {order.pricing.discount > 0 && <div className="flex justify-between text-emerald-600"><span>Discount</span><span>-{formatINR(order.pricing.discount)}</span></div>}
                <div className="flex justify-between"><span className="text-slate-500">Shipping</span><span>{formatINR(order.pricing.shippingCost)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">GST</span><span>{formatINR(order.pricing.taxAmount)}</span></div>
                <div className="flex justify-between font-bold text-base pt-2 border-t border-slate-200 dark:border-slate-700"><span>Total</span><span>{formatINR(order.pricing.totalAmount)}</span></div>
              </Card>
              <Link href="/dashboard/orders" className="block text-center text-xs text-indigo-700 font-semibold hover:underline">← Back to all orders</Link>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
