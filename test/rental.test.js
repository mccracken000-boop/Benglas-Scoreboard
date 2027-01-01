const test = require('node:test'), assert = require('node:assert');
const D = require('../rental/engine.js'), F = require('../rental/fetch.js'), L = require('../rental/listings.js');
const good = { price: 120000, value: 160000, rent: 1900, tax: 2400, schools: 4, area: 4 };

test('loan payment and balance match known figures', () => {
  assert.ok(Math.abs(D.payment(100000, 6, 30) - 599.55) < 0.01);
  assert.ok(Math.abs(D.balance(100000, 6, 30, 120) - 83685.72) < 1);
  assert.strictEqual(D.payment(36000, 0, 30), 100);
});
test('costs and cash flow add back to rent', () => {
  const e = D.evaluate(good, {});
  assert.ok(Math.abs(e.costs.reduce((t, c) => t + c.monthly, 0) + e.cashFlow - 1900) < 1e-6);
});
test('a cheap, well-rented home is green', () => assert.strictEqual(D.evaluate(good, {}).light, 'green'));
test('missing value or neighborhood blocks green', () => {
  assert.strictEqual(D.evaluate({ ...good, area: null }, {}).light, 'yellow');
  assert.strictEqual(D.evaluate({ ...good, value: null }, {}).light, 'yellow');
});
test('one deal breaker is red', () => {
  assert.strictEqual(D.evaluate({ ...good, schools: 2 }, {}).light, 'red');
  assert.strictEqual(D.evaluate({ ...good, rent: 900 }, {}).light, 'red');
  assert.strictEqual(D.evaluate(good, { downPct: 10 }).light, 'red');
  assert.strictEqual(D.evaluate(good, { cash: 30000 }).light, 'red');
});
test('max offer sits on the boundary', () => {
  const h = { ...good, price: 220000, value: 225000 };
  const p = D.maxOffer(h, {}, 'green');
  assert.strictEqual(D.evaluate(h, {}, p).light, 'green');
  assert.notStrictEqual(D.evaluate(h, {}, p + 1000).light, 'green');
});
test('break-even down payment leaves zero cash flow', () => {
  const h = { ...good, price: 220000 }, d = D.breakEvenDown(h, {});
  assert.ok(Math.abs(D.evaluate(h, { downPct: d }).cashFlow) < 0.01);
});
test('irr', () => assert.ok(Math.abs(D.irr([-100, 10, 110]) - 10) < 1e-6));
test('every listing scores without NaN', () => {
  for (const h of L.homes) { const e = D.evaluate(h, {}); assert.ok(Number.isFinite(e.cashFlow)); assert.ok(Number.isFinite(D.hold(h, {}, 10).profit)); }
});
test('Kentucky homes use the Kentucky tax rate', () => {
  const tax = (h) => D.evaluate({ ...h, tax: null }, {}).costs[1].monthly * 12;
  assert.ok(Math.abs(tax({ ...good, state: 'KY' }) - 1920) < 0.01);
  assert.ok(Math.abs(tax({ ...good, state: 'OH' }) - 3520) < 0.01);
});
const area = { id: 'x', lat: 1, lon: 2, radius: 3, zips: { 45248: { typical: 260000, schools: 4 }, 41011: { typical: 260000, schools: 2 } } };
const row = (id, zipCode, price, bedrooms = 3) => ({ id, zipCode, price, bedrooms, formattedAddress: id + ' St', addressLine1: id + ' St', city: 'X' });
test('feed ranks by price against the ZIP and skips weak schools, wrecks and other ZIPs', () => {
  const rows = [row('a', '45248', 240000), row('b', '45248', 180000), row('weak', '41011', 150000), row('wreck', '45248', 50000), row('out', '99999', 200000), row('small', '45248', 190000, 2)];
  assert.deepStrictEqual(F.pick(rows, area, { max: 280000, beds: 3, limit: 5 }).map((r) => r.id), ['b', 'a']);
});
test('feed maps fields, survives a failed estimate and stops before a half-paid home', async () => {
  let calls = 0;
  const get = async (u, o) => {
    calls++;
    assert.strictEqual(o.headers['X-Api-Key'], 'k');
    if (u.includes('/listings/sale')) return { ok: true, json: async () => [row('a', '45248', 240000), row('b', '45248', 180000), row('c', '45248', 250000)] };
    if (u.includes('b+St')) return { ok: false, status: 404, text: async () => 'none' };
    return { ok: true, json: async () => (u.includes('/avm/value') ? { price: 260000 } : { rent: 1800, rentRangeLow: 1700, rentRangeHigh: 1900 }) };
  };
  const { homes } = await F.run(area, { max: 280000, beds: 3, limit: 5, budget: 6 }, 'k', get);
  assert.strictEqual(calls, 5);
  assert.deepStrictEqual(homes.map((h) => [h.id, h.value, h.rent]), [['b', null, null], ['a', 260000, 1800]]);
});
test('a refresh replaces only its own area', () => {
  const out = F.merge({ feeds: { y: { source: 's' } }, homes: [{ id: 1, areaId: 'x' }, { id: 2, areaId: 'y' }] }, 'x', [{ id: 3, areaId: 'x' }], 'd');
  assert.deepStrictEqual(out.homes.map((h) => h.id), [2, 3]);
  assert.strictEqual(out.feeds.y.source, 's');
});
test('the monthly cap blocks request 51, and a new month starts again', () => {
  const fs = require('node:fs'), f = require('node:path').join(fs.mkdtempSync(require('node:os').tmpdir() + '/u-'), 'usage.json');
  let sent = 0; const get = (m) => F.metered(() => sent++, m, f);
  for (let i = 0; i < 50; i++) get('2027-01')();
  assert.throws(() => get('2027-01')(), /limit of 50/);
  get('2027-02')();
  assert.strictEqual(sent, 51);
});
test('homes still listed keep their estimates and cost nothing', async () => {
  let calls = 0;
  const get = async () => { calls++; return { ok: true, json: async () => [row('a', '45248', 230000)] }; };
  const old = [{ id: 'a', areaId: 'x', price: 240000, value: 260000, rent: 1800 }, { id: 'gone', areaId: 'x', value: 1, rent: 1 }];
  const { homes } = await F.run(area, { max: 280000, beds: 3, limit: 5, budget: 6 }, 'k', get, old);
  assert.strictEqual(calls, 1);
  assert.deepStrictEqual(homes.map((h) => [h.id, h.price, h.value]), [['a', 230000, 260000]]);
});
test('listing facts keep foreclosure label, dates and price history', () => {
  const f = F.listingFacts({ price: 90, listingType: 'Foreclosure', listedDate: '2026-12-01T00:00:00Z', daysOnMarket: 31, mlsNumber: '7',
    history: { '2026-12-01': { price: 95 }, '2026-10-01': { price: 100 } }, listingAgent: { name: 'A' } });
  assert.deepStrictEqual([f.distress.label, f.listed, f.firstPrice, f.priceStory, f.agent], ['Foreclosure', '2026-12-01', 100, '$100 on 2026-10-01, $95 on 2026-12-01.', 'A']);
  assert.ok(!('distress' in F.listingFacts({ price: 90, listingType: 'Standard' })));
});
const montana = { ...L.homes.find((h) => h.address.startsWith('2484')), state: 'OH', schools: 3 };
test('money and location get their own lights, and the blocker is named', () => {
  const e = D.evaluate(montana, {});
  assert.deepStrictEqual([e.money, e.location, e.light], ['green', 'yellow', 'yellow']);
  assert.deepStrictEqual(D.blockers(montana, {}).map((b) => [b.key, b.flips]), [['area', true]]);
  assert.strictEqual(D.evaluate({ ...montana, area: 3 }, {}).light, 'green');
});
test('a low estimated neighborhood holds back green but is not a deal breaker; your own low score is', () => {
  assert.strictEqual(D.evaluate({ ...montana, areaEst: 2 }, {}).light, 'yellow');
  assert.strictEqual(D.evaluate({ ...montana, areaEst: 4 }, {}).light, 'green');
  assert.strictEqual(D.evaluate({ ...montana, areaEst: 4, area: 2 }, {}).light, 'red');
});
test('area score centers on the middle ZIP', () => assert.deepStrictEqual([D.areaScore(280, 280), D.areaScore(200, 280), D.areaScore(560, 280), D.areaScore(50, 280)], [3, 2, 5, 1]));
test('limits sit on the edge of the money light', () => {
  const l = D.limits(montana, {}), m = (x) => D.evaluate({ ...montana, ...x }, {}).money;
  assert.deepStrictEqual([m({ rent: l.rentGreen }), m({ rent: l.rentGreen - 20 }), m({ rent: l.rentOk - 20 })], ['green', 'yellow', 'red']);
  assert.deepStrictEqual([m({ repairs: l.repairsGreen }), m({ repairs: l.repairsGreen + 1000 })], ['green', 'yellow']);
});
test('stress rows never improve on the base case', () => {
  for (const h of L.homes) { const r = D.stress(h, {}); for (const x of r) assert.ok(x.cashFlow <= r[0].cashFlow + 1e-6, h.address + ' ' + x.name); }
});
