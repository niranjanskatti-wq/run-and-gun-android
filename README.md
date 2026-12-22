# Run & Gun — Stage 1 Jungle (Android)

A retro 2D arcade run-and-gun action game built for Android landscape using **TypeScript + HTML5 Canvas 2D + Vite**, pure **Web Audio API 8-bit chiptune & SFX**, baked procedural pixel art, and glossy red multi-touch arcade controls. Zero external image or audio assets.

## Play & Download

- **Instant Play (Android / Desktop):** Download `run-and-gun-playable.html` from the **Releases** page and open it directly in Chrome.
- **Full Build Archive:** Download `run-and-gun-android-web.zip` from **Releases**.

## Local Development

```bash
npm install
npm run dev      # Dev server (port 5173)
npm run build    # Type-check + production bundle in dist/
```

Append `?debug=1` to inspect hitboxes, hurtboxes, aim sightlines, and FPS/state telemetry.

## Controls

- **Android Touch:** Glossy red joystick (8-way move/aim, `Down` for prone/dive), Burst button (**Fire**), Leap Arrow button (**Jump** / `Down + Jump` drop-through), top-left metallic **Pause** button.
- **Keyboard:** `WASD` / Arrow Keys, `J` / `Z` (Fire), `K` / `X` / `Space` (Jump), `Esc` / `P` (Pause), `Enter` / `Space` (Start / Retry).
- **Gamepad:** Left stick / D-pad, `A/Cross` (Jump), `X/Square` or `B/Circle` (Fire), `Start` (Pause / Confirm).
