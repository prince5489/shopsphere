'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, Store, TrendingUp, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { SellerDTO, UserDTO } from '@/lib/types';
import { Button, Card, Input, Label, Textarea } from '@/components/ui/primitives';

export default function BecomeSellerPage() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    storeName: '',
    description: '',
    businessEmail: '',
    businessPhone: '',
    gstNumber: '',
    line1: '',
    city: '',
    state: '',
    pinCode: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: UserDTO; seller: SellerDTO; csrfToken: string }>('/auth/seller/register', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          phone: form.phone,
          password: form.password,
          storeName: form.storeName,
          description: form.description,
          businessEmail: form.businessEmail || form.email,
          businessPhone: form.businessPhone || form.phone,
          gstNumber: form.gstNumber || undefined,
          businessAddress: {
            line1: form.line1,
            city: form.city,
            state: form.state,
            pinCode: form.pinCode,
            country: 'India',
          },
        }),
      });
      setSession(res.data.user, res.data.seller, res.data.csrfToken);
      toast.success('Seller application submitted! Pending admin review.');
      router.push('/seller');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10 pb-20">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-5 space-y-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 px-3 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            <Store className="h-3.5 w-3.5" /> Seller Onboarding
          </span>
          <h1 className="text-3xl font-bold tracking-tight">Grow Your Brand on ShopSphere</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Reach thousands of shoppers across India with dedicated inventory tools, sub-order management, transparent commission ledgers, and real-time analytics.
          </p>
          <div className="space-y-3 pt-2 text-sm">
            <div className="flex items-center gap-3"><CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" /> Fast onboarding & admin verification</div>
            <div className="flex items-center gap-3"><TrendingUp className="h-5 w-5 text-indigo-600 shrink-0" /> Daily, weekly & monthly sales dashboards</div>
            <div className="flex items-center gap-3"><ShieldCheck className="h-5 w-5 text-indigo-600 shrink-0" /> Isolated store data & transparent 10% default fee</div>
          </div>
          <p className="text-xs text-slate-500">
            Already a seller? <Link href="/seller/login" className="text-indigo-700 font-semibold hover:underline">Sign in to Seller Portal</Link>
          </p>
        </div>

        <Card className="lg:col-span-7 p-6 sm:p-8">
          <h2 className="text-lg font-bold mb-5">Store & Business Application</h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="s-name">Your Full Name</Label>
              <Input id="s-name" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="s-phone">Mobile Number (10-digit)</Label>
              <Input id="s-phone" type="tel" autoComplete="tel" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="s-email">Login Email</Label>
              <Input id="s-email" type="email" autoComplete="username" spellCheck={false} required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="s-pw">Password</Label>
              <Input id="s-pw" type="password" autoComplete="new-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="8+ chars, A-Z, a-z, 0-9" />
            </div>
            <div className="sm:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Label htmlFor="s-store">Store Name</Label>
              <Input id="s-store" required value={form.storeName} onChange={(e) => setForm({ ...form, storeName: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="s-desc">Store Description</Label>
              <Textarea id="s-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Tell customers about your catalog and warranty..." />
            </div>
            <div>
              <Label htmlFor="s-gst">GST Number (Optional)</Label>
              <Input id="s-gst" value={form.gstNumber} onChange={(e) => setForm({ ...form, gstNumber: e.target.value.toUpperCase() })} placeholder="22AAAAA0000A1Z5" />
            </div>
            <div>
              <Label htmlFor="s-pin">Business PIN Code</Label>
              <Input id="s-pin" inputMode="numeric" required value={form.pinCode} onChange={(e) => setForm({ ...form, pinCode: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="s-line1">Business Address</Label>
              <Input id="s-line1" required value={form.line1} onChange={(e) => setForm({ ...form, line1: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="s-city">City</Label>
              <Input id="s-city" required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="s-state">State</Label>
              <Input id="s-state" required value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
            </div>
            <div className="sm:col-span-2 pt-2">
              <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                {submitting ? 'Submitting Application...' : 'Submit Seller Application'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
