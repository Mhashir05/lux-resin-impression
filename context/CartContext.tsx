"use client";

import { createContext, ReactNode, useContext, useEffect, useRef, useState } from "react";

// What a cart item looks like
export type CartItem = {
  slug: string;
  name: string;
  price: string;
  image: string;
  quantity: number;
};

// What the cart gives us
type CartContextType = {
  items: CartItem[];
  addToCart: (item: Omit<CartItem, "quantity">) => void;
  removeFromCart: (slug: string) => void;
  clearCart: () => void;
  totalItems: number;
};

const CartContext = createContext<CartContextType | undefined>(undefined);

const CART_STORAGE_KEY = "lux-resin-cart";

// Only shape/type safety is checked here — price is never trusted from
// storage for the actual charge. The server re-prices every order from the
// database (see lib/order-creation.ts), so a stale `price` string surviving
// from before a price change is cosmetic display only, never what gets paid.
function isValidCartItem(value: unknown): value is CartItem {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.slug === "string" &&
    item.slug.length > 0 &&
    typeof item.name === "string" &&
    typeof item.price === "string" &&
    typeof item.image === "string" &&
    typeof item.quantity === "number" &&
    Number.isInteger(item.quantity) &&
    item.quantity >= 1
  );
}

function loadStoredCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidCartItem);
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  // Skips the save effect's first run, which fires on mount with the
  // pre-hydration (empty) `items` — without this it would overwrite
  // storage with [] right before the load effect below has a chance to
  // read it back.
  const skipNextSave = useRef(true);

  // Runs after mount only, so the server-rendered and first client render
  // both show an empty cart and hydration matches; the real cart appears
  // a tick later.
  useEffect(() => {
    const stored = loadStoredCart();
    if (stored.length > 0) {
      setItems(stored);
    }
  }, []);

  useEffect(() => {
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Storage unavailable (private mode, quota, etc.) — cart still works
      // for the current tab via React state, it just won't persist.
    }
  }, [items]);

  const addToCart = (item: Omit<CartItem, "quantity">) => {
    setItems((prev) => {
      // If already in cart, increase quantity
      const existing = prev.find((i) => i.slug === item.slug);
      if (existing) {
        return prev.map((i) =>
          i.slug === item.slug ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      // Otherwise add new with quantity 1
      return [...prev, { ...item, quantity: 1 }];
    });
  };

  const removeFromCart = (slug: string) => {
    setItems((prev) => prev.filter((i) => i.slug !== slug));
  };
  const clearCart = () => {
    setItems([]);
  };

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <CartContext.Provider value={{ items, addToCart, removeFromCart, clearCart, totalItems }}>
      {children}
    </CartContext.Provider>
  );
}

// Easy way for any page to use the cart
export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used inside CartProvider");
  }
  return context;
}
