import { Link, NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import { useCart } from '../state/cart.jsx';

export const AISLES = [
  'Bakery', 'Dairy & Eggs', 'Fruits & Vegetables', 'Meat & Fish', 'Frozen', 'Pantry',
  'Snacks & Sweets', 'Water & Soft Drinks', 'Juices & Smoothies', 'Cleaning', 'Paper & Kitchen',
  'Hair & Body', 'Oral Care', 'Hygiene', 'Baby', 'Pet',
];

export function Logo() {
  return (
    <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
      <rect width="30" height="30" rx="8" fill="#5B2FD6" />
      <path d="M9 20V10h11M9 15h8" fill="none" stroke="#FFFFFF" strokeWidth="2.6"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Header() {
  const { count } = useCart();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  function onSearch(event) {
    event.preventDefault();
    const q = new FormData(event.currentTarget).get('q').toString().trim();
    if (q) navigate(`/search?q=${encodeURIComponent(q)}`);
  }

  return (
    <header className="header">
      <div className="header__inner">
        <Link to="/" className="logo"><Logo />flowshopper</Link>
        <form role="search" className="search" onSubmit={onSearch}>
          <label htmlFor="q" className="sr-only">Search products</label>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
          <input id="q" name="q" type="search" placeholder="Search 896 products"
            defaultValue={params.get('q') || ''} key={params.get('q') || ''} />
          <button type="submit" className="button button--small">Search</button>
        </form>
        <nav aria-label="Account" className="header__nav">
          <NavLink to="/account" className="header__link">Account</NavLink>
          <NavLink to="/cart" className="button cart-button">
            Cart <span className="cart-button__count">{count}<span className="cart-button__label"> {count === 1 ? 'item' : 'items'}</span></span>
          </NavLink>
        </nav>
      </div>
      <nav aria-label="Aisles" className="aisle-nav">
        <NavLink to="/aisles" end className="aisle-nav__link">All products</NavLink>
        {AISLES.map((aisle) => (
          <NavLink key={aisle} to={`/aisles/${encodeURIComponent(aisle)}`} className="aisle-nav__link">{aisle}</NavLink>
        ))}
      </nav>
    </header>
  );
}
