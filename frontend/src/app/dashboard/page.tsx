'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Heart,
  KeyRound,
  LayoutDashboard,
  MapPin,
  Package,
  Shield,
  Trash2,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { formatDate, formatINR, humanize, statusColor } from '@/lib/utils';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { Badge, Button, Card, Input, Label } from '@/components/ui/primitives';

export default function CustomerDashboardPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [tab, setTab] = useState<'overview' | 'addresses' | 'notifications' | 'security'>('overview');
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [profileForm, setProfileForm] = useState({ name: user?.name || '', phone: user?.phone || '' });

  const { data: ordersRes } = useQuery({
    queryKey: ['my-orders'],
    queryFn: () => apiFetch<Array<{ _id: string; orderNumber: string; orderStatus: string; paymentStatus: string; pricing: { totalAmount: number }; createdAt: string }>>('/orders'),
    enabled: Boolean(user),
  });

  const { data: addressesRes } = useQuery({
    queryKey: ['addresses'],
    queryFn: () => apiFetch<Array<{ _id: string; fullName: string; addressLine1: string; city: string; state: string; pinCode: string; phone: string; isDefault: boolean }>>('/addresses'),
    enabled: Boolean(user),
  });

  const { data: notifRes } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiFetch<{ items: Array<{ _id: string; title: string; message: string; isRead: boolean; createdAt: string }>; unreadCount: number }>('/notifications'),
    enabled: Boolean(user),
  });

  const { data: sessionsRes } = useQuery({
    queryKey: ['sessions'],
    queryFn: () => apiFetch<Array<{ _id: string; userAgent?: string; ipAddress?: string; lastUsedAt: string; isCurrent: boolean }>>('/auth/sessions'),
    enabled: Boolean(user) && tab === 'security',
  });

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <Card className="p-8 text-center space-y-4">
          <h1 className="text-xl font-bold">Sign in to access your account</h1>
          <Link href="/login?next=/dashboard"><Button>Sign in</Button></Link>
        </Card>
      </div>
    );
  }

  const orders = ordersRes?.data || [];
  const addresses = addressesRes?.data || [];
  const notifications = notifRes?.data?.items || [];

  return (
    <DashboardShell
      title="My Account"
      badge="Customer"
      navItems={[
        { label: 'Overview', href: '/dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
        { label: 'My Orders', href: '/dashboard/orders', icon: <Package className="h-4 w-4" /> },
        { label: 'Wishlist', href: '/wishlist', icon: <Heart className="h-4 w-4" /> },
      ]}
    >
      <div className="space-y-6">
        {/* Sub-tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          {([
            ['overview', 'Overview', User],
            ['addresses', 'Saved Addresses', MapPin],
            ['notifications', `Notifications (${notifRes?.data?.unreadCount || 0})`, Bell],
            ['security', 'Security & Sessions', Shield],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium cursor-pointer ${tab === key ? 'bg-indigo-700 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'}`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>

        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Card className="p-5">
                <p className="text-xs text-slate-500">Total Orders</p>
                <p className="text-2xl font-bold mt-1">{orders.length}</p>
              </Card>
              <Card className="p-5">
                <p className="text-xs text-slate-500">Saved Addresses</p>
                <p className="text-2xl font-bold mt-1">{addresses.length}</p>
              </Card>
              <Card className="p-5">
                <p className="text-xs text-slate-500">Email Verification</p>
                <p className={`text-sm font-semibold mt-2 ${user.isEmailVerified ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {user.isEmailVerified ? 'Verified Account' : 'Pending Verification'}
                </p>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="p-6 space-y-4">
                <h2 className="font-bold">Profile Details</h2>
                <form
                  className="space-y-3"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await apiFetch('/users/profile', { method: 'PATCH', body: JSON.stringify(profileForm) });
                      toast.success('Profile updated');
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : 'Update failed');
                    }
                  }}
                >
                  <div>
                    <Label htmlFor="p-name">Full Name</Label>
                    <Input id="p-name" value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} />
                  </div>
                  <div>
                    <Label htmlFor="p-phone">Phone</Label>
                    <Input id="p-phone" value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} />
                  </div>
                  <Button type="submit" size="sm">Save Profile</Button>
                </form>
              </Card>

              <Card className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold">Recent Orders</h2>
                  <Link href="/dashboard/orders" className="text-xs font-semibold text-indigo-700 hover:underline">View all</Link>
                </div>
                {orders.length === 0 ? (
                  <p className="text-sm text-slate-500">No orders placed yet.</p>
                ) : (
                  <div className="space-y-3">
                    {orders.slice(0, 4).map((o) => (
                      <Link key={o._id} href={`/dashboard/orders/${o._id}`} className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <div>
                          <p className="text-sm font-semibold">{o.orderNumber}</p>
                          <p className="text-xs text-slate-500">{formatDate(o.createdAt)}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold">{formatINR(o.pricing.totalAmount)}</p>
                          <Badge className={statusColor(o.orderStatus)}>{humanize(o.orderStatus)}</Badge>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>
        )}

        {tab === 'addresses' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {addresses.map((a) => (
              <Card key={a._id} className="p-5 flex justify-between items-start gap-3">
                <div className="text-sm space-y-0.5">
                  <p className="font-semibold flex items-center gap-2">
                    {a.fullName} {a.isDefault && <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200">Default</Badge>}
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">{a.addressLine1}</p>
                  <p className="text-slate-600 dark:text-slate-300">{a.city}, {a.state} - {a.pinCode}</p>
                  <p className="text-xs text-slate-500">Phone: {a.phone}</p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await apiFetch(`/addresses/${a._id}`, { method: 'DELETE' });
                    void queryClient.invalidateQueries({ queryKey: ['addresses'] });
                    toast.success('Address deleted');
                  }}
                >
                  <Trash2 className="h-4 w-4 text-rose-500" />
                </Button>
              </Card>
            ))}
          </div>
        )}

        {tab === 'notifications' && (
          <Card className="p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="font-bold">Notifications</h2>
              <Button size="sm" variant="outline" onClick={async () => { await apiFetch('/notifications/read-all', { method: 'PATCH' }); void queryClient.invalidateQueries({ queryKey: ['notifications'] }); }}>
                Mark all read
              </Button>
            </div>
            {notifications.length === 0 ? (
              <p className="text-sm text-slate-500">You&apos;re all caught up!</p>
            ) : (
              <div className="space-y-2">
                {notifications.map((n) => (
                  <div key={n._id} className={`rounded-xl border p-4 ${n.isRead ? 'border-slate-200 dark:border-slate-800' : 'border-indigo-200 bg-indigo-50/40 dark:bg-indigo-950/20'}`}>
                    <p className="text-sm font-semibold">{n.title}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{n.message}</p>
                    <p className="text-[11px] text-slate-400 mt-1">{formatDate(n.createdAt)}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {tab === 'security' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-6 space-y-4">
              <h2 className="font-bold flex items-center gap-2"><KeyRound className="h-4 w-4 text-indigo-700" /> Change Password</h2>
              <form
                className="space-y-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiFetch('/auth/change-password', { method: 'POST', body: JSON.stringify(pwForm) });
                    setPwForm({ currentPassword: '', newPassword: '' });
                    toast.success('Password changed. Other devices signed out.');
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : 'Failed');
                  }
                }}
              >
                <div>
                  <Label htmlFor="cur-pw">Current Password</Label>
                  <Input id="cur-pw" type="password" required value={pwForm.currentPassword} onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="new-pw">New Password</Label>
                  <Input id="new-pw" type="password" required value={pwForm.newPassword} onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} />
                </div>
                <Button type="submit" size="sm">Update Password</Button>
              </form>
            </Card>

            <Card className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-bold">Active Sessions</h2>
                <Button size="sm" variant="danger" onClick={() => void logout(true)}>Logout All Devices</Button>
              </div>
              <div className="space-y-2">
                {(sessionsRes?.data || []).map((s) => (
                  <div key={s._id} className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs">
                    <div className="min-w-0 pr-2">
                      <p className="font-medium truncate">{s.userAgent || 'Browser Session'} {s.isCurrent && <Badge className="ml-1 bg-emerald-50 text-emerald-700 border-emerald-200">Current</Badge>}</p>
                      <p className="text-slate-400">IP: {s.ipAddress || 'unknown'} · Active {formatDate(s.lastUsedAt)}</p>
                    </div>
                    {!s.isCurrent && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await apiFetch(`/auth/sessions/${s._id}`, { method: 'DELETE' });
                          void queryClient.invalidateQueries({ queryKey: ['sessions'] });
                        }}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
