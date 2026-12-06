// Renders a component inside the store's providers and a router, as in the real app.
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { VillagerProvider } from '../../../client/src/state/villager.jsx';
import { CartProvider } from '../../../client/src/state/cart.jsx';

// Signed in as V-0003 by default; session: null renders the store signed out.
export function renderInStore(ui, { route = '/', path, session = { villagerId: 'V-0003' } } = {}) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <VillagerProvider initialSession={session || { villagerId: null, role: null }}>
        <CartProvider>
          {path ? <Routes><Route path={path} element={ui} /><Route path="*" element={<p>Other page</p>} /></Routes> : ui}
        </CartProvider>
      </VillagerProvider>
    </MemoryRouter>,
  );
}

// fetch replacement: answers by URL prefix.
export function fakeFetch(routes) {
  return async (url) => {
    const match = Object.keys(routes).find((prefix) => String(url).startsWith(prefix));
    if (!match) return { ok: false, status: 404, json: async () => ({ error: { message: 'not found' } }) };
    const body = typeof routes[match] === 'function' ? routes[match](url) : routes[match];
    return { ok: true, status: 200, json: async () => body };
  };
}
