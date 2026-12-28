'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch } from '@/lib/api';
import { Button, Card, Input, Label } from '@/components/ui/primitives';

function VerifyContent() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState(params.get('email') || '');
  const [otp, setOtp] = useState(params.get('devOtp') || '');
  const [loading, setLoading] = useState(false);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiFetch('/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ email, otp }),
      });
      toast.success('Email verified successfully!');
      router.push('/');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4">
      <Card className="w-full max-w-md p-8 space-y-5">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700">
            <MailCheck className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold">Verify your email</h1>
          <p className="text-sm text-slate-500">Enter the 6-digit code sent to your inbox.</p>
          {params.get('devOtp') && (
            <p className="text-xs rounded-lg bg-amber-50 text-amber-800 p-2">
              Dev preview OTP: <strong>{params.get('devOtp')}</strong> (Configure SMTP for live emails)
            </p>
          )}
        </div>
        <form onSubmit={handleVerify} className="space-y-4">
          <div>
            <Label htmlFor="v-email">Email</Label>
            <Input id="v-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="v-otp">6-digit Verification Code</Label>
            <Input id="v-otp" inputMode="numeric" maxLength={6} required value={otp} onChange={(e) => setOtp(e.target.value)} className="text-center tracking-[0.5em] font-mono text-lg" />
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading ? 'Verifying...' : 'Verify Email'}
          </Button>
        </form>
        <div className="text-center">
          <Link href="/" className="text-xs text-slate-500 hover:text-indigo-700">Skip for now</Link>
        </div>
      </Card>
    </div>
  );
}

export default function VerifyEmailPage() {
  return <Suspense fallback={null}><VerifyContent /></Suspense>;
}
