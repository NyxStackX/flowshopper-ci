import { useEffect } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { trackSite } from './events.js';
import Header, { Logo } from './components/Header.jsx';
import { DEMO_VILLAGERS, useVillager } from './state/villager.jsx';
import Home from './pages/Home.jsx';
import Catalog from './pages/Catalog.jsx';
import Search from './pages/Search.jsx';
import Product from './pages/Product.jsx';
import Cart from './pages/Cart.jsx';
import Account from './pages/Account.jsx';
import MyData from './pages/MyData.jsx';
import Order from './pages/Order.jsx';
import TestPayment from './pages/TestPayment.jsx';
import Backoffice from './backoffice/Backoffice.jsx';
import Welcome from './pages/Welcome.jsx';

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
            <li><Link to="/account/data">My data</Link></li>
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

// Display needs from the profile apply to the whole page, so CSS can scale everything.
function useDisplayClasses() {
  const { profile } = useVillager();
  const { largeText, largeButtons } = profile.display;
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('large-text', largeText);
    root.classList.toggle('large-buttons', largeButtons);
  }, [largeText, largeButtons]);
}

// With the "help improve the store" consent only: which pages are used, nothing else.
function usePageViews() {
  const { profile } = useVillager();
  const { pathname } = useLocation();
  useEffect(() => {
    trackSite(profile, 'page_viewed', { path: pathname.replace(/\/(products|orders|pay)\/[^/]+/, '/$1/:id') });
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
}

export default function App() {
  useDisplayClasses();
  const { pathname } = useLocation();
  if (pathname.startsWith('/backoffice')) {
    return <Routes><Route path="/backoffice/*" element={<Backoffice />} /></Routes>;
  }
  return <Store />;
}

function Store() {
  usePageViews();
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
          <Route path="/account/data" element={<MyData />} />
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/pay/:id" element={<TestPayment />} />
          <Route path="/orders/:id" element={<Order />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
    </>
  );
}
