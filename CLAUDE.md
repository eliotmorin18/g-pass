# Guinness Compass

A personal novelty app inspired by Jack Sparrow's compass. Instead of north, the needle
points to the nearest venue likely to serve a Guinness. Keep it small, charming and
simple. Avoid overengineering.

## MVP scope

One screen, showing only:
- The title "Guinness Compass".
- A large compass whose needle points to the nearest matching venue.
- The label "Nearest Guinness".
- The venue name.
- The straight-line distance, **always in feet** (international foot: 1 ft = 0.3048 m
  exactly), even when it's long.

The screen updates in real time from GPS and the compass heading. The only other
text allowed: the no-venue and network-error messages, and the OSM attribution (milestone 4).

Out of scope: auth, databases, backend, maps, music, subscriptions, paid APIs, API keys,
an arrival experience, other drinks/products, standalone builds or app-store publishing.

## Stack

Expo SDK 58 (managed, run in **Expo Go on a physical phone**: simulators have no real
compass), React Native, TypeScript strict, expo-location, react-native-svg, expo-font
(one bundled font), built-in `Animated`, Jest via `jest-expo`.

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
App.tsx                      loads the font, wires data → CompassScreen
src/config/target.ts         the only Guinness-specific code: title, label (+ search criteria in M4)
src/sensors/useLocation.ts   permission + position watch
src/sensors/useHeading.ts    heading watch + circular smoothing
src/geo/geo.ts               distance, bearing, angle math, m→ft (pure, unit-tested)
src/venues/types.ts          Venue extends Coordinates { id, name } (+ match evidence in M4)
src/venues/mock.ts           mock position, heading and venue for development
src/venues/overpass.ts       OpenStreetMap Overpass provider
src/venues/useNearestVenue.ts  fetch/cache policy + nearest selection
src/ui/                      CompassScreen, CompassDial, Needle, theme, formatDistance
```

`CompassScreen` is purely presentational: it takes title, label, venue name, distance in
metres, needle rotation (`null` hides the needle) and dial rotation. The dial and the
needle are separate rotated views, each drawing an SVG in a 200 × 200 box, so milestone 3
can animate them as plain `Animated` transforms on the native thread.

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
- **Dial (option A):** the dial turns with the phone so N/E/S/W stay geographically
  correct: dial rotation = −heading. The red needle points to the venue: needle rotation
  = bearing − heading. Relative to the dial, the needle therefore sits at the venue's
  true bearing.

## Design

A simple, slightly retro compass gadget: intentionally plain, a bit old-fashioned and
functional. Not a luxury or premium navigation app. The compass is the central element.
Portrait only, no menus or buttons.

| Element | Value |
|---|---|
| Background | `#101010` |
| Primary markings and text (ring, main ticks, N/E/S/W, title, venue, distance) | off-white `#E8E5DC` |
| Secondary markings (minor ticks, needle tail) | dark grey `#55534E` |
| Small label text ("Nearest Guinness") | grey `#8C8A83` |
| Needle | slim, elongated diamond. Red `#DB3B32` tip toward the venue, dark grey tail opposite. Red is used only for the needle |
| Typography | Space Mono (SIL OFL, `assets/fonts/` with its OFL.txt), everywhere, including the distance. Space Mono Bold only for N/E/S/W |

Visual weights validated with the user, in 200-unit dial coordinates: ring stroke 2.2,
ticks 1.5 / 2.2 / 2.8 (5° / 30° / cardinal), needle half-width 4.2.

Avoid: gold or brass, cream backgrounds, luxury looks, decorative ornaments, gradients,
shadows, slogans and any extra text. Colors live in `src/ui/theme.ts`.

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
| 5 | Polish: empty/offline states, icon | Walk test: following the needle reaches a real pub |

Status:
- Milestone 0 validated on the user's iPhone (Expo Go).
- Milestone 1 done (`src/geo/`).
- Milestone 2 validated on the user's iPhone. **The visual design is frozen: make no
  visual changes unless the user asks.**
