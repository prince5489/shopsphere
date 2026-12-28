import Link from 'next/link';
import { AlertCircle } from 'lucide-react';
import { Button, Card } from '@/components/ui/primitives';

export default function CheckoutFailedPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <Card className="p-8 text-center space-y-4">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-600">
          <AlertCircle className="h-9 w-9" />
        </div>
        <h1 className="text-2xl font-bold">Payment Could Not Be Verified</h1>
        <p className="text-sm text-slate-500">
          No money was marked as captured by our server. You can retry checkout or contact support if your bank shows a debit.
        </p>
        <div className="pt-4 flex justify-center gap-3">
          <Link href="/checkout"><Button>Retry Checkout</Button></Link>
          <Link href="/dashboard/orders"><Button variant="outline">View Orders</Button></Link>
        </div>
      </Card>
    </div>
  );
}
