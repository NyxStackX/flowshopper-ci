import { Link, NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import { useCart } from '../state/cart.jsx';
import { useVillager } from '../state/villager.jsx';
import { Icon } from '../visual.jsx';
import { aisleName } from '../fr.js';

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
      <p><strong>Arrivages toute la semaine</strong> sur 896 produits de l'île</p>
      <p className="announce__middle"><strong>Chaque suggestion dit pourquoi</strong>, et vous pouvez la masquer</p>
      <p><strong>Vos allergies d'abord :</strong> déclarez-les une fois dans votre compte</p>
    </div>
  );
}

export default function Header() {
  const { count } = useCart();
  const { signedIn } = useVillager();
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
            <label htmlFor="q" className="sr-only">Rechercher un produit</label>
            <input id="q" name="q" type="search" placeholder="Je cherche un produit..."
              defaultValue={params.get('q') || ''} key={params.get('q') || ''} />
            <button type="submit" className="search__button" aria-label="Rechercher">
              <Icon name="MagnifyingGlass" size={20} weight="bold" />
            </button>
          </form>
          <nav aria-label="Compte" className="header__nav">
            <NavLink to={signedIn ? '/account' : '/connexion'} className="header__link">
              <Icon name="User" size={22} /><span className="header__label">{signedIn ? 'Mon compte' : 'Se connecter'}</span>
            </NavLink>
            <NavLink to="/cart" className="header__link cart-link">
              <span className="cart-link__icon">
                <Icon name="Basket" size={24} />
              </span>
              <span className="header__label">Panier</span>
              <span className="cart-link__count">{count}</span>
              <span className="sr-only"> {count > 1 ? 'articles' : 'article'}</span>
            </NavLink>
          </nav>
        </div>
      </div>
      <nav aria-label="Rayons" className="aisle-nav">
        <div className="aisle-nav__inner">
          <NavLink to="/aisles" end className="aisle-nav__link">Tous les produits</NavLink>
          {AISLES.map((aisle) => (
            <NavLink key={aisle} to={`/aisles/${encodeURIComponent(aisle)}`} className="aisle-nav__link">{aisleName(aisle)}</NavLink>
          ))}
        </div>
      </nav>
    </header>
  );
}
