import { Link, NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import { useCart } from '../state/cart.jsx';
import { Icon } from '../visual.jsx';

export const AISLES = [
  'Bakery', 'Dairy & Eggs', 'Fruits & Vegetables', 'Meat & Fish', 'Frozen', 'Pantry',
  'Snacks & Sweets', 'Water & Soft Drinks', 'Juices & Smoothies', 'Cleaning', 'Paper & Kitchen',
  'Hair & Body', 'Oral Care', 'Hygiene', 'Baby', 'Pet',
];

export function Logo() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="16" fill="#211D26" />
      <path d="M10.5 22V10.5h11M10.5 16.2h8" fill="none" stroke="#F6F0B5" strokeWidth="2.8"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function AnnouncementBar() {
  return (
    <div className="announce">
      <p><strong>Fresh arrivals all week</strong> on 896 island products</p>
      <p className="announce__middle"><strong>Every suggestion says why</strong>, and you can hide it</p>
      <p><strong>Your allergies first:</strong> declare them once in your account</p>
    </div>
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
      <AnnouncementBar />
      <div className="header__bar">
        <div className="header__inner">
          <Link to="/" className="logo"><Logo /><span>flowshopper</span></Link>
          <form role="search" className="search" onSubmit={onSearch}>
            <label htmlFor="q" className="sr-only">Search products</label>
            <input id="q" name="q" type="search" placeholder="I'm looking for..."
              defaultValue={params.get('q') || ''} key={params.get('q') || ''} />
            <button type="submit" className="search__button" aria-label="Search">
              <Icon name="MagnifyingGlass" size={20} weight="bold" />
            </button>
          </form>
          <nav aria-label="Account" className="header__nav">
            <NavLink to="/account" className="header__link">
              <Icon name="User" size={22} /><span className="header__label">Account</span>
            </NavLink>
            <NavLink to="/cart" className="header__link cart-link">
              <span className="cart-link__icon">
                <Icon name="Basket" size={24} />
              </span>
              <span className="header__label">Cart</span>
              <span className="cart-link__count">{count}</span>
              <span className="sr-only"> {count === 1 ? 'item' : 'items'}</span>
            </NavLink>
          </nav>
        </div>
      </div>
      <nav aria-label="Aisles" className="aisle-nav">
        <div className="aisle-nav__inner">
          <NavLink to="/aisles" end className="aisle-nav__link">All products</NavLink>
          {AISLES.map((aisle) => (
            <NavLink key={aisle} to={`/aisles/${encodeURIComponent(aisle)}`} className="aisle-nav__link">{aisle}</NavLink>
          ))}
        </div>
      </nav>
    </header>
  );
}
