#!/usr/bin/env node
// Imports the Fatima-bags products (manifest.json + photo folders) into a Twist store as DRAFTS.
//
//   $env:ADMIN_KEY = "<your admin key>"
//   node server/src/scripts/import-fatima.js C:\Users\kemoe\Downloads\fatima-bags            # dry run (default)
//   node server/src/scripts/import-fatima.js C:\Users\kemoe\Downloads\fatima-bags --go       # really create
//
// Options: --store ana-store  --base https://twistegy.com  --limit 5  --markup 150 (EGP added to the channel price, default 150)
// Safe to re-run: finished products are remembered in <dir>/imported.json and skipped.
// Products are created as status "draft" - nothing is visible to shoppers until you publish them.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--'));
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] ? args[i + 1] : def; };
const go = args.includes('--go');
const store = opt('store', 'ana-store');
const base = opt('base', 'https://twistegy.com').replace(/\/$/, '');
const limit = Number(opt('limit', 0)) || Infinity;
const markup = Number(opt('markup', 150));
const key = process.env.ADMIN_KEY;

if (!dir || !fs.existsSync(path.join(dir, 'manifest.json'))) { console.error('Usage: node import-fatima.js <folder with manifest.json> [--go]'); process.exit(1); }
if (go && !key) { console.error('Set ADMIN_KEY first:  $env:ADMIN_KEY = "..."'); process.exit(1); }

const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
const doneFile = path.join(dir, 'imported.json');
const done = fs.existsSync(doneFile) ? JSON.parse(fs.readFileSync(doneFile, 'utf8')) : {};
const save = () => fs.writeFileSync(doneFile, JSON.stringify(done, null, 1));
const headers = { 'x-admin-key': key || '' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// every request has a timeout (a stuck connection used to freeze the whole run) and is retried a few times
async function call(url, init, tries = 3) {
  let last;
  for (let a = 1; a <= tries; a++) {
    try { return await fetch(url, { ...init, signal: AbortSignal.timeout(90_000) }); }
    catch (e) { last = e; console.error(`  (network problem: ${e.cause?.code || e.message}, retry ${a}/${tries})`); await sleep(2000 * a); }
  }
  throw last;
}

let created = 0, skipped = 0, failed = 0;
for (const p of manifest) {
  if (created >= limit) break;
  const price = p.channelPrice + markup;
  const prev = done[p.code];
  if (prev && prev.photosDone === undefined || (prev && prev.complete !== false)) {
    // already created earlier: only fix its price if the markup changed (older runs stored just the id)
    const prevId = typeof prev === 'object' ? prev.id : prev;
    const prevPrice = typeof prev === 'object' ? prev.price : null;
    if (prevPrice === price) { skipped++; continue; }
    if (!go) { console.log(`[dry] ${p.code}: price ${prevPrice ?? '?'} -> ${price}`); skipped++; continue; }
    try {
      const r = await call(`${base}/api/admin/stores/${store}/as/products/${prevId}`, { method: 'PATCH', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ price }) });
      if (r.status !== 200) throw new Error(`patch ${r.status} ${(await r.text()).slice(0, 200)}`);
      done[p.code] = { id: prevId, price }; save(); skipped++;
      console.log(`price fixed ${p.code} (product ${prevId}) -> ${price} EGP`);
    } catch (e) { failed++; console.error(`FAIL price ${p.code}: ${e.message}`); }
    continue;
  }
  const files = p.photos.map((f) => path.join(dir, f)).filter((f) => fs.existsSync(f));
  if (!files.length) { console.log(`- ${p.code}: no photos on disk, skipped`); failed++; continue; }
  const body = {
    name_ar: `شنطة ${p.code}`,
    name_en: `Bag ${p.code}`,
    description_ar: `شنطة موديل ${p.code} - المقاس ${p.size} سم.`,
    description_en: `Bag model ${p.code} - size ${p.size} cm.`,
    price,
    sku: p.code,
    status: 'draft',
    track_stock: false,
    stock: 0,
  };
  if (!go) { console.log(`[dry] ${p.code}  size ${p.size}  channel ${p.channelPrice} -> ${price} EGP  photos ${files.length}`); created++; continue; }
  try {
    const all = files.slice(0, 30);
    let id, from = 0;
    if (prev && prev.complete === false) { id = prev.id; from = prev.photosDone; console.log(`resuming ${p.code} (product ${id}) from photo ${from + 1}`); }
    else {
      const r = await call(`${base}/api/admin/stores/${store}/as/products`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (r.status !== 201) throw new Error(`create ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
      id = j.product?.id ?? j.product?.productId ?? j.id;
      if (!id) throw new Error(`no product id in response (keys: ${Object.keys(j.product || j).join(',')})`);
      done[p.code] = { id, price, photosDone: 0, complete: false }; save();
    }
    // the photo endpoint takes at most 6 files per request: send them in chunks (up to 30 per product)
    for (let i = from; i < all.length; i += 6) {
      const fd = new FormData();
      for (const f of all.slice(i, i + 6)) fd.append('files', new Blob([fs.readFileSync(f)], { type: 'image/jpeg' }), path.basename(f));
      fd.append('style', 'asis');
      const pr = await call(`${base}/api/admin/products/${id}/photos`, { method: 'POST', headers, body: fd });
      if (pr.status !== 201) throw new Error(`photos ${pr.status} ${(await pr.text()).slice(0, 200)} (product ${id}; run again to resume from photo ${i + 1})`);
      done[p.code].photosDone = Math.min(i + 6, all.length); save();
    }
    done[p.code] = { id, price }; save(); created++;
    console.log(`ok ${p.code} -> product ${id}, ${all.length} photos, ${price} EGP (draft)`);
    await sleep(400);
  } catch (e) { failed++; console.error(`FAIL ${p.code}: ${e.message}`); }
}
console.log(`\n${go ? 'Created' : 'Would create'}: ${created}   already done: ${skipped}   failed: ${failed}`);
if (!go) console.log('Dry run only. Add --go to create the drafts.');
