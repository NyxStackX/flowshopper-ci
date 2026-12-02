// The cart of the villager who is shopping. Only the villager's own actions change it.
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { load, save } from './storage.js';
import { useVillager } from './villager.jsx';

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { villagerId } = useVillager();
  const [lines, setLines] = useState(() => load(`fs.cart.${villagerId}`, []));

  useEffect(() => { setLines(load(`fs.cart.${villagerId}`, [])); }, [villagerId]);
  useEffect(() => { save(`fs.cart.${villagerId}`, lines); }, [villagerId, lines]);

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
