# Bae Runner and Friends

Bae Runner and Friends is a single-player endless runner set in a neon city. The course crosses seven areas, from sloping rooftops and skybridges to a flood canal, garden terraces, a rail yard, and a reactor ridge. Jump over barriers and spikes, slide under drones, and collect Energy as the pace increases.

The game runs in the browser with React, strict TypeScript, Vite, Tailwind CSS, Canvas 2D, and Web Audio. The production files can be hosted on a static web server. The game does not require accounts, API keys, or a backend.

## Run locally

Use Node.js 22 LTS and npm.

```sh
npm ci
npm run dev
```

Open the URL shown by Vite. Use `npm run build` to produce the static site in `dist/`, and `npm run preview` to play that production build locally.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Start | `Space` on the home screen | **Start run** |
| Jump | `Space` or `Arrow Up` | Tap **Jump** |
| Slide | Hold `Arrow Down` | Hold **Slide** |
| Use equipped tool | `E` | Tap the tool icon between Jump and Slide |
| Pause or resume | `P` or `Escape` | Pause button or **Resume run** |
| Restart | **Restart** from pause or **Run again** after a crash | Same buttons |

The score is based on distance, with 25 bonus points for each Energy gem. A collision ends the run unless the Hover Bike shield absorbs it. Pause freezes physics and scoring. Switching away from the game pauses an active run.

## Local progress

Choose a runner name on your first visit. **Leaderboard** displays the 10 highest-scoring completed runs on this device. Equal scores are ordered by Energy collected, then by the earlier finish time. **Run history** displays the 30 most recent completed runs. **Settings** lets you change your name for future runs, toggle sound, and reset local progress after confirmation.

Each gem collected adds one Energy to your balance when the run finishes. The **Energy Store** unlocks gear. In the **Garage**, select one vehicle and one tool for the next run. Each equipped tool can be activated once per run.

| Item | Energy | Effect |
| --- | --- | --- |
| Neon Skateboard | 15 | Jump higher |
| Neon Street Board and Amber Longboard | 15 each | Jump higher |
| Hover Bike | 40 | Absorb one collision each run |
| Drift Coupe and Rally Buggy | 45 and 50 | Standard controls |
| Electric Cafe Racer and Electric Dirt Bike | 30 each | Standard controls |
| Freestyle BMX and Road Racing Bike | 18 each | Standard controls |
| Energy Magnet | 20 | Pull in nearby gems for 5 seconds |
| Slow-Mo | 25 | Run at 55% speed for 3 seconds |

The profile is stored under `bae-runner-and-friends:profile` in LocalStorage for the current site origin. It retains valid records when part of the stored data is malformed and restores defaults when the profile cannot be read. If writing is blocked, changes remain available in the open page and a message explains that they cannot be saved. A local development URL, production preview, and deployed site can each have a separate profile because they use different origins.

## Project layout

| Path | Contents |
| --- | --- |
| `src/game/course.ts` | Route sections and terrain elevations |
| `src/game/world.ts` | Delta-time simulation, obstacle patterns, scoring, and collision rules |
| `src/game/engine.ts` | Canvas setup, responsive viewport, and the animation loop |
| `src/game/render.ts` | Procedural cityscape, characters, hazards, and particle effects |
| `src/game/ride-art.ts` | Shared sprites for vehicle previews and gameplay |
| `src/game/audio.ts` | Synthesized effects and audio lifecycle |
| `src/data/profile.ts` | Local profile, validation, history, and ranking |
| `src/ui/` | React game screens, keyboard and touch input, scores, and settings |
| `src/styles.css` | Responsive styling and Tailwind CSS import |
| `scripts/browser-test.mjs` | Production smoke tests using Playwright and Chromium |

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:browser
```

The browser check uses an installed Chrome or Edge on Windows. On other platforms, or for a custom installation, set `BAE_BROWSER_PATH` to the full path to a Chromium executable. You can also install Chromium with `npx playwright-core install chromium`. The check serves `dist/` on a temporary loopback port and saves home and game-over screenshots to `test-results/`.
