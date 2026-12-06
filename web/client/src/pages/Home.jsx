import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { fetchAisles, fetchRecommendations } from '../api.js';
import Suggestions, { useRecommendations } from '../components/Suggestions.jsx';
import { useCart } from '../state/cart.jsx';
import { useVillager } from '../state/villager.jsx';
import { AisleArt, Icon } from '../visual.jsx';
import { aisleName, products as productCount } from '../fr.js';

// Three drawn cards in the hero, for decoration only.
function HeroStack() {
  const cards = [
    { icon: 'Bread', tint: 'peach', name: 'Baguette', price: '1,73 €' },
    { icon: 'Cherries', tint: 'rose', name: 'Fraises', price: '3,20 €' },
    { icon: 'Cheese', tint: 'butter', name: 'Brie', price: '4,10 €' },
  ];
  return (
    <div className="hero__stack" aria-hidden="true">
      {cards.map((card, index) => (
        <div key={card.name} className={`hero-card hero-card--${index}`}>
          <span className={`hero-card__art art--${card.tint}`}>
            <Icon name={card.icon} weight="duotone" size={44} className="art__icon" />
          </span>
          <span className="hero-card__name">{card.name}</span>
          <span className="hero-card__price">{card.price}</span>
        </div>
      ))}
    </div>
  );
}

function AisleGrid({ favorites }) {
  const [aisles, setAisles] = useState([]);
  useEffect(() => {
    let alive = true;
    fetchAisles().then((items) => alive && setAisles(items)).catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!aisles.length) return null;
  return (
    <section aria-labelledby="aisles-title" className="band band--white">
      <div className="container">
        <h2 id="aisles-title" className="band__title">Nos rayons</h2>
        <p className="band__subtitle">Trouvez ce qu'il vous faut en deux clics</p>
        <ul className="aisle-grid">
          {[...aisles].sort((a, b) => favorites.includes(b.name) - favorites.includes(a.name)).map(({ name, count }) => (
            <li key={name}>
              <Link to={`/aisles/${encodeURIComponent(name)}`} className={`aisle-tile${favorites.includes(name) ? ' aisle-tile--favorite' : ''}`}>
                {favorites.includes(name) && <span className="aisle-tile__badge">Votre rayon</span>}
                <AisleArt aisle={name} />
                <span className="aisle-tile__name">{aisleName(name)}</span>
                <span className="aisle-tile__count">{productCount(count)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const PROMISES = [
  { icon: 'Sparkle', title: 'Des suggestions qui disent pourquoi', text: "Chaque suggestion vient avec sa raison : une commande que vous répétez, un produit souvent oublié, ce que l'île achète." },
  { icon: 'HandHeart', title: 'Vous gardez la main', text: 'Masquez une suggestion avec « Pas maintenant ». Les suggestions personnelles restent éteintes tant que vous ne les activez pas.' },
  { icon: 'ShieldCheck', title: "Vos allergies d'abord", text: 'Les produits avec un allergène que vous avez déclaré sont signalés, et jamais suggérés.' },
  { icon: 'Lightning', title: 'Toujours ouvert', text: 'Si les suggestions sont en panne, la boutique continue : recherche, rayons et panier comme d\'habitude.' },
];

export default function Home() {
  const { villagerId, signedIn, profile, setConsent } = useVillager();
  const cart = useCart();
  const navigate = useNavigate();
  const { state } = useLocation();
  const personal = signedIn && profile.consents.personalization;
  const [usualMessage, setUsualMessage] = useState('');
  // Popular is not personalized: the villager id only applies their declared allergens and diets.
  const [popular] = useRecommendations('popular', { user_id: villagerId, k: 5 });

  async function redoUsualCart() {
    setUsualMessage('');
    const answer = await fetchRecommendations('usual', { user_id: villagerId, k: 10 });
    const products = answer.items.filter((product) => product.in_stock);
    if (!answer.available) {
      setUsualMessage("Votre panier habituel ne peut pas être préparé pour l'instant. Vous pouvez toujours parcourir les rayons ou chercher.");
      return;
    }
    if (!products.length) {
      setUsualMessage("Vous n'avez pas encore de produits habituels. Ils apparaissent après vos premières commandes.");
      return;
    }
    cart.addMany(products);
    navigate('/cart', { state: { notice: `${products.length > 1 ? `${products.length} produits habituels ajoutés` : '1 produit habituel ajouté'}. Vérifiez votre panier avant de payer.` } });
  }

  return (
    <>
      <section aria-labelledby="welcome" className="hero">
        <div className="container hero__inner">
          <div className="hero__text">
            {signedIn && <p className="pill"><Icon name="Basket" size={16} weight="bold" />Connecté en tant que {villagerId}</p>}
            <h1 id="welcome" className="hero__title">Vos courses de la semaine, prêtes en un geste</h1>
            <p className="hero__lead">Ajoutez vos produits habituels d'un coup, changez ce que vous voulez, puis payez. Frais de l'île, chaque semaine.</p>
            <div className="row">
              {personal && (
                <button type="button" className="button button--dark button--large" onClick={redoUsualCart}>
                  <Icon name="ClockCounterClockwise" size={20} />Refaire mon panier habituel
                </button>
              )}
              <Link to="/aisles" className="button button--outline button--large">Parcourir les rayons</Link>
            </div>
            {usualMessage && <p role="status" className="notice">{usualMessage}</p>}
          </div>
          <HeroStack />
        </div>
      </section>

      {state?.notice && (
        <div className="container"><p role="status" className="notice">{state.notice}</p></div>
      )}

      {!signedIn && (
        <section aria-labelledby="signin-title" className="container">
          <div className="first-visit">
            <span className="aisle-art art--lilac" aria-hidden="true"><Icon name="User" size={34} weight="duotone" className="art__icon" /></span>
            <div>
              <h2 id="signin-title" className="first-visit__title">Retrouvez vos produits habituels</h2>
              <p>Connectez-vous ou créez un compte pour vos suggestions, votre panier habituel et vos allergies.</p>
            </div>
            <Link to="/connexion" className="button button--dark">Se connecter</Link>
          </div>
        </section>
      )}

      {signedIn && !profile.onboarded && (
        <section aria-labelledby="first-visit-title" className="container">
          <div className="first-visit">
            <span className="aisle-art art--mint" aria-hidden="true"><Icon name="HandHeart" size={34} weight="duotone" className="art__icon" /></span>
            <div>
              <h2 id="first-visit-title" className="first-visit__title">Première visite ? Réglez votre boutique en une minute</h2>
              <p>Indiquez vos allergies, votre régime et vos rayons préférés. Seulement ce que vous voulez.</p>
            </div>
            <Link to="/welcome" className="button button--dark">Régler ma boutique</Link>
          </div>
        </section>
      )}

      {signedIn && !personal && (
        <section aria-labelledby="consent-title" className="container">
          <div className="consent-banner">
            <span className="consent-banner__icon"><Icon name="Sparkle" size={26} weight="duotone" /></span>
            <div>
              <h2 id="consent-title" className="consent-banner__title">Envie de suggestions faites pour vous ?</h2>
              <p>Nous utilisons seulement vos commandes passées, jamais de suppositions sur votre santé. Vous pouvez l'éteindre à tout moment.</p>
            </div>
            <button type="button" className="button button--butter" onClick={() => setConsent('personalization', true)}>
              Activer les suggestions personnelles
            </button>
          </div>
        </section>
      )}

      {popular.status === 'unavailable' && (
        <div className="container">
          <p role="status" className="notice">Les suggestions ne sont pas disponibles pour le moment. La boutique fonctionne normalement : parcourez les rayons ou cherchez un produit.</p>
        </div>
      )}

      {personal && (
        <>
          <Suggestions feature="buy_again" title="N'oubliez pas" tone="cream"
            subtitle="Sans doute dans votre prochaine commande, d'après vos achats récents"
            params={{ user_id: villagerId, k: 6 }} />
          <Suggestions feature="usual" title="Vos produits habituels" tone="lilac"
            subtitle="Ce que vous achetez le plus, commandes récentes en premier"
            params={{ user_id: villagerId, k: 6 }} />
          <Suggestions feature="picked_for_you" title="Choisis pour vous" tone="mint"
            subtitle="Des produits que vous n'avez pas encore essayés, proches de ce que vous aimez"
            params={{ user_id: villagerId, k: 6 }}
            fallback={(
              <Suggestions feature="cold_start" title="Pour bien commencer" tone="mint"
                subtitle="Les favoris de l'île, dans les rayons que vous préférez"
                params={{ user_id: villagerId, k: 6 }} />
            )} />
        </>
      )}

      <Suggestions feature="popular" title="Populaires sur l'île" tone="peach"
        subtitle="Ce que les villageois achètent le plus ce mois-ci"
        params={{ user_id: villagerId, k: 6 }} />

      <AisleGrid favorites={profile.favoriteAisles} />

      <section aria-labelledby="promises-title" className="band">
        <div className="container">
          <h2 id="promises-title" className="band__title">Pourquoi Flowshopper ?</h2>
          <ul className="promises">
            {PROMISES.map((promise) => (
              <li key={promise.title} className="promise">
                <span className="promise__icon"><Icon name={promise.icon} size={24} /></span>
                <h3 className="promise__title">{promise.title}</h3>
                <p>{promise.text}</p>
              </li>
            ))}
          </ul>
          <p className="promises__more"><Link to="/account" className="link-strong">Gérer mes préférences</Link></p>
        </div>
      </section>
    </>
  );
}
