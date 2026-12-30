# Radio Klassik

Classical radio on a map: pick a station from **Google Maps**, stream via [Radio Browser](https://www.radio-browser.info/). Built with **Vite**, **React 19** and **TypeScript**. The interface is one phone-wide column, also on a desktop screen.

**Live:** [https://iwjong.github.io/radio-klassik](https://iwjong.github.io/radio-klassik)

## Features

- **Map**: a flat line map (red sea, land one step off the red, pale borders and names, full white only for the stations) drawn with a Google Maps JSON style. Each station is a square. The selected one shows its name, and the composer and work when the stream sends them.
- **Station check**: the browser opens every stream once and remembers the answer (`src/lib/streamHealth.ts`). A solid square is on air, an empty square is not checked yet, a small faint square is off air. Off-air stations lose their bold, are sorted last, and skipped by previous and next. An answer is kept for a day when the stream played and for six hours when it did not.
- **Player**: a dock above the tab bar with play or pause, previous and next. Tap the station name for details, volume and the station website. HLS streams play through [hls.js](https://github.com/video-dev/hls.js) where the browser cannot play them. A stream that stays silent for 15 seconds is marked off air. Lock screen and headset buttons work through the Media Session API.
- **Start station**: the app opens tuned to the station heard last. The first time, that is KBS Classic FM (`START_STATION_ID` in `src/lib/curatedStations.ts`). Where the browser wants a tap before sound, it waits on the play button.
- **Tuning sound**: quiet filtered noise from [Tone.js](https://tonejs.github.io/) while a stream opens (`src/lib/tuner.ts`). It can be switched off in About.
- **Stations**: search by name, country, code or tag; recently played; all stations by country. Recents and check results persist in `localStorage` under the Zustand key `radio-klassik-v1`.
- **About**: credits and licences, settings (tuning sound, plain HTTP streams), a button to check all stations again, keyboard shortcuts, and a music quote.
- **Quote pool page**: `quote-generator.html` (shuffle, copy quote, copy as TS array); linked from About.
- **Design rules**: one stylesheet, `src/index.css`. Two colours (white on red), 1 px lines, square corners, one typeface (Schibsted Grotesk, SIL OFL 1.1), no shadows or gradients. Icons are [Phosphor](https://phosphoricons.com/).
- **Logo**: a radio whose speaker is a globe, hatched in white on red (`src/assets/logo.svg`, shown in About). The home screen icons in `public/icons/` are renders of it. `public/favicon.svg` is the same radio in bold strokes, so it reads at 16 px.

## Quick start

```bash
npm install
npm run dev
```

Create **`.env.local`** in the repo root:

```bash
VITE_GOOGLE_MAPS_API_KEY=your-key-here
```

Without a key, the map shows a short notice; the player and the Stations list still work.

## Scripts

| Command | Description |
| ------- | ----------- |
| `npm run dev` | Dev server (HMR) |
| `npm run build` | Typecheck + production build → `dist/` |
| `npm run preview` | Serve `dist/` locally |
| `npm run lint` | ESLint |
| `npm run test` | Vitest |

## Google Maps (short)

Enable **Maps JavaScript API**, set billing, and restrict the key to your origins if needed. Loader and map options live in `src/components/map/GoogleMapBackground.tsx` and `src/components/map/googleMapStyle.ts`. Optional: `VITE_GOOGLE_MAPS_MAP_ID` for a future vector / Advanced Marker setup.

Full Pages deploy, referrer patterns, and key setup: **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** (includes [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) and the `VITE_GOOGLE_MAPS_API_KEY` repo secret).

## Station catalogue

`src/lib/radioBrowser.ts` queries Radio Browser mirrors, scores classical signals, filters obvious non-classical noise, and prefers healthy HTTPS streams where possible.

## Keyboard

`Space` play/pause · `←` `→` station · `↑` `↓` volume · `/` or `S` search · `L` stations · `Escape` back to the map.

## License

MIT. Radio Browser and each broadcaster’s streams remain under their respective terms.
