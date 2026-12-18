# Shadows rules and calibration

The game, tests and search tools use `src/engine/index.ts`. Its public functions take plain data. Save the state as JSON for a checkpoint, or save the seed, flags and completed actions to replay from the start. Treat states and event snapshots as immutable. Unchanged arrays can be shared across snapshots.

## Using the engine

- `initial(seed, flags?)` starts turn 1. Mulberry32 draws the wall site first and then four distinct cloud turns, retrying duplicates. The engine lists cloud turns in chronological order.
- `legalActions(state)` offers Wait, each rider in hand for boarding, and every step-off effect for each rider on the rim. An ineffective step-off still offers Decline and collects the position’s entire stock.
- `simulateAction(state, action)` returns the next state and events. The step snapshot shows collection before the action. Ride moves the remaining riders, Sun recasts shadows, Growth fills available spaces, and Noon removes stock. Cloud replaces Growth on a cloud turn. The Noon snapshot advances the turn number.
- `isTerminal(state)` becomes true when the turn exceeds the chosen duration. `score(state)` counts points from completed deliveries. Leftover stock has no final value.
- `shadeCounts(state)` counts segment intersections against the occupied discs. A tangent counts as contact. The sun always stays lit. `cone(sun, site, piece)` gives tangent endpoints in clockwise order, with positive y pointing up.

A useful playtesting detail follows from the two opposite directions of travel. Riders that enter at the sun always stay an even number of positions from it. The last chance to collect a particular stock before Noon is therefore two turns before it burns. Wake-up can break this parity.

## Switches and open decisions

The base game uses 36 turns. SHORT_GAME uses 24 turns, still with four cloud turns. WAKE_UP uses the formal per-boarding rule. Offsets run clockwise from zero to three and only the rider that entered at offset three can double a Harvest. The base game always permits the Harvest effect. PREVIEW defaults to off. A partial preview projects the next shadows, and a full preview shows the position after growth and Noon.

ACCRUAL and REAL_TIME remain disabled. Repeated Build and Clear need target selection rules, and repeated Harvest needs a decision on whether doubling compounds. The clock interval and treatment of turns spent away from the app are unspecified.

## Reproducing the checks

Use Node 22.18 or newer. Run `npm test` and `npm run check` for exact geometry tests, deterministic turn sequences, rule flags, seed verification and static checks.

`npm run balance` simulates seeds 1 through 512 for each rule combination and verifies all offered seeds. For a larger sample run `npm run balance -- 2048`. To verify the harder goal run `npm run balance -- --distinction`.

The calibration bot evaluates a full turn including the stock lost to Noon, upcoming deliveries and the last chance to rescue goods. On the penultimate turn it checks the final available Deliver actions. The solver widens the search and replays a complete winning line through the engine before accepting a board. A failed search at its width limit leaves solvability undecided.

| Rules | Lesson | Standard | Distinction | Standard win rate over 512 seeds | Standard win rate on offered boards |
| --- | ---: | ---: | ---: | ---: | ---: |
| 36 turns | 24 | 33 | 38 | 33.6% | 35.4% |
| 24 turns | 13 | 18 | 23 | 41.8% | 41.7% |
| 36 turns with Wake-up | 30 | 36 | 42 | 43.0% | 45.8% |
| 24 turns with Wake-up | 17 | 22 | 25 | 38.1% | 39.6% |

All 48 offered seeds have verified Standard and Distinction solutions in each row. Seed 6 leads the board list because its first wall shades three positions. Run `node scripts/solve.ts 6` to print a full winning replay. Optional flags include `--short`, `--wake` and `--distinction`.
