# G-Pass

A personal novelty app inspired by Jack Sparrow's compass (first called "Guinness
Compass"). Instead of north, the needle points to the nearest venue likely to serve a
Guinness. Keep it small, charming and simple. Avoid overengineering.

## MVP scope

One screen, showing only:
- The title "G-Pass", shown in capitals as "G-PASS".
- A large compass whose needle points to the closest eligible venue within 3 km. While
  searching (and when nothing is found nearby) the needle spins slowly, like Jack
  Sparrow's; once a venue is found it swings smoothly onto it.
- The label "Nearest Guinness".
- The venue name.
- The straight-line distance, **always in feet** (international foot: 1 ft = 0.3048 m
  exactly), even when it's long.
- A small grey refresh icon in the top-right corner: fresh GPS fix + new venue search.
- Web only: a small grey sound icon in the top-left corner, mirroring the refresh icon,
  that mutes or unmutes the background music (on by default).

Behaviour:
- Asks for foreground location permission only while it's undecided. The position is
  fetched on launch and followed only while the app is in the foreground: never in the
  background. Coming back to the app (even hours later) restarts location, and the
  venue search follows the new position.
- The destination switches by itself when another venue becomes closer.
- Opening hours are ignored. The venue cache is in memory only: no persistent cache, no
  offline mode. A network error is never shown as "nothing nearby".
- A search may take up to about 20 s: acceptable for now, don't optimise the provider
  or add a data source without a real problem.

The screen updates in real time from GPS and the compass heading. The only other
text allowed:
- Sensor status notices (`NOTICES` in `src/ui/compassView.ts`), shown small and grey in
  the middle of the dial, only while the needle is hidden.
- `--- ft` in place of the distance without a GPS fix or without a venue.
- In place of the venue name when there is no venue (`messages` in `target.ts`):
  "Searching for Guinness…", "No Guinness found nearby", "Network unavailable".
- "© OpenStreetMap contributors" at the bottom, small and grey, tappable (opens the OSM
  copyright page). Always shown, since every venue comes from OSM.

Out of scope: auth, databases, backend, maps, subscriptions, paid APIs, API keys, an
arrival experience, other drinks/products, standalone builds or app-store publishing, a
music player or settings (the music is one looping track with a mute icon, web only).

## Web version (in progress)

The same app also runs in iPhone Safari, built with Expo Web from the same code. The native
app must stay fully functional. Web milestones, one at a time, each validated by the user:

| # | Scope |
|---|---|
| W1 | Real GPS and accurate compass heading in iPhone Safari (static export through a temporary tunnel) |
| W2 | Finalize the web experience: debug overlay removed, every feature verified on web, mobile Safari layout (landscape, short screens), magnetic heading kept |
| W3 | Installable PWA: manifest, icons from `logo/`, standalone, status bar and safe areas, dark launch |
| W4 | Background music: one looping track, started by the first tap (the compass tap on iOS), foreground only, mute icon top-left |
| W5 | Hosting, only with the user's approval |

Hosting (W5, not chosen yet): any free static host with HTTPS that answers byte-range
requests with 206, since Safari needs them for the music. Vercel does on static files
(checked with `curl -r 0-1`); Cloudflare Pages static files reportedly answer 200 with
the whole file, which would break the music on the iPhone. Check with
`curl -s -o /dev/null -D - -r 0-1 https://<site>/audio/theme.mp3` after any deploy.

Not yet: production hosting, music in the native app. Never (user's constraint): offline
venue search, persistent caching, service worker.

## Stack

Expo SDK 58 (managed, run in **Expo Go on a physical phone**: simulators have no real
compass), React Native, TypeScript strict, expo-location, react-native-svg, expo-font
(one bundled font), built-in `Animated`, Jest via `jest-expo`. Web: `react-dom`,
`react-native-web`, `@expo/metro-runtime` (static export).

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
npx expo export -p ios           # native build check (also -p android)
npx expo export -p web           # static web build → dist/ (git-ignored)
```

Testing the web build on the iPhone (needs HTTPS for GPS and compass). Serve **only the
static export**, never the dev server, through a temporary Cloudflare quick tunnel
(`cloudflared` is the official release binary in `~/.local/bin`: the Homebrew install
failed on this Mac):

```
npx expo serve --port 8090       # serves dist/ only (production static export)
~/.local/bin/cloudflared tunnel --url http://localhost:8090   # prints https://….trycloudflare.com
```

The tunnel makes public whatever listens on that port: start it only once `expo serve`
prints `Server running at http://localhost:8090` (8080 is often taken on this Mac by
another project's dev server). `expo serve` answers byte-range requests, which Safari uses for audio
(`python3 -m http.server` doesn't, so the music may fail on the iPhone with it). It listens
on every network interface, not only localhost: it serves only `dist/`, the same files
the tunnel makes public anyway. Stop both processes when done (the tunnel URL is public
while it runs, and changes each time). An app added to the Home Screen belongs to its tunnel address: it only opens while
that tunnel runs, and a new tunnel means removing the icon and adding it again.

Web icons, regenerated from the logo only when it changes (macOS `sips`, no dependency;
the whole image is scaled, never cropped or recoloured):

```
L="logo/Icône de boussole minimaliste en rouge et noir.png"
sips -z 48 48 "$L" --out assets/favicon.png              # web.favicon → favicon.ico (Expo)
sips -z 180 180 "$L" --out public/apple-touch-icon.png   # iOS Home Screen
sips -z 192 192 "$L" --out public/icons/icon-192.png     # manifest
sips -z 512 512 "$L" --out public/icons/icon-512.png     # manifest (also maskable: needle within the safe circle)
```

The music is `public/audio/theme.mp3`, served at `/audio/theme.mp3`. To change it,
replace that file (MP3, any length, it loops; keep the name) and export again. The current
file is an original placeholder synthesized for this project (a 9.6 s music-box loop,
Am–F–C–G, mono 96 kbit/s): no third-party material. Never download copyrighted music.
Without the file the app works unchanged, minus the sound icon.

The user's own test track lives in `audio-local/theme.mp3`, git-ignored: it's not licensed
for distribution, so it is never committed, never put in `public/` and never deployed.
To hear it in a local or tunnel test, copy it over the placeholder in the build only, and
export again afterwards (each export rebuilds `dist/` from `public/`):

```
npx expo export -p web && cp audio-local/theme.mp3 dist/audio/theme.mp3
```

Production build, before any deploy:

```
npx expo export -p web                       # fresh dist/, placeholder music
shasum -a 256 dist/audio/theme.mp3           # must be 4935af7b… (placeholder) or a licensed track
find dist -name ".*"                         # must print nothing (no .DS_Store and the like)
```

`dist/` is about 1.5 MB, all static: no secrets, no source maps, no localhost URL. The app
only talks to the two Overpass instances (HTTPS) and links to the OSM copyright page.

Launch images (`public/splash/WxH.png`) are plain `#101010` PNGs at each iPhone's pixel
size, portrait and landscape, each with its `apple-touch-startup-image` tag in
`public/index.html` (device-width, device-height, pixel ratio, orientation). For a new
iPhone size, add both images and both tags.

## Architecture

Layout:

```
App.tsx                        loads the font, runs the sensor hooks, useNearestVenue and
                               useMusic → buildCompassView → CompassScreen
src/config/target.ts           the only Guinness-specific code: title, label, amenities,
                               evidence rules, venue messages
src/geo/geo.ts                 distance, bearing, angle math, unwrapAngle, m→ft (pure, unit-tested)
src/sensors/types.ts           LocationState, HeadingState
src/sensors/readings.ts        pure validation of raw GPS fixes and compass readings (unit-tested)
src/sensors/useLocation.ts     services check + foreground permission + position watch
src/sensors/useHeading.ts      heading watch (true north, magnetic fallback)
src/sensors/useLocation.web.ts web: navigator.geolocation watch (high accuracy), same contract
src/sensors/useHeading.web.ts  web: deviceorientation (iOS webkitCompassHeading), tap-to-allow
                               on iOS, screen angle added; same contract
src/sensors/headingFeed.ts     latest heading + subscribers: readings reach the views outside React
src/venues/types.ts            Venue extends Coordinates { id, name, evidence }
src/venues/overpass.ts         Overpass query (bounding box), parsing + filtering, instances, fetchVenues
src/venues/venueFinder.ts      pure: cache, refresh and retry policy, nearestVenue (unit-tested)
src/venues/useNearestVenue.ts  React hook: VenueFinder + fetchVenues, dev logs
src/venues/fixtures/           real recorded Overpass responses (Paris, Dublin) for tests
src/audio/useMusic.ts          Music type; native: no music (null, so no sound button)
src/audio/useMusic.web.ts      web: one looping <audio> for /audio/theme.mp3: first tap,
                               foreground only, mute; null if the file can't play
src/ui/compassView.ts          pure: sensor states + destination → distance, needle bearing, notice;
                               dialRotationFor / needleRotationFor (the only place heading meets bearing)
src/ui/useSmoothRotation.ts    SmoothRotation (unwrapped targets, native tracking spring), per-view hook
src/ui/                        CompassScreen, CompassDial, Needle, RefreshButton,
                               SoundButton, theme, formatDistance
public/index.html              web page template (Expo's default + PWA tags + a mobile Safari block)
public/manifest.json           web app manifest (standalone, #101010, icons)
public/apple-touch-icon.png    iOS Home Screen icon; public/icons/: manifest icons;
                               public/splash/: dark launch images (all from the logo or plain)
public/audio/theme.mp3         the music (original placeholder loop; replace the file to change it)
assets/favicon.png             the logo at 48 px (web favicon)
logo/                          the user's original logo (source of every icon; not bundled)
```

Platform code: Metro picks `x.web.ts` over `x.ts` for the web build only. Keep web
differences in those files (today: the two sensor hooks and the music hook) and in
`public/index.html`. Each
web file implements the same contract as its native twin and ends with
`useX satisfies typeof Native.useX` (type-only import), so a signature drift fails the
typecheck. Everything else (geo, venues, view model, screen, animation) is shared.

`public/index.html` (web only; Expo replaces `%WEB_TITLE%`, adds the favicon and the
script; everything in `public/` is copied to `dist/`): page background `#101010` (no white
flash while loading, nor beside the safe areas), `theme-color`, no page pan or rubber-band
(`overflow: hidden` on html too: the turning dial and needle boxes reach past the screen
edges), no landscape text inflation (`text-size-adjust: 100%`), no double-tap zoom, and,
like native, no text selection, callout or tap flash.

PWA (W3), also in `public/index.html`:
- Manifest + `apple-mobile-web-app-capable` (iOS needs it for launch images) + title
  "G-Pass" + `apple-touch-icon`. Since iOS 26, Home Screen sites open as web apps
  anyway; the manifest asks for `standalone`. No `orientation` (landscape is supported).
- Status bar `black-translucent` + `viewport-fit=cover`: the page fills the whole screen
  and the white status bar text sits over the dark page, exactly like the native app,
  whose paddings (top 56, refresh at 58, bottom 40, attribution at 36) already clear the
  status bar and home indicator. So no top/bottom safe-area padding is added (it would
  double them). The sides get `env(safe-area-inset-left/right)` on `#root` (the notch in
  landscape; 0 in portrait). The screen's sizes come from the window, the root's padding
  only shifts the content: the landscape text column absorbs it.
- Launch images: iOS shows white unless an `apple-touch-startup-image` matches the
  device's exact pixel size and orientation (the manifest's `background_color` isn't used
  for it). Plain `#101010` matches the first frame. Unknown future sizes fall back to white.
- No service worker: no offline mode, no caching (user's constraint). Opening the app
  without network shows the system's error page.

`CompassScreen` is presentational. It takes title, label, venue name (or search message),
distance in metres (`null` shows `--- ft`), the heading feed, the needle bearing (`null`
hides the needle unless it spins), a spin flag, the notice, `onRefresh` and `music`
(`null`: no sound button, as on native). The refresh button, the sound button and the OSM
attribution are placed absolutely, so they don't move the layout. The
dial and the needle are sibling `Animated.View`s (needle on top, **not nested**), each
wrapping a memoized SVG in a 200 × 200 box. Each follows the heading feed itself, so
heading readings never re-render anything. `Needle` with a null bearing spins; it stays
mounted from spinning to pointing so the same animation swings onto the destination.

Screen sizes. Portrait (the native app is locked to it): one column; dial =
min(width − 48, 0.52 × height, height − 294). The last term keeps room for the title, a
two-line venue name and the attribution; it only binds below 613 pt of height (iPhone SE
in Safari), never on a phone screen, so native sizes are unchanged. Landscape (web only:
Safari can't lock the orientation): dial on the left at height − 48 (at most half the
width), title and readout centred on the right, attribution centred under them.

Rules:
- Geo, sensor and UI code only ever see a `Venue`. Nothing outside `target.ts` mentions Guinness.
- Dial angle = −heading (`dialRotationFor`). Needle angle = bearing − heading
  (`needleRotationFor` → `needleRotationDegrees`), applied once, to the needle's own view:
  its rotation *is* the on-screen angle. Both springs get identical steps from the same
  readings, so the needle stays locked to the dial even mid-animation (tested).
- Heading readings never go through React state. `useHeading` passes each reading to a
  callback that pushes it into the `HeadingFeed`; its returned state only changes with the
  status or the heading source. GPS fixes do re-render (distance text, needle bearing).
- Animated values live and die with their view: create each `SmoothRotation` inside the
  component that renders it (`useSmoothRotation`), never above it. React Native detaches an
  `Animated.Value` once no view uses it, and detaching stops its tracking spring for good.
- The searching spin also lives in `useSmoothRotation` (`spinning`): every 50 ms the
  target moves 2.25° clockwise (one turn per 8 s) and the same spring blends the steps.
  When the spin ends, the spring carries on from where it is and takes the short way to
  bearing − heading: no jump, no restart, no offset. Never drive the needle with a
  second animation (a separate spinner can't hand its angle over without a jump).
- Smoothing lives only in `useSmoothRotation`. Each new angle is unwrapped with
  `unwrapAngle` (shortest arc, so no 360° spin at north) and written to a target
  `Animated.Value`. A native-driven `Animated.spring` started once *tracks* that target:
  retargeting keeps the spring's position and velocity, all on the UI thread, with no
  stop/restart and no JS round trip per reading. The spring is critically damped
  (stiffness 100, damping 20: no overshoot, 0.2 s behind a steady turn), always comes to
  rest exactly on the latest reading, and is also the noise filter.
  - Don't restart an animation per reading (the M3 linear 250 ms timing did: speed jumps at
    every reading, double the lag) and don't add a JS-side noise gate or deadband (tried:
    it let the dial wander more when still, not less).
  - Don't add a filter that only updates when a new reading arrives. iOS sends a heading
    only after a ≥ 1° change, and Android only after a > 2° change. Once the phone stops
    moving, no more readings come, so such a filter would freeze short of the true heading.
- Sensors: heading starts only after location permission is granted, because iOS
  refuses otherwise. Invalid readings are dropped and the last good one kept (see
  `readings.ts`), and so are fixes older than 2 min (the OS may first hand over a cached
  one when the watch starts). Every subscription is removed on unmount, including one
  that finishes starting after the screen is gone.
- Location runs only in the foreground: `useLocation` stops the position watch when the
  app goes to the background ('inactive' keeps it: permission dialog, Control Center)
  and restarts it on return or on refresh, re-checking services and permission. While
  restarting it keeps the last position (no "Waiting for GPS" flash, heading untouched)
  until the new fix replaces it. It requests permission only while undecided.
- Web sensors (HTTPS only):
  - Location: `watchPosition` with high accuracy, same foreground rule and 2 min fix age
    as native (expo-location's web watch is not used: no high accuracy, errors dropped).
    The browser prompts by itself; a refusal is `denied`, other errors keep the last fix.
  - Heading: iOS Safari's `webkitCompassHeading` (magnetic, relative to the device's top
    edge); elsewhere an absolute `alpha` (heading = 360 − alpha); anything else is
    ignored. The screen angle (`window.orientation` first: iOS's `screen.orientation.angle`
    has had the wrong sign) is added, so the heading is that of the top of the screen in
    any orientation (`headingFromOrientation`, unit-tested, including across 0/360°).
  - iOS sends nothing until the user allows motion & orientation, which can only be
    asked from a tap: state `needsPermission` ("Tap to enable the compass.", needle
    hidden), any tap asks; a refusal is `denied` ("Compass access denied. Tap to try
    again."). Readings that arrive anyway (already allowed) switch to tracking directly.
  - Animation: RN-web has no native driver, so the same tracking spring runs in JS and
    re-renders the two animated views each frame (keeps velocity on retarget, settles
    exactly on the target: checked in Chrome at 60 fps). Don't add a web-specific animation.
- Web music (W4, `useMusic.web.ts`, no library, no Web Audio). Independent of the
  sensors, the venue search and the animation: never wire it into them.
  - One `<audio>` element (`loop`, `preload` auto), created once by the hook and released
    on unmount. Every play/pause goes to it, so sounds never overlap.
  - Browsers, Safari above all, only start sound from a tap. Playback starts on the first
    tap anywhere: a `touchend`/`click` listener in the capture phase on `document`, so it
    runs during the tap, right after the compass's own permission listener on `window`
    (on iOS, the compass tap also starts the music). Don't touch the compass listener for
    it, and never call `play()` before that first tap.
  - Foreground only: pauses when AppState goes to `background`, resumes on `active` if the
    sound is on (an element started by a tap may play again without one). If the browser
    refuses anyway (`NotAllowedError`), the next tap anywhere resumes it.
  - Mute = pause, resume where it was. The state lives in memory: sound on at each
    launch. The sound button calls `toggle` from its press (a click), so unmuting plays
    at once.
  - Errors: a missing file (404), an unsupported format or a failed download fires the
    element's `error`: the hook returns `null`, the sound icon disappears and nothing
    else changes. `AbortError` (paused before it started) is ignored. iOS preloads
    nothing, so there a missing file is only noticed at the first tap.
  - iOS: the volume is the phone's buttons (`audio.volume` is ignored); like any web
    media, the music plays with the silent switch on and pauses other apps' audio.
    `loop` may leave a tiny gap at the loop point with MP3 (encoder padding).
  - Native: no music (it would need `expo-audio`, a new dependency): `useMusic` returns
    `null`, so no sound button and the native app is unchanged.
- `initialBearingDegrees` returns `null` when the two points coincide (bearing undefined).
  Callers must handle it. Never default it to 0, which would mean "north".
- Geo math uses a spherical Earth (mean radius 6,371,008.8 m). Against WGS84 it's within
  0.5% for distance and 0.2° for bearing, which is plenty for this app. Don't replace it
  with an ellipsoidal library.
- Venue search (`venueFinder.ts`): one fixed radius of **3 km**, no expansion. Each fetch
  asks for the box around a **4 km** circle and is refreshed only after moving more than
  **500 m** from where it was made. Within 1 km of that point the user's whole 3 km circle
  is in the cache, so the nearest venue picked from it is the true nearest; beyond that,
  show "searching" or "offline", never a possibly wrong venue. Keep FETCH − SEARCH larger
  than the refresh distance, or results go stale while a refresh is on its way.
- The nearest venue is recomputed from the cache at every GPS fix, so the destination
  switches by itself when another venue gets closer. Heading updates never reach the
  search, and GPS updates only cause a fetch past the 500 m threshold. One request at a
  time. After a failure, wait 15 s, 30 s, 1 min, 2 min, then 5 min between retries,
  whatever the GPS does. A failed refresh keeps the cache while it still covers the area.
- An error is never shown as "no venue". A failed or incomplete answer throws: HTTP error,
  HTML error page (sent with HTTP 200), `runtime error` remark, no answer within 25 s.
  Only a successful answer with no match within 3 km means "No Guinness found nearby".
- Manual refresh (`VenueFinder.refresh`): forget the cache, search again now from the
  latest position ("searching", needle spinning), then restart location for a fresh fix
  (its new position follows the normal 500 m rule). Ignored while a request is out or
  within 10 s of the last manual refresh, so repeated taps do nothing. Automatic refresh
  is independent of it. Back in the foreground, a failed search retries at once
  (`retryNow`) instead of waiting out its backoff.
- Elements are checked again on the device: amenity, evidence, a name, valid coordinates
  (nodes: lat/lon; ways and relations: `center`). Duplicates (same OSM id) are dropped.

## Validated decisions

- **Venue data:** OpenStreetMap through public Overpass instances. No key, no backend.
  Respect fair use: cache results, use the movement threshold, back off after errors.
  Instances (`ENDPOINTS` in `overpass.ts`), tried in order until one answers:
  - dresel.systems (Europe extract, daily data, 4 parallel queries per IP, asks for a
    User-Agent naming the app). Only asked inside a box its data is known to cover
    (lat 37.5–71.5, lon −25–30: has Kaliningrad, Pskov, Istanbul, Reykjavik; not North
    Africa), because outside it would wrongly answer "nothing here".
  - Private.coffee (worldwide, minutely data, "no rate limit", "feel free to use our
    service in any project"). It was down (database error page) during M4.
  - Not overpass-api.de: its policy discourages use by apps.
  The User-Agent is generic (`PubCompass/1.0 (personal non-commercial app)`), nothing
  about the user. Query: a bounding box (faster than `around`), `out center tags`.
  Checked in Paris (M4): dense, well tagged results in the centre, sparse in the suburbs.
- **Candidates:** pubs and bars (`amenity=pub|bar`) with at least one piece of evidence:
  an explicit Guinness reference (e.g. a `brewery` tag containing Guinness), an Irish
  pub tag (`cuisine=irish`, `theme=irish`), or a name containing "Irish" or "Guinness"
  (case-insensitive). Never select generic bars. Don't infer from names starting "O'…".
- **Selection:** the closest valid match always wins, whatever its evidence type.
- **Search radius:** fixed 3 km around the current position (replaces the earlier
  2 → 50 km expansion). The closest eligible venue within 3 km is always the one shown.
- **Searching:** the needle spins slowly (one turn every 8 s) with "Searching for
  Guinness…". **No venue within 3 km:** it keeps spinning, with "No Guinness found
  nearby". A network error or timeout is a separate state ("Network unavailable", needle
  hidden), never shown as "no venue".
- **Heading:** use `trueHeading`. If it's unavailable (`-1`) or not finite, fall back to
  `magHeading`. Known limitations:
  - The magnetic fallback is off by the local magnetic declination: about +1° to +2°
    in Paris, more than 15° in some regions. On Android it's used until the first
    location is known.
  - Magnetometers drift near metal, magnets (including some phone cases), cars and
    indoors, and need occasional figure-8 calibration. Calibration level isn't used:
    on iOS, "0" can mean either inaccurate or invalid, and on Android it starts at 0.
  - Heading is the direction of the phone's top edge, most reliable with the phone held flat.
- **Web heading (user's decision, W1, confirmed W2):** keep the magnetic heading (iOS
  Safari only exposes the magnetic heading). No declination correction for now.
- **Web data:** the Overpass instances answer CORS (`Access-Control-Allow-Origin: *`,
  User-Agent allowed), so the browser queries them directly, as the native app does.
- **Attribution:** "© OpenStreetMap contributors", always shown at the bottom, tappable.
- **Distribution:** Expo Go only, for now. Web: tested through a temporary quick tunnel
  serving the static export only, installable as a Home Screen web app (W3); hosting
  waits for W5 and the user's approval.
- **Music (web, W4):** one looping track (`public/audio/theme.mp3`), on by default,
  started by the first tap, foreground only, a mute icon top-left. No settings, no
  player, web only for now.
- **App identity (user's decision, after W4):** the app is called "G-Pass" everywhere a
  user sees a name: `app.json` `name` (browser title, Expo Go), manifest `name` and
  `short_name`, `apple-mobile-web-app-title` (Home Screen), `target.appTitle` (shown in
  capitals as "G-PASS"). The label stays "Nearest Guinness". Internal identifiers keep the
  old name (`slug` and package name `guinness-compass`, the generic Overpass User-Agent
  `PubCompass/1.0`): nobody sees them, and changing the slug could change how Expo Go
  identifies the project. Icons are the user's logo, scaled unchanged (black
  background, faint rounded frame and all); the native app icon is not part of W3.
- **Dial (option A):** the dial turns with the phone so N/E/S/W stay geographically
  correct: dial rotation = −heading. The red needle points to the venue: needle rotation
  = bearing − heading. Relative to the dial, the needle therefore sits at the venue's
  true bearing.

## Design

A simple, slightly retro compass gadget: intentionally plain, a bit old-fashioned and
functional. Not a luxury or premium navigation app. The compass is the central element.
Portrait only (the web version also has a landscape arrangement of the same elements,
since Safari can't lock the orientation: see Architecture), no menus; the only button is
the small refresh icon.

| Element | Value |
|---|---|
| Background | `#101010` |
| Primary markings and text (ring, main ticks, N/E/S/W, title, venue, distance) | off-white `#E8E5DC` |
| Minor ticks | grey `#6E6C66` (a little brighter than the needle tail) |
| Needle tail | dark grey `#55534E` |
| Small label text ("Nearest Guinness"), attribution, refresh icon | grey `#8C8A83` |
| Needle | elongated diamond. Red `#DB3B32` tip toward the venue, dark grey tail opposite. Red is used only for the needle |
| Typography | Space Mono (SIL OFL, `assets/fonts/` with its OFL.txt), everywhere, including the distance. Space Mono Bold only for N/E/S/W |

Visual weights, in 200-unit dial coordinates (made more substantial at the user's
request after M4; earlier values in parentheses): ring stroke 3.5 (2.2), ticks 2.5 / 3.5
/ 4.5 (1.5 / 2.2 / 2.8) for 5° / 30° / cardinal, needle width 14 (8.4, half-width 7),
N/E/S/W letters 15.6 (13). Refresh icon: 22 pt, top 58, right 20. Sound icon (web): its
mirror, 22 pt, top 58, left 20, same grey, a filled speaker with two waves (on) or a
cross (muted).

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
| 5 | Polish: icon | Walk test: following the needle reaches a real pub |

Status:
- Milestone 0 validated on the user's iPhone (Expo Go).
- Milestone 1 done (`src/geo/`).
- Milestone 2 validated on the user's iPhone. **The visual design is frozen: make no
  visual changes unless the user asks.** (The user asked for heavier weights after M4:
  see Design.)
- Milestone 3 implemented: live GPS and heading, option A dial, smoothing, permission
  and sensor states, with a fixed test destination (removed in M4). Rotation reworked for
  smoothness (native tracking spring, no re-render per heading reading). A first rework nested the needle inside the dial and the needle ended
  up about 90° off on the phone; with the needle back to a sibling view turned by
  bearing − heading it points correctly. **Validated on the user's iPhone (direction and
  smoothness): the heading animation and compass calculations are frozen.** In dev, the
  Metro terminal logs the heading source and sensor errors.
- Milestone 4 validated on the user's iPhone: real venues from Overpass within a fixed
  3 km radius, cache and refresh policy, searching / not found (spinning needle) /
  network states, OSM attribution. In dev, the Metro terminal logs each venue search (matches and time, or
  why it failed).
- MVP finalisation (after M4): foreground-only location restarted on return, manual
  refresh icon, spinning needle while searching that swings onto the venue, heavier dial
  and needle. **The native MVP is validated on the user's iPhone** (design, compass, GPS,
  venue search, loading animation, refresh). The needle keeps spinning when nothing is
  found nearby (user's decision). Committed.
- Web W1 **validated on the user's iPhone** (Safari, through the tunnel): GPS, venue
  search and compass orientation work. Web sensor hooks, tap-to-enable compass,
  screen-angle compensation, temporary `?debug` readout. Also checked in headless Chrome
  with faked sensors: rotations settle exactly (0/90/180/270° screen angles, sweeps
  across north), tap → permission → tracking, refusal notice. Native iOS/Android bundles
  build without any web-only code. Committed.
- Web W2 **validated on the user's iPhone** (design and behaviour approved): debug readout
  removed, page template for mobile Safari, landscape arrangement and short-screen dial
  limit. Checked on the web build in headless Chrome (touch, phone-sized viewports, faked
  GPS / compass / Overpass / page visibility): waiting for GPS, searching with spinning
  needle, found and swing onto the venue, distance updates, automatic venue switch,
  new search only past 500 m, manual refresh (new search + location restart, repeated
  taps ignored), background stops GPS and foreground restarts it, failed search retried
  on return, network error and HTML error page → "Network unavailable", empty answer →
  "No Guinness found nearby" with spinning needle, attribution link, location refused,
  iOS compass allowed / refused. Layout: nothing outside the screen or overlapping at
  iPhone SE to Pro Max and iPad sizes, portrait and landscape; portrait pixel-identical to
  W1 at every phone size of 613 pt or more. Committed.
- Web W3 **validated on the user's iPhone** (installed PWA: logo, standalone mode, GPS and
  compass work; installed from the tunnel with Add to Home Screen): manifest, icons and
  favicon from the logo, standalone
  with black-translucent status bar, side safe areas, dark launch images. Checked in
  headless Chrome: manifest parsed with no errors and no installability errors, every
  icon and launch image served; at full-screen iPhone sizes with each device's safe areas
  (SE to Pro Max, portrait and landscape) nothing leaves the safe area or overlaps, and
  portrait keeps the native sizes. The W2 checks still pass. Not checkable off the
  phone: the launch screen, the status bar and the installed icon.
- Web W4 **validated on the user's iPhone** (music and compass work): background music
  (original placeholder loop), sound icon top-left, web only. Checked in headless Chrome
  with Safari's rule (sound only after a tap), real playback:
  - Nothing plays before the first tap. The compass tap asks for the compass and starts
    the music.
  - It loops. Background pauses it, foreground resumes it where it was.
  - Mute and unmute work, including across background, and muting changes nothing else
    (compass, venue, refresh). One element only, no extra `play()` calls on more taps.
  - A refused resume waits for the next tap. A missing file removes the icon (before the
    first tap, or at it when nothing is preloaded, as on iOS) with the compass and
    search unaffected and no errors.
  - Placement: mirrors the refresh icon and stays clear of the dial and text, Safari and
    Home Screen sizes, portrait and landscape.
  - The W2 and W3 checks still pass. Native bundles contain none of the web audio code.
  - Not checkable off the phone: iOS audio itself (first-tap start, resume after
    switching apps or locking, the silent switch).
- Finalisation after W4 (rename and production preparation): renamed to **G-Pass**
  (logo, design and "Nearest Guinness" label unchanged). The user's test track moved to
  the git-ignored `audio-local/`; the placeholder is back in `public/audio/`. Production
  audit: no localhost URL, no secret, no stray file in `dist/` (a Finder `.DS_Store` in
  `public/` was removed). Checked in headless Chrome on the renamed build: the W2, W3 and
  W4 checks pass; the layout is unchanged apart from the shorter title. Committed; the
  rename is not yet seen on the phone (needs the PWA added again).
