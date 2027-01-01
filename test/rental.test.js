const test = require('node:test'), assert = require('node:assert');
const D = require('../rental/engine.js'), F = require('../rental/fetch.js'), L = require('../rental/listings.js');
const good = { price: 120000, value: 160000, rent: 1900, tax: 2400, schools: 4, area: 4, crime: 40 };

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
  assert.strictEqual(D.evaluate({ ...good, rent: 500 }, {}).light, 'red');
  assert.strictEqual(D.evaluate(good, { downPct: 10, fixed: true, rate: 3, closingPct: 0 }).light, 'red');
});
test('max offer sits on the boundary', () => {
  const h = { ...good, price: 220000, value: 225000 };
  const p = D.maxOffer(h, {}, 'green');
  assert.strictEqual(D.evaluate(h, {}, p).light, 'green');
  assert.notStrictEqual(D.evaluate(h, {}, p + 1000).light, 'green');
});
test('cash is found, not assumed: the down payment rises until the home pays its way', () => {
  const h = { ...good, price: 220000, value: 250000 }, e = D.evaluate(h, {});
  assert.ok(e.downPct > 25 && e.cashFlow >= 99.99 && e.noi / 12 / e.pi >= 1.1499);
  assert.ok(Math.abs(e.cashNeeded - (e.down + e.closing + e.repairs + e.reserve)) < 1e-6);
  assert.ok(D.evaluate(h, { fixed: true }).cashFlow < 0);
  const o = D.cashOptions(h, {});
  assert.deepStrictEqual(o.map((x) => x.name), ['Smallest down payment', 'Breaks even', 'Pays its own way', 'No loan']);
  assert.ok(Math.abs(o[1].cashFlow) < 0.01 && o.every((x, i) => !i || x.cashNeeded > o[i - 1].cashNeeded));
});
const flow = { rent: 2000, running: 800, loan: 100000, pi: D.payment(100000, 8, 30), cashIn: 90000, value: 200000, price: 150000, closing: 5000, repairs: 30000 };
const T = (x) => ({ ...D.DEFAULTS, ...x });
test('tax: no tax leaves the pre-tax IRR', () => {
  const e = D.evaluate(good, { taxRate: 0, gainsRate: 0 });
  assert.ok(Math.abs(e.tax.irr - e.irr) < 1e-6 && Math.abs(e.irrTax - e.irr) < 1e-6);
});
test('tax: first year write-off, loss cap and saving', () => {
  const r = D.taxed(flow, T({ pro: 1 }), 10, true); // building 155000 * 0.8 + 30000 = 154000, fast 30800
  assert.ok(Math.abs(r.writeOff - (30800 + 123200 / 27.5)) < 1e-6);
  const interest = flow.pi * 12 - (100000 - D.balance(100000, 8, 30, 12)), loss = 30800 + 3000 + 123200 / 27.5 + interest - 14400;
  assert.ok(Math.abs(r.firstYear - loss * 0.24) < 1e-6);
  assert.ok(Math.abs(D.taxed(flow, T({ income: 130000 }), 10, true).firstYear - 2400) < 1e-6);
  assert.strictEqual(Math.abs(D.taxed(flow, T({ income: 150000 }), 10, true).firstYear), 0);
});
test('tax: using losses sooner never hurts', () => {
  const at = (x) => D.taxed(flow, T(x), 10, true).irr;
  assert.ok(at({ pro: 1 }) >= at({ income: 90000 }) && at({ income: 90000 }) > at({ income: 150000 }));
});
test('tax: a swap drops the bill at sale', () => {
  const r = D.taxed(flow, T({ pro: 1, swap: 1 }), 10, true);
  assert.ok(r.dueAtSale === 0 && r.irr > D.taxed(flow, T({ pro: 1 }), 10, true).irr);
});
test('stock return after tax round-trips', () => {
  const a = D.stockAfterTax(10, T({}));
  assert.ok(a > 8.5 && a < 10 && Math.abs(D.stockMatch(a, T({})) - 10) < 1e-6);
});
test('BiggerPockets: cash target follows the area class', () => {
  const t = (area) => D.evaluate({ ...good, area }, {}).checks.find((c) => c.key === 'cashReturn').good;
  assert.deepStrictEqual([5, 4, 3].map(t), [4, 7, 8]);
});
test('BiggerPockets: the down payment rises only as far as the cash target needs', () => {
  const h = { ...good, price: 150000, value: 190000, repairs: 5000 }, e = D.evaluate(h, {}), b = D.evaluate(h, { fixed: true });
  assert.ok(b.cashReturn < 7 && e.downPct > 25 && e.downPct < 100 && Math.abs(e.cashReturn - 7) < 0.001, [b.cashReturn, e.downPct, e.cashReturn].join());
  assert.ok(Math.abs(e.parts.cash + e.parts.paydown + e.parts.tax - e.checks.find((c) => c.key === 'total').value) < 1e-9);
});
test('a duplex carries less vacancy and more insurance', () => {
  const c = (units) => Object.fromEntries(D.evaluate({ ...good, units }, {}).costs.map((x) => [x.name, x.monthly]));
  assert.ok(Math.abs(c(2)['Empty months'] - 95) < 1e-6 && Math.abs(c(1)['Empty months'] - 152) < 1e-6 && c(2).Insurance === c(1).Insurance * 1.5);
});
test('investors: each price sits on the edge of their stated targets', () => {
  const h = { ...good, price: 220000, value: 250000 };
  for (const w of D.investors(h, {})) {
    const at = (p) => D.investors({ ...h, price: p, costBase: 250000 }, {}).find((x) => x.name === w.name).yes;
    assert.deepStrictEqual([w.yes, at(w.most), at(w.most + 1000)], [false, true, false], w.name);
  }
});
test('refinance returns cash, less fees, and carries the bigger loan', () => {
  const r = D.refinance(good, {});
  assert.ok(Math.abs(r.back - 120000 * 0.97) < 1e-6 && Math.abs(r.spent - 128600) < 1e-6 && Math.abs(r.left - (r.spent - r.back)) < 1e-6);
  assert.strictEqual(D.refinance({ ...good, value: null }, {}), null);
});
test('irr', () => assert.ok(D.irr([-1, 50]) > 4000 && Math.abs(D.irr([-100, 10, 110]) - 10) < 1e-6));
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
test('feed prices a duplex as a whole building with rent for each unit', async () => {
  const asked = [], get = async (u) => {
    asked.push(new URL(u).searchParams);
    if (u.includes('/listings/sale')) return { ok: true, json: async () => (u.includes('Multi-Family') ? [{ ...row('d', '45248', 400000, 4), propertyType: 'Multi-Family' }] : []) };
    return { ok: true, json: async () => (u.includes('/avm/value') ? { price: 420000 } : { rent: 1400 }) };
  };
  const { homes } = await F.run(area, { max: 280000, maxMulti: 600000, beds: 3, limit: 5, budget: 6 }, 'k', get);
  assert.deepStrictEqual([homes[0].units, homes[0].rent, homes[0].value], [2, 2800, 420000]);
  assert.deepStrictEqual(asked.slice(2).map((q) => q.get('bedrooms')), ['4', '2']);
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
const montana = { ...L.homes.find((h) => h.address.startsWith('2484')), state: 'OH', schools: 3, crime: 272, areaEst: 2.5 };
test('great money in a bad area is red, and money still reads green', () => {
  const e = D.evaluate(montana, {});
  assert.deepStrictEqual([e.money, e.location, e.light, e.negotiate], ['green', 'red', 'red', false]);
});
test('each location check alone is a deal breaker', () => {
  for (const x of [{ crime: 120 }, { schools: 2 }, { area: 2 }]) assert.strictEqual(D.evaluate({ ...good, ...x }, {}).light, 'red');
  for (const x of [{ crime: null }, { schools: null }, { area: 3 }, { schools: 3 }]) assert.strictEqual(D.evaluate({ ...good, ...x }, {}).light, 'yellow');
  assert.deepStrictEqual(D.blockers({ ...good, crime: null }, {}).map((b) => [b.key, b.flips]), [['crime', true]]);
});
test('good area at the wrong price is a negotiation; a bad area never is', () => {
  const h = { ...good, price: 150000, value: 200000, rent: 1700 }, e = D.evaluate(h, {});
  assert.deepStrictEqual([e.money, e.light, e.negotiate], ['red', 'yellow', true]);
  assert.deepStrictEqual([D.evaluate({ ...h, crime: 200 }, {}).light, D.evaluate({ ...h, price: 330000 }, {}).light], ['red', 'red']);
});
test('area score blends price and schools', () => {
  assert.deepStrictEqual([D.areaScore({ typical: 280, schools: 4 }, 280), D.areaScore({ typical: 280, schools: null }, 280), D.areaScore({ typical: 200, schools: 2 }, 280)], [3.5, 3, 2]);
  assert.deepStrictEqual([5, 3.5, 3, 2, 1].map(D.areaClass), ['A', 'B', 'Borderline', 'C', 'D']);
});
test('limits sit on the edge of the money light', () => {
  const l = D.limits(montana, {}), m = (x) => D.evaluate({ ...montana, ...x }, { fixed: true }).money;
  assert.strictEqual(m({ rent: l.rentGreen }), 'green');
  assert.notStrictEqual(m({ rent: l.rentGreen - 20 }), 'green');
  assert.strictEqual(m({ rent: l.rentOk - 20 }), 'red');
  assert.deepStrictEqual([m({ repairs: l.repairsGreen }), m({ repairs: l.repairsGreen + 1000 })], ['green', 'yellow']);
});
test('stress rows never improve on the base case', () => {
  for (const h of L.homes) { const r = D.stress(h, {}); for (const x of r) assert.ok(x.cashFlow <= r[0].cashFlow + 1e-6, h.address + ' ' + x.name); }
});
