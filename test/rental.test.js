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
test('feed filters, maps fields and survives a failed estimate', async () => {
  const rows = [
    { id: 'a', formattedAddress: '1 A St, X, OH 45248', addressLine1: '1 A St', zipCode: '45248', price: 200000, bedrooms: 3, daysOnMarket: 9, hoa: { fee: 20 } },
    { id: 'b', formattedAddress: '2 B St', price: 900000, bedrooms: 4 },
    { id: 'c', formattedAddress: '3 C St', price: 150000, bedrooms: 3, daysOnMarket: 90 }];
  const get = async (u, o) => {
    assert.strictEqual(o.headers['X-Api-Key'], 'k');
    if (u.includes('/listings/sale')) return { ok: true, json: async () => rows };
    if (u.includes('3+C')) return { ok: false, status: 404, text: async () => 'none' };
    return { ok: true, json: async () => (u.includes('/avm/value') ? { price: 230000 } : { rent: 1800, rentRangeLow: 1700, rentRangeHigh: 1900 }) };
  };
  const homes = await F.run({ city: 'X', state: 'OH', max: 250000, beds: 3, limit: 5, stars: { 45248: { schools: 4 } } }, 'k', get);
  assert.deepStrictEqual(homes.map((h) => [h.id, h.value, h.rent, h.hoa, h.schools]), [['c', null, null, null, null], ['a', 230000, 1800, 20, 4]]);
});
