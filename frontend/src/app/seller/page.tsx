'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Box,
  IndianRupee,
  LayoutDashboard,
  PackageCheck,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { apiFetch } from '@/lib/api';
import { CategoryDTO, ProductDTO } from '@/lib/types';
import { useAuthStore } from '@/stores/auth-store';
import { formatDate, formatINR, humanize, statusColor } from '@/lib/utils';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Badge, Button, Card, Input, Label, Skeleton, Textarea } from '@/components/ui/primitives';

export default function SellerDashboardPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [tab, setTab] = useState<'overview' | 'products' | 'add' | 'orders' | 'earnings'>('overview');
  const [prodForm, setProdForm] = useState({
    name: '',
    sku: '',
    brandName: '',
    categoryId: '',
    shortDescription: '',
    description: '',
    originalPrice: '',
    sellingPrice: '',
    stock: '',
    imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80',
  });

  const { data: dashRes, isLoading } = useQuery({
    queryKey: ['seller-dashboard'],
    queryFn: () =>
      apiFetch<{
        seller: { storeName: string; status: string; commissionRate: number; ratingAverage: number };
        metrics: { totalProducts: number; lowStockCount: number; outOfStockCount: number; totalOrders: number; pendingOrders: number; completedOrders: number; totalRevenue: number; totalCommission: number; netEarnings: number };
        revenueTrend: Array<{ _id: string; revenue: number; earnings: number; orders: number }>;
      }>('/sellers/dashboard'),
    enabled: Boolean(user && (user.role === 'seller' || user.role === 'admin')),
  });

  const { data: categoriesRes } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<CategoryDTO[]>('/categories'),
  });

  const { data: productsRes } = useQuery({
    queryKey: ['seller-products'],
    queryFn: () => apiFetch<ProductDTO[]>('/sellers/products'),
    enabled: Boolean(user && tab === 'products'),
  });

  const { data: ordersRes } = useQuery({
    queryKey: ['seller-orders'],
    queryFn: () =>
      apiFetch<Array<{ _id: string; subOrderNumber: string; orderNumber: string; subtotal: number; commissionAmount: number; sellerNetAmount: number; status: string; createdAt: string; userId?: { name: string } }>>('/sellers/orders'),
    enabled: Boolean(user && tab === 'orders'),
  });

  const { data: earningsRes } = useQuery({
    queryKey: ['seller-earnings'],
    queryFn: () =>
      apiFetch<{
        entries: Array<{ _id: string; description: string; grossAmount: number; commissionAmount: number; netAmount: number; status: string; createdAt: string }>;
        totals: { gross: number; commission: number; net: number; available: number; pending: number };
      }>('/sellers/earnings'),
    enabled: Boolean(user && tab === 'earnings'),
  });

  if (!user || (user.role !== 'seller' && user.role !== 'admin')) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="p-8 text-center space-y-4">
          <h1 className="text-xl font-bold">Seller Access Required</h1>
          <p className="text-sm text-slate-500">Sign in with your seller account or apply to become a partner.</p>
          <div className="flex gap-2 justify-center">
            <Link href="/seller/login"><Button>Seller Login</Button></Link>
            <Link href="/become-seller"><Button variant="outline">Apply Now</Button></Link>
          </div>
        </Card>
      </div>
    );
  }

  const dash = dashRes?.data;

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/products', {
        method: 'POST',
        body: JSON.stringify({
          name: prodForm.name,
          sku: prodForm.sku.toUpperCase(),
          brandName: prodForm.brandName,
          categoryId: prodForm.categoryId,
          shortDescription: prodForm.shortDescription,
          description: prodForm.description,
          originalPrice: Number(prodForm.originalPrice),
          sellingPrice: Number(prodForm.sellingPrice),
          stock: Number(prodForm.stock),
          images: [{ url: prodForm.imageUrl, isPrimary: true }],
        }),
      });
      toast.success('Product created successfully!');
      setProdForm({ ...prodForm, name: '', sku: '', shortDescription: '', description: '', originalPrice: '', sellingPrice: '', stock: '' });
      setTab('products');
      void queryClient.invalidateQueries({ queryKey: ['seller-products'] });
      void queryClient.invalidateQueries({ queryKey: ['seller-dashboard'] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create product');
    }
  };

  return (
    <DashboardShell
      title={dash?.seller?.storeName || 'Seller Dashboard'}
      badge={`Seller · ${dash?.seller?.status || 'active'}`}
      navItems={[
        { label: 'Overview', href: '/seller', icon: <LayoutDashboard className="h-4 w-4" /> },
        { label: 'Storefront', href: '/products', icon: <ShoppingBag className="h-4 w-4" /> },
      ]}
    >
      <div className="space-y-6">
        {dash?.seller?.status === 'pending' && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm text-amber-800 dark:text-amber-200">
            Your seller application is pending admin approval. You&apos;ll be able to publish products once approved.
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          {([
            ['overview', 'Analytics', BarChart3],
            ['products', 'My Products', Box],
            ['add', 'Add Product', Plus],
            ['orders', 'Orders', PackageCheck],
            ['earnings', 'Earnings & Ledger', IndianRupee],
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

        {tab === 'overview' && (
          isLoading || !dash ? <Skeleton className="h-80 w-full" /> : (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="p-5"><p className="text-xs text-slate-500">Gross Revenue</p><p className="text-2xl font-bold mt-1">{formatINR(dash.metrics.totalRevenue)}</p></Card>
                <Card className="p-5"><p className="text-xs text-slate-500">Net Earnings (after {dash.seller.commissionRate}% fee)</p><p className="text-2xl font-bold mt-1 text-emerald-600">{formatINR(dash.metrics.netEarnings)}</p></Card>
                <Card className="p-5"><p className="text-xs text-slate-500">Orders (Pending)</p><p className="text-2xl font-bold mt-1">{dash.metrics.totalOrders} <span className="text-sm font-normal text-amber-600">({dash.metrics.pendingOrders})</span></p></Card>
                <Card className="p-5"><p className="text-xs text-slate-500">Products (Low Stock)</p><p className="text-2xl font-bold mt-1">{dash.metrics.totalProducts} <span className="text-sm font-normal text-rose-600">({dash.metrics.lowStockCount})</span></p></Card>
              </div>

              <Card className="p-6">
                <h2 className="font-bold mb-4">Revenue & Earnings Trend</h2>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dash.revenueTrend.length ? dash.revenueTrend : [{ _id: 'Today', revenue: 0, earnings: 0 }]}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="_id" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Area type="monotone" dataKey="revenue" stroke="#4338ca" fill="#e0e7ff" name="Revenue (₹)" />
                      <Area type="monotone" dataKey="earnings" stroke="#059669" fill="#d1fae5" name="Net Earnings (₹)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          )
        )}

        {tab === 'products' && (
          <div className="table-wrapper bg-white dark:bg-slate-900" role="region" aria-label="Seller products" tabIndex={0}>
            <table className="data-table">
              <thead>
                <tr><th>Product</th><th>SKU</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {(productsRes?.data || []).map((p) => (
                  <tr key={p._id}>
                    <td className="font-medium flex items-center gap-3">
                      <img src={p.images?.[0]?.url || ''} alt="" className="h-10 w-10 rounded-lg object-cover shrink-0" />
                      <span className="truncate max-w-[220px]">{p.name}</span>
                    </td>
                    <td className="font-mono text-xs">{p.sku}</td>
                    <td>{formatINR(p.sellingPrice)}</td>
                    <td className={p.stock <= (p.lowStockThreshold || 5) ? 'text-rose-600 font-semibold' : ''}>{p.stock}</td>
                    <td><Badge className={statusColor(p.status)}>{humanize(p.status)}</Badge></td>
                    <td>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          if (!confirm('Archive this product?')) return;
                          await apiFetch(`/products/${p._id}`, { method: 'DELETE' });
                          void queryClient.invalidateQueries({ queryKey: ['seller-products'] });
                          toast.success('Product archived');
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'add' && (
          <Card className="p-6 max-w-3xl">
            <h2 className="text-lg font-bold mb-5">Create New Product</h2>
            <form onSubmit={handleCreateProduct} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2"><Label htmlFor="sp-name">Product Name</Label><Input id="sp-name" required value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} /></div>
              <div><Label htmlFor="sp-sku">SKU</Label><Input id="sp-sku" required value={prodForm.sku} onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })} placeholder="AT-HEAD-001" /></div>
              <div><Label htmlFor="sp-brand">Brand</Label><Input id="sp-brand" required value={prodForm.brandName} onChange={(e) => setProdForm({ ...prodForm, brandName: e.target.value })} /></div>
              <div>
                <Label htmlFor="sp-cat">Category</Label>
                <select id="sp-cat" required value={prodForm.categoryId} onChange={(e) => setProdForm({ ...prodForm, categoryId: e.target.value })} className="h-10 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm">
                  <option value="">Select category</option>
                  {(categoriesRes?.data || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                </select>
              </div>
              <div><Label htmlFor="sp-stock">Initial Stock</Label><Input id="sp-stock" type="number" min={0} required value={prodForm.stock} onChange={(e) => setProdForm({ ...prodForm, stock: e.target.value })} /></div>
              <div><Label htmlFor="sp-mrp">Original Price (MRP ₹)</Label><Input id="sp-mrp" type="number" min={1} required value={prodForm.originalPrice} onChange={(e) => setProdForm({ ...prodForm, originalPrice: e.target.value })} /></div>
              <div><Label htmlFor="sp-price">Selling Price (₹)</Label><Input id="sp-price" type="number" min={1} required value={prodForm.sellingPrice} onChange={(e) => setProdForm({ ...prodForm, sellingPrice: e.target.value })} /></div>
              <div className="sm:col-span-2"><Label htmlFor="sp-img">Primary Image URL</Label><Input id="sp-img" type="url" required value={prodForm.imageUrl} onChange={(e) => setProdForm({ ...prodForm, imageUrl: e.target.value })} /></div>
              <div className="sm:col-span-2"><Label htmlFor="sp-short">Short Description</Label><Input id="sp-short" required minLength={10} value={prodForm.shortDescription} onChange={(e) => setProdForm({ ...prodForm, shortDescription: e.target.value })} /></div>
              <div className="sm:col-span-2"><Label htmlFor="sp-desc">Detailed Description</Label><Textarea id="sp-desc" required minLength={20} value={prodForm.description} onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })} /></div>
              <div className="sm:col-span-2"><Button type="submit" size="lg">Publish / Submit for Approval</Button></div>
            </form>
          </Card>
        )}

        {tab === 'orders' && (
          <div className="table-wrapper bg-white dark:bg-slate-900" role="region" aria-label="Seller sub-orders" tabIndex={0}>
            <table className="data-table">
              <thead>
                <tr><th>Sub-Order</th><th>Customer</th><th>Subtotal</th><th>Net Earnings</th><th>Status</th><th>Update</th></tr>
              </thead>
              <tbody>
                {(ordersRes?.data || []).map((o) => (
                  <tr key={o._id}>
                    <td className="font-mono text-xs font-semibold">{o.subOrderNumber}<div className="text-slate-400 font-sans font-normal">{formatDate(o.createdAt)}</div></td>
                    <td>{o.userId?.name || 'Customer'}</td>
                    <td>{formatINR(o.subtotal)}</td>
                    <td className="font-semibold text-emerald-600">{formatINR(o.sellerNetAmount)}</td>
                    <td><Badge className={statusColor(o.status)}>{humanize(o.status)}</Badge></td>
                    <td>
                      <select
                        value={o.status}
                        onChange={async (e) => {
                          try {
                            await apiFetch(`/sellers/orders/${o._id}/status`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: e.target.value }),
                            });
                            void queryClient.invalidateQueries({ queryKey: ['seller-orders'] });
                            toast.success('Order status updated');
                          } catch (err) {
                            toast.error(err instanceof Error ? err.message : 'Invalid transition');
                          }
                        }}
                        className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs"
                      >
                        {['confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'].map((s) => (
                          <option key={s} value={s}>{humanize(s)}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'earnings' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Card className="p-5"><p className="text-xs text-slate-500">Gross Sales</p><p className="text-2xl font-bold">{formatINR(earningsRes?.data?.totals.gross || 0)}</p></Card>
              <Card className="p-5"><p className="text-xs text-slate-500">Platform Commission</p><p className="text-2xl font-bold text-amber-600">{formatINR(earningsRes?.data?.totals.commission || 0)}</p></Card>
              <Card className="p-5"><p className="text-xs text-slate-500">Net Ledger Balance</p><p className="text-2xl font-bold text-emerald-600">{formatINR(earningsRes?.data?.totals.net || 0)}</p></Card>
            </div>
            <div className="table-wrapper bg-white dark:bg-slate-900" role="region" aria-label="Seller ledger" tabIndex={0}>
              <table className="data-table">
                <thead><tr><th>Date</th><th>Description</th><th>Gross</th><th>Fee</th><th>Net</th><th>Status</th></tr></thead>
                <tbody>
                  {(earningsRes?.data?.entries || []).map((e) => (
                    <tr key={e._id}>
                      <td className="text-xs">{formatDate(e.createdAt)}</td>
                      <td>{e.description}</td>
                      <td>{formatINR(e.grossAmount)}</td>
                      <td>{formatINR(e.commissionAmount)}</td>
                      <td className="font-semibold">{formatINR(e.netAmount)}</td>
                      <td><Badge className={statusColor(e.status)}>{humanize(e.status)}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-500">Note: Payout settlement tracking is recorded in this ledger. Automated bank payouts require Razorpay Route / Payouts integration credentials.</p>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
