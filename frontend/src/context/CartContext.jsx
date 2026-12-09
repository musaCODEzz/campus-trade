import { useState, useEffect, useCallback, useMemo } from 'react';
import { authService, cartService } from '../services/api';
import { CartContext } from './useCart';

export default function CartProvider({ user, children }) {
  const [cart, setCart] = useState({ items: [], count: 0, total: '0.00' });
  const [loading, setLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const userId = user?.id ?? null;

  useEffect(() => {
    let cancelled = false;

    if (!userId || !authService.isAuthenticated()) {
      Promise.resolve().then(() => {
        if (!cancelled) {
          setCart({ items: [], count: 0, total: '0.00' });
          setLoading(false);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    cartService
      .getCart()
      .then((data) => {
        if (!cancelled) {
          setCart({
            items: data.items || [],
            count: data.count || 0,
            total: data.total || '0.00',
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCart({ items: [], count: 0, total: '0.00' });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const refreshCart = useCallback(async () => {
    if (!authService.isAuthenticated()) {
      setCart({ items: [], count: 0, total: '0.00' });
      return;
    }
    setLoading(true);
    try {
      const data = await cartService.getCart();
      setCart({
        items: data.items || [],
        count: data.count || 0,
        total: data.total || '0.00',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  const addToCart = useCallback(async (productId) => {
    if (!authService.isAuthenticated()) {
      return { ok: false, requiresAuth: true };
    }
    try {
      const data = await cartService.addItem(productId);
      setCart({
        items: data.items || [],
        count: data.count || 0,
        total: data.total || '0.00',
      });
      return { ok: true, added: data.added };
    } catch (err) {
      return {
        ok: false,
        error: err.response?.data?.error || 'Could not add item to cart.',
      };
    }
  }, []);

  const removeFromCart = useCallback(async (productId) => {
    const data = await cartService.removeItem(productId);
    setCart({
      items: data.items || [],
      count: data.count || 0,
      total: data.total || '0.00',
    });
  }, []);

  const clearCart = useCallback(async () => {
    const data = await cartService.clearCart();
    setCart({
      items: data.items || [],
      count: data.count || 0,
      total: data.total || '0.00',
    });
  }, []);

  const productIds = useMemo(
    () => new Set(cart.items.map((entry) => entry.product.id)),
    [cart.items]
  );

  const isInCart = useCallback((productId) => productIds.has(productId), [productIds]);

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const value = useMemo(
    () => ({
      items: cart.items,
      count: cart.count,
      total: cart.total,
      loading,
      drawerOpen,
      openDrawer,
      closeDrawer,
      refreshCart,
      addToCart,
      removeFromCart,
      clearCart,
      isInCart,
    }),
    [
      cart.items,
      cart.count,
      cart.total,
      loading,
      drawerOpen,
      openDrawer,
      closeDrawer,
      refreshCart,
      addToCart,
      removeFromCart,
      clearCart,
      isInCart,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
