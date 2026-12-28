'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  Download,
  FileText,
  LayoutDashboard,
  Package,
  Settings,
  ShieldCheck,
  Store,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { apiFetch, API_URL } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { formatDate, formatINR, humanize, statusColor } from '@/lib/utils';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Badge, Button, Card, Input, Label, Skeleton } from '@/components/ui/primitives';

export default function AdminDashboardPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [tab, setTab] = useState<'overview' | 'sellers' | 'products' | 'orders' | 'audit' | 'settings'>('overview');

  const { data: overviewRes, isLoading } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () =>
      apiFetch<{
        metrics: {
          totalRevenue: number;
          totalOrders: number;
          totalCustomers: number;
          totalSellers: number;
          pendingSellers: number;
          totalProducts: number;
          pendingProducts: number;
        };
        revenueTrend: Array<{ _id: string; revenue: number; orders: number }>;
        recentOrders: Array<{ _id: string; orderNumber: string; customerName: string; orderStatus: string; paymentStatus: string; pricing: { totalAmount: number }; createdAt: string }>;
        topSellers: Array<{ _id: string; storeName: string; totalRevenue: number; totalSalesCount: number }>;
      }>('/admin/overview'),
    enabled: Boolean(user?.role === 'admin'),
  });

  const { data: sellersRes } = useQuery({
    queryKey: ['admin-sellers'],
    queryFn: () =>
      apiFetch<Array<{ _id: string; storeName: string; businessEmail: string; status: string; commissionRate: number; totalRevenue: number }>>('/admin/sellers'),
    enabled: Boolean(user?.role === 'admin' && tab === 'sellers'),
  });

  const { data: productsRes } = useQuery({
    queryKey: ['admin-products'],
    queryFn: () =>
      apiFetch<Array<{ _id: string; name: string; brandName: string; sellingPrice: number; stock: number; status: string; sellerId?: { storeName: string } }>>('/admin/products'),
    enabled: Boolean(user?.role === 'admin' && tab === 'products'),
  });

  const { data: ordersRes } = useQuery({
    queryKey: ['admin-orders'],
    queryFn: () =>
      apiFetch<Array<{ _id: string; orderNumber: string; customerName: string; paymentMethod: string; paymentStatus: string; orderStatus: string; pricing: { totalAmount: number }; createdAt: string }>>('/admin/orders'),
    enabled: Boolean(user?.role === 'admin' && tab === 'orders'),
  });

  const { data: auditRes } = useQuery({
    queryKey: ['admin-audit'],
    queryFn: () =>
      apiFetch<Array<{ _id: string; actorEmail: string; action: string; targetType: string; createdAt: string }>>('/admin/audit-logs'),
    enabled: Boolean(user?.role === 'admin' && tab === 'audit'),
  });

  const { data: settingsRes } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () =>
      apiFetch<{ defaultCommissionRate: number; standardShippingCost: number; expressShippingCost: number; freeShippingThreshold: number; announcementText: string }>('/admin/settings'),
    enabled: Boolean(user?.role === 'admin' && tab === 'settings'),
  });

  const [commissionDraft, setCommissionDraft] = useState<string>('');
  const [announcementDraft, setAnnouncementDraft] = useState<string>('');

  if (!user || user.role !== 'admin') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="p-8 text-center space-y-4">
          <ShieldCheck className="h-10 w-10 text-indigo-700 mx-auto" />
          <h1 className="text-xl font-bold">Administrator Access Required</h1>
          <Link href="/admin/login"><Button>Admin Sign In</Button></Link>
        </Card>
      </div>
    );
  }

  const ov = overviewRes?.data;

  return (
    <DashboardShell
      title="Admin Console"
      badge="Platform Admin"
      navItems={[
        { label: 'Overview', href: '/admin', icon: <LayoutDashboard className="h-4 w-4" /> },
        { label: 'Storefront', href: '/', icon: <Store className="h-4 w-4" /> },
      ]}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex flex-wrap gap-2">
            {([
              ['overview', 'Overview', BarChart3],
              ['sellers', 'Sellers', Store],
              ['products', 'Products', Package],
              ['orders', 'Orders', FileText],
              ['audit', 'Audit Logs', Activity],
              ['settings', 'Settings', Settings],
            ] as const).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium cursor-pointer ${tab === key ? 'bg-indigo-700 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'}`}
              >
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <a href={`${API_URL}/admin/reports/orders.csv`} target="_blank" rel="noreferrer">
              <Button size="sm" variant="outline"><Download className="h-3.5 w-3.5" /> Orders CSV</Button>
            </a>
            <a href={`${API_URL}/admin/reports/sellers.csv`} target="_blank" rel="noreferrer">
              <Button size="sm" variant="outline"><Download className="h-3.5 w-3.5" /> Sellers CSV</Button>
            </a>
          </div>
        </div>

        {tab === 'overview' && (
          isLoading || !ov ? <Skeleton className="h-96 w-full" /> : (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="p-5"><p className="text-xs text-slate-500">Platform Revenue</p><p className="text-2xl font-bold mt-1">{formatINR(ov.metrics.totalRevenue)}</p></Card>
                <Card className="p-5"><p className="text-xs text-slate-500 flex items-center gap-1"><Users className="h-3.5 w-3.5" /> Customers</p><p className="text-2xl font-bold mt-1">{ov.metrics.totalCustomers}</p></Card>
                <Card className="p-5"><p className="text-xs text-slate-500">Sellers (Pending)</p><p className="text-2xl font-bold mt-1">{ov.metrics.totalSellers} <span className="text-sm font-normal text-amber-600">({ov.metrics.pendingSellers})</span></p></Card>
                <Card className="p-5"><p className="text-xs text-slate-500">Products (Pending)</p><p className="text-2xl font-bold mt-1">{ov.metrics.totalProducts} <span className="text-sm font-normal text-amber-600">({ov.metrics.pendingProducts})</span></p></Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="p-6 lg:col-span-2">
                  <h2 className="font-bold mb-4">Daily Platform Revenue</h2>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={ov.revenueTrend.length ? ov.revenueTrend : [{ _id: 'Today', revenue: 0 }]}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="_id" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="revenue" fill="#4338ca" radius={[6, 6, 0, 0]} name="Revenue (₹)" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>

                <Card className="p-6 space-y-3">
                  <h2 className="font-bold">Top Performing Sellers</h2>
                  {ov.topSellers.map((s) => (
                    <div key={s._id} className="flex items-center justify-between text-sm border-b border-slate-100 dark:border-slate-800 pb-2 last:border-0">
                      <div>
                        <p className="font-semibold">{s.storeName}</p>
                        <p className="text-xs text-slate-500">{s.totalSalesCount} orders</p>
                      </div>
                      <span className="font-bold text-indigo-700 dark:text-indigo-400">{formatINR(s.totalRevenue)}</span>
                    </div>
                  ))}
                </Card>
              </div>
            </div>
          )
        )}

        {tab === 'sellers' && (
          <div className="table-wrapper bg-white dark:bg-slate-900" role="region" aria-label="Sellers management" tabIndex={0}>
            <table className="data-table">
              <thead><tr><th>Store</th><th>Email</th><th>Commission</th><th>Revenue</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {(sellersRes?.data || []).map((s) => (
                  <tr key={s._id}>
                    <td className="font-semibold">{s.storeName}</td>
                    <td className="text-xs">{s.businessEmail}</td>
                    <td>{s.commissionRate}%</td>
                    <td>{formatINR(s.totalRevenue)}</td>
                    <td><Badge className={statusColor(s.status)}>{humanize(s.status)}</Badge></td>
                    <td className="flex gap-1.5">
                      {s.status !== 'approved' && (
                        <Button size="sm" onClick={async () => {
                          await apiFetch(`/admin/sellers/${s._id}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'approved' }) });
                          void queryClient.invalidateQueries({ queryKey: ['admin-sellers'] });
                          toast.success(`${s.storeName} approved`);
                        }}>Approve</Button>
                      )}
                      {s.status !== 'suspended' && (
                        <Button size="sm" variant="danger" onClick={async () => {
                          if (!confirm(`Suspend ${s.storeName}?`)) return;
                          await apiFetch(`/admin/sellers/${s._id}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'suspended', reason: 'Admin action' }) });
                          void queryClient.invalidateQueries({ queryKey: ['admin-sellers'] });
                          toast.success(`${s.storeName} suspended`);
                        }}>Suspend</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'products' && (
          <div className="table-wrapper bg-white dark:bg-slate-900" role="region" aria-label="Products moderation" tabIndex={0}>
            <table className="data-table">
              <thead><tr><th>Product</th><th>Seller</th><th>Price</th><th>Stock</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {(productsRes?.data || []).map((p) => (
                  <tr key={p._id}>
                    <td className="font-medium max-w-[240px] truncate">{p.name}</td>
                    <td className="text-xs">{p.sellerId?.storeName || '-'}</td>
                    <td>{formatINR(p.sellingPrice)}</td>
                    <td>{p.stock}</td>
                    <td><Badge className={statusColor(p.status)}>{humanize(p.status)}</Badge></td>
                    <td>
                      <select
                        value={p.status}
                        onChange={async (e) => {
                          await apiFetch(`/admin/products/${p._id}/status`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status: e.target.value }),
                          });
                          void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
                          toast.success('Product status updated');
                        }}
                        className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                      >
                        {['published', 'pending_approval', 'rejected', 'draft', 'archived'].map((st) => (
                          <option key={st} value={st}>{humanize(st)}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'orders' && (
          <div className="table-wrapper bg-white dark:bg-slate-900" role="region" aria-label="All orders" tabIndex={0}>
            <table className="data-table">
              <thead><tr><th>Order</th><th>Customer</th><th>Payment</th><th>Total</th><th>Status</th><th>Date</th></tr></thead>
              <tbody>
                {(ordersRes?.data || []).map((o) => (
                  <tr key={o._id}>
                    <td className="font-mono text-xs font-semibold">{o.orderNumber}</td>
                    <td>{o.customerName}</td>
                    <td className="text-xs">{o.paymentMethod.toUpperCase()} ({o.paymentStatus})</td>
                    <td className="font-bold">{formatINR(o.pricing.totalAmount)}</td>
                    <td><Badge className={statusColor(o.orderStatus)}>{humanize(o.orderStatus)}</Badge></td>
                    <td className="text-xs">{formatDate(o.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'audit' && (
          <div className="table-wrapper bg-white dark:bg-slate-900" role="region" aria-label="Admin audit logs" tabIndex={0}>
            <table className="data-table">
              <thead><tr><th>Timestamp</th><th>Actor</th><th>Action</th><th>Target</th></tr></thead>
              <tbody>
                {(auditRes?.data || []).map((l) => (
                  <tr key={l._id}>
                    <td className="text-xs">{formatDate(l.createdAt)}</td>
                    <td className="text-xs">{l.actorEmail}</td>
                    <td><Badge className="bg-slate-100 text-slate-800 border-slate-200">{l.action}</Badge></td>
                    <td className="text-xs">{l.targetType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'settings' && (
          <Card className="p-6 max-w-xl space-y-4">
            <h2 className="font-bold">Platform Settings</h2>
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch('/admin/settings', {
                  method: 'PATCH',
                  body: JSON.stringify({
                    defaultCommissionRate: Number(commissionDraft || settingsRes?.data?.defaultCommissionRate || 10),
                    announcementText: announcementDraft || settingsRes?.data?.announcementText,
                  }),
                });
                void queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
                toast.success('Platform settings saved');
              }}
            >
              <div>
                <Label htmlFor="set-comm">Default Commission Rate (%)</Label>
                <Input
                  id="set-comm"
                  type="number"
                  min={0}
                  max={50}
                  defaultValue={settingsRes?.data?.defaultCommissionRate ?? 10}
                  onChange={(e) => setCommissionDraft(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="set-ann">Storefront Announcement Bar Text</Label>
                <Input
                  id="set-ann"
                  defaultValue={settingsRes?.data?.announcementText ?? ''}
                  onChange={(e) => setAnnouncementDraft(e.target.value)}
                />
              </div>
              <Button type="submit">Save Settings</Button>
            </form>
          </Card>
        )}
      </div>
    </DashboardShell>
  );
}
