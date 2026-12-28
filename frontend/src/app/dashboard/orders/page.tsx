'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Heart, LayoutDashboard, Package, FileDown } from 'lucide-react';
import { apiFetch, API_URL } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { formatDate, formatINR, humanize, statusColor } from '@/lib/utils';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui/primitives';

export default function CustomerOrdersPage() {
  const user = useAuthStore((s) => s.user);
  const { data, isLoading } = useQuery({
    queryKey: ['my-orders'],
    queryFn: () =>
      apiFetch<Array<{
        _id: string;
        orderNumber: string;
        orderStatus: string;
        paymentMethod: string;
        paymentStatus: string;
        pricing: { totalAmount: number };
        items: Array<{ name: string; imageUrl: string; quantity: number }>;
        createdAt: string;
      }>>('/orders'),
    enabled: Boolean(user),
  });

  const orders = data?.data || [];

  return (
    <DashboardShell
      title="My Orders"
      badge="Customer"
      navItems={[
        { label: 'Overview', href: '/dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
        { label: 'My Orders', href: '/dashboard/orders', icon: <Package className="h-4 w-4" /> },
        { label: 'Wishlist', href: '/wishlist', icon: <Heart className="h-4 w-4" /> },
      ]}
    >
      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<Package className="h-7 w-7" />}
          title="No orders yet"
          description="When you place an order, you can track shipments and download invoices here."
          action={<Link href="/products"><Button>Start Shopping</Button></Link>}
        />
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <Card key={order._id} className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <p className="text-sm font-bold">{order.orderNumber}</p>
                  <p className="text-xs text-slate-500">Placed on {formatDate(order.createdAt)} · {order.paymentMethod.toUpperCase()}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge className={statusColor(order.orderStatus)}>{humanize(order.orderStatus)}</Badge>
                  <span className="font-bold text-sm">{formatINR(order.pricing.totalAmount)}</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {order.items.slice(0, 3).map((item, i) => (
                    <img key={i} src={item.imageUrl} alt={item.name} className="h-14 w-14 rounded-xl object-cover bg-slate-100 border border-slate-200 dark:border-slate-700" />
                  ))}
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    <p className="font-medium text-slate-900 dark:text-white">{order.items[0]?.name}</p>
                    {order.items.length > 1 && <p>+{order.items.length - 1} more item(s)</p>}
                  </div>
                </div>
                <div className="flex gap-2">
                  <a href={`${API_URL}/orders/${order._id}/invoice`} target="_blank" rel="noreferrer">
                    <Button size="sm" variant="outline"><FileDown className="h-3.5 w-3.5" /> Invoice</Button>
                  </a>
                  <Link href={`/dashboard/orders/${order._id}`}>
                    <Button size="sm">Track Details</Button>
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
