// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import App from '../../../client/src/App.jsx';
import { fakeFetch, renderInStore } from './render.jsx';

const products = [
  { id: 'FS-0001', name: 'Coral Bay Gourmet Baguette 1 piece', brand: 'Coral Bay Gourmet', subcategory: 'Bakery',
    price_bells: 173, unit_price_bells: 173, unit_price_basis: 'per piece', in_stock: true },
  { id: 'FS-0100', name: 'Island Harvest Frozen peas 1 kg', brand: 'Island Harvest', subcategory: 'Frozen',
    price_bells: 300, unit_price_bells: 300, unit_price_basis: 'per kg', in_stock: true },
];

beforeEach(() => {
  window.localStorage.clear();
  vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch({
    '/api/products?subcategory=Frozen': { count: 1, items: [products[1]] },
    '/api/products?q=': (url) => ({ count: 1, items: products.filter((p) => p.name.toLowerCase().includes(new URL(url, 'http://x').searchParams.get('q'))) }),
    '/api/products': { count: 2, items: products },
    '/api/recommendations/': { available: false, items: [] },
  }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('App', () => {
  it('lists every product, then one aisle', async () => {
    renderInStore(<App />, { route: '/aisles' });
    await waitFor(() => expect(screen.getByText('2 produits')).toBeTruthy());
    fireEvent.click(screen.getByRole('link', { name: 'Surgelés' }));
    await waitFor(() => expect(screen.getByText('1 produit')).toBeTruthy());
    expect(screen.getByRole('heading', { level: 1, name: 'Surgelés' })).toBeTruthy();
  });

  it('searches from the header', async () => {
    renderInStore(<App />, { route: '/' });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Rechercher un produit' }), { target: { value: 'peas' } });
    fireEvent.submit(screen.getByRole('search'));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Résultats pour « peas »' })).toBeTruthy());
    expect(screen.getByText('1 produit')).toBeTruthy();
  });

  it('counts the items in the cart in the header', async () => {
    renderInStore(<App />, { route: '/aisles' });
    await waitFor(() => expect(screen.getByText('2 produits')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter Coral Bay Gourmet Baguette 1 piece au panier' }));
    expect(screen.getByRole('link', { name: /Panier 1 article/ })).toBeTruthy();
  });

  it('keeps the two consents separate and off by default', () => {
    renderInStore(<App />, { route: '/account' });
    const personal = screen.getByRole('switch', { name: /Suggestions personnelles/ });
    const analytics = screen.getByRole('switch', { name: /Aider à améliorer la boutique/ });
    expect(personal.checked).toBe(false);
    expect(analytics.checked).toBe(false);
    fireEvent.click(personal);
    expect(personal.checked).toBe(true);
    expect(analytics.checked).toBe(false);
  });

  it('switches the demo villager, each with their own cart', async () => {
    window.localStorage.setItem('fs.cart.V-0001', JSON.stringify([{ product: products[0], quantity: 3 }]));
    renderInStore(<App />, { route: '/cart' });
    expect(screen.getByText(/Votre panier est vide/)).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Connexion de démo' }), { target: { value: 'V-0001' } });
    await waitFor(() => expect(screen.getByText('3 articles')).toBeTruthy());
  });

  it('shows a page for unknown addresses', () => {
    renderInStore(<App />, { route: '/nowhere' });
    expect(screen.getByRole('heading', { name: 'Page introuvable' })).toBeTruthy();
  });
});
