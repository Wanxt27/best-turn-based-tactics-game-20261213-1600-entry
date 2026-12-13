# BARISAN REMBULAN — Tactics of the Moonlit Archipelago

[![make.fun competition](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Wanxt27/best-turn-based-tactics-game-20261213-1600-entry/rank.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Wanxt27/best-turn-based-tactics-game-20261213-1600-entry/reward.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game in the browser: six moonlit militia —
Pendekar (moon blade), Penombak (spear warden), Pemanah (longbow scout),
Peramu Api (fire brewer), Tabib (herb healer) and Penunggang (horse rider) —
hold split gates, misty rice terraces and an eclipse shrine against raiders.

## How it plays

- **Grid tactics with real terrain.** Teak forest gives +2 defence and 20%
  dodge, hills stretch bows and fire pots to range 4, rice paddies slow
  everyone, rivers block (bridges cross), and split gates / shrine steps
  mend 4 HP a round. Movement is Dijkstra over terrain costs; enemies block
  passage, allies can be passed through.
- **Forecast before you commit.** Hover any raider to see hit chance, the
  damage band, crit chance, whether the strike likely kills, and what the
  counterattack will cost you — and why a shot missed (terrain cover).
- **Abilities that combine.** Crescent Sweep hits every adjacent raider,
  Piercing Thrust spears through a line, Arrow Rain volleys a 3×3, the Fire
  Pot splashes and burns, Mending Light heals the whole line, and a Full
  Charge after riding 3+ tiles strikes at 150%. All on cooldowns.
- **An enemy that thinks.** Raiders score every destination and target —
  kills, wounded and fragile targets, the healer, splash value, counter
  risk, terrain, and advancing — then move and strike in speed order.
- **Campaign + skirmish.** Three hand-built battles (the Lantern Gate, the
  Misty Terraces with round-3 reinforcements, the Throne of the Eclipse
  with a boss), star grades against par, XP and levels that persist across
  the campaign, three difficulties, and a procedural skirmish map.
- **Feel.** Animated movement along the previewed path, lunges, arcing
  arrows and fire pots, damage floaters, phase banners, a battle log that
  explains every hit, miss and counter, and procedural gamelan-flavoured
  WebAudio (M to mute). Keyboard and mouse: Tab cycles units, arrows +
  Enter command, E ends the turn, Esc undoes a move, H help, P pause.

## Layout

- `game/index.html` — page, HUD panels, turn-order strip, forecast card
- `game/src/data.js` — classes, terrain, missions, difficulties
- `game/src/engine.js` — movement, ranges, forecast, combat, enemy AI
- `game/src/render.js` — canvas terrain and procedural unit silhouettes
- `game/src/audio.js` — procedural WebAudio sfx, no audio files
- `game/src/main.js` — battle flow, input, campaign, overlays
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`

Static files only, no build step, no network requests. Open
`game/index.html` in desktop Chrome (or serve `game/` with any static
server) and play.

MIT licensed — see `LICENSE`.
