// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import App from '../../../client/src/App.jsx';
import { fakeFetch, renderInStore } from './render.jsx';
import { reasonFr } from '../../../client/src/fr.js';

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

  it('signs in, then joins the cart filled while signed out to the villager\'s cart', async () => {
    window.localStorage.setItem('fs.cart.guest', JSON.stringify([{ product: products[0], quantity: 2 }]));
    window.localStorage.setItem('fs.cart.V-0001', JSON.stringify([{ product: products[0], quantity: 1 }]));
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => ({
      ok: true, status: 200,
      json: async () => (url === '/api/auth/login' ? { signed_in: true, villager_id: 'V-0001', role: 'villager' } : { items: [] }),
    }));
    renderInStore(<App />, { route: '/connexion?next=/cart', session: null });
    expect(screen.getByRole('link', { name: 'Se connecter' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Identifiant villageois'), { target: { value: 'V-0001' } });
    fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: 'flowshopper' } });
    fireEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Votre panier' })).toBeTruthy());
    expect(screen.getByText('3 articles')).toBeTruthy();
    expect(JSON.parse(fetchMock.mock.calls.find(([url]) => url === '/api/auth/login')[1].body)).toEqual({ villager_id: 'V-0001', password: 'flowshopper' });
    expect(JSON.parse(window.localStorage.getItem('fs.cart.guest'))).toEqual([]);
  });

  it('sends a signed-out visitor to the sign-in page for personal pages and payment', async () => {
    window.localStorage.setItem('fs.cart.guest', JSON.stringify([{ product: products[0], quantity: 1 }]));
    vi.spyOn(globalThis, 'fetch').mockImplementation(fakeFetch({ '/api/': { items: [] } }));
    renderInStore(<App />, { route: '/account', session: null });
    expect(screen.getByRole('heading', { level: 1, name: 'Connexion' })).toBeTruthy();
    expect(screen.getByText(/votre panier est gardé/)).toBeTruthy();
  });

  it('creates an account and shows the new villager id', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => ({
      ok: true, status: 201, json: async () => ({ signed_in: true, villager_id: 'V-1001', role: 'villager' }),
    }));
    renderInStore(<App />, { route: '/connexion', session: null });
    fireEvent.change(screen.getByLabelText(/Choisissez un mot de passe/), { target: { value: 'island-2026' } });
    fireEvent.change(screen.getByLabelText('Confirmez le mot de passe'), { target: { value: 'island-2027' } });
    fireEvent.click(screen.getByRole('button', { name: 'Créer mon compte' }));
    expect(screen.getByRole('alert').textContent).toContain('pas identiques');
    fireEvent.change(screen.getByLabelText('Confirmez le mot de passe'), { target: { value: 'island-2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Créer mon compte' }));
    await waitFor(() => expect(screen.getByText('V-1001')).toBeTruthy());
  });

  it('shows a page for unknown addresses', () => {
    renderInStore(<App />, { route: '/nowhere' });
    expect(screen.getByRole('heading', { name: 'Page introuvable' })).toBeTruthy();
  });
});

describe('reasons of the recommendation system in French', () => {
  it('translates "Similar products" reasons fact by fact', () => {
    expect(reasonFr('Same kind of product (Bakery), both organic, vegan, cheaper (-12% per kg), better Nutri-Score (B instead of C)'))
      .toBe('Même type de produit (Boulangerie), tous deux bio, végan, moins cher (−12 % le kg), meilleur Nutri-Score (B au lieu de C)');
    expect(reasonFr('Same aisle (Food), about the same price, same Nutri-Score A')).toBe('Même rayon (Alimentation), à peu près le même prix, même Nutri-Score A');
  });
  it('translates "Picked for you" and "Cold start" reasons, and leaves unknown ones as they came', () => {
    expect(reasonFr('villagers who buy your usual Croissants also buy this')).toBe('Les villageois qui achètent Croissants, comme vous, achètent aussi ceci');
    expect(reasonFr('you bought it in 2 of your 3 orders')).toBe('Acheté dans 2 de vos 3 commandes');
    expect(reasonFr('Something new')).toBe('Something new');
  });
});
