// Rental deal maths and the green / yellow / red verdict. Pure functions, no DOM.
(function (root) {
  const DEFAULTS = {
    cash: 100000, downPct: 25, rate: 8, years: 30, closingPct: 3, makeReady: 5000,
    vacancyPct: 6, mgmtPct: 10, leaseUpPct: 50, stayYears: 2, maintPct: 1, capexPct: 5,
    insurance: 1400, taxPct: 2.2, taxPctKY: 1.2, otherMonthly: 25, growthPct: 2.5, costGrowthPct: 3, sellPct: 7,
  };

  // Each check: at or past `good` is green, at or past `ok` is yellow, otherwise red.
  // must: has to be green for a green light. breaker: red here means a red light on its own.
  const CHECKS = [
    { key: 'discount', name: 'Discount to market value', good: 10, ok: 3, unit: '%', must: true },
    { key: 'rentRatio', name: 'Monthly rent to price', good: 1, ok: 0.8, unit: '%', must: true },
    { key: 'cashFlow', name: 'Monthly cash left over', good: 200, ok: 0, unit: '$', must: true, breaker: true },
    { key: 'coverage', name: 'Income covers the loan', good: 1.25, ok: 1, unit: 'x', must: true, breaker: true },
    { key: 'cashReturn', name: 'Yearly return on your cash', good: 8, ok: 4, unit: '%' },
    { key: 'ltv', name: 'Loan to value', good: 75, ok: 80, unit: '%', low: true, must: true, breaker: true },
    { key: 'reserve', name: 'Months of costs kept in reserve', good: 6, ok: 3, unit: 'mo', breaker: true },
    { key: 'schools', name: 'School district stars', good: 4, ok: 3, unit: 'stars', breaker: true },
    { key: 'area', name: 'Neighborhood', good: 4, ok: 3, unit: 'of 5', breaker: true },
  ];

  const has = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
  const num = (v, d = 0) => (has(v) ? Number(v) : d);

  function payment(loan, ratePct, years) {
    const r = ratePct / 1200, n = years * 12;
    if (loan <= 0) return 0;
    return r === 0 ? loan / n : (loan * r) / (1 - Math.pow(1 + r, -n));
  }

  function balance(loan, ratePct, years, paid) {
    const r = ratePct / 1200, n = years * 12;
    if (loan <= 0 || paid >= n) return 0;
    if (r === 0) return loan * (1 - paid / n);
    const g = Math.pow(1 + r, n), p = Math.pow(1 + r, paid);
    return (loan * (g - p)) / (g - 1);
  }

  function grade(check, v) {
    if (!has(v)) return 'unknown';
    const s = check.low ? -1 : 1, x = v * s + 1e-9;
    return x >= check.good * s ? 'green' : x >= check.ok * s ? 'yellow' : 'red';
  }

  function verdict(checks) {
    const reds = checks.filter((c) => c.grade === 'red'), firm = reds.filter((c) => !c.estimated);
    if (firm.some((c) => c.breaker) || firm.length >= 2) return 'red';
    return !reds.length && checks.every((c) => c.grade !== 'unknown' && (!c.must || c.grade === 'green')) ? 'green' : 'yellow';
  }

  // 1 to 5 from what buyers pay there: 3 is the region's middle ZIP, and each 25% above or below moves it a point.
  const areaScore = (typical, middle) => Math.min(5, Math.max(1, Math.round((4 * typical / middle - 1) * 2) / 2));

  // Every check keeping a home from green. flips: meeting this one alone would turn it green.
  function blockers(home, settings) {
    const e = evaluate(home, settings);
    return e.checks.filter((c) => c.grade === 'unknown' || c.grade === 'red' || (c.must && c.grade !== 'green'))
      .map((c) => ({ ...c, flips: (c.key === 'area' || c.key === 'schools') && evaluate({ ...home, [c.key]: c.ok }, settings).light === 'green' }));
  }

  // How far rent can fall, or repairs climb, before the money light leaves green, and before it goes red.
  function limits(home, settings) {
    const rank = { green: 2, yellow: 1, red: 0 };
    const edge = (key, from, to, want) => { // `from` passes when anything does
      const pass = (v) => rank[evaluate({ ...home, [key]: v }, settings).money] >= want;
      if (!pass(from)) return null;
      if (pass(to)) return to;
      let a = from, b = to;
      for (let i = 0; i < 30; i++) { const mid = (a + b) / 2; if (pass(mid)) a = mid; else b = mid; }
      return a;
    };
    const top = Math.max(num(home.rent) * 4, 10000), up = (v) => (v === null ? null : Math.ceil(v / 10) * 10), dn = (v) => (v === null ? null : Math.floor(v / 500) * 500);
    return { rentGreen: up(edge('rent', top, 1, 2)), rentOk: up(edge('rent', top, 1, 1)),
      repairsGreen: dn(edge('repairs', 0, 300000, 2)), repairsOk: dn(edge('repairs', 0, 300000, 1)) };
  }

  function stress(home, settings) {
    const s = { ...DEFAULTS, ...settings }, fix = Math.max(25000, num(home.repairs, s.makeReady));
    const low = has(home.rentLow) ? home.rentLow : num(home.rent) * 0.9, lowV = has(home.valueLow) ? home.valueLow : null;
    const rows = [['As shown', {}]];
    if (has(home.nearRent)) rows.push(['Rent matches nearby homes', { rent: home.nearRent }]);
    if (has(home.nearValue)) rows.push(['Value matches nearby sales', { value: home.nearValue }]);
    rows.push(['Rent at the low estimate', { rent: Math.min(low, num(home.rent)) }]);
    if (lowV) rows.push(['Value at the low estimate', { value: Math.min(lowV, num(home.value, lowV)) }]);
    rows.push(['Bigger repair bill', { repairs: fix }]);
    rows.push(['All the low cases at once', { rent: Math.min(low, num(home.rent), num(home.nearRent, Infinity)), repairs: fix, ...(lowV && { value: Math.min(lowV, num(home.value, lowV), num(home.nearValue, Infinity)) }) }]);
    return rows.map(([name, change]) => { const e = evaluate({ ...home, costBase: num(home.value) || num(home.price), ...change }, s); return { name, change, money: e.money, cashFlow: e.cashFlow }; });
  }

  // Yearly rate that makes the flows worth zero today. null when there is none in range.
  function irr(flows) {
    const npv = (r) => flows.reduce((t, f, i) => t + f / Math.pow(1 + r, i), 0);
    let lo = -0.99, hi = 1;
    if (npv(lo) * npv(hi) > 0) return null;
    for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (npv(lo) * npv(m) <= 0) hi = m; else lo = m; }
    return ((lo + hi) / 2) * 100;
  }

  // offer: score the home at this price, holding its taxes and upkeep where they are.
  function evaluate(home, settings, offer) {
    const s = { ...DEFAULTS, ...settings };
    const list = num(home.price), price = offer === undefined ? list : offer;
    const value = has(home.value) && Number(home.value) > 0 ? Number(home.value) : null;
    const base = value || list, upkeep = num(home.costBase, base), rent = num(home.rent);
    const repairs = num(home.repairs, s.makeReady);
    const down = (price * s.downPct) / 100, loan = price - down;
    const closing = (price * s.closingPct) / 100, cashIn = down + closing + repairs;
    const pi = payment(loan, s.rate, s.years);
    const collected = rent * (1 - s.vacancyPct / 100);

    const costs = [
      ['Loan payment', pi],
      ['Property tax', num(home.tax, (upkeep * (home.state === 'KY' ? s.taxPctKY : s.taxPct)) / 100) / 12],
      ['Insurance', num(home.insurance, s.insurance) / 12],
      ['HOA', num(home.hoa)],
      ['Empty months', rent - collected],
      ['Property manager', (collected * s.mgmtPct) / 100],
      ['Finding tenants', s.stayYears > 0 ? (rent * s.leaseUpPct) / 100 / (s.stayYears * 12) : 0],
      ['Maintenance and repairs', (upkeep * s.maintPct) / 100 / 12],
      ['Roof, HVAC, big replacements', (rent * s.capexPct) / 100],
      ['Other', s.otherMonthly],
    ].map(([name, monthly]) => ({ name, monthly }));
    const total = costs.reduce((t, c) => t + c.monthly, 0);
    const cashFlow = rent - total, noi = cashFlow + pi;
    const fixed = costs.slice(0, 4).reduce((t, c) => t + c.monthly, 0);

    const m = {
      discount: value ? ((value - price - repairs) / value) * 100 : null,
      rentRatio: price > 0 && rent > 0 ? (rent / (price + repairs)) * 100 : null,
      cashFlow: price > 0 && rent > 0 ? cashFlow : null,
      coverage: rent > 0 ? (pi > 0 ? noi / pi : 99) : null,
      cashReturn: cashIn > 0 && rent > 0 ? ((cashFlow * 12) / cashIn) * 100 : null,
      ltv: price > 0 ? (loan / Math.min(price, base)) * 100 : null,
      reserve: fixed > 0 ? (s.cash - cashIn) / fixed : null,
      schools: has(home.schools) ? Number(home.schools) : null,
      area: has(home.area) ? Number(home.area) : null,
    };
    // An estimated neighborhood score can hold back a green light, but cannot turn a home red by itself.
    const guess = m.area === null && has(home.areaEst);
    if (guess) m.area = Number(home.areaEst);
    const checks = CHECKS.map((c) => ({ ...c, value: m[c.key], grade: grade(c, m[c.key]), estimated: c.key === 'area' && guess }));
    const reds = checks.filter((c) => c.grade === 'red');
    const unknown = checks.filter((c) => c.grade === 'unknown');
    const place = (c) => c.key === 'schools' || c.key === 'area';
    const light = verdict(checks), money = verdict(checks.filter((c) => !place(c))), location = verdict(checks.filter(place));

    return { light, money, location, checks, reds, unknown, costs, total, rent, price, cashFlow, noi: noi * 12, pi, loan,
      down, closing, repairs, cashIn, capRate: price > 0 ? ((noi * 12) / price) * 100 : null };
  }

  // Highest price at which every price-driven check reaches `level`. Ignores schools and neighborhood.
  function maxOffer(home, settings, level) {
    const keys = level === 'green'
      ? ['discount', 'rentRatio', 'cashFlow', 'coverage', 'ltv', 'reserve']
      : ['cashFlow', 'coverage', 'ltv', 'reserve'];
    const pass = (p) => evaluate(home, settings, p).checks.every((c) => !keys.includes(c.key)
      || c.grade === 'green' || (level !== 'green' && c.grade === 'yellow')
      || (c.key === 'discount' && c.grade === 'unknown'));
    let lo = 1000, hi = Math.max(num(home.price) * 2, 2000);
    if (!num(home.rent) || !pass(lo)) return null;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (pass(mid)) lo = mid; else hi = mid; }
    return Math.floor(lo / 500) * 500;
  }

  // Down payment percent at which the rent covers every cost at the asking price.
  function breakEvenDown(home, settings) {
    const s = { ...DEFAULTS, ...settings }, e = evaluate(home, s);
    if (!e.price || !e.rent || e.noi <= 0) return null;
    const loan = e.noi / 12 / payment(1, s.rate, s.years);
    return Math.max(0, (1 - loan / e.price) * 100);
  }

  // Before income tax. Rent and value grow at growthPct; running costs at costGrowthPct.
  function hold(home, settings, years) {
    const s = { ...DEFAULTS, ...settings }, e = evaluate(home, s);
    const g = 1 + s.growthPct / 100, cg = 1 + s.costGrowthPct / 100;
    const running = e.total - e.pi, flows = [-e.cashIn];
    for (let y = 0; y < years; y++) {
      const loan = y < s.years ? e.pi : 0;
      flows.push(12 * (e.rent * Math.pow(g, y) - running * Math.pow(cg, y) - loan));
    }
    const rentTotal = flows.slice(1).reduce((a, b) => a + b, 0);
    const sale = (num(home.value) || e.price) * Math.pow(g, years) * (1 - s.sellPct / 100)
      - balance(e.loan, s.rate, s.years, years * 12);
    flows[years] += sale;
    return { rentTotal, sale, profit: rentTotal + sale - e.cashIn, irr: irr(flows) };
  }

  const api = { DEFAULTS, CHECKS, evaluate, maxOffer, breakEvenDown, blockers, limits, stress, areaScore, hold, payment, balance, irr };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Deal = api;
})(typeof window !== 'undefined' ? window : globalThis);
