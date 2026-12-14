# Star Viper

A 3D side-scrolling space shooter through a neon prism nebula to the Warp Gate, by Philip Brocoum.

[![Star Viper screenshot](screenshot.png)](https://stedwick.github.io/star-viper/)

## Play in a browser

- **[GitHub Pages](https://stedwick.github.io/star-viper/)**
- **[itch.io](https://stedwick.itch.io/star-viper)**
- **[Spawn](https://www.spawn.co/@stedwick/star-viper)** (`spawn` branch)
- **[CrazyGames](https://developer.crazygames.com/games)**

Fly with `↑ ↓ ← →` / `W A S D` and hold `Space` (`Z`/`J`) to fire twin plasma lasers, or drag with mouse/touch to steer and auto-fire. Press `P` / `Esc` to pause and `M` to mute sound and the built-in 16-bit synthwave soundtrack.

## Local development

```bash
npm install
npm run dev
```

- `npm test` — Run unit tests for level geometry and wave schedule
- `npm run build` — Type-check and build static web bundle in `dist/`
- `npm run build:crazygames` — Build with CrazyGames SDK v3 in `dist-crazygames/`
- `npm run package` — Run tests, build both targets, and package verified zips in `release/`
