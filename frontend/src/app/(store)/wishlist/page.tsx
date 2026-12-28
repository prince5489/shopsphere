'use client';

import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart, ShoppingCart, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch } from '@/lib/api';
import { ProductDTO } from '@/lib/types';
import { useAuthStore } from '@/stores/auth-store';
import { useCartStore } from '@/stores/cart-store';
import { formatINR } from '@/lib/utils';
import { Button, Card, EmptyState, Skeleton } from '@/components/ui/primitives';

export default function WishlistPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const setServerCount = useCartStore((s) => s.setServerCount);
  const setWishlistCount = useCartStore((s) => s.setWishlistCount);

  const { data, isLoading } = useQuery({
    queryKey: ['wishlist'],
    queryFn: () => apiFetch<{ items: Array<{ productId: ProductDTO; priceWhenAdded: number }>; count: number }>('/wishlist'),
    enabled: Boolean(user),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          icon={<Heart className="h-7 w-7" />}
          title="Sign in to view your wishlist"
          description="Keep track of favorite products and get notified on price drops."
          action={<Link href="/login?next=/wishlist"><Button>Sign in</Button></Link>}
        />
      </div>
    );
  }

  const items = data?.data?.items || [];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-20">
      <h1 className="text-2xl font-bold tracking-tight mb-6">My Wishlist ({items.length})</h1>
      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Heart className="h-7 w-7" />}
          title="No saved items yet"
          description="Tap the heart icon on any product to save it here."
          action={<Link href="/products"><Button>Explore Products</Button></Link>}
        />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
          {items.map(({ productId: p }) => (
            <Card key={p._id} className="overflow-hidden flex flex-col">
              <Link href={`/product/${p.slug}`} className="aspect-square overflow-hidden bg-slate-100">
                <img src={p.images?.[0]?.url || ''} alt={p.name} className="h-full w-full object-cover" />
              </Link>
              <div className="p-4 flex flex-col flex-1">
                <p className="text-[11px] font-semibold uppercase text-indigo-700">{p.brandName}</p>
                <Link href={`/product/${p.slug}`} className="text-sm font-semibold mt-1 line-clamp-2">{p.name}</Link>
                <p className="mt-2 font-bold">{formatINR(p.sellingPrice)}</p>
                <div className="mt-auto pt-3 flex gap-2">
                  <Button
                    size="sm"
                    className="flex-1"
                    disabled={p.stock <= 0}
                    onClick={async () => {
                      try {
                        const cart = await apiFetch<{ itemCount: number }>('/cart/items', {
                          method: 'POST',
                          body: JSON.stringify({ productId: p._id, quantity: 1 }),
                        });
                        setServerCount(cart.data.itemCount);
                        await apiFetch(`/wishlist/${p._id}`, { method: 'DELETE' });
                        setWishlistCount(Math.max(0, items.length - 1));
                        void queryClient.invalidateQueries({ queryKey: ['wishlist'] });
                        toast.success('Moved to cart');
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Failed');
                      }
                    }}
                  >
                    <ShoppingCart className="h-3.5 w-3.5" /> Move
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label="Remove from wishlist"
                    onClick={async () => {
                      await apiFetch(`/wishlist/${p._id}`, { method: 'DELETE' });
                      setWishlistCount(Math.max(0, items.length - 1));
                      void queryClient.invalidateQueries({ queryKey: ['wishlist'] });
                      toast.success('Removed');
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
