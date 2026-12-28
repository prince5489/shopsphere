'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { apiFetch } from '@/lib/api';

export interface GuestCartItem {
  productId: string;
  variantId?: string | null;
  quantity: number;
  name: string;
  slug: string;
  brandName: string;
  imageUrl: string;
  unitPrice: number;
  originalPrice: number;
  stock: number;
  selectedAttributes?: Record<string, string>;
}

export interface ServerCartItemRef {
  itemId: string;
  productId: string;
  quantity: number;
}

interface CartState {
  guestItems: GuestCartItem[];
  serverItems: ServerCartItemRef[];
  serverCount: number;
  wishlistCount: number;
  addGuestItem: (item: GuestCartItem) => void;
  updateGuestQty: (productId: string, quantity: number) => void;
  removeGuestItem: (productId: string) => void;
  clearGuestCart: () => void;
  setServerCount: (count: number) => void;
  setServerItems: (items: ServerCartItemRef[]) => void;
  syncFromServerCart: (cart: { itemCount: number; items?: Array<{ _id: string; quantity: number; productId: { _id: string } | string }> }) => void;
  setWishlistCount: (count: number) => void;
  mergeGuestCartToServer: () => Promise<void>;
  refreshCounts: () => Promise<void>;
}

function mapServerItems(
  items?: Array<{ _id: string; quantity: number; productId: { _id: string } | string }>
): ServerCartItemRef[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((i) => i && i._id && i.productId)
    .map((i) => ({
      itemId: i._id,
      productId: typeof i.productId === 'string' ? i.productId : i.productId._id,
      quantity: i.quantity,
    }));
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      guestItems: [],
      serverItems: [],
      serverCount: 0,
      wishlistCount: 0,

      addGuestItem: (item) =>
        set((state) => {
          const existing = state.guestItems.find(
            (i) => i.productId === item.productId && (i.variantId || null) === (item.variantId || null)
          );
          if (existing) {
            return {
              guestItems: state.guestItems.map((i) =>
                i.productId === item.productId && (i.variantId || null) === (item.variantId || null)
                  ? { ...i, quantity: Math.min(i.stock || 20, 20, i.quantity + item.quantity) }
                  : i
              ),
            };
          }
          return { guestItems: [...state.guestItems, item] };
        }),

      updateGuestQty: (productId, quantity) =>
        set((state) => ({
          guestItems: state.guestItems.map((i) =>
            i.productId === productId ? { ...i, quantity: Math.max(1, Math.min(i.stock || 20, quantity)) } : i
          ),
        })),

      removeGuestItem: (productId) =>
        set((state) => ({
          guestItems: state.guestItems.filter((i) => i.productId !== productId),
        })),

      clearGuestCart: () => set({ guestItems: [] }),
      setServerCount: (serverCount) => set({ serverCount }),
      setServerItems: (serverItems) => set({ serverItems }),
      syncFromServerCart: (cart) =>
        set({
          serverCount: cart.itemCount,
          serverItems: mapServerItems(cart.items),
        }),
      setWishlistCount: (wishlistCount) => set({ wishlistCount }),

      mergeGuestCartToServer: async () => {
        const items = get().guestItems;
        if (items.length === 0) {
          await get().refreshCounts();
          return;
        }
        try {
          const res = await apiFetch<{
            itemCount: number;
            items: Array<{ _id: string; quantity: number; productId: { _id: string } | string }>;
          }>('/cart/merge', {
            method: 'POST',
            body: JSON.stringify({
              items: items.map((i) => ({
                productId: i.productId,
                variantId: i.variantId || null,
                quantity: i.quantity,
                selectedAttributes: i.selectedAttributes,
              })),
            }),
          });
          set({
            guestItems: [],
            serverCount: res.data.itemCount,
            serverItems: mapServerItems(res.data.items),
          });
          await get().refreshCounts();
        } catch {
          // keep guest items if merge failed
        }
      },

      refreshCounts: async () => {
        try {
          const [cartRes, wishRes] = await Promise.all([
            apiFetch<{
              itemCount: number;
              items: Array<{ _id: string; quantity: number; productId: { _id: string } | string }>;
            }>('/cart'),
            apiFetch<{ count: number }>('/wishlist'),
          ]);
          set({
            serverCount: cartRes.data.itemCount,
            serverItems: mapServerItems(cartRes.data.items),
            wishlistCount: wishRes.data.count,
          });
        } catch {
          // ignore if unauthenticated
        }
      },
    }),
    {
      name: 'shopsphere-guest-cart',
      partialize: (state) => ({ guestItems: state.guestItems }),
    }
  )
);
