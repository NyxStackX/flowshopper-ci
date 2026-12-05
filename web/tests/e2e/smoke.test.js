const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createApp } = require('../../server');
const { FlowshopperStore } = require('../../server/store');

test('site and back-office are wired with their public entry points', async () => {
  const runtimeFile = path.join(os.tmpdir(), `flowshopper-e2e-${process.pid}-${Date.now()}.json`);
  const app = createApp({ store: new FlowshopperStore({ runtimeFile }) });
  try {
    assert.equal(typeof app.siteServer.listen, 'function');
    assert.equal(typeof app.backofficeServer.listen, 'function');
    assert.match(fs.readFileSync(path.join(__dirname, '../../client/index.html'), 'utf8'), /Flowshopper/);
    assert.match(fs.readFileSync(path.join(__dirname, '../../backoffice/index.html'), 'utf8'), /BACK-OFFICE/);
    assert.equal(app.store.product('FS-0001').id, 'FS-0001');
  } finally {
    await app.close();
    fs.rmSync(runtimeFile, { force: true });
  }
});
