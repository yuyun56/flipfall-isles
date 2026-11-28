# Flipfall Isles

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/yuyun56/flipfall-isles/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/yuyun56/flipfall-isles/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

An original first-person voxel sandbox for the browser, built only with Freebuff for the make.fun bounty "Make Minecraft (with a twist!)" — [bounty page](https://make.fun/bounty/make-minecraft-01).

Mine and place blocks on a floating island — then press **F** to flip gravity and fall *up* to a second, upside-down island. Reach the crystal shrine on the underside, take the Sky Crystal, and make it back to complete the sortie against the clock.

- Static files under `game/` — open `game/index.html` in desktop Chrome, no network needed (`node serve.ts` serves it locally).
- `main.ts` copies `game/` and `screenshots/` to the output and writes the dossier with the kit's `buildDossier`.
- MIT licensed.
