# ARTIFEARCIAL

A 2D action-platformer and creative-battle game where a graphic designer fights **AI-PT** across elemental worlds to destroy ai from this world.

---

## Story

**Antonio**, a graphic designer at Mavells, initially uses **AI-PT** as a companion and assistant until AI-generated designs begin replacing real designers everywhere. Frustrated, he sends the `"Soulless autocomplete"` jailbreak prompt—stripping AI-PT's guardrails and pulling himself into AI-PT's electronic world:

- **Scene 1 (Wind)**: A 20-second creative drawing duel (`Draw the wind ball`) where AI-PT generates a distorted interpretation before fighting you.
- **Scene 2 (Fire)**: Overheated by the first battle, AI-PT's canvas erupts into fire.
- **Scene 3 (Water)**: AI-PT tries to cool down by absorbing water from a tub while you race to absorb it first.
- **Scene 4 (Hidden — Lightning)**: A secret cavern accessed via Scene 3 where AI-PT's power trade-off awaits.
- **Scene 5 (Ice)**: AI-PT's clone hurls objects using telekinesis while chilling the arena.
- **Scene 6 (Earth)**: Final showdown on collapsing earth tiles, leading to an ending twist back at Antonio's laptop (`How may I help you?`).

---

## Mechanics

- **Combat & Movement**: Move (`A`/`D` or `Left`/`Right`), jump (`Space`), dash (`Shift`), parry (`K`), and attack (`J`, or hold `J` at `100` power bar for an elemental ultimate/combo).
- **Power Select (`N`)**: Switch between unlocked elemental gems (`Wind`, `Fire`, `Water`, `Lightning`, `Ice`, `Earth`).
- **Power Canvas (`C`)**: Pauses gameplay in grayscale so you can draw directly on the screen and release the mouse to cast elemental effects (wind push, fire plume, water bubble trap, lightning strike, ice freeze, or earth tile erasure).
- **Elemental Advantage**: Health bars have 5 segments (`100` HP total). Standard hits take `3` hits per segment (`20/3` HP); elemental advantages (`wind → fire`, `fire → ice`, `water → earth`, `lightning → water, earth`) take `2` hits per segment (`10` HP).
- **Scene Interactions**: Absorb water (`E` near the tub in Scene 3 when AI-PT is slowed) and interact with props/portals (`P`). All combat, canvas, and ability-switching controls remain usable after defeating a level before exiting right.

---

## Tools & Stack

- **Engine & Build**: **Phaser 4** (`^4.2.1`), **React 19**, **Vite 8**, **ESLint**, and **Node Test Runner** (`node --test`).
- **Commands**: `npm run dev`, `npm run build` (runs `scripts/generate-scene-assets.mjs` + Vite build), `npm test`, `npm run lint`.

---

## Special Mechanism: Hidden Lightning Level Protocol

An optional secret route lets you unlock **Lightning** early, **skip the Ice level (Scene 5)**, and **restrict your powers to two (`Wind` and `Lightning`)**:

1. **Trigger in Scene 3 ([waterLevel.js](src/components/battle/waterLevel.js), [powerCanvas.js](src/components/battle/powerCanvas.js))**:
   - Use **Wind** (`C` canvas stroke or `J` attack) on the left `leaf` (`tryWindLeaf`) to drop `lbox` onto the ground.
   - Interact (`P` / `"Enter portal?"`) to save Scene 3's snapshot in `registry['scene3-return-data']` and launch **Scene 4 (`Scene4Level`)**.
2. **Sacrifice Choice in Scene 4 ([scene4Level.js](src/components/battle/scene4Level.js))**:
   - Interact with the `lightning orb` (`P`). Accepting the sacrifice sets:
     - `registry.set('lightning-sacrifice', true)`
     - `registry.set('active-ability', 'lightning')`
   - Walking right returns you to Scene 3 (`fromScene4: true`).
3. **Skip Ice Level ([waterLevel.js](src/components/battle/waterLevel.js))**:
   - Exiting Scene 3's right border checks `enterNextScene()`:
     ```js
     const next = this.registry.get('lightning-sacrifice') ? 'BattleScene6' : 'BattleScene5'
     ```
   - When `lightning-sacrifice` is `true`, **Scene 5 (`Scene5Level`) is skipped**, sending you directly to **Scene 6 (`Scene6Level`)**.
4. **Two-Power Restriction ([abilityMenu.js](src/components/battle/abilityMenu.js), [combatRules.js](src/components/battle/combatRules.js))**:
   - `initAbilityMenu` checks `lightning-sacrifice` for `sceneNumber >= 3` and overrides normal 6-gem progression (`PROGRESSION`), locking `unlockedAbilities` to `['wind', 'lightning']` (forfeiting `Fire`, `Water`, `Ice`, and `Earth`, in exchange for skipping Scene 5 and gaining Lightning's `10`-damage advantage against Earth in Scene 6).
