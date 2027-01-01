// Pulls homes for sale, with a value and a rent estimate for each, from the RentCast API
// and writes rental/listings.js. Costs 1 + 2 x limit requests.
//   RENTCAST_API_KEY=... node rental/fetch.js --city Cincinnati --state OH --max 280000 --limit 10
//   or --zip 45248
const fs = require('fs'), path = require('path');
const API = 'https://api.rentcast.io/v1';

const query = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));

function toHome(l, value, rent, stars = {}) {
  return {
    id: String(l.id || l.formattedAddress), address: l.addressLine1 || l.formattedAddress, zip: l.zipCode,
    price: l.price, beds: l.bedrooms ?? null, baths: l.bathrooms ?? null, sqft: l.squareFootage ?? null,
    year: l.yearBuilt ?? null, hoa: l.hoa?.fee ?? null, days: l.daysOnMarket ?? null,
    value: value?.price ?? null, rent: rent?.rent ?? null,
    // RentCast has no school or neighborhood scores. stars.json maps ZIP to {district, schools, area}.
    district: stars[l.zipCode]?.district || '', schools: stars[l.zipCode]?.schools ?? null,
    area: stars[l.zipCode]?.area ?? null, url: '',
    note: rent?.rentRangeLow ? `Rent estimate range $${rent.rentRangeLow} to $${rent.rentRangeHigh}.` : '',
  };
}

async function run(opts, key, get = fetch) {
  const call = async (p, q) => {
    const r = await get(`${API}${p}?${query(q)}`, { headers: { 'X-Api-Key': key, Accept: 'application/json' } });
    if (!r.ok) throw new Error(`RentCast ${p} answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return r.json();
  };
  const found = await call('/listings/sale', {
    city: opts.zip ? undefined : opts.city, state: opts.zip ? undefined : opts.state, zipCode: opts.zip,
    propertyType: 'Single Family', status: 'Active', limit: 500,
  });
  const picks = found.filter((l) => l.price > 0 && l.price <= opts.max && (l.bedrooms || 0) >= opts.beds)
    .sort((a, b) => (b.daysOnMarket || 0) - (a.daysOnMarket || 0)) // longest listed first: more room to negotiate
    .slice(0, opts.limit);
  const homes = [];
  for (const l of picks) {
    const q = { address: l.formattedAddress, propertyType: l.propertyType, bedrooms: l.bedrooms,
      bathrooms: l.bathrooms, squareFootage: l.squareFootage };
    // One home without an estimate should not lose the rest of a paid run.
    const safe = (p) => call(p, q).catch((e) => { console.error(l.formattedAddress, e.message); return null; });
    homes.push(toHome(l, await safe('/avm/value'), await safe('/avm/rent/long-term'), opts.stars));
  }
  return homes;
}

async function main() {
  const a = process.argv, arg = (n, d) => (a.includes('--' + n) ? a[a.indexOf('--' + n) + 1] : d);
  const key = process.env.RENTCAST_API_KEY;
  if (!key) throw new Error('Set RENTCAST_API_KEY first. Keys come from rentcast.io/api.');
  const starsFile = path.join(__dirname, 'stars.json');
  const opts = { city: arg('city', 'Cincinnati'), state: arg('state', 'OH'), zip: arg('zip'), max: +arg('max', 280000),
    beds: +arg('beds', 3), limit: +arg('limit', 10), stars: fs.existsSync(starsFile) ? JSON.parse(fs.readFileSync(starsFile)) : {} };
  const homes = await run(opts, key);
  if (!homes.length) throw new Error('No homes matched, so listings.js was left alone.');
  const d = new Date(), asOf = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const out = { source: 'RentCast', asOf, market: opts.zip || `${opts.city}, ${opts.state}`, rentIsGuess: false, homes };
  fs.writeFileSync(path.join(__dirname, 'listings.js'), `// Written by rental/fetch.js\nconst LISTINGS = ${JSON.stringify(out, null, 1)};\nif (typeof module !== "undefined") module.exports = LISTINGS;\n`);
  console.log(`Wrote ${homes.length} homes.`);
}

module.exports = { run, toHome };
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
