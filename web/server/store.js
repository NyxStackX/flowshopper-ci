// The server's own data: orders, payment events already handled, and the counters
// shown in the back-office. Kept in memory and written to one JSON file, so a restart
// keeps them. Without a file (tests), everything stays in memory.
import fs from 'node:fs';
import path from 'node:path';

const EMPTY = { orders: [], paymentEvents: [], stock: {}, events: [], preferences: {}, erasures: 0 };
const MAX_EVENTS = 5000;

export function createStore({ file } = {}) {
  let data = structuredClone(EMPTY);
  if (file && fs.existsSync(file)) {
    data = { ...structuredClone(EMPTY), ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  }

  function save() {
    if (!file) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temporary = `${file}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(data));
    fs.renameSync(temporary, file);
  }

  return {
    get data() { return data; },
    save,
    // Keeps the most recent events only: the back-office shows recent activity.
    addEvents(events) {
      data.events.push(...events);
      if (data.events.length > MAX_EVENTS) data.events.splice(0, data.events.length - MAX_EVENTS);
      save();
    },
  };
}
