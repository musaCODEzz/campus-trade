import { createContext, useContext } from 'react';

export const CartContext = createContext({
  items: [],
  count: 0,
  total: '0.00',
  loading: false,
  drawerOpen: false,
  openDrawer: () => {},
  closeDrawer: () => {},
  refreshCart: async () => {},
  addToCart: async () => ({ ok: false }),
  removeFromCart: async () => {},
  clearCart: async () => {},
  isInCart: () => false,
});

export function useCart() {
  return useContext(CartContext);
}
