# LAST STRIKE

**One blade. One life. No second chances.**

A pixel-art survival game by **Arybsi Studio**. Parry gunfire on a rain-soaked rooftop, mark enemies while time slows, and survive the storm that brings RONIN.

[Play in browser](https://artemcrytw-sketch.github.io/last-strike/) · [Download web build](https://github.com/artemcrytw-sketch/last-strike/releases/latest/download/last-strike-web.zip) · [Release notes](https://github.com/artemcrytw-sketch/last-strike/releases/latest)

![RONIN emerges on a rain-soaked rooftop under a crimson sky](docs/media/ronin-arrival.png)

## Download and play

The web build targets desktop browsers with a keyboard and mouse. Audio starts after the first interaction. You can reduce flashes and camera shake in Settings, and your best score and preferences are saved in your browser.

To run the downloaded ZIP locally, extract it and start a static server in the extracted folder. If you have Python installed, run `python -m http.server 8080 --bind 127.0.0.1` and open [localhost:8080](http://localhost:8080). Windows can also use `py` in place of `python`. For static hosting, upload the extracted files with `index.html` at the root.

## Controls

| Action | Input |
| --- | --- |
| Move | A / D or ← / → |
| Jump | Space |
| Slash | Left mouse button or J |
| Parry | Right mouse button or K |
| Dash | Shift |
| BREAK | Q when fully charged |
| Restart | R |
| Pause | Escape |

Mouse attacks turn toward the click. Keyboard attacks use movement or the last facing direction. A swing holds that facing until the next action. The player can advance with the swing, turn for the next strike, or cancel into a dash when available. Blur pauses an active run.

## Combat

- A single unavoided hit ends the run. Slash on the ground or in the air, chain up to three strikes, and dash through danger within the invulnerability window.
- Parry just before an incoming attack lands to stun the enemy or reflect a projectile. An Enforcer takes extra damage from a counterattack after a parry.
- Kills, combos, and parries charge BREAK. During BREAK the player keeps their speed while enemies and bullets slow down. Slashes mark targets and apply the accumulated damage together at the end.
- HUNTER retreats after a miss and alternates quick rushes with jumps across the lane. GUNSLINGER fires bursts and repositions. ENFORCER guards the front and sends out a low shockwave on a miss. The second wave mixes these roles and brings the first lightning strikes.
- Slash a teal rooftop cache and walk over the dropped cell for 25% BREAK. When lightning marks the floor, leave the full column or lure a foe into it. A jump stays inside the column. A timed dash can carry you through the strike.
- Clearing wave two brings a brief storm warning before RONIN enters at the marked side. Bait its slash or draw dash to create a counter opening. In phase two, jump the ground waves, parry the blade projectile, and watch the feint for a follow-up cut. Victory clears the hazards, restores the battle music, and opens endless waves after a short breather.
- The result records score, survival time, kills, wave, perfect parries, and BREAK kills. Best score and audio, language, flash, and shake settings are stored in the browser.

## Showcase

Open the [Showcase](https://artemcrytw-sketch.github.io/last-strike/?showcase=1) and select **Play**.

| Key | Setup |
| --- | --- |
| 1 | Charged BREAK against three enemies. Step into range and mark several targets. |
| 2 | Full RONIN fight with BREAK charged. |
| 3 | Perfect parry setup. Wait for the Hunter's windup, then parry just before contact. |
| 4 | Combo setup. Walk into the group while chaining slashes. |
| 5 | RONIN's final opening. Strike to show the defeat and victory animations. |
| 6 | Storm warning, full RONIN entrance, and the route into endless waves. |
| H / R | Toggle HUD / repeat the selected setup. |

Showcase results leave the regular leaderboard record untouched.

## Develop

Requires Node.js 22.18+ and npm. Clone this repository and run:

```sh
npm ci
npm run dev
npm test
npm run build
```

| Area | Start here |
| --- | --- |
| Attack timing, parry, BREAK, collisions and hazards | [Combat rules](src/combat/) and [configuration](src/config.ts) |
| Player input rules, enemy behavior and wave progression | [Entities](src/entities/) and [waves](src/systems/waves.ts) |
| Rooftop, effects and menus | [Scene](src/scenes/roof.ts), [art](src/assets/), [effects](src/effects/), and [UI](src/ui/) |
| Sound and music transitions | [Audio](src/audio/) |
| Current work and next tests | [Status](STATUS.md) and [backlog](BACKLOG.md) |

For bugs and suggestions, open an [issue](https://github.com/artemcrytw-sketch/last-strike/issues/new). Include your browser and a short reproduction, or a clip if it helps. For a gameplay change, describe the intended player behavior and run the simulation and build checks before opening a pull request.

## Verification

- [GitHub Actions](https://github.com/artemcrytw-sketch/last-strike/actions) runs the simulation tests and production build for pull requests. Successful builds from `main` update the web demo.
- `npm test` exercises the TypeScript combat simulation, including a complete input-driven run through RONIN.
- `npm run test:browser` starts a temporary Vite server and runs the desktop flow in Playwright. On Windows it uses installed Edge when available. Elsewhere run `npx playwright install chromium` first, or set `LAST_STRIKE_BROWSER` to a Chromium executable.
- After `npm run build`, set `LAST_STRIKE_RELEASE=1` in your shell and rerun `npm run test:browser` for the production files. Set `LAST_STRIKE_RESULTS` to choose the screenshot folder. A saved build can be tested with `LAST_STRIKE_BUILD`.
- Run `node tests/capture-combat.mjs` with Edge or Chromium and ffmpeg installed to record combat, the storm arrival, and game audio. When present, the immediate pre-overhaul build in `test-results/overhaul-baseline/dist/` is used for comparison. Output defaults to `test-results/overhaul/clips/`.
- Results and remaining checks are recorded in [STATUS.md](STATUS.md).

## Package a build

After `npm run build`, serve `dist/` with `npm run preview` to check the production build. For a GitHub release, attach the contents of `dist/` as `last-strike-web.zip` with `index.html` at the archive root. Include `assets/`, `audio/`, `fx/`, and `licenses/`. The game uses relative URLs, so the same output can be served from a GitHub Pages subdirectory or uploaded as an [itch.io HTML game](https://itch.io/docs/creators/html5).

## Source and credits

Phaser owns the canvas, renderer, and scene loop. Combat runs in fixed steps in `src/combat/`, player and enemy behavior in `src/entities/`, and progression and saves in `src/systems/`. The rooftop and fighters are generated from original artwork code in `src/assets/`. Rain ambience and combat sounds use original Web Audio synthesis. The UI uses system fonts.

“Club Diver” and “Harmful or Fatal” by Kevin MacLeod supply the battle and RONIN music. Both tracks are CC BY 4.0. The game ships edited loops and fades between them as the storm approaches, the duel intensifies, and the roof clears. Use the credit line and original track links in the description of gameplay videos. [Music credits and license](public/licenses/Audio-CC-BY-4.0.md)

Selected PixelFX effects were recolored and rendered offline at revision `5294518ce7c72e48b6100a744596e0acf57f2826`. Phaser plays the resulting PNG sheets with the gameplay's pivots, direction and timing. See `tools/export-pixelfx.mjs` for the export parameters. [PixelFX source](https://github.com/patch-gg/pixelfx/tree/5294518ce7c72e48b6100a744596e0acf57f2826) · [MIT license](public/licenses/PixelFX-MIT.txt) · [Upstream notices](public/licenses/PixelFX-NOTICE.md)

Phaser 4.2.1 is included under MIT. Its original license is included in the repository and distributed archive. [Phaser license](public/licenses/Phaser-MIT.md)

Art and motion references include the high-contrast combat of [Katana ZERO](https://www.youtube.com/watch?v=9TpUyq8Ms1I), the readable time distortion of [SUPERHOT](https://superhotgame.com/), and the short crescents, impact bursts, and smoke silhouettes of [Sakuga VFX](https://github.com/finktheartist/sakuga-vfx). These are reference sources only.
