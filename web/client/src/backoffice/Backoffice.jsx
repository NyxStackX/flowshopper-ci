// Back-office: four views of the shop's activity, updated live over WebSocket.
// Every chart has the same figures as a table, and updates are announced politely.
import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Route, Routes } from 'react-router-dom';
import { fetchBackofficeSummary } from '../api.js';
import { Logo } from '../components/Header.jsx';
import { useLiveChannels } from '../live.js';
import { Icon } from '../visual.jsx';

const VIEWS = [
  { path: '', label: 'Sales and stock', icon: 'Storefront' },
  { path: 'villagers', label: 'Villager data', icon: 'User' },
  { path: 'data-flow', label: 'Data flow', icon: 'Lightning' },
  { path: 'recommendations', label: 'Recommendations and usage', icon: 'Sparkle' },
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
function BarChart({ title, rows, unit = '', empty = 'Nothing yet.' }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  const id = title.toLowerCase().replace(/[^a-z]+/g, '-');
  return (
    <figure className="chart" aria-labelledby={`${id}-title`}>
      <figcaption id={`${id}-title`} className="chart__title">{title}</figcaption>
      {rows.length === 0 ? <p className="muted">{empty}</p> : (
        <>
          <svg className="chart__svg" viewBox={`0 0 400 ${rows.length * 30}`} role="img"
            aria-label={`${title}: ${rows.map((row) => `${row.label} ${row.value}${unit}`).join(', ')}`}>
            {rows.map((row, index) => (
              <g key={row.label} transform={`translate(0 ${index * 30})`}>
                <text x="0" y="19" className="chart__label">{row.label}</text>
                <rect x="140" y="6" height="18" rx="5" width={Math.max(2, (row.value / max) * 200)} className="chart__bar" />
                <text x={146 + (row.value / max) * 200} y="19" className="chart__value">{row.value}{unit}</text>
              </g>
            ))}
          </svg>
          <details className="chart__table">
            <summary>See the figures as a table</summary>
            <table>
              <thead><tr><th scope="col">Item</th><th scope="col">Value</th></tr></thead>
              <tbody>{rows.map((row) => <tr key={row.label}><th scope="row">{row.label}</th><td>{row.value}{unit}</td></tr>)}</tbody>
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
        <Tile label="Revenue" value={`${sales.revenue_bells} bells`} />
        <Tile label="Paid orders" value={sales.paid_orders} />
        <Tile label="Average basket" value={`${sales.average_basket_bells} bells`} />
        <Tile label="Waiting or failed" value={`${sales.pending_orders} / ${sales.failed_orders}`} hint="payments not completed" />
      </div>
      <div className="bo-grid">
        <BarChart title="Revenue per hour, last 12 hours" unit=" bells"
          rows={sales.hourly.filter((slot) => slot.revenue > 0).map((slot) => ({ label: slot.label, value: slot.revenue }))}
          empty="No paid order in the last 12 hours." />
        <BarChart title="Best sellers" rows={sales.top_products.map((product) => ({ label: product.name.slice(0, 22), value: product.quantity }))} />
      </div>
      <div className="bo-grid">
        <section className="bo-card" aria-labelledby="recent-title">
          <h2 id="recent-title" className="bo-card__title">Recent orders</h2>
          {sales.recent_orders.length === 0 ? <p className="muted">No order yet.</p> : (
            <table className="bo-table">
              <thead><tr><th scope="col">Order</th><th scope="col">Villager</th><th scope="col">Total</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {sales.recent_orders.map((order) => (
                  <tr key={order.id}>
                    <th scope="row">{order.id}{order.simulated && <span className="badge">Simulated</span>}</th>
                    <td>{order.villager}</td>
                    <td>{order.total_bells} bells</td>
                    <td><span className={`status status--${order.status}`}>{order.status.replace('_', ' ')}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="bo-card" aria-labelledby="stock-title">
          <h2 id="stock-title" className="bo-card__title">Low stock</h2>
          {sales.low_stock.length === 0 ? <p className="muted">Every product has more than 5 in stock.</p> : (
            <ul className="bo-list">
              {sales.low_stock.map((product) => (
                <li key={product.id}><span>{product.name}</span><strong className={product.stock === 0 ? 'text-danger' : ''}>{product.stock === 0 ? 'Sold out' : `${product.stock} left`}</strong></li>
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
  const rows = (list) => list.map((item) => ({ label: item.name, value: item.count }));
  return (
    <>
      <p className="muted">Counts only: no villager's own preferences are shown here.</p>
      <div className="tiles">
        <Tile label="Villagers with declared preferences" value={villagers.with_preferences} />
        <Tile label="Data erasures" value={villagers.erasures} hint={'from "My data"'} />
      </div>
      <div className="bo-grid">
        <BarChart title="Allergens declared" rows={rows(villagers.allergens)} />
        <BarChart title="Diets declared" rows={rows(villagers.diets)} />
      </div>
      <BarChart title="Favourite aisles" rows={rows(villagers.favorite_aisles)} />
    </>
  );
}

function DataFlowView({ data }) {
  const flow = data.data_flow;
  const { collector } = flow;
  return (
    <>
      <div className="tiles">
        <Tile label="Events received" value={collector.received} />
        <Tile label="Sent to suggestions" value={collector.forwarded} hint={`${collector.pending} waiting`} />
        <Tile label="Retries" value={collector.retries} hint={`${collector.dropped} dropped`} />
        <Tile label="Refused" value={collector.rejected + collector.recoRejected} hint={`${collector.duplicates + collector.recoDuplicates} duplicates ignored`} />
      </div>
      <section className="bo-card" aria-labelledby="links-title">
        <h2 id="links-title" className="bo-card__title">Connections</h2>
        <ul className="bo-list">
          <li><span>Recommendation system</span><strong>{collector.last_delivery ? (collector.last_delivery.ok ? 'Answering' : 'Not answering, retrying') : 'No event sent yet'}</strong></li>
          <li><span>Payment</span><strong>{flow.payment_provider === 'stripe' ? 'Stripe, test mode' : 'Simulated test payment'}</strong></li>
          <li><span>Live back-office screens</span><strong>{flow.live_backoffice_screens}</strong></li>
        </ul>
      </section>
      <BarChart title="Events by type" rows={flow.events_by_type.map((item) => ({ label: item.name.replace(/_/g, ' '), value: item.count }))} />
    </>
  );
}

function RecommendationsView({ data }) {
  const reco = data.recommendations;
  const rate = reco.total_shown ? `${Math.round((reco.total_clicked / reco.total_shown) * 1000) / 10} %` : '-';
  return (
    <>
      <div className="tiles">
        <Tile label="Suggestions shown" value={reco.total_shown} />
        <Tile label="Suggestions opened" value={reco.total_clicked} />
        <Tile label="Click rate" value={rate} />
        <Tile label="Added to cart from a suggestion" value={reco.added_from_suggestions} />
      </div>
      <section className="bo-card" aria-labelledby="features-title">
        <h2 id="features-title" className="bo-card__title">By feature</h2>
        {reco.by_feature.length === 0 ? <p className="muted">No suggestion shown yet, or no villager gave the personalization consent.</p> : (
          <table className="bo-table">
            <thead><tr><th scope="col">Feature</th><th scope="col">Shown</th><th scope="col">Opened</th><th scope="col">Click rate</th><th scope="col">Hidden</th><th scope="col">Added to cart</th></tr></thead>
            <tbody>
              {reco.by_feature.map((row) => (
                <tr key={row.feature}>
                  <th scope="row">{row.feature.replace('_', ' ')}</th>
                  <td>{row.shown}</td><td>{row.clicked}</td>
                  <td>{row.click_rate === null ? '-' : `${row.click_rate} %`}</td>
                  <td>{row.dismissed}</td><td>{row.added}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <BarChart title="Click rate by feature" unit=" %" rows={reco.by_feature.filter((row) => row.click_rate !== null).map((row) => ({ label: row.feature.replace('_', ' '), value: row.click_rate }))} />
    </>
  );
}

export default function Backoffice() {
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
      setAnnouncement(`New paid order: ${message.data.total_bells} bells.`);
    }
    clearTimeout(pending.current);
    pending.current = setTimeout(load, 500);
  }, { onReconnect: load });

  useEffect(() => () => clearTimeout(pending.current), []);

  return (
    <div className="bo">
      <a href="#bo-main" className="skip-link">Skip to content</a>
      <header className="bo-header">
        <p className="footer__brand"><Logo />flowshopper <span className="bo-header__tag">Back-office</span></p>
        <nav aria-label="Back-office views" className="bo-nav">
          {VIEWS.map((view) => (
            <NavLink key={view.label} to={`/backoffice${view.path ? `/${view.path}` : ''}`} end className="bo-nav__link">
              <Icon name={view.icon} size={18} />{view.label}
            </NavLink>
          ))}
        </nav>
        <p className="bo-header__live"><span className="live-dot" aria-hidden="true" />Live</p>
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
            <span><strong>Include simulated traffic</strong></span>
            <input type="checkbox" role="switch" checked={includeSimulated} onChange={(event) => setIncludeSimulated(event.target.checked)} />
          </label>
        </div>
        <p className="sr-only" aria-live="polite">{announcement}</p>
        {error && <p role="alert" className="alert">The figures could not be loaded: {error}</p>}
        {data && (
          <Routes>
            <Route path="/" element={<SalesView data={data} />} />
            <Route path="villagers" element={<VillagersView data={data} />} />
            <Route path="data-flow" element={<DataFlowView data={data} />} />
            <Route path="recommendations" element={<RecommendationsView data={data} />} />
            <Route path="*" element={<p>Unknown view.</p>} />
          </Routes>
        )}
        {data && <p className="muted small">Updated {new Date(data.generated_at).toLocaleTimeString()}.</p>}
      </main>
    </div>
  );
}
