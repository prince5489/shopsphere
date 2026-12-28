'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, FileDown, Package } from 'lucide-react';
import { API_URL } from '@/lib/api';
import { Button, Card } from '@/components/ui/primitives';

function SuccessContent() {
  const params = useSearchParams();
  const orderId = params.get('orderId');
  const orderNumber = params.get('orderNumber');

  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <Card className="p-8 text-center space-y-4">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600">
          <CheckCircle2 className="h-9 w-9" />
        </div>
        <h1 className="text-2xl font-bold">Order Confirmed!</h1>
        <p className="text-sm text-slate-500">
          Thank you for shopping with ShopSphere. Your order{' '}
          <strong className="text-slate-900 dark:text-white">{orderNumber || ''}</strong> has been received and sent to our partner sellers.
        </p>
        <div className="pt-4 flex flex-wrap justify-center gap-3">
          {orderId && (
            <a href={`${API_URL}/orders/${orderId}/invoice`} target="_blank" rel="noreferrer">
              <Button variant="outline"><FileDown className="h-4 w-4" /> Download Invoice</Button>
            </a>
          )}
          <Link href="/dashboard/orders">
            <Button><Package className="h-4 w-4" /> Track Order</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  return <Suspense fallback={null}><SuccessContent /></Suspense>;
}
