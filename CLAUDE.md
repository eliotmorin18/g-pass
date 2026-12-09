# Guinness Compass

A personal novelty app inspired by Jack Sparrow's compass. Instead of north, the needle
points to the nearest venue likely to serve a Guinness. Keep it small, charming and
simple. Avoid overengineering.

## MVP scope

One screen only:
- A large vintage compass whose needle points to the nearest matching venue.
- The venue name.
- The straight-line distance, **always in feet** (international foot: 1 ft = 0.3048 m exactly), even when it's long.
- Real-time updates from GPS and the compass heading.

Out of scope: auth, databases, backend, maps, music, subscriptions, paid APIs, API keys,
an arrival experience, other drinks/products, standalone builds or app-store publishing.

## Stack

Expo SDK 58 (managed, run in **Expo Go on a physical phone**: simulators have no real
compass), React Native, TypeScript strict, expo-location, react-native-svg, built-in
`Animated`, Jest via `jest-expo`.

- Add packages with `npx expo install <pkg>` so versions match the SDK. Its
  `-- --save-dev` flag is ignored: move dev-only packages to `devDependencies` by hand.
- Stay on the SDK that the store version of Expo Go supports.
- TypeScript 6 no longer includes `@types/*` automatically. Test globals come from
  `"types": ["jest"]` in tsconfig.json.

## Commands

```
npm start            # Metro + QR code for Expo Go
npm run typecheck    # tsc --noEmit
npm test             # jest
```

## Architecture

Planned layout (create each file only when its milestone needs it):

```
App.tsx                      wires hooks → CompassScreen
src/config/target.ts         the only Guinness-specific code: label + search criteria
src/sensors/useLocation.ts   permission + position watch
src/sensors/useHeading.ts    heading watch + circular smoothing
src/geo/geo.ts               distance, bearing, angle math, m→ft (pure, unit-tested)
src/venues/types.ts          Venue { id, name, latitude, longitude, evidence } (structurally a geo `Coordinates`)
src/venues/mock.ts           fixed venues for development
src/venues/overpass.ts       OpenStreetMap Overpass provider
src/venues/useNearestVenue.ts  fetch/cache policy + nearest selection
src/ui/                      CompassScreen, CompassDial, Needle, theme
```

Rules:
- Geo, sensor and UI code only ever see a `Venue`. Nothing outside `target.ts` mentions Guinness.
- Needle angle = bearing to venue − device heading (`needleRotationDegrees`). Animate by
  `signedAngleDifference` (shortest arc) so the needle never spins 360° at the 359°/0° wrap.
- `initialBearingDegrees` returns `null` when the two points coincide (bearing undefined).
  Callers must handle it. Never default it to 0, which would mean "north".
- Geo math uses a spherical Earth (mean radius 6,371,008.8 m). Against WGS84 it's within
  0.5% for distance and 0.2° for bearing, which is plenty for this app. Don't replace it
  with an ellipsoidal library.
- Heading or GPS updates never trigger network calls. Fetch only at startup, or after
  moving more than the movement threshold (default **500 m**, configurable) from the
  last fetch point. On each GPS update, recompute the nearest venue locally from the cache.

## Validated decisions

- **Venue data:** OpenStreetMap through the public Overpass API. No key, no backend.
  Results quality will be checked in Paris before committing to it long-term.
  Respect fair use: cache results, use the movement threshold, back off after errors.
- **Candidates:** pubs and bars (`amenity=pub|bar`) with at least one piece of evidence:
  an explicit Guinness reference (e.g. a `brewery` tag containing Guinness), an Irish
  pub tag (`cuisine=irish`, `theme=irish`), or a name containing "Irish" or "Guinness"
  (case-insensitive). Never select generic bars. Don't infer from names starting "O'…".
- **Selection:** the closest valid match always wins, whatever its evidence type.
- **Search radius:** expand through 2 → 5 → 10 → 25 → 50 km. Stop at the first radius
  that returns a match.
- **No venue within 50 km:** the needle spins slowly, with a short message. A network
  error is a separate state with its own message, never shown as "no venue".
- **Heading:** use `trueHeading`. If it's unavailable (`-1`), fall back to `magHeading`.
  Limitation to document: the fallback is off by the magnetic declination (about 1–2° in
  Paris, more than 15° in some regions). Magnetometers also drift near metal or magnets
  and need calibration.
- **Attribution:** show "© OpenStreetMap contributors" once real data is displayed.
- **Distribution:** Expo Go only, for now.

## Design

Extremely minimalist old maritime compass: ivory/cream background, fine black markings,
elegant serif type, subtle brass/gold accents. The compass fills most of the screen.
Very little text, no menus or buttons. Portrait only. It should feel like a novelty,
not a commercial app.

## Development principles

- Work incrementally, one milestone at a time. Stop after each for the user to validate.
- Prefer the simplest solution. No unnecessary abstractions or dependencies.
- Ask the user before major architectural decisions or adding dependencies beyond the stack.
- Use mock data before integrating external APIs.
- Unit-test geo calculations, and test venue parsing/filtering with recorded real responses.
- Never expose private API keys (none should be needed).
- Explain important technical decisions and limitations.
- Before calling a milestone done, `npm run typecheck` and `npm test` must pass.
- Git: this repo is self-contained (`compass/.git`). Never touch the git repo in the
  home directory. Commit only when asked.

## Milestones

| # | Scope | Done when |
|---|---|---|
| 0 | Scaffold, Jest, portrait lock | Runs in Expo Go on the phone; typecheck + tests pass |
| 1 | Geo module | Tests pass: due N/E/S/W bearings, known city-pair distances, 350°→10° = +20°, m→ft |
| 2 | Static compass UI with a mock venue | On-phone screenshots match the design brief |
| 3 | Live sensors, mock venue on a visible landmark | Needle holds the landmark within ±15° while turning; no flip at north; permission-denied state works |
| 4 | Overpass search, cache, attribution | Fixture tests pass; results match a map of Paris; fetches only at start or after moving |
| 5 | Polish: font, empty/offline states, icon | Walk test: following the needle reaches a real pub |

Status: milestone 0 validated on the user's iPhone (Expo Go). Milestone 1 done (`src/geo/`).
