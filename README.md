# Full Steam (formerly Steamers Crew Training) — Mobile App (mb-mobile-training)

React Native / Expo mobile app for athletes, parents/guardians, and coaches to consume
training programs from the Magic Board cloud services API.

This is one of three sibling repos under `training-apps/` (see the root `CLAUDE.md` one
level up for shared context: the common Cognito user pool, cross-repo gotchas, etc.).

## Where to look

- **[`docs/WIKI.md`](docs/WIKI.md)** — current-state reference: architecture, the full
  auth flow (native sign-up + hosted-UI sign-in), config, screens, API integration,
  build/run instructions, testing status, and known gotchas.
- **[`docs/ROADMAP.md`](docs/ROADMAP.md)** — future/desired work not yet built (push
  notifications, analytics, deep linking, achievements, testing, etc.), with rationale
  and acceptance criteria per item.

## Quick start

```bash
npm install
npm start          # expo start — press i for iOS simulator, w for web
```

Requires `mb-cloud-services` (the backend) running locally on `:3050`. See
`docs/WIKI.md` for full setup, OAuth configuration, and troubleshooting.

## Brand assets (interim)

Sources live in `mb-operating-system/requirements/initiatives/branding/source/assets/`. These files are placeholders until the final artwork lands; BR-S20 replaces them.

| File | Source | How it was made | Status |
|---|---|---|---|
| `assets/brand/mark.png` | `app-icon.png` | copy | interim (BR-S20 replaces) |
| `assets/brand/mascot.png` | `mascot-full.png` | resized to 600 px tall | interim (BR-S20 replaces) |
| `assets/icon.png` | `app-icon.png` | 1024x1024, transparent corners flattened onto `#050505`, no alpha, palette-optimised | interim (BR-S20 replaces) |
| `assets/adaptive-icon.png` | `app-icon.png` | 1024x1024 `#050505` canvas, icon scaled into the central 61% (Android safe zone), palette-optimised | interim (BR-S20 replaces) |
| `assets/splash.png` | `mascot-full.png` | 1024x1024 `#050505` canvas, whole mascot inside the central circle (Android 12+ masks the splash to a circle), palette-optimised | interim (BR-S20 replaces) |

## Fonts and licences

The app bundles three typefaces (no network fetch), loaded with `expo-font` while the native splash is held:

| Role | Family | Weight | Package |
|---|---|---|---|
| Display | Big Shoulders Display | Black (900) | `@expo-google-fonts/big-shoulders-display` |
| Label | Barlow Condensed | SemiBold (600) | `@expo-google-fonts/barlow-condensed` |
| Body | Barlow | Regular (400) | `@expo-google-fonts/barlow` |

All three are licensed under the [SIL Open Font License 1.1](https://openfontlicense.org); each package carries its `LICENSE_FONT`. Roles live in `src/constants/Typography.js`.

## License

Proprietary - Magic Board, Inc.
