'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { apiFetch } from '@/lib/api';
import { Button, Card, Input, Label } from '@/components/ui/primitives';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiFetch<{ devToken?: string } | null>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setSent(true);
      if (res.data?.devToken) setDevToken(res.data.devToken);
      toast.success('Password reset instructions sent if account exists.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4">
      <Card className="w-full max-w-md p-8 space-y-5">
        <div className="text-center">
          <h1 className="text-xl font-bold">Reset your password</h1>
          <p className="text-sm text-slate-500 mt-1">We&apos;ll send a secure reset link to your email.</p>
        </div>
        {sent ? (
          <div className="space-y-4 text-sm text-center">
            <p className="text-emerald-700 dark:text-emerald-400 font-medium">
              Check your inbox for a password reset link (valid for 30 minutes).
            </p>
            {devToken && (
              <Link href={`/reset-password?token=${devToken}`} className="block rounded-lg bg-amber-50 p-3 text-xs text-amber-800 hover:underline">
                Dev preview: Click here to open reset page
              </Link>
            )}
            <Link href="/login"><Button variant="outline" className="w-full">Back to Sign in</Button></Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="fp-email">Account email</Label>
              <Input id="fp-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading ? 'Sending...' : 'Send Reset Link'}
            </Button>
            <p className="text-center text-xs"><Link href="/login" className="text-indigo-700 hover:underline">Back to Sign in</Link></p>
          </form>
        )}
      </Card>
    </div>
  );
}
