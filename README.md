# Carom

**Neon paddle duel** for the browser. Two paddles, a spinning ball, and mid-field
obstacles — shape shots with spin, bank them off the gold bars, and reach 11 first
(win by 2).

## Modes

| Mode | Description |
| --- | --- |
| **SOLO** | Human (left) vs AI (right) |
| **VERSUS** | Local two-player on one keyboard |
| **GYRE** | Solo rules with swaying, rotating obstacles |

## Install

```bash
npm ci
```

Requires Node.js and npm. Dependencies (including Playwright’s Chromium, used only
for verification) are declared in `package.json`.

## Development

```bash
npm run dev
```

Opens a Vite dev server. Open the printed local URL in a browser.

## Production build

```bash
npm run build
```

Emits a static site into `dist/` (`dist/index.html` is the entry). Serve that
directory with any static file server, for example:

```bash
npx serve dist
# or: python -m http.server -d dist 4173
```

## Controls

| Context | Keys |
| --- | --- |
| Menus / pause / match-over | `↑` `↓` or `W` `S` — move · `Enter` / `Space` — confirm · `Esc` — back |
| Solo / Gyre | `W` `S` or `↑` `↓` — left paddle |
| Versus | P1: `W` `S` · P2: `↑` `↓` |
| In match | `Esc` / `P` — pause · `M` — mute |

## Stack

TypeScript, Vite, Canvas 2D. Fixed-timestep physics (120 Hz), Web Audio blips
(optional, unlocked on first interaction). No backend, no runtime network.
