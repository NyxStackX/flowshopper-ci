// The cart of the villager who is shopping. Only the villager's own actions change it.
// Signed out, the cart is kept as a guest cart, and joins the villager's cart at sign-in.
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { load, save } from './storage.js';
import { useVillager } from './villager.jsx';

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { villagerId } = useVillager();
  const key = `fs.cart.${villagerId || 'guest'}`;
  const [lines, setLines] = useState(() => load(key, []));
  const previous = useRef(villagerId);

  useEffect(() => {
    let next = load(key, []);
    if (!previous.current && villagerId) {
      // Signing in: what was put in the cart before joins the villager's cart.
      for (const line of load('fs.cart.guest', [])) {
        const existing = next.find((item) => item.product.id === line.product.id);
        next = existing
          ? next.map((item) => (item === existing ? { ...item, quantity: item.quantity + line.quantity } : item))
          : [...next, line];
      }
      save('fs.cart.guest', []);
    }
    previous.current = villagerId;
    setLines(next);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { save(key, lines); }, [key, lines]);

  const value = useMemo(() => {
    const count = lines.reduce((sum, line) => sum + line.quantity, 0);
    const total = lines.reduce((sum, line) => sum + line.quantity * line.product.price_bells, 0);
    return {
      lines,
      count,
      total,
      add(product, quantity = 1) {
        setLines((current) => {
          const existing = current.find((line) => line.product.id === product.id);
          if (existing) {
            return current.map((line) => (line.product.id === product.id
              ? { ...line, quantity: line.quantity + quantity } : line));
          }
          return [...current, { product, quantity }];
        });
      },
      addMany(products) {
        products.forEach((product) => value.add(product));
      },
      setQuantity(productId, quantity) {
        setLines((current) => (quantity <= 0
          ? current.filter((line) => line.product.id !== productId)
          : current.map((line) => (line.product.id === productId ? { ...line, quantity } : line))));
      },
      remove(productId) {
        setLines((current) => current.filter((line) => line.product.id !== productId));
      },
      clear() { setLines([]); },
    };
  }, [lines]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart must be used inside CartProvider');
  return value;
}
