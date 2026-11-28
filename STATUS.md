# LAST STRIKE development status

## GitHub delivery

The repository tracks the game source, runtime assets, licenses, and development tests. Local captures, build outputs, and ZIPs are ignored. GitHub Releases holds the downloadable web build, and GitHub Actions checks pull requests and deploys successful `main` builds to GitHub Pages. The README has the player guide and a map of the systems for future changes.

## Storm and RONIN overhaul — 2026-11-28

The first wave opens with a single Hunter. Subsequent enemies arrive closer together, and wave two mixes Hunter rushes, Gunslinger bursts, and Enforcer ground threats. Clearing wave two immediately starts a 2.6-second storm warning at a fixed entry point. RONIN descends through that gate in wave three. After victory the roof clears for 3.2 seconds before the first endless wave, whose squads rotate through three compositions.

### Gameplay and presentation

- A slash commits one facing across movement, pose, collision, the PixelFX arc, and knockback. Opposing movement brakes during the slash. Releasing movement keeps the last facing, and buffered strikes can turn on their own windup. Pointer aim uses the Phaser camera transform.
- RONIN opens with a close cut and draw dash. At 4 HP it sheds its first stance and introduces two opposing ground pulses. Phase two also contains a reflectable blade wave and a feint that can lead into a second cut. The transition clears active projectiles and cannot be skipped by BREAK overkill.
- The roof gains wind, longer rain streaks, and a crimson sky before and during the duel. Lightning locks a 72-unit column for 1.05 seconds, then can kill the player and deal two damage to enemies. Leave the column or time a dash. A jump alone remains in the column. Two teal fixtures release one 25% BREAK cell each. At full charge or during BREAK, uncollected cells stay on the roof.
- Hunter, Gunslinger, Enforcer and RONIN retain their distinct combat roles. Their silhouettes, windups, and effects distinguish armor, gunfire, lunges, and the boss phase. Warning boundaries remain visible with flashes disabled. Reduced motion disables camera shake and reduces weather motion.
- Audio routes music, rain, and effects through separate gains with headroom. Priority cues have reserved voices, threats use modest stereo placement, and the music briefly ducks around key cues. The storm lowers and filters the battle loop, arrival fades to the RONIN loop, and phase two opens the filter. Victory makes space for a separate cue before the battle loop returns. Both original Ogg files match the pre-overhaul SHA-256 hashes. Existing CC BY 4.0 and PixelFX attribution ships with the build.

### Acceptance and evidence

- All 22 simulation cases passed. They cover both attack facings and a buffered reversal, the complete ordinary run through phase two and on to wave four, cache collection, lightning death and evasion, transition immunity, and recovery. The independent Arybsi QA pass found that ground pulses reached beyond the drawn warning. Both warning boundaries now derive from the projectile parameters. QA independently retested the simulated contact limits on both sides.
- Edge 158 browser smoke covers saves, pause, death and restart, quiet settings, the camera-facing input path, the storm showcase, and the RONIN HUD. The development pass sampled 74.1 FPS in one headless boss scene. A separate four-second scripted scene with seven enemies, BREAK and lightning recorded 300 frames and a 13.4 ms 95th-percentile interval. These measurements are short checks on one machine.
- Staged captures are in `test-results/overhaul/clips/`. The six MP4 files include game audio. True peaks of the five new clips ranged from −17.4 to −11.3 dBTP, measured with FFmpeg. Before-and-after screenshots and the baseline source and build are saved under `test-results/overhaul*`. The supplied checkout has no Git metadata, so the baseline directory provides the source rollback.
- A human playtest, listening on physical hardware, and sustained profiling on a low-end machine are still open. Keep an eye on how quickly players recognize lightning boundaries while learning the different cues in wave two.
- The local distribution is `release/last-strike-overhaul-web.zip` (1,941,038 bytes). Its root entry point, compiled files, both music loops, 12 PixelFX sheets, and the required licenses were verified. Vite still emits a size advisory for the Phaser bundle (397.27 KB gzip).

### Workflow notes

The `game-development` TEAM workflow separated combat integration, design, rendering, audio, and independent QA by responsibility. Native Arybsi Game Designer contributed timings and acceptance tests, Art Director changed fighter and effect drawing, Audio Designer changed the original Web Audio mix, and Game QA & Critic reproduced the ground-wave warning discrepancy. Native sessions intermittently returned HTTP 403 and were retried. The main agent completed integration and release checks.

PixelFX remains the runtime source for the existing combat sprite sheets. Sakuga VFX informed the brief bright core and longer dissipating edge. The local Factory source-practices guide supplied OpenGame Game Feel Craft and Game Audio practices for windup/contact/release and priority mixes, Claude Code Game Studios practices for narrow role ownership, and Ref2Game’s frame and motion comparison. The new storm and fighter passes use in-project Phaser graphics.

### Changed files

| Area | Files |
| --- | --- |
| Rules | `src/combat/run.ts`, `src/config.ts`, `src/entities/player.ts`, `src/entities/enemy.ts`, `src/systems/waves.ts` |
| Graphics and HUD | `src/assets/fighters.ts`, `src/effects/effects.ts`, `src/scenes/roof.ts`, `src/ui/copy.ts`, `src/ui/style.css`, `src/ui/ui.ts` |
| Audio | `src/audio/audio.ts`, `src/audio/music.ts` |
| Checks | `tests/browser.mjs`, `tests/capture-combat.mjs`, `tests/combat.test.mjs`, `tests/overhaul.test.mjs` |
| Docs and build | `README.md`, `STATUS.md`, `BACKLOG.md`, `dist/`, `release/last-strike-overhaul-web.zip` |

## Combat overhaul — 2026-11-28

The update keeps the existing arena and fixed-step rules. It adds three different katana motions with separate swing, contact, block, critical hit, and parry cues. The third attack applies the largest stop and knockback. BREAK slows rain and enemies, briefly distorts the city layers, retains cut traces, and releases damage together after one short simulation stop. Screen contrast and shake follow the existing settings. Only committed enemies with a melee turn can start a regular group attack.

### Asset decisions

- **PixelFX adopted** at commit `5294518ce7c72e48b6100a744596e0acf57f2826`. Exported 12 transparent sheets for Phaser from 11 effects. Source IDs are recorded in `src/effects/pixel-sheets.json`. The export uses the stand-alone draws, trims slow demo timing, and crops the heavy cleave before the preview's ground impact. This preserves the original fighter rig and ensures the game emits impact only on contact. Neither the PixelFX font nor composite demonstrations with stock actors are distributed. MIT and upstream copyright notices are in `public/licenses/`.
- **Sakuga VFX is a visual reference.** Arybsi Factory's design-resource library lists it. The same library contains no PixelFX entry in the checked files.
- **Music adopted.** The battle loop uses Kevin MacLeod's 140 BPM “Club Diver.” RONIN uses the 135 BPM “Harmful or Fatal.” Both are CC BY 4.0. The soundtrack mixes a filtered wave/combo progression with a separate boss crossfade and a sharp BREAK duck. Original effects layer blade motion, metal, and low percussion with pitch and volume variation and a capped voice count. See `public/licenses/Audio-CC-BY-4.0.md` for the cuts, sources, and video attribution.

### Current verification

- 15 simulation tests passed. The ordinary run reached RONIN, observed the feint and all attack patterns, and entered the endless wave after victory. Additional tests cover enemy turns, Hunter movement, Gunslinger bursts, Enforcer guard and shockwave, slash cues, and music mix states.
- The final development round-trip passed in Edge 158. It checked that both licensed loops decoded, live PixelFX sprites, three new showcase setups, restart during BREAK, and persistence. The final RONIN sample reported 72.9 FPS, compared with a 70.3 FPS sample in the previous build on the same machine. These are headless spot checks.
- The production build and the Edge production smoke test passed. The ZIP contains a root index, both Ogg tracks, all 12 PixelFX PNGs, and attribution and license files. The archive is 1,936,348 bytes. Vite still reports its size advisory for the Phaser-containing JS bundle, approximately 393 KB gzip.
- Captures and frame comparisons are in `test-results/combat/`. Five clips include the actual game audio. A frame grid covers BREAK from the implosion through the three attacks to the release. The original reference build is in `test-results/before-dist/`.

### Remaining review

A human playtest should confirm whether the pressure curve and finisher feel right. A speaker/headphone mix review and sustained FPS tests on lower-end hardware are still open. The music combines industrial electronic loops with synthesized taiko-style accents. There is no separately recorded Japanese percussion layer.

## Initial scope and implementation

One 16:9 rooftop arena, one-life survival, local records, Russian and English UI, and a showcase mode. Phaser 4.2.1 renders the game. A dedicated 120 Hz combat simulation keeps player and world timing independent, so BREAK can slow enemies and projectiles while the player remains responsive. The arena uses original layered textures and animated pixel silhouettes. Rain, sparks, and projectiles reuse allocated objects where applicable.

| Phase | Result |
| --- | --- |
| Gameplay foundation | Movement, jump buffer, coyote grace, directional strikes, dash, death and immediate retry |
| Visual foundation | City depth and parallax, rooftop equipment, wet reflections, rain, steam, lightning, traffic, breakable fixtures and animated fighters |
| Combat and BREAK | Parry, reflection, armor, waves, two-phase RONIN, score, combo, deferred simultaneous damage and endless progression |
| Polish | Synthesized music and effects, EN/RU controls and menus, local save, accessibility switches and repeatable showcase scenarios |
| Release preparation | Type check, production build, deterministic simulation and browser tests, screenshots, static-hosting instructions and distributable ZIP |

## Initial release checks

- `npm test` — 10 passing simulation tests. The full-run test drives the ordinary wave rules through every enemy type, sees all three RONIN patterns, defeats the boss, and verifies the first endless reinforcement. Other tests cover both slash facings, reach, air attacks, jump and attack buffering, dash invulnerability, early and successful parries, bullet reflection, armor, BREAK resolution and cleanup, fair spawns, and combo expiry.
- `npm run build` — type check and production build passed. Vite emitted a size advisory for one ~1.43 MB JavaScript bundle, ~388 KB gzip. Phaser accounts for most of it.
- `npm run test:browser` and production mode — exercised menu controls, language and volume persistence, camera shake and flash switches, pause and blur, scoring, death and retries, BREAK, the RONIN scenario, HUD toggling, 16:9 scaling, and isolation of showcase saves. No browser console errors reported.
- The final development smoke test sampled 70.3 FPS during the RONIN scenario in headless Edge. This is a spot measurement on the development machine.
- `npm audit` — npm reported zero advisories after updating Vite to 7.3.8.
- The production ZIP is 393,345 bytes. Its entries were checked for a root index, relative JS and CSS paths, and the Phaser license.

## Remaining checks

Full-run balance was verified by simulated inputs. Independent human playtests of timing and difficulty, cross-browser testing beyond Edge/Chromium, sustained profiling on ordinary laptops, and an audio mix review on physical playback hardware are still open. Desktop keyboard and mouse are the target input devices. The app has been prepared for static hosting and has not been published.
