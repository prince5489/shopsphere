'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Eye, EyeOff, ShoppingBag, Sparkles, UserPlus, LogIn } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { SellerDTO, UserDTO } from '@/lib/types';
import { Button, Card, Input, Label } from '@/components/ui/primitives';

const IS_DEV = process.env.NODE_ENV !== 'production';

const DEMO_ACCOUNTS = {
  customer: {
    label: 'Demo Customer',
    email: 'customer@shopsphere.local',
    password: 'ShopSphere@2026',
  },
  seller: {
    label: 'Demo Seller',
    email: 'seller@shopsphere.local',
    password: 'ShopSphere@2026',
  },
  admin: {
    label: 'Demo Admin',
    email: 'admin@shopsphere.local',
    password: 'ChangeMe@Admin2026!',
  },
} as const;

export function LoginView({
  portal,
  title,
  subtitle,
  redirectTo,
  showRegisterLink = true,
  defaultMode = 'signin',
}: {
  portal: 'customer' | 'seller' | 'admin';
  title: string;
  subtitle: string;
  redirectTo: string;
  showRegisterLink?: boolean;
  defaultMode?: 'signin' | 'signup';
}) {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const canSignup = showRegisterLink && portal === 'customer';

  const [mode, setMode] = useState<'signin' | 'signup'>(canSignup ? defaultMode : 'signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pwChecks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
  };

  const formatApiError = (err: unknown): string => {
    if (err instanceof ApiError && err.errors?.length) {
      return err.errors.map((e) => e.message).join(' · ');
    }
    return err instanceof Error ? err.message : 'Authentication failed';
  };

  const handleSignIn = async (e: React.FormEvent, overrideEmail?: string, overridePassword?: string) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ user: UserDTO; seller: SellerDTO | null; csrfToken: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: overrideEmail ?? email,
          password: overridePassword ?? password,
          rememberMe,
          portal,
        }),
      });
      setSession(res.data.user, res.data.seller, res.data.csrfToken);
      toast.success(`Welcome back, ${res.data.user.name.split(' ')[0]}!`);
      if (res.data.user.role === 'admin' && portal === 'admin') router.push('/admin');
      else if (res.data.user.role === 'seller' && portal === 'seller') router.push('/seller');
      else router.push(redirectTo);
    } catch (err) {
      const msg = formatApiError(err);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const payload: Record<string, string> = { name, email, password };
      if (phone.trim()) payload.phone = phone.trim();
      const res = await apiFetch<{ user: UserDTO; csrfToken: string; devOtp?: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSession(res.data.user, null, res.data.csrfToken);
      toast.success(`Welcome to ShopSphere, ${res.data.user.name.split(' ')[0]}! You're now signed in.`);
      if (res.data.devOtp) {
        router.push(`/verify-email?email=${encodeURIComponent(email)}&devOtp=${res.data.devOtp}`);
      } else {
        router.push(redirectTo);
      }
    } catch (err) {
      const msg = formatApiError(err);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const demo = DEMO_ACCOUNTS[portal];

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 py-12">
      <Link href="/" className="mb-7 flex items-center gap-2 font-bold text-2xl tracking-tight">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-700 text-white">
          <ShoppingBag className="h-5 w-5" />
        </span>
        <span>Shop<span className="text-indigo-700 dark:text-indigo-400">Sphere</span></span>
      </Link>

      <Card className="w-full max-w-md p-7 sm:p-8 space-y-5">
        {canSignup && (
          <div role="tablist" aria-label="Authentication mode" className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => { setMode('signin'); setErrorMsg(null); }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition-all cursor-pointer ${
                mode === 'signin'
                  ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LogIn className="h-4 w-4" /> Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => { setMode('signup'); setErrorMsg(null); }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition-all cursor-pointer ${
                mode === 'signup'
                  ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <UserPlus className="h-4 w-4" /> New user
            </button>
          </div>
        )}

        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight">
            {mode === 'signup' ? 'Create your free account' : title}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {mode === 'signup'
              ? 'Sign up in seconds — you will be logged in immediately.'
              : subtitle}
          </p>
        </div>

        {errorMsg && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {mode === 'signin' ? (
          <form onSubmit={handleSignIn} className="space-y-4">
            <div>
              <Label htmlFor="login-email">Email address</Label>
              <Input
                id="login-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <Label htmlFor="login-password" className="mb-0">Password</Label>
                <Link href="/forgot-password" className="text-xs font-medium text-indigo-700 dark:text-indigo-400 hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Input
                  id="login-password"
                  name="password"
                  type={showPw ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 accent-indigo-700 rounded"
              />
              Keep me signed in for 30 days
            </label>

            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign in'}
            </Button>

            {canSignup && (
              <p className="text-center text-sm text-slate-500 pt-1">
                First time here?{' '}
                <button
                  type="button"
                  onClick={() => { setMode('signup'); setErrorMsg(null); }}
                  className="font-semibold text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Create an account
                </button>
              </p>
            )}
          </form>
        ) : (
          <form onSubmit={handleSignUp} className="space-y-4">
            <div>
              <Label htmlFor="signup-name">Full name</Label>
              <Input
                id="signup-name"
                name="full-name"
                autoComplete="name"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
              />
            </div>

            <div>
              <Label htmlFor="signup-email">Email address</Label>
              <Input
                id="signup-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>

            <div>
              <Label htmlFor="signup-phone">Mobile number <span className="text-slate-400 font-normal">(optional)</span></Label>
              <Input
                id="signup-phone"
                name="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit Indian mobile"
              />
            </div>

            <div>
              <Label htmlFor="signup-password">Create password</Label>
              <div className="relative">
                <Input
                  id="signup-password"
                  name="new-password"
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                {[
                  [pwChecks.length, '8+ characters'],
                  [pwChecks.upper, '1 uppercase (A-Z)'],
                  [pwChecks.lower, '1 lowercase (a-z)'],
                  [pwChecks.number, '1 number (0-9)'],
                ].map(([ok, text]) => (
                  <span key={String(text)} className={`flex items-center gap-1 ${ok ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-400'}`}>
                    <Check className={`h-3 w-3 ${ok ? 'opacity-100' : 'opacity-30'}`} />
                    {text}
                  </span>
                ))}
              </div>
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading ? 'Creating your account...' : 'Create account & sign in'}
            </Button>
          </form>
        )}

        {/* Dev-only quick demo login helper (strictly disabled in production builds) */}
        {IS_DEV && mode === 'signin' && (
          <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-indigo-800 dark:text-indigo-300 flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5" /> Quick Demo Access (Dev Only)
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              {demo.email} / <code className="font-mono">{demo.password}</code>
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full bg-white dark:bg-slate-900 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/60"
              disabled={loading}
              onClick={(e) => {
                setEmail(demo.email);
                setPassword(demo.password);
                void handleSignIn(e, demo.email, demo.password);
              }}
            >
              One-click sign in as {demo.label}
            </Button>
          </div>
        )}

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-center gap-4 text-xs text-slate-500">
          <Link href="/login" className={portal === 'customer' ? 'font-semibold text-indigo-700 dark:text-indigo-400' : 'hover:text-indigo-700'}>Customer</Link>
          <Link href="/seller/login" className={portal === 'seller' ? 'font-semibold text-indigo-700 dark:text-indigo-400' : 'hover:text-indigo-700'}>Seller Portal</Link>
          <Link href="/admin/login" className={portal === 'admin' ? 'font-semibold text-indigo-700 dark:text-indigo-400' : 'hover:text-indigo-700'}>Admin Console</Link>
        </div>
      </Card>
    </div>
  );
}
