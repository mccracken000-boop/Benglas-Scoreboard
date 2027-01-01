// Rental deal maths and the green / yellow / red verdict. Pure functions, no DOM.
(function (root) {
  const DEFAULTS = {
    downPct: 25, reserveMonths: 6,
    income: 150000, pro: 0, swap: 0, taxRate: 24, gainsRate: 15, landPct: 20, fastPct: 20, studyCost: 3000, yieldPct: 1.1, rate: 8, years: 30, closingPct: 3, makeReady: 5000,
    vacancyPct: 8, vacancyMulti: 5, mgmtPct: 10, leaseUpPct: 0, stayYears: 2, repairPct: 8, capexPct: 8,
    insurance: 1400, taxPct: 2.2, taxPctKY: 1.2, otherMonthly: 0, growthPct: 2.5, costGrowthPct: 3, sellPct: 7,
  };

  // Each check: at or past `good` is green, at or past `ok` is yellow, otherwise red.
  // must: has to be green for a green light. breaker: red here means a red light on its own.
  const CHECKS = [
    // Money. Targets suit B-class homes, which earn less than rough areas and cost less in trouble.
    { key: 'discount', name: 'Discount to market value', good: 10, ok: 0, unit: '%', must: true },
    { key: 'rentPay', name: 'Rent to full payment', good: 1, ok: 0.8, unit: 'x', must: true },
    { key: 'cashFlow', name: 'Monthly cash left over', good: 100, ok: 0, unit: '$', must: true, breaker: true },
    { key: 'coverage', name: 'Income covers the loan', good: 1.15, ok: 1, unit: 'x', must: true, breaker: true },
    // BiggerPockets (Dave Meyer): the deciding test. targets() moves these two with the neighborhood class.
    { key: 'cashReturn', name: 'Cash-on-cash by year two', good: 7, ok: 7, unit: '%', must: true, breaker: true },
    { key: 'total', name: 'Cash, loan paydown and tax benefit', good: 12, ok: 9, unit: '%', must: true },
    // The stock return before tax that leaves you as much. ok: the S&P 500's long run.
    { key: 'irrTax', name: 'IRR with tax benefits', good: 12, ok: 10, unit: '%', must: true, breaker: true },
    { key: 'ltv', name: 'Loan to value', good: 75, ok: 80, unit: '%', low: true, must: true, breaker: true },
    // Location. Judged first: any red here ends it, whatever the money says.
    { key: 'crime', name: 'Violent crime against US average', good: 75, ok: 100, unit: '%', low: true, must: true, breaker: true, place: true },
    { key: 'schools', name: 'School district stars', good: 4, ok: 3, unit: 'stars', must: true, breaker: true, place: true },
    { key: 'area', name: 'Neighborhood class', good: 3.5, ok: 3, unit: 'of 5', must: true, breaker: true, place: true },
  ];

  // Meyer takes 3-4% in A areas and 6-8% in B-minus. B keeps his 7%.
  function targets(home) {
    const area = has(home.area) ? home.area : home.areaEst, a = has(area) && area >= 4.5, low = has(area) && area < 3.5;
    return { cashReturn: a ? { good: 4, ok: 4 } : low ? { good: 8, ok: 8 } : {}, total: a ? { good: 9, ok: 6 } : {} };
  }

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
    const reds = checks.filter((c) => c.grade === 'red');
    if (reds.some((c) => c.breaker) || reds.length >= 2) return 'red';
    return !reds.length && checks.every((c) => c.grade !== 'unknown' && (!c.must || c.grade === 'green')) ? 'green' : 'yellow';
  }

  const middle = (areas) => { const v = areas.flatMap((a) => Object.values(a.zips).map((z) => z.typical)).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };

  // 1 to 5, averaging school stars with what buyers pay: 3 is the region's middle ZIP, each 25% above or below is a point.
  function areaScore(zone, mid) {
    const price = Math.min(5, Math.max(1, (4 * zone.typical) / mid - 1));
    return Math.round((has(zone.schools) ? (price + zone.schools) / 2 : price) * 2) / 2;
  }
  const areaClass = (v) => (!has(v) ? '?' : v >= 4.5 ? 'A' : v >= 3.5 ? 'B' : v >= 3 ? 'Borderline' : v >= 2 ? 'C' : 'D');

  // Every check keeping a home from green. flips: meeting this one alone would turn it green.
  function blockers(home, settings) {
    const e = evaluate(home, settings);
    return e.checks.filter((c) => c.grade === 'unknown' || c.grade === 'red' || (c.must && c.grade !== 'green'))
      .map((c) => ({ ...c, flips: c.place && evaluate({ ...home, [c.key]: c.good }, settings).light === 'green' }));
  }

  // How far rent can fall, or repairs climb, before the money light leaves green, and before it goes red.
  function limits(home, settings) {
    settings = { ...settings, fixed: true, downPct: evaluate(home, settings).downPct };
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
    const s = { ...DEFAULTS, ...settings }, plan = { ...s, fixed: true, downPct: evaluate(home, s).downPct }, fix = Math.max(25000, (num(home.repairs, s.makeReady) * 1.5));
    const low = has(home.rentLow) ? home.rentLow : num(home.rent) * 0.9, lowV = has(home.valueLow) ? home.valueLow : null;
    const rows = [['As shown', {}]];
    if (has(home.nearRent)) rows.push(['Rent matches nearby homes', { rent: home.nearRent }]);
    if (has(home.nearValue)) rows.push(['Value matches nearby sales', { value: home.nearValue }]);
    rows.push(['Rent at the low estimate', { rent: Math.min(low, num(home.rent)) }]);
    if (lowV) rows.push(['Value at the low estimate', { value: Math.min(lowV, num(home.value, lowV)) }]);
    rows.push(['Bigger repair bill', { repairs: fix }]);
    rows.push(['All the low cases at once', { rent: Math.min(low, num(home.rent), num(home.nearRent, Infinity)), repairs: fix, ...(lowV && { value: Math.min(lowV, num(home.value, lowV), num(home.nearValue, Infinity)) }) }]);
    return rows.map(([name, change]) => { const e = evaluate({ ...home, costBase: num(home.value) || num(home.price), ...change }, plan); return { name, change, money: e.money, cashFlow: e.cashFlow }; });
  }

  // Yearly rate that makes the flows worth zero today. null when there is none in range.
  function irr(flows) {
    const npv = (r) => flows.reduce((t, f, i) => t + f / Math.pow(1 + r, i), 0);
    let lo = -0.99, hi = 1000;
    if (npv(lo) * npv(hi) > 0) return null;
    for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (npv(lo) * npv(m) <= 0) hi = m; else lo = m; }
    return ((lo + hi) / 2) * 100;
  }

  // Finds the cash instead of asking for it: the down payment rises from downPct until the home clears its
  // cash flow and loan cover targets. settings.fixed keeps downPct exactly as given.
  // offer: score the home at this price, holding its taxes and upkeep where they are.
  function evaluate(home, settings, offer) {
    const s = { ...DEFAULTS, ...settings };
    const list = num(home.price), price = offer === undefined ? list : offer;
    const value = has(home.value) && Number(home.value) > 0 ? Number(home.value) : null;
    const base = value || list, upkeep = num(home.costBase, base), rent = num(home.rent);
    const repairs = num(home.repairs, s.makeReady);
    const closing = (price * s.closingPct) / 100;
    const units = Math.max(1, num(home.units, 1));
    const collected = rent * (1 - (units > 1 ? s.vacancyMulti : s.vacancyPct) / 100);

    const running = [
      ['Property tax', num(home.tax, (upkeep * (home.state === 'KY' ? s.taxPctKY : s.taxPct)) / 100) / 12],
      ['Insurance', num(home.insurance, s.insurance * (1 + (units - 1) / 2)) / 12],
      ['HOA', num(home.hoa)],
      ['Empty months', rent - collected],
      ['Property manager', (collected * s.mgmtPct) / 100],
      ['Finding tenants', s.stayYears > 0 ? (rent * s.leaseUpPct) / 100 / (s.stayYears * 12) : 0],
      ['Maintenance and repairs', (rent * s.repairPct) / 100],
      ['Roof, HVAC, big replacements', (rent * s.capexPct) / 100],
      ['Other', s.otherMonthly],
    ].map(([name, monthly]) => ({ name, monthly }));
    const target = (k) => CHECKS.find((c) => c.key === k).good;
    const net = rent - running.reduce((t, c) => t + c.monthly, 0);
    const year2 = 12 * (rent * (1 + s.growthPct / 100) - (rent - net) * (1 + s.costGrowthPct / 100));
    const perLoan = payment(1, s.rate, s.years), aim = targets(home), want = ((aim.cashReturn.good ?? target('cashReturn')) + 1e-6) / 100;
    let afford = Math.max(0, Math.min(net - target('cashFlow'), net / target('coverage'))) / perLoan;
    // Putting more down lifts cash-on-cash when the loan costs more than the target. Use the largest loan that meets it, if any does.
    const fits = 12 * perLoan > want ? (year2 - want * (price + closing + repairs)) / (12 * perLoan - want) : 0;
    if (fits >= 0 && 12 * perLoan > want) afford = Math.min(afford, fits);
    const most = price * (1 - s.downPct / 100), loan = s.fixed ? most : Math.min(most, afford), down = price - loan;
    const cashIn = down + closing + repairs, pi = payment(loan, s.rate, s.years);
    const costs = [{ name: 'Loan payment', monthly: pi }, ...running];
    const total = costs.reduce((t, c) => t + c.monthly, 0);
    const cashFlow = rent - total, noi = cashFlow + pi;
    const reserve = s.reserveMonths * costs.slice(0, 4).reduce((t, c) => t + c.monthly, 0);

    const flow = { rent, running: total - pi, loan, pi, cashIn, value: value || price, price, closing, repairs };
    const scored = price > 0 && rent > 0, tax = scored ? afterTax(flow, s, 10) : null;
    // Meyer's sum, as a yearly percent of the cash put in. Appreciation is left out, as he leaves it out.
    const parts = scored && cashIn > 0 ? { cash: (100 * (year2 - pi * 12)) / cashIn,
      paydown: (100 * (balance(loan, s.rate, s.years, 12) - balance(loan, s.rate, s.years, 24))) / cashIn,
      tax: ((((price + closing) * (1 - s.landPct / 100) + repairs) / 27.5) * s.taxRate) / cashIn } : null;
    const m = {
      discount: value ? ((value - price - repairs) / value) * 100 : null,
      rentPay: scored ? rent / (pi + costs[1].monthly + costs[2].monthly + costs[3].monthly) : null,
      cashFlow: price > 0 && rent > 0 ? cashFlow : null,
      coverage: rent > 0 ? (pi > 0 ? noi / pi : 99) : null,
      total: parts ? parts.cash + parts.paydown + parts.tax : null,
      irrTax: tax ? stockMatch(tax.irr, s) : null,
      cashReturn: parts ? parts.cash : null,
      ltv: price > 0 ? (loan / Math.min(price, base)) * 100 : null,
      schools: has(home.schools) ? Number(home.schools) : null,
      crime: has(home.crime) ? Number(home.crime) : null,
      area: has(home.area) ? Number(home.area) : null,
    };
    const guess = m.area === null && has(home.areaEst);
    if (guess) m.area = Number(home.areaEst);
    const checks = CHECKS.map((c) => ({ ...c, ...aim[c.key] })).map((c) => ({ ...c, value: m[c.key], grade: grade(c, m[c.key]), estimated: c.key === 'area' && guess }));
    const reds = checks.filter((c) => c.grade === 'red');
    const unknown = checks.filter((c) => c.grade === 'unknown');
    const money = verdict(checks.filter((c) => !c.place)), location = verdict(checks.filter((c) => c.place));
    let light = verdict(checks);
    // Good area, wrong price: worth a call when an offer within 25% of asking would be an OK deal.
    const workable = offer === undefined && location !== 'red' && money === 'red' ? maxOffer(home, settings, 'yellow') : null;
    const negotiate = Boolean(workable && workable < price && workable >= price * 0.75);
    if (negotiate) light = 'yellow';

    return { light, money, location, negotiate, checks, reds, unknown, costs, total, rent, price, cashFlow, noi: noi * 12, pi, loan,
      down, downPct: price > 0 ? (down / price) * 100 : 0, closing, repairs, cashIn, reserve, cashNeeded: cashIn + reserve,
      cashReturn: m.cashReturn, irr: scored ? growth(flow, s, 10).irr : null, tax, irrTax: m.irrTax, parts, units, capRate: price > 0 ? ((noi * 12) / price) * 100 : null };
  }

  // Highest price at which every price-driven check reaches `level`. Ignores schools and neighborhood.
  function maxOffer(home, settings, level) {
    const keys = CHECKS.filter((c) => !c.place).map((c) => c.key);
    const pass = (p) => evaluate(home, settings, p).checks.every((c) => !keys.includes(c.key)
      || c.grade === 'green' || (level !== 'green' && c.grade === 'yellow')
      || (c.key === 'discount' && c.grade === 'unknown'));
    let lo = 1000, hi = Math.max(num(home.price) * 2, 2000);
    if (!num(home.rent) || !pass(lo)) return null;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (pass(mid)) lo = mid; else hi = mid; }
    return Math.floor(lo / 500) * 500;
  }

  // Before income tax. Rent and value grow at growthPct; running costs at costGrowthPct.
  function growth({ rent, running, loan, pi, cashIn, value }, s, years) {
    const g = 1 + s.growthPct / 100, cg = 1 + s.costGrowthPct / 100, flows = [-cashIn];
    for (let y = 0; y < years; y++) flows.push(12 * (rent * Math.pow(g, y) - running * Math.pow(cg, y) - (y < s.years ? pi : 0)));
    const rentTotal = flows.slice(1).reduce((a, b) => a + b, 0);
    const sale = value * Math.pow(g, years) * (1 - s.sellPct / 100) - balance(loan, s.rate, s.years, years * 12);
    flows[years] += sale;
    return { rentTotal, sale, profit: rentTotal + sale - cashIn, irr: irr(flows) };
  }

  // Most rental loss usable against other income in a year (IRS Publication 925).
  const lossCap = (s) => (Number(s.pro) ? Infinity : Math.min(25000, Math.max(0, (150000 - s.income) / 2)));

  // Federal tax only. fast: a cost segregation study writes off the 5 and 15-year parts in year one.
  // Losses over the cap wait for rental income, or for the sale, which frees them.
  function taxed(f, s, years, fast) {
    const g = 1 + s.growthPct / 100, cg = 1 + s.costGrowthPct / 100, rate = s.taxRate / 100, cap = lossCap(s), study = fast ? s.studyCost : 0;
    const basis = f.price + f.closing + f.repairs, building = (f.price + f.closing) * (1 - s.landPct / 100) + f.repairs;
    const quick = fast ? (building * s.fastPct) / 100 : 0, yearly = (building - quick) / 27.5;
    const flows = [-f.cashIn - study];
    let waiting = 0, saved = 0;
    for (let y = 0; y < years; y++) {
      const before = 12 * (f.rent * Math.pow(g, y) - f.running * Math.pow(cg, y)), loanCost = y < s.years ? f.pi * 12 : 0;
      const interest = loanCost - (balance(f.loan, s.rate, s.years, y * 12) - balance(f.loan, s.rate, s.years, (y + 1) * 12));
      let income = before - interest - yearly - (y ? 0 : quick + study) - waiting;
      waiting = Math.max(0, -income - cap);
      income += waiting;
      if (!y) saved = -income * rate;
      flows.push(before - loanCost - income * rate);
    }
    const sold = f.value * Math.pow(g, years) * (1 - s.sellPct / 100), straight = yearly * years;
    let gain = sold - (basis - quick - straight), due;
    if (gain <= 0) due = gain * rate;
    else {
      const a = Math.min(gain, quick), b = Math.min(gain - a, straight);
      due = a * rate + b * Math.min(0.25, rate) + (gain - a - b) * (s.gainsRate / 100);
    }
    if (Number(s.swap)) { due = 0; waiting = 0; } // a 1031 exchange puts the tax off
    flows[years] += sold - balance(f.loan, s.rate, s.years, years * 12) - due + waiting * rate;
    return { irr: irr(flows), firstYear: saved, writeOff: quick + yearly, dueAtSale: due - waiting * rate, fast };
  }
  // The study is only bought when it pays.
  function afterTax(f, s, years) {
    const slow = taxed(f, s, years, false), fast = taxed(f, s, years, true);
    return (fast.irr ?? -Infinity) > (slow.irr ?? -Infinity) ? fast : slow;
  }

  // The same home for three kinds of owner.
  function taxCases(home, settings) {
    return [['Losses wait', { income: 150000, pro: 0, swap: 0 }], ['Losses used now', { income: 100000, pro: 0, swap: 0 }], ['Losses used now, then swapped', { income: 100000, pro: 1, swap: 1 }]]
      .map(([name, x]) => { const e = evaluate(home, { ...settings, ...x }); return { name, irrTax: e.irrTax, ...e.tax, tax: undefined }; });
  }

  // What is left of a stock fund's return after yearly dividend tax and tax on the gain when sold.
  function stockAfterTax(pct, s, years = 10) {
    const t = s.gainsRate / 100, y = s.yieldPct / 100;
    let worth = 1, basis = 1;
    for (let i = 0; i < years; i++) { const paid = worth * y * (1 - t); worth *= 1 + pct / 100 - y * t; basis += paid; }
    return (Math.pow(worth - (worth - basis) * t, 1 / years) - 1) * 100;
  }
  // The stock return before tax that leaves as much as this after-tax return.
  function stockMatch(after, s) {
    if (after === null) return null;
    let lo = -60, hi = 2000;
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (stockAfterTax(m, s) < after) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }

  function hold(home, settings, years) {
    const s = { ...DEFAULTS, ...settings }, e = evaluate(home, s);
    return growth({ rent: e.rent, running: e.total - e.pi, loan: e.loan, pi: e.pi, cashIn: e.cashIn, value: num(home.value) || e.price }, s, years);
  }

  // The same home bought with different amounts of cash, smallest first.
  function cashOptions(home, settings) {
    const s = { ...DEFAULTS, ...settings }, plan = evaluate(home, s), at = (pct) => evaluate(home, { ...s, fixed: true, downPct: pct });
    const perLoan = payment(1, s.rate, s.years), even = Math.max(0, 100 * (1 - Math.max(0, plan.noi / 12) / perLoan / plan.price));
    const rows = [['Smallest down payment', s.downPct]];
    if (even > s.downPct + 0.5 && even < 99.5) rows.push(['Breaks even', even]);
    if (plan.downPct > s.downPct + 0.5 && plan.downPct < 99.5) rows.push(['Pays its own way', plan.downPct]);
    rows.push(['No loan', 100]);
    return rows.map(([name, pct]) => { const e = at(pct); return { name, pct, cashNeeded: e.cashNeeded, cashFlow: e.cashFlow, total: e.irrTax }; });
  }

  // Return targets other well-known investors have stated, each with their own way of paying. tax: their IRR counts tax benefits.
  const INVESTORS = [
    { name: 'Dave Ramsey', way: 'pays all cash', downPct: 100, cashReturn: 10, irr: 17, tax: true },
    { name: 'Grant Cardone', way: 'borrows', downPct: 25, cashReturn: 7, irr: 15 },
  ];
  function investors(home, settings) {
    return INVESTORS.map((who) => {
      const s = { ...settings, fixed: true, downPct: who.downPct };
      const rate = (e) => (who.tax ? e.irrTax : e.irr);
      const pass = (p) => { const e = evaluate(home, s, p); return e.cashReturn !== null && e.cashReturn >= who.cashReturn && rate(e) !== null && rate(e) >= who.irr; };
      const e = evaluate(home, s);
      let lo = 1000, hi = Math.max(num(home.price) * 2, 2000), most = null;
      if (pass(lo)) { for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (pass(mid)) lo = mid; else hi = mid; } most = Math.floor(lo / 500) * 500; }
      return { ...who, yes: pass(num(home.price)), gotCash: e.cashReturn, gotIrr: rate(e), most };
    });
  }

  // Kiyosaki and McElroy: buy and repair with cash, then borrow 75% of the finished value to get the cash back.
  function refinance(home, settings) {
    const s = { ...DEFAULTS, ...settings }, value = num(home.value);
    if (!value) return null;
    const e = evaluate(home, { ...s, fixed: true, downPct: 100 }), loan = value * 0.75;
    const back = loan * (1 - s.closingPct / 100), cashFlow = e.noi / 12 - payment(loan, s.rate, s.years);
    return { spent: e.cashIn, back, left: e.cashIn - back, cashFlow, yes: back >= e.cashIn && cashFlow >= 0 };
  }

  const api = { DEFAULTS, CHECKS, evaluate, maxOffer, cashOptions, taxed, taxCases, afterTax, stockAfterTax, stockMatch, investors, refinance, blockers, limits, stress, areaScore, areaClass, middle, hold, payment, balance, irr };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Deal = api;
})(typeof window !== 'undefined' ? window : globalThis);
