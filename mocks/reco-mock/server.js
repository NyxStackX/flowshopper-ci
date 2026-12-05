const http = require('node:http');

const port = Number(process.env.MOCK_RECO_PORT || 8000);
const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url.startsWith('/health')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 'ok' }));
  }
  const match = req.url.match(/^\/recommendations\/([^?]+)/);
  if (req.method === 'GET' && match) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ items: [{ product_id: 'FS-0001', reason: `mock ${decodeURIComponent(match[1])} suggestion` }] }));
  }
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'not_found' }));
});

server.listen(port, '127.0.0.1', () => console.log(`Recommendation mock listening on http://localhost:${port}`));
