import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

test('delivery time per store: not set = 24 hours, the store\'s days drive the promised date, the cart sees them', async () => {
  process.env.DB_FILE = path.join(os.tmpdir(), `souqna-dd-${randomUUID()}.db`);
  process.env.JWT_SECRET = `dd-${randomUUID()}`;
  const { default: routes, _etaFields } = await import('../src/routes/public.js');
  const { errorHandler } = await import('../src/lib/errors.js');
  const { insert, update, q } = await import('../src/db/index.js');
  const { serializeStore } = await import('../src/lib/serialize.js');
  const app = express(); app.use(express.json()); app.use('/api', routes); app.use(errorHandler);
  const server = createServer(app); await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  try {
    const user = insert('users', { name: 'DD', email: `${randomUUID()}@example.test`, password_hash: 'x' });
    const mk = (code) => insert('stores', { owner_id: user, slug: `dd-${code}-${randomUUID().slice(0, 6)}`, code, name_ar: 'محل', name_en: 'Shop' });
    const a = mk('DDA'); const b = mk('DDB'); // a: never set, b: 3 days
    update('stores', b, { delivery_days: 3 });
    const row = (id) => q.get('SELECT * FROM stores WHERE id=?', [id]);

    assert.equal(serializeStore(row(a)).deliveryDays, 1, 'not set = 1 day (24 hours)');
    assert.equal(serializeStore(row(b)).deliveryDays, 3, 'the store\'s own time');
    update('stores', a, { delivery_days: 0 });
    assert.equal(serializeStore(row(a)).deliveryDays, 1, 'a bad value never gives less than 24 hours');
    update('stores', a, { delivery_days: 1 });

    // the promised date: order time + the store's days (Cairo calendar day)
    const order = (store_id, extra = {}) => ({ store_id, status: 'pending', delivery_by: 'platform', created_at: '2026-12-01T10:00:00Z', ...extra });
    assert.equal(_etaFields(order(a)).expectedDelivery, '2026-12-02', 'default: next day');
    assert.equal(_etaFields(order(b)).expectedDelivery, '2026-12-04', '3 days');
    // an admin can push one order even later, and say why; an earlier date never shortens the promise
    const late = _etaFields(order(b, { expected_delivery: '2026-12-08', delay_note: 'عطل' }));
    assert.equal(late.expectedDelivery, '2026-12-08'); assert.equal(late.deliveryDelayed, true); assert.equal(late.delayNote, 'عطل');
    const early = _etaFields(order(b, { expected_delivery: '2026-12-02' }));
    assert.equal(early.expectedDelivery, '2026-12-04'); assert.equal(early.deliveryDelayed, false);
    assert.equal(_etaFields(order(b, { status: 'delivered' })).expectedDelivery, null, 'nothing promised once delivered');

    // the basket / checkout read each store's time
    const slugA = row(a).slug; const slugB = row(b).slug;
    const res = await (await fetch(`${base}/marketplace/cart-check`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slugs: [slugA, slugB, 'no-such-store'] }) })).json();
    assert.equal(res.days[slugA], 1); assert.equal(res.days[slugB], 3);
    assert.deepEqual(res.closed, ['no-such-store']);
  } finally { server.close(); }
});
