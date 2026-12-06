// Back-office: four views of the shop's activity, updated live over WebSocket.
// Every chart has the same figures as a table, and updates are announced politely.
import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Route, Routes } from 'react-router-dom';
import { fetchBackofficeSummary } from '../api.js';
import { Logo } from '../components/Header.jsx';
import { useLiveChannels } from '../live.js';
import { useVillager } from '../state/villager.jsx';
import { Icon } from '../visual.jsx';
import { aisleName, allergenName, price, DIET_NAMES } from '../fr.js';

const STATUS_NAMES = { pending_payment: 'En attente', paid: 'Payée', payment_failed: 'Échouée' };
const FEATURE_NAMES = {
  popular: 'Populaires', usual: 'Habituels', buy_again: "N'oubliez pas", similar: 'Similaires',
  picked_for_you: 'Pour vous', cold_start: 'Nouveaux villageois', search: 'Recherche',
};
const EVENT_NAMES = {
  recommendation_shown: 'Suggestion affichée', recommendation_clicked: 'Suggestion ouverte',
  recommendation_dismissed: 'Suggestion masquée', added_to_cart: 'Ajout au panier',
  page_viewed: 'Page vue', search_performed: 'Recherche',
};
const featureName = (feature) => FEATURE_NAMES[feature] || feature;

const VIEWS = [
  { path: '', label: 'Ventes et stock', icon: 'Storefront' },
  { path: 'villagers', label: 'Données villageois', icon: 'User' },
  { path: 'data-flow', label: 'Flux de données', icon: 'Lightning' },
  { path: 'recommendations', label: 'Recommandations et usage', icon: 'Sparkle' },
];

function Tile({ label, value, hint }) {
  return (
    <div className="tile">
      <p className="tile__label">{label}</p>
      <p className="tile__value">{value}</p>
      {hint && <p className="tile__hint">{hint}</p>}
    </div>
  );
}

// Horizontal bars drawn in SVG, plus the same figures in a table for screen readers
// and for anyone who prefers numbers.
function BarChart({ title, rows, unit = '', format, empty = 'Rien pour le moment.' }) {
  const show = (value) => (format ? format(value) : `${value}${unit}`);
  const max = Math.max(1, ...rows.map((row) => row.value));
  const id = title.toLowerCase().normalize('NFD').replace(/[^a-z]+/g, '-');
  return (
    <figure className="chart" aria-labelledby={`${id}-title`}>
      <figcaption id={`${id}-title`} className="chart__title">{title}</figcaption>
      {rows.length === 0 ? <p className="muted">{empty}</p> : (
        <>
          <svg className="chart__svg" viewBox={`0 0 400 ${rows.length * 30}`} role="img"
            aria-label={`${title} : ${rows.map((row) => `${row.label} ${show(row.value)}`).join(', ')}`}>
            {rows.map((row, index) => (
              <g key={row.label} transform={`translate(0 ${index * 30})`}>
                <text x="0" y="19" className="chart__label">{row.label}</text>
                <rect x="140" y="6" height="18" rx="5" width={Math.max(2, (row.value / max) * 200)} className="chart__bar" />
                <text x={146 + (row.value / max) * 200} y="19" className="chart__value">{show(row.value)}</text>
              </g>
            ))}
          </svg>
          <details className="chart__table">
            <summary>Voir les chiffres en tableau</summary>
            <table>
              <thead><tr><th scope="col">Élément</th><th scope="col">Valeur</th></tr></thead>
              <tbody>{rows.map((row) => <tr key={row.label}><th scope="row">{row.label}</th><td>{show(row.value)}</td></tr>)}</tbody>
            </table>
          </details>
        </>
      )}
    </figure>
  );
}

function SalesView({ data }) {
  const { sales } = data;
  return (
    <>
      <div className="tiles">
        <Tile label="Chiffre d'affaires" value={price(sales.revenue_bells)} />
        <Tile label="Commandes payées" value={sales.paid_orders} />
        <Tile label="Panier moyen" value={price(sales.average_basket_bells)} />
        <Tile label="En attente ou échouées" value={`${sales.pending_orders} / ${sales.failed_orders}`} hint="paiements non aboutis" />
      </div>
      <div className="bo-grid">
        <BarChart title="Chiffre d'affaires par heure, 12 dernières heures" format={price}
          rows={sales.hourly.filter((slot) => slot.revenue > 0).map((slot) => ({ label: slot.label, value: slot.revenue }))}
          empty="Aucune commande payée ces 12 dernières heures." />
        <BarChart title="Meilleures ventes" rows={sales.top_products.map((product) => ({ label: product.name.slice(0, 22), value: product.quantity }))} />
      </div>
      <div className="bo-grid">
        <section className="bo-card" aria-labelledby="recent-title">
          <h2 id="recent-title" className="bo-card__title">Commandes récentes</h2>
          {sales.recent_orders.length === 0 ? <p className="muted">Aucune commande pour le moment.</p> : (
            <table className="bo-table">
              <thead><tr><th scope="col">Commande</th><th scope="col">Villageois</th><th scope="col">Total</th><th scope="col">Statut</th></tr></thead>
              <tbody>
                {sales.recent_orders.map((order) => (
                  <tr key={order.id}>
                    <th scope="row">{order.id}{order.simulated && <span className="badge">Simulée</span>}</th>
                    <td>{order.villager}</td>
                    <td>{price(order.total_bells)}</td>
                    <td><span className={`status status--${order.status}`}>{STATUS_NAMES[order.status] || order.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="bo-card" aria-labelledby="stock-title">
          <h2 id="stock-title" className="bo-card__title">Stock bas</h2>
          {sales.low_stock.length === 0 ? <p className="muted">Tous les produits ont plus de 5 unités en stock.</p> : (
            <ul className="bo-list">
              {sales.low_stock.map((product) => (
                <li key={product.id}><span>{product.name}</span><strong className={product.stock === 0 ? 'text-danger' : ''}>{product.stock === 0 ? 'Épuisé' : `${product.stock} restants`}</strong></li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

function VillagersView({ data }) {
  const { villagers } = data;
  const rows = (list, name = (value) => value) => list.map((item) => ({ label: name(item.name), value: item.count }));
  return (
    <>
      <p className="muted">Des comptes seulement : aucune préférence individuelle n'est affichée ici.</p>
      <div className="tiles">
        <Tile label="Villageois avec préférences déclarées" value={villagers.with_preferences} />
        <Tile label="Effacements de données" value={villagers.erasures} hint="depuis « Mes données »" />
      </div>
      <div className="bo-grid">
        <BarChart title="Allergènes déclarés" rows={rows(villagers.allergens, allergenName)} />
        <BarChart title="Régimes déclarés" rows={rows(villagers.diets, (diet) => DIET_NAMES[diet] || diet)} />
      </div>
      <BarChart title="Rayons préférés" rows={rows(villagers.favorite_aisles, aisleName)} />
    </>
  );
}

function DataFlowView({ data }) {
  const flow = data.data_flow;
  const { collector } = flow;
  return (
    <>
      <div className="tiles">
        <Tile label="Événements reçus" value={collector.received} />
        <Tile label="Envoyés aux suggestions" value={collector.forwarded} hint={`${collector.pending} en attente`} />
        <Tile label="Nouvelles tentatives" value={collector.retries} hint={`${collector.dropped} abandonnés`} />
        <Tile label="Refusés" value={collector.rejected + collector.recoRejected} hint={`${collector.duplicates + collector.recoDuplicates} doublons ignorés`} />
      </div>
      <section className="bo-card" aria-labelledby="links-title">
        <h2 id="links-title" className="bo-card__title">Connexions</h2>
        <ul className="bo-list">
          <li><span>Système de recommandation</span><strong>{collector.last_delivery ? (collector.last_delivery.ok ? 'Répond' : 'Ne répond pas, nouvelle tentative') : 'Aucun événement envoyé'}</strong></li>
          <li><span>Paiement</span><strong>{flow.payment_provider === 'stripe' ? 'Stripe, mode test' : 'Paiement test simulé'}</strong></li>
          <li><span>Écrans du back-office en direct</span><strong>{flow.live_backoffice_screens}</strong></li>
        </ul>
      </section>
      <BarChart title="Événements par type" rows={flow.events_by_type.map((item) => ({ label: EVENT_NAMES[item.name] || item.name, value: item.count }))} />
    </>
  );
}

function RecommendationsView({ data }) {
  const reco = data.recommendations;
  const rate = reco.total_shown ? `${Math.round((reco.total_clicked / reco.total_shown) * 1000) / 10} %` : '-';
  return (
    <>
      <div className="tiles">
        <Tile label="Suggestions affichées" value={reco.total_shown} />
        <Tile label="Suggestions ouvertes" value={reco.total_clicked} />
        <Tile label="Taux de clic" value={rate} />
        <Tile label="Ajouts au panier depuis une suggestion" value={reco.added_from_suggestions} />
      </div>
      <section className="bo-card" aria-labelledby="features-title">
        <h2 id="features-title" className="bo-card__title">Par fonctionnalité</h2>
        {reco.by_feature.length === 0 ? <p className="muted">Aucune suggestion affichée pour le moment, ou aucun villageois n'a donné son consentement.</p> : (
          <table className="bo-table">
            <thead><tr><th scope="col">Fonctionnalité</th><th scope="col">Affichées</th><th scope="col">Ouvertes</th><th scope="col">Taux de clic</th><th scope="col">Masquées</th><th scope="col">Ajoutées au panier</th></tr></thead>
            <tbody>
              {reco.by_feature.map((row) => (
                <tr key={row.feature}>
                  <th scope="row">{featureName(row.feature)}</th>
                  <td>{row.shown}</td><td>{row.clicked}</td>
                  <td>{row.click_rate === null ? '-' : `${row.click_rate} %`}</td>
                  <td>{row.dismissed}</td><td>{row.added}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <BarChart title="Taux de clic par fonctionnalité" unit=" %" rows={reco.by_feature.filter((row) => row.click_rate !== null).map((row) => ({ label: featureName(row.feature), value: row.click_rate }))} />
    </>
  );
}

// The back-office is for the shop's staff only: one password, set by BACKOFFICE_PASSWORD.
function StaffSignIn() {
  const { staffSignIn } = useVillager();
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    try {
      await staffSignIn(String(new FormData(event.currentTarget).get('password')));
    } catch (cause) {
      setError(cause.message);
    }
  }
  return (
    <main className="bo-signin">
      <p className="footer__brand"><Logo />flowshopper</p>
      <h1 className="title">Back-office</h1>
      <p className="muted">Réservé à l'équipe de la boutique.</p>
      {error && <p role="alert" className="alert">{error}</p>}
      <form className="panel stack-sm" onSubmit={submit} aria-label="Connexion au back-office">
        <label className="field">
          <span>Mot de passe du back-office</span>
          <input name="password" type="password" required autoComplete="current-password" />
        </label>
        <button type="submit" className="button button--dark">Entrer</button>
      </form>
    </main>
  );
}

export default function Backoffice() {
  const { role, sessionReady } = useVillager();
  if (!sessionReady) return <p role="status" className="muted">Chargement...</p>;
  if (role !== 'staff') return <StaffSignIn />;
  return <Dashboard />;
}

function Dashboard() {
  const { signOut } = useVillager();
  const [includeSimulated, setIncludeSimulated] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const pending = useRef(null);

  const load = useCallback(() => {
    fetchBackofficeSummary(includeSimulated).then((summary) => { setData(summary); setError(''); })
      .catch((cause) => setError(cause.message));
  }, [includeSimulated]);

  useEffect(load, [load]);

  // Many events can arrive at once: the figures are fetched again at most twice a second.
  useLiveChannels(['backoffice'], (message) => {
    if (message.type === 'order.updated' && message.data.status === 'paid') {
      setAnnouncement(`Nouvelle commande payée : ${price(message.data.total_bells)}.`);
    }
    clearTimeout(pending.current);
    pending.current = setTimeout(load, 500);
  }, { onReconnect: load });

  useEffect(() => () => clearTimeout(pending.current), []);

  return (
    <div className="bo">
      <a href="#bo-main" className="skip-link">Aller au contenu</a>
      <header className="bo-header">
        <p className="footer__brand"><Logo />flowshopper <span className="bo-header__tag">Back-office</span></p>
        <nav aria-label="Vues du back-office" className="bo-nav">
          {VIEWS.map((view) => (
            <NavLink key={view.label} to={`/backoffice${view.path ? `/${view.path}` : ''}`} end className="bo-nav__link">
              <Icon name={view.icon} size={18} />{view.label}
            </NavLink>
          ))}
        </nav>
        <p className="bo-header__live"><span className="live-dot" aria-hidden="true" />En direct</p>
        <button type="button" className="button button--butter" onClick={signOut}>Se déconnecter</button>
      </header>
      <main id="bo-main" className="bo-main" tabIndex="-1">
        <div className="row-between bo-toolbar">
          <h1 className="bo-title">
            <Routes>
              {VIEWS.map((view) => <Route key={view.label} path={view.path || '/'} element={view.label} />)}
              <Route path="*" element="Back-office" />
            </Routes>
          </h1>
          <label className="switch-row bo-switch">
            <span><strong>Inclure le trafic simulé</strong></span>
            <input type="checkbox" role="switch" checked={includeSimulated} onChange={(event) => setIncludeSimulated(event.target.checked)} />
          </label>
        </div>
        <p className="sr-only" aria-live="polite">{announcement}</p>
        {error && <p role="alert" className="alert">Les chiffres n'ont pas pu être chargés : {error}</p>}
        {data && (
          <Routes>
            <Route path="/" element={<SalesView data={data} />} />
            <Route path="villagers" element={<VillagersView data={data} />} />
            <Route path="data-flow" element={<DataFlowView data={data} />} />
            <Route path="recommendations" element={<RecommendationsView data={data} />} />
            <Route path="*" element={<p>Vue inconnue.</p>} />
          </Routes>
        )}
        {data && <p className="muted small">Mis à jour à {new Date(data.generated_at).toLocaleTimeString('fr-FR')}.</p>}
      </main>
    </div>
  );
}
