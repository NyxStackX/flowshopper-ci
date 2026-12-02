import { Link, Route, Routes } from 'react-router-dom';
import Header, { Logo } from './components/Header.jsx';
import { DEMO_VILLAGERS, useVillager } from './state/villager.jsx';
import Home from './pages/Home.jsx';
import Catalog from './pages/Catalog.jsx';
import Search from './pages/Search.jsx';
import Product from './pages/Product.jsx';
import Cart from './pages/Cart.jsx';
import Account from './pages/Account.jsx';

function Footer() {
  const { villagerId, switchVillager } = useVillager();
  return (
    <footer className="footer">
      <div className="container footer__grid">
        <div className="footer__about">
          <p className="footer__brand"><Logo />flowshopper</p>
          <p>The island grocery store that knows your usual cart, and always tells you why it suggests something.</p>
        </div>
        <nav aria-label="Store" className="footer__col">
          <p className="footer__heading">Store</p>
          <ul>
            <li><Link to="/aisles">All products</Link></li>
            <li><Link to="/cart">My cart</Link></li>
            <li><Link to="/account">My account</Link></li>
          </ul>
        </nav>
        <nav aria-label="Privacy" className="footer__col">
          <p className="footer__heading">Your data</p>
          <ul>
            <li><Link to="/account">My data</Link></li>
            <li><Link to="/account">Consents</Link></li>
          </ul>
        </nav>
        <div className="footer__col">
          <label className="footer__demo">
            <span className="footer__heading">Demo sign-in</span>
            <select value={villagerId} onChange={(event) => switchVillager(event.target.value)}>
              {DEMO_VILLAGERS.map((id) => <option key={id} value={id}>{id}</option>)}
            </select>
          </label>
        </div>
      </div>
      <div className="container footer__bottom">
        <p>Flowshopper, an Epitech project</p>
        <p>Prices in bells</p>
      </div>
    </footer>
  );
}

function NotFound() {
  return (
    <div className="container page stack">
      <h1 className="title">Page not found</h1>
      <p><Link to="/">Back to the store</Link></p>
    </div>
  );
}

export default function App() {
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <Header />
      <main id="main" className="main" tabIndex="-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/aisles" element={<Catalog />} />
          <Route path="/aisles/:aisle" element={<Catalog />} />
          <Route path="/search" element={<Search />} />
          <Route path="/products/:id" element={<Product />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/account" element={<Account />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
    </>
  );
}
