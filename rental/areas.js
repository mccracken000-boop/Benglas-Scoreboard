// Search areas. Copy a block to add one, then run `node rental/fetch.js --area <id>`.
// typical / growth: Zillow ZHVI for 3-bedroom homes, Nov 2026, and its change in a year.
// schools: Ohio state stars 2025-26; in Kentucky, blue 5, green 4, yellow 3, orange 2, mixed orange and yellow 2.5.
// crime: violent crime as a percent of the US average (360 per 100,000), from third-party summaries of FBI and police data.
// null, or left out, where a ZIP spans districts with different ratings, or nothing reliable was found.
const AREAS = [
 {"id": "nky", "name": "Northern Kentucky", "state": "KY", "lat": 39.0, "lon": -84.58, "radius": 13, "zips": {
   "41001": {"town": "Alexandria", "district": "Campbell County", "schools": 4, "typical": 308044, "growth": 4.5},
   "41005": {"town": "Burlington", "district": "Boone County", "schools": 4, "typical": 315040, "growth": 3.4, "crime": 39, "crimeText": "Burlington, about 61% below the US figure"},
   "41011": {"town": "Covington", "district": "Covington Independent", "schools": 2, "typical": 298339, "growth": 0.7},
   "41014": {"town": "Covington", "district": "Covington Independent", "schools": 2, "typical": 193987, "growth": -0.9},
   "41015": {"town": "Latonia / Taylor Mill", "district": "", "schools": null, "typical": 235594, "growth": 0.9},
   "41016": {"town": "Ludlow", "district": "Ludlow Independent", "schools": null, "typical": 204032, "growth": -1.3},
   "41017": {"town": "Ft. Mitchell / Edgewood", "district": "Kenton County", "schools": 4, "typical": 307391, "growth": 2.7},
   "41018": {"town": "Erlanger / Elsmere", "district": "", "schools": null, "typical": 238578, "growth": 2.4},
   "41042": {"town": "Florence", "district": "Boone County", "schools": 4, "typical": 272540, "growth": 1.8, "crime": 65, "crimeText": "Florence, 232 per 100,000 in 2024"},
   "41048": {"town": "Hebron", "district": "Boone County", "schools": 4, "typical": 311033, "growth": 2.5},
   "41051": {"town": "Independence", "district": "Kenton County", "schools": 4, "typical": 305794, "growth": 3.0, "crime": 14, "crimeText": "Independence, about 49 per 100,000"},
   "41059": {"town": "Melbourne", "district": "Campbell County", "schools": 4, "typical": 312469, "growth": 5.9},
   "41071": {"town": "Newport", "district": "", "schools": null, "typical": 269523, "growth": 1.0},
   "41073": {"town": "Bellevue", "district": "Bellevue Independent", "schools": 2.5, "typical": 279091, "growth": -1.1},
   "41074": {"town": "Dayton", "district": "Dayton Independent", "schools": 2.5, "typical": 217928, "growth": 0.7},
   "41075": {"town": "Fort Thomas", "district": "Fort Thomas Independent", "schools": 5, "typical": 365937, "growth": 3.7, "crime": 13, "crimeText": "Fort Thomas, about 48 per 100,000"},
   "41076": {"town": "Cold Spring", "district": "Campbell County", "schools": 4, "typical": 297425, "growth": 3.3},
   "41091": {"town": "Union", "district": "Boone County", "schools": 4, "typical": 381213, "growth": 2.4},
   "41094": {"town": "Walton", "district": "Boone County", "schools": 4, "typical": 325542, "growth": 4.0}
  }},
 {"id": "cincinnati", "name": "Cincinnati", "state": "OH", "lat": 39.17, "lon": -84.5, "radius": 14, "zips": {
   "45238": {"town": "Delhi / Covedale", "district": "Oak Hills Local", "schools": 4, "typical": 216715, "growth": 0.5},
   "45248": {"town": "Bridgetown / Green Twp", "district": "Oak Hills Local", "schools": 4, "typical": 263497, "growth": 1.7},
   "45247": {"town": "White Oak / Dent", "district": "Northwest or Oak Hills", "schools": 4, "typical": 309165, "growth": 1.5},
   "45251": {"town": "Colerain Twp", "district": "Northwest Local", "schools": 4, "typical": 205710, "growth": 0.1, "crime": 70, "crimeText": "Colerain Township, 252 per 100,000 in 2024"},
   "45230": {"town": "Anderson Twp / Mt. Washington", "district": "", "schools": null, "typical": 282748, "growth": 1.3},
   "45255": {"town": "Anderson Twp", "district": "Forest Hills Local", "schools": 5, "typical": 296932, "growth": 1.5, "crime": 56, "crimeText": "45255, a modeled estimate near 203 per 100,000"},
   "45244": {"town": "Newtown / Dry Run", "district": "", "schools": null, "typical": 279096, "growth": 1.3},
   "45239": {"town": "Groesbeck / North College Hill", "district": "", "schools": null, "typical": 212996, "growth": 0.8},
   "45237": {"town": "Golf Manor / Roselawn", "district": "Cincinnati Public", "schools": 3, "typical": 200679, "growth": -1.8},
   "45208": {"town": "Hyde Park", "district": "Cincinnati Public", "schools": 3, "typical": 548037, "growth": 3.3, "crime": 94, "crimeText": "Hyde Park, a modeled 338 per 100,000. Police counted 13 violent crimes by mid-September 2026, up from 5"},
   "45209": {"town": "Oakley", "district": "Cincinnati Public", "schools": 3, "typical": 419383, "growth": 0.1},
   "45213": {"town": "Pleasant Ridge", "district": "Cincinnati Public", "schools": 3, "typical": 304508, "growth": 0.1},
   "45223": {"town": "Northside", "district": "Cincinnati Public", "schools": 3, "typical": 230322, "growth": -2.3},
   "45211": {"town": "Westwood / Cheviot", "district": "Cincinnati Public", "schools": 3, "typical": 204794, "growth": 0.7, "crime": 272, "crimeText": "Westwood, about 172% above the US figure"},
   "45231": {"town": "Springfield Twp / Finneytown", "district": "", "schools": null, "typical": 202442, "growth": 0.3},
   "45236": {"town": "Deer Park / Kenwood", "district": "", "schools": null, "typical": 282782, "growth": 0.2},
   "45212": {"town": "Norwood", "district": "", "schools": null, "typical": 252391, "growth": -0.2},
   "45215": {"town": "Wyoming / Reading", "district": "", "schools": null, "typical": 235455, "growth": 0.7},
   "45240": {"town": "Forest Park", "district": "", "schools": null, "typical": 218393, "growth": -0.2},
   "45241": {"town": "Sharonville", "district": "", "schools": null, "typical": 305271, "growth": 1.6},
   "45242": {"town": "Montgomery / Blue Ash", "district": "Sycamore Community", "schools": 5, "typical": 395941, "growth": 1.2, "crime": 11, "crimeText": "Montgomery, under 40 per 100,000"},
   "45249": {"town": "Symmes Twp", "district": "Sycamore Community", "schools": 5, "typical": 354709, "growth": 0.4},
   "45233": {"town": "Sayler Park / Delhi", "district": "", "schools": null, "typical": 296080, "growth": 1.4},
   "45245": {"town": "Withamsville", "district": "", "schools": null, "typical": 303396, "growth": 1.5},
   "45246": {"town": "Springdale", "district": "", "schools": null, "typical": 229318, "growth": 0.7}
  }},
];
if (typeof module !== "undefined") module.exports = AREAS;
