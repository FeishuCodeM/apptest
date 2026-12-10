# CyberSnake 3D

A complete neon 3D Snake arcade game, built with React, TypeScript, Vite and Three.js. No backend, external assets or audio files are required; Google Fonts are optional and have system fallbacks.

## Run

Node.js 22+, npm 10+:

```sh
npm ci && npm run dev
```

Production: `npm run build && npm start` (port 3000). Tests: `npm test`.

## Play

- Arrow keys / WASD: board-relative movement, even in chase view.
- Space (hold): turbo; release to recharge. Enter: start or restart.
- C: isometric / chase / overhead camera. P / Esc: pause. M: mute.
- Mobile: swipe the arena or use the direction pad and hold BOOST.
- Classic: walls and self collisions end the run. Portal: edges wrap.
- Food: +10 and one segment. Gold: +50. Pickups within five seconds build a multiplier up to x4.
- Shield (blue): absorbs one collision, up to 18 seconds. Slow (purple) and magnet (cyan): eight seconds. Magnet collects food within three cells.
- Powers spawn every nine seconds (first at eight); gold every sixteen (first at twelve). Collect before their rings expire.
- Best score, recent runs, theme, camera and sound preferences stay in localStorage. Storage failures do not prevent play.

The title screen runs an animated demonstration. Simulation time freezes while paused or backgrounded. Pooled instanced meshes, bounded particles and resource disposal prevent per-restart GPU allocation.

`window.cyberSnakeSnapshot()` returns a cloned, read-only diagnostic snapshot for browser acceptance tests. It cannot change game state. Engine tests cover collisions, buffering, pause, powers, timers, scoring and reset.

## Deployment

Build, commit, start the production preview on an unused port, then register that port as a Devin App. Later versions must use a different port from the live version. No secrets or network API calls are needed.
