# Pocket Prospector

A small browser mining game. Open `index.html` locally or play the published site:
https://anexoticnarwal.github.io/PocketProspector/

## Controls

- **Desktop:** A/D or left/right to move and drill sideways, S/down to drill below, E to use a nearby station, and Space/W/up to use thrusters after buying one.
- **Touch:** Use the on-screen drill pad and action buttons. Open Settings to enable touch vibration or swap the controls for left-handed play.
- **Progress:** Mine ore, return to the surface smelter to sell it, then use the garage and supply depot to prepare for deeper trips. Progress is saved in this browser.

## Publishing

GitHub Pages is configured to publish the repository root from `main`. Merging a change into `main` triggers GitHub Pages' branch-based build and deployment. The former Actions workflow has been removed because it targeted a feature branch and expected Pages to be configured for Actions instead.

Run the local regression tests with:

```sh
node --test tests/*.test.js
```
