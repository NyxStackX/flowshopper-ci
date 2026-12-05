// Figures of the back-office, computed from the server's own data. Simulated traffic can be
// included or left out. Only counts leave this module: no villager is shown by name or id,
// except in the list of recent orders, which the shop needs to prepare them.
const FEATURES = ['popular', 'usual', 'buy_again', 'similar', 'picked_for_you', 'cold_start', 'search'];
const LOW_STOCK = 5;
const HOURS = 12;

function count(values) {
  const counts = {};
  for (const value of values) counts[value] = (counts[value] || 0) + 1;
  return Object.entries(counts).map(([name, total]) => ({ name, count: total })).sort((a, b) => b.count - a.count);
}

export function summarize({ store, catalog, collector, hub, provider, includeSimulated = true, now = new Date() }) {
  const keep = (item) => includeSimulated || !item.simulated;
  const orders = store.data.orders.filter(keep);
  const paid = orders.filter((order) => order.status === 'paid');
  const events = store.data.events.filter(keep);

  // Sales per hour over the last 12 hours, oldest first.
  const hourly = Array.from({ length: HOURS }, (_, index) => {
    const start = new Date(now);
    start.setMinutes(0, 0, 0);
    start.setHours(start.getHours() - (HOURS - 1 - index));
    return { hour: start.toISOString(), label: `${String(start.getHours()).padStart(2, '0')}:00`, revenue: 0, orders: 0 };
  });
  for (const order of paid) {
    const paidAt = new Date(order.paid_at);
    const slot = hourly.findLast((bucket) => paidAt >= new Date(bucket.hour));
    if (slot && now - paidAt < HOURS * 3600 * 1000) {
      slot.revenue += order.total_bells;
      slot.orders += 1;
    }
  }

  const sold = new Map();
  for (const order of paid) {
    for (const line of order.lines) sold.set(line.name, (sold.get(line.name) || 0) + line.quantity);
  }
  const revenue = paid.reduce((sum, order) => sum + order.total_bells, 0);

  const usage = FEATURES.map((feature) => {
    const of = (type) => events.filter((event) => event.type === type && event.feature === feature).length;
    const shown = of('recommendation_shown');
    const clicked = of('recommendation_clicked');
    return {
      feature, shown, clicked, dismissed: of('recommendation_dismissed'), added: of('added_to_cart'),
      click_rate: shown ? Math.round((clicked / shown) * 1000) / 10 : null,
    };
  }).filter((row) => row.shown || row.clicked || row.dismissed || row.added);

  const declared = Object.values(store.data.preferences);

  return {
    generated_at: now.toISOString(),
    include_simulated: includeSimulated,
    sales: {
      revenue_bells: revenue,
      paid_orders: paid.length,
      average_basket_bells: paid.length ? Math.round(revenue / paid.length) : 0,
      pending_orders: orders.filter((order) => order.status === 'pending_payment').length,
      failed_orders: orders.filter((order) => order.status === 'payment_failed').length,
      hourly,
      top_products: [...sold].map(([name, quantity]) => ({ name, quantity })).sort((a, b) => b.quantity - a.quantity).slice(0, 5),
      low_stock: catalog.filter((product) => product.stock <= LOW_STOCK)
        .map(({ id, name, stock }) => ({ id, name, stock })).sort((a, b) => a.stock - b.stock).slice(0, 10),
      recent_orders: [...orders].reverse().slice(0, 8).map(({ id, villager_id: villager, total_bells: total, status, simulated, created_at: at }) => ({ id, villager, total_bells: total, status, simulated, created_at: at })),
    },
    villagers: {
      with_preferences: declared.length,
      allergens: count(declared.flatMap((preferences) => preferences.allergens)),
      diets: count(declared.flatMap((preferences) => preferences.diets)),
      favorite_aisles: count(declared.flatMap((preferences) => preferences.favorite_categories)).slice(0, 6),
      erasures: store.data.erasures,
    },
    data_flow: {
      collector: collector.snapshot(),
      events_by_type: count(events.map((event) => event.type)),
      payment_provider: provider,
      live_backoffice_screens: hub?.subscriberCount('backoffice') ?? 0,
    },
    recommendations: {
      by_feature: usage,
      total_shown: usage.reduce((sum, row) => sum + row.shown, 0),
      total_clicked: usage.reduce((sum, row) => sum + row.clicked, 0),
      added_from_suggestions: usage.reduce((sum, row) => sum + row.added, 0),
    },
  };
}
