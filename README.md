# Ballpark scoreboard

A baseball scoreboard that redraws itself for each of the 30 MLB ballparks. Plain HTML, CSS and JavaScript: no build step, no dependencies.

Open `index.html`, or run `npm start` and visit <http://localhost:8000>.

## Modes

- **Exhibition**: a simulated game with fictional players.
- **Score a game**: run the board pitch by pitch. Keys: `B` ball, `S` strike, `F` foul, `H` hit by pitch, `1`-`4` single to home run, `O` out, `D` double play, `Y` sac fly, `E` error, `U` undo. Any team name and lineup works.
- **Live MLB**: follows a real game through MLB's public Stats API (`statsapi.mlb.com`). It is unofficial; check MLB's terms before any commercial use.

**Open display window** gives a clean board for a second screen or projector, in sync with the control window in the same browser. Link to a park with its hash, for example `index.html#fenway`.

## Files

| File | Purpose |
| --- | --- |
| `js/engine.js` | Scoring rules and simulator, as pure functions |
| `js/live.js` | Converts MLB's data to the engine's game state |
| `js/parks.js` | Teams, and each park's colours, layout and drawings |
| `js/boards.js` | Board renderers: `wrigley`, `monster`, and the video board family |
| `js/app.js` | Modes, controls, storage, home run show |

To restyle a park, edit its entry in `PARKS`. Run tests with `npm test`.

Unofficial fan project, not affiliated with Major League Baseball or its clubs.

## Rental deal check

`rental/` is a separate app that scores rental homes green, yellow or red. Open `rental/index.html`.

Location is judged first: violent crime, schools and neighborhood class can each rule a home out whatever the price.
The app then works out the cash each home needs to pay its own way. There is no cash limit.

The deciding money test follows BiggerPockets: cash-on-cash by year two of 7% in B areas, 4% in A and 8% in borderline ones.
The home must also match the S&P 500's long-run 10% after tax. Each refresh pulls houses and 2 to 4-unit buildings (`--maxMulti 0` skips the buildings).

| File | Purpose |
| --- | --- |
| `rental/engine.js` | Costs, checks and verdict. Thresholds are in `CHECKS`, assumptions in `DEFAULTS` |
| `rental/listings.js` | The homes. The first set came from web search, with estimated rents |
| `rental/areas.js` | Search areas: ZIPs, towns, school ratings, typical prices, violent crime where found. Add a block for a new area |
| `rental/fetch.js` | Replaces one area's homes with RentCast data: `RENTCAST_API_KEY=... node rental/fetch.js --area nky` |
| `rental/usage.json` | RentCast requests used each month. The feed stops at 50. Commit it after each run |
