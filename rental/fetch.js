// Pulls homes for sale in one search area from the RentCast API, picks the best-priced ones,
// gets a value and rent estimate for each, and swaps them into rental/listings.js.
//   node rental/fetch.js --area nky [--max 280000] [--beds 3] [--limit 10 new homes] [--budget 24]
// Needs RENTCAST_API_KEY, unless a network proxy adds the key. --budget caps the requests in one run.
// usage.json counts requests per calendar month, and no run goes past MONTHLY in total.
const fs = require('fs'), path = require('path');
const AREAS = require('./areas.js'), Deal = require('./engine.js');
const API = 'https://api.rentcast.io/v1', MONTHLY = 50; // RentCast's free plan
const USAGE = path.join(__dirname, 'usage.json');

const query = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));

// What the listing itself says. Costs nothing extra, so homes already priced get these refreshed too.
function listingFacts(l) {
  const past = Object.entries(l.history || {}).filter(([, e]) => e?.price).sort(([a], [b]) => a.localeCompare(b));
  const kind = ['Foreclosure', 'Short Sale'].includes(l.listingType) ? l.listingType : '';
  return { price: l.price, days: l.daysOnMarket ?? null, listed: l.listedDate?.slice(0, 10) ?? null, seen: l.lastSeenDate?.slice(0, 10) ?? null,
    ...(past.length && { firstPrice: past[0][1].price, priceStory: past.map(([d, e]) => `$${e.price.toLocaleString('en-US')} on ${d}`).join(', ') + '.' }),
    ...(kind && { distress: { level: 'yes', label: kind, text: 'Labeled this way in the RentCast listing.' } }),
    mls: l.mlsNumber ?? null, agent: [l.listingAgent?.name, l.listingOffice?.name, l.listingAgent?.phone].filter(Boolean).join(', ') };
}

function toHome(l, value, rent, areaId) {
  return {
    id: String(l.id || l.formattedAddress), areaId, address: [l.addressLine1, l.city].filter(Boolean).join(', ') || l.formattedAddress,
    zip: l.zipCode ?? null, beds: l.bedrooms ?? null, baths: l.bathrooms ?? null,
    sqft: l.squareFootage ?? null, year: l.yearBuilt ?? null, hoa: l.hoa?.fee ?? null, ...listingFacts(l),
    value: value?.price ?? null, rent: rent?.rent ?? null, url: '',
    note: '', valueLow: value?.priceRangeLow ?? null, valueHigh: value?.priceRangeHigh ?? null,
    rentLow: rent?.rentRangeLow ?? null, rentHigh: rent?.rentRangeHigh ?? null,
  };
}

// Location first: only ZIPs that could pass it cost any requests. Then cheapest against the ZIP's typical
// 3-bed price, which finds the tired house in the good area. Under 40% of typical is usually a wreck or an error.
function pick(listings, area, { max, beds, limit }, mid = Deal.middle(AREAS)) {
  const red = Object.fromEntries(Deal.CHECKS.filter((c) => c.place).map((c) => [c.key, c.ok]));
  const passes = (z) => z && Deal.areaScore(z, mid) >= red.area && (z.schools ?? 5) >= red.schools && (z.crime ?? 0) <= red.crime;
  const ratio = (l) => l.price / area.zips[l.zipCode].typical;
  return listings.filter((l) => passes(area.zips[l.zipCode]) && l.price > 0 && l.price <= max && (l.bedrooms || 0) >= beds && ratio(l) >= 0.4)
    .sort((a, b) => ratio(a) - ratio(b)).slice(0, limit);
}

// Refuses before sending once the month is full, and records each request before it goes out.
function metered(get, month, file = USAGE) {
  return (...a) => {
    const u = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {}, n = u[month] || 0;
    if (n >= MONTHLY) throw new Error(`Monthly limit of ${MONTHLY} requests reached.`);
    fs.writeFileSync(file, JSON.stringify({ ...u, [month]: n + 1 }, null, 1) + '\n');
    return get(...a);
  };
}

// known: this area's homes from the last run. Ones still listed keep their paid-for estimates.
async function run(area, opts, key, get = fetch, known = []) {
  let left = opts.budget;
  const call = async (p, q) => {
    if (left-- <= 0) throw new Error('request budget used up');
    const r = await get(`${API}${p}?${query(q)}`, { headers: { Accept: 'application/json', ...(key && { 'X-Api-Key': key }) } });
    if (!r.ok) throw new Error(`RentCast ${p} answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return r.json();
  };
  const found = await call('/listings/sale', { latitude: area.lat, longitude: area.lon, radius: area.radius,
    propertyType: 'Single Family', status: 'Active', price: `*:${opts.max}`, bedrooms: `${opts.beds}:*`, limit: 500 });
  const live = new Map(found.map((l) => [String(l.id || l.formattedAddress), l]));
  const kept = known.filter((h) => h.value && h.rent && live.has(h.id))
    .map((h) => ({ ...h, ...listingFacts(live.get(h.id)) }));
  const have = new Set(kept.map((h) => h.id)), homes = [...kept];
  for (const l of pick(found.filter((x) => !have.has(String(x.id || x.formattedAddress))), area, opts)) {
    if (left < 2) break; // not enough left for both estimates
    const q = { address: l.formattedAddress, propertyType: l.propertyType, bedrooms: l.bedrooms,
      bathrooms: l.bathrooms, squareFootage: l.squareFootage };
    // One home without an estimate should not lose the rest of a paid run.
    const safe = (p) => call(p, q).catch((e) => { console.error(l.formattedAddress, e.message); return null; });
    homes.push(toHome(l, await safe('/avm/value'), await safe('/avm/rent/long-term'), area.id));
  }
  return { homes, found: found.length, used: opts.budget - Math.max(left, 0) };
}

const merge = (old, areaId, homes, asOf) => ({ feeds: { ...old.feeds, [areaId]: { source: 'RentCast', asOf } },
  homes: [...old.homes.filter((h) => h.areaId !== areaId), ...homes] });

async function main() {
  const a = process.argv, arg = (n, d) => (a.includes('--' + n) ? a[a.indexOf('--' + n) + 1] : d);
  const area = AREAS.find((x) => x.id === arg('area'));
  if (!area) throw new Error(`Choose --area: ${AREAS.map((x) => x.id).join(', ')}`);
  const opts = { max: +arg('max', 280000), beds: +arg('beds', 3), limit: +arg('limit', 10), budget: +arg('budget', 24) };
  const { homes, found, used } = await run(area, opts, process.env.RENTCAST_API_KEY,
    metered(fetch, new Date().toISOString().slice(0, 7)), require('./listings.js').homes.filter((h) => h.areaId === area.id));
  console.log(`${found} listings found, ${homes.length} kept or added, ${used} requests used.`);
  if (!homes.length) throw new Error('No homes matched, so listings.js was left alone.');
  const d = new Date(), asOf = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const out = merge(require('./listings.js'), area.id, homes, asOf);
  fs.writeFileSync(path.join(__dirname, 'listings.js'), `// Written by rental/fetch.js\nconst LISTINGS = ${JSON.stringify(out, null, 1)};\nif (typeof module !== "undefined") module.exports = LISTINGS;\n`);
}

module.exports = { run, toHome, listingFacts, pick, merge, metered };
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
