# PRD — "PLAYER 2": Tank-Driven Interactive Portfolio

> **Brand note:** the site is named **PLAYER 2**, an homage to Battle City (NES) played two-player with Reza's late mother — the origin of the whole tank concept. By Reza's choice the homage stays visual/nominal only (name + Battle City stage-curtain entry transition); no origin story or dedication appears in site copy.

## 1. Overview

A personal portfolio website that is a small 3D game. The visitor drives a low-poly tank through a procedurally-scattered world, and Reza's real projects appear as buildings ("points of interest", POIs) with hovering text labels. Shooting near a POI opens a popup card describing that project with a link to visit it. There is no score, no win condition, no ending — the world exists to be explored.

**Owner:** Reza Ahmad Nurfauzan — frontend-focused software engineer (React/React Native/TypeScript at Jagad, building J-Wallet). This site is itself a portfolio piece: the code should be clean, typed, and readable.

**This document is the implementation contract.** It contains all decisions, exact asset facts, data schemas, UI copy, and acceptance criteria. An implementing agent should not need to re-ask product questions.

## 2. Player experience (end-to-end flow)

0. **The résumé page** (`/`) is the main page. A section near its end leads to the game (`/game.html`, §2b).
1. **Loading screen** covers everything while assets load: the title, Reza's name and a progress bar. When loaded, `Start` takes the bar's place (§8.1).
2. On enter, the camera is on the tank at the world center. A **speech bubble above the tank** introduces Commander Reza and teaches the controls in 3 short steps (copy in §8.3).
3. Player drives with **WASD**, rotates the turret with **←/→ arrows**, fires with **SPACE**. Shots produce a muzzle flash; impacts produce a low-poly explosion (or a splash if they land in the lake).
4. Buildings scattered around the world have **hovering text labels** with project names. A shell landing within the POI's radius opens a **popup card**: project title, brief description, tech chips, "Visit →" button (new tab), Close.
5. The tank can **drive into and through the lake**: it slows down while it wades, floats and paddles with its belts where the bed is deep, and the water reacts with **simulated ripples**. Driving out the far side works.
6. World layout (trees, bushes, rocks, POI building positions) is **procedurally placed from a seed**, so every visit is a slightly different world. The seed is shareable via URL.

### 2b. Content & story layer (added post-v1)
- **Entry.** Someone who has a minute for a résumé gets the résumé, and the game is a choice.
  - `/` (`index.html` + `src/classic.ts`): the résumé page, one page to read and to print, with web-safe content (**no phone or address**). It loads nothing of three.js or the game's assets except one lazy picture.
  - Its projects are the work for a company (entries of `data/projects.ts` with a `company`), one plain list, all in the same form. The game has all of them and Reza's own projects.
  - The door to the game: after Spoken Languages, the section `This portfolio is also a game` with a picture of the game, two sentences and the yellow button `Play the game`, all one link to the start screen. It is the only way into the game on that page, and is not printed.
  - `/game.html` (`src/main.ts`): the start screen and the game. Three ways lead back: `Back to résumé` or Esc on the start screen, the link in the HUD, and the pause menu (§8.6).
  - Old addresses: `/classic.html` leads to `/`, and `/` with `seed`, `showcase` or `spawn` in the query leads to `/game.html` with the same query, before anything is painted.
- **Commander Reza radio persona:** the intro bubble is a typewriter "transmission" (copy in §8.3); driving near a POI for the first time triggers its `radioLine` as a non-blocking bottom-center transmission toast (`src/ui/radio.ts`), suppressed until the intro is done and while a popup is open.
- **Completion:** POI hits are tracked (`sites n/N` HUD counter, transparent, above the seed chip). When all sites are hit, after the last FIELD REPORT closes, a finale card appears: tour-complete transmission + `[✉ Open a channel]` (mailto) + `[LinkedIn]` + `[Keep roaming]`. Once per visit.

## 3. Tech stack & constraints

| Decision | Value |
|---|---|
| Language | TypeScript (strict) — Reza's core language, part of the showcase |
| Renderer | Three.js (latest), plain — no React, no game framework |
| Build | Vite, static output |
| Physics | No library. The tank has its own suspension physics in fixed steps (§5.2). The rest is height sampling, radial colliders and distance checks |
| UI layer | Plain HTML/CSS absolutely positioned over the canvas (no in-world 3D UI except POI labels) |
| Hosting | Static (Vercel/Netlify/GitHub Pages) |
| Performance budget | 60 fps on a mid-range laptop; total payload < 3 MB; `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))` |
| Browser targets | Latest Chrome/Firefox/Safari, desktop **and mobile**. Mobile is fully playable via touch controls (§5.6); on phones, cap pixel ratio at 1.5 and halve the shadow-map resolution. |

## 4. Assets (all exist in `3dassets/`; use only the `.glb` files)

| File | Contents / named nodes | Role |
|---|---|---|
| `low-poly-tank.glb` | Root `tank` → `hull`, `turret` (→ `turret_body`, `hatch`, `mantlet`, `barrel`, `muzzle`), `track_left`, `track_right` (each with sprockets, roadwheels, ~26 `track_*_link_N` children) | Player. Turret yaw = rotate the `turret` node. Projectile spawns at the `muzzle` node's world position/direction. The root carries `extras.gear`, the measurements the physics runs on (wheels, belt, arms, hull box), written by `scripts/build-tank.mjs`. |
| `wrecked-building.glb`, `low-poly-house.glb` | Buildings | POI markers (alternate between them; wrecked building suits the tank theme for "battle-tested" projects) |
| `scenery.glb` | One vertex-coloured mesh per kind of tree, bush, vehicle, stall and post, `<kind>-wreck` and `<kind>-stump` for what is left of it, and `heavy-tank` and `tank-destroyer`. Under 500 KB. | Decoration (§5.3) and destruction (§5.7). Built by `node scripts/build-scenery.mjs <assets repo>` from the tree, city and tank kits; don't hand-edit it. The kampung houses (`world/scenery/houses.ts`) and the rocks (`world/rocks.ts`) are built in code, the rocks so that the tank feels the same planes it shows |

Asset notes for the implementer:
- glTF is Y-up; Blender's `(x, y)` ground plane becomes Three.js `(x, −z)`. All facts above are already in Three.js coordinates.
- Measure the tank's bounding box after load and scale the root so the hull is ≈ 4.5 units long. Scale buildings/trees to read correctly against that (building ≈ 6–8 units tall).
- The land and the lake have no file: `src/world/` makes them from the seed (§5.1, §5.4). `blender/terrain.blend` is the old land, kept as an archive.

## 5. World systems

### 5.1 Height sampling & ground following
- **The land** (`world/landform.ts`, `lattice.ts`, `earthworks.ts`, `terrain.ts`) is a lattice of 126 × 126 squares, 140 units across, centred on the spawn, made from the seed. Rolling hills up to 6 or 7 units rise toward the edges; one ridge with a steep face, a hillside of rice terraces and a lake with an islet are the landmarks. The spawn is flat, and the lake lies around `(-25, -20)` with its surface at y = −1.2.
- **Earthworks.** Lots are level. Roads climb at most 10°. Each building of the scenery and the two parked tanks get a level floor. No bank made this way is steeper than about 40°.
- The camera's line of sight falls more steeply than any hill, so no hill ever hides the tank or a project.
- `sampleGround(x, z)` → `{ height, normal }` is the single source of truth for how high the ground is; the tank, placement, shells and buildings all use it. It looks up the drawn triangle under the point in a grid (`heightGrid.ts`), and the tank asks more than a thousand times a frame, so it must stay cheap and allocate nothing.
- **Colours** (`groundPaint.ts`): one per facet, richer in the hollows, drier on the hilltops, bare earth on steep banks. Roads, lots and beach have sharp edges from a distance texture.
- **Border.** A thick cream dashed line lies over the ground at `WORLD_BOUND`, and on the map. The country goes on beyond it, with hills and woods (`edge.ts`).
- What the tank feels is one height (`tank/surface.ts`): the ground, the rocks on it, and `ctx.bumps`, the heaps left by wrecks. A heap that appears under the tank rises in 0.35 s.
- World bounds: the tank slows to a stop at |x|, |z| = `WORLD_BOUND`, without a jolt and without shaking.

### 5.2 Movement & collision
- Classic tank controls: W/S = forward/reverse along the hull heading (5.3 units/s forward, 3.4 reverse), A/D = turn the hull (1.35 rad/s on the spot, 0.85 at top speed). The sticks set the speed of the two belts (`tank/driver.ts`), and the grip of the belts moves the tank.
- **Physics** (`tank/physics.ts`): 120 fixed steps a second, drawn between the last two, so 30 and 144 fps drive the same. The hull is one body with pitch, roll and heave on twelve sprung wheels; the belt is a taut string round wheels and ground. The hull squats when it pulls away, nods when it brakes, leans in turns and rocks after a shot. The gun holds its aim over all of that. It holds a 25° slope and climbs 30°. A tank that has been on its side or roof for a second is put back on its belts. It allocates nothing per step.
- **Rocks** (`world/rocks.ts`): seeded convex stones in one mesh. The belts climb anything up to 0.6 units; a stone of 0.7 or more is a boulder and also stops the hull. Shells burst on them.
- Obstacles: buildings and solid scenery register cylinder colliders `{x, z, radius, ram}`, and the hull meets them with its real outline, a box with round corners. It slides along what holds it and steers round what it meets off the middle. A collider with `ram` is asked first, with the speed and direction of the hit: a number means it gave way (§5.7) and costs that share of the speed, null means it holds. Bushes, banana plants and bikes have no collider: the tank drives over them.
- What lies on the ground (wrecks, rubble) registers a bump `{x, z, radius, height}`, which the belts ride over. Bumps sink while the tank presses on them.
- **Water rule:** water carries the hull once it stands 0.7 units deep over the ground. Wading on the bed costs speed, and afloat the belts paddle it at about 3 units/s. The fenders stay above the waves. Ripple sources spawn while it moves (§5.4). No blocking anywhere in the lake; crossing is allowed and encouraged.

### 5.3 Procedural placement (seeded)
- `util/rng.ts`: mulberry32 PRNG. Seed = `?seed=` URL param if present, else `Math.floor(Math.random() * 1e9)`. Show the seed bottom-corner of the HUD as `world #123456789` (clicking it copies a shareable URL).
- Placement runs once at load, entirely from the PRNG, in this order:
  1. **Sites** (`getGameSites()`), spread as evenly as the land allows: within 48 of the spawn and at least `POI_MIN_FROM_SPAWN` from it, each at least `SITE_MIN_SPACING` from the next, off the lake, the beach, the terraces and steep ground. The first is about 15 units from the spawn. If none fits, the slope limit is relaxed and the search repeats.
  2. **Roads** (`world/roads.ts`): from every site to the network by the cheapest way, where climbing costs extra, and up to three loops. Then the earthworks (§5.1).
  3. **Decoration** (`world/scenery/layout.ts`): a kampung along the roads with houses, stalls, vehicles, lamps and power poles with cables, then trees, bushes and rocks. Never on a road or a lot, and nothing tall between the camera and a project.
- **Tanks on display** (`world/scenery/parade.ts`): a heavy tank and a tank destroyer stand side by side on concrete slabs with rope and a sign, beside Commander HQ. Their ground is chosen before all other decoration, on every seed: the nearest level place beside the building that is off the roads and the lots and hides no project.
- Rocks are ground to drive over; only boulders register colliders (§5.2).
- Same seed ⇒ identical world (acceptance test).

### 5.4 Water (`world/water.ts`)
One flat, still sheet; everything that moves is in its shader. No second render of the scene, so phones manage it.

- **Waves**: a tiling texture of wave slopes, scrolled in several directions, tilts the normal. The sky is reflected by angle (Fresnel) and the sun glitters along the crests.
- **Depth**: a map of the lakebed gives the depth. The bed shows in the shallows, and the middle is deep blue.
- **Foam** breathes along the shore and the islet, and lies around the tank's hull.
- **Rings**: up to 12 sources (oldest evicted), each living 3 s, spread as rings in the normal and catch the light. They come from (a) the tank moving in water, every 0.25 s, A ≈ 0.12; (b) a shell's impact, A ≈ 0.5, plus splash FX (§6.3).

### 5.5 Projectiles
- SPACE (edge-triggered, 0.6 s cooldown) spawns a shell (small stretched sphere, pooled ×6) at the `muzzle` node's world position, velocity 30 units/s along muzzle direction + slight gravity (−9 y/s²) for an arc.
- Each frame test, in order: distance to each POI center < POI radius (≈ 7) → **POI hit**; below water surface while over the lake → **splash**; y ≤ sampleGround height → **ground explosion**; lifetime > 4 s → despawn. Before these, scenery on the way stops the shell and breaks (§5.7).
- POI hit also plays the ground-explosion effect at the impact point plus a quick scale-pulse on the building (1 → 1.06 → 1, 200 ms).

### 5.6 Touch controls (mobile is a first-class platform)
- Activate when `matchMedia('(pointer: coarse)')` matches (plus on first touch event as a fallback). Keyboard input stays active regardless — hybrid devices get both.
- **Left half of screen:** floating virtual joystick — appears where the thumb lands, drags up to ~56 px. Vertical axis = throttle (forward/reverse), horizontal axis = hull yaw. Both proportional (half-stick = half-speed), feeding the same tank-controller inputs as WASD.
- **Right half:** horizontal drag anywhere = turret yaw (relative, ~0.5°/px), plus a fixed round red **FIRE** button bottom-right (100 px, presses down, same 0.6 s cooldown, visual cooldown sweep).
- The joystick is a cream ring with a blue nub. It rests in the bottom-left corner until a thumb lands. Joystick and FIRE are DOM overlays; `touch-action: none` on the canvas and controls; ignore touches that start on the popup card.
- Intro bubble and HUD swap their control copy on touch devices (§8.2–8.3). Bubble advances on tap.
- Portrait and landscape both work; nothing asks the player to turn the phone.
- Camera and UI must respect `visualViewport`/safe-area insets (notches).

### 5.7 Destruction
What each kind takes is one table, `world/scenery/catalog.ts`: the slowest ram that breaks it, the share of its speed the tank loses, and how it breaks. A tank that stands against something and gets throttle breaks it too: half a second of full throttle, longer at part throttle, counts as a ram at 2.5 units/s. What holds is asked once and then only holds. Nothing gives way below 0.6 units/s, and a ram that is too slow only shakes a thing, or shoves it if it stands on wheels. A shell breaks whatever a ram does.

| What | How | Speed lost |
|---|---|---|
| Cars, carts, bikes, stalls, guard post | Crumples into its wreck, bits and dust fly, and it slides a little. The tank then flattens it, each corner by itself and more the longer it stands there. The wreck stays for the rest of the visit | bikes 3%, carts and stalls 12–20%, cars 20–28%, guard post 40% |
| Trees | Topple over their stump in the direction of the push, then sink away | 18% (frangipani) to 55% (shade tree) |
| Power poles, street lamps | Break at the foot and stay where they fall. The cables follow the pole, tear off it, tug at the next pole and lie down | 20%, 12% |
| Houses | First hit: the wall that was hit falls and the roof sags. Second hit, or driving on: it comes down in pieces that tumble and settle into a heap | 60% each time |
| Gateway | Pillars and beam fall | 35% |
| Project buildings | Never break. Shiver for half a second and shed dust; the card does not open | hold |
| Tanks on display | Hold, and sparks fly | hold |

- Falling pieces are boxes that bounce on the ground by themselves (`rigid.ts`), not a physics library. Loose bits and puffs come from fixed pools.
- A broken thing draws one instance of one model, as it did before.

## 6. Effects

### 6.1 Muzzle flash — every shot
Small bright sprite (or icosahedron) at the muzzle + `PointLight` (intensity spike, warm color), both alive ~90 ms. The barrel kicks back and eases home, and the shot rocks the hull on its springs (§5.2).

### 6.2 Ground explosion — shell impact on land
All from pooled objects, total lifetime ~0.7 s, no textures needed:
- 12–16 tetrahedron shards (orange/dark-grey mix) burst outward with gravity, shrinking to zero.
- One expanding flat-shaded icosahedron "fireball", scale 0.3 → 2.2, color lerp yellow → orange, opacity → 0.
- 3–4 grey "smoke" icosahedrons drifting up, expanding, fading.
- `PointLight` flash, 120 ms.

### 6.3 Water splash — shell impact on lake
- Ripple source in the water sim (§5.4).
- 8–10 pale-blue droplet shards up-and-out with gravity.
- One expanding white ring mesh on the surface fading over 0.8 s (also used as the tank's wake ring while wading, spawned every 0.3 s).

## 7. POIs & project data

A site is a project or a landmark that has a building on the map (`getGameSites()` in `src/data/sites.ts`). The building and its information must connect: the building carries the project's name, the things on its lot stand for facts about the project, and the label, the radio line and the card all use the same words for them. Those words live in `src/data/places.ts`.

### 7.1 Hovering label and approach cue (`world/label.ts`, `world/lotMarker.ts`, `world/poi.ts`)
- Each label is a canvas sprite with two lines, the title and below it the building's name (`place.name`). It is a green plate like a road sign: navy outline, white rim, lower lip, white text in the site's round type. The plate hugs its text and is painted at the device's resolution; it is painted again if the web font arrives late. It bobs gently (±0.3 units, 2 s) and nothing in the world hides it.
- A visited site's label shows a yellow block with a check.
- The nearest site within 15 units of the tank is the active site. There is never more than one. Its label turns opaque and grows by 30%, while the others stay small and slightly see-through, and four amber corners fade in on the ground along its kerb.
- The active label stays inside the view and clear of the HUD (`ui/hudRects.ts`: the controls, the sites, the map, the sound and pause buttons, the touch controls), the tank and the building's own large signs. If there is no room for all of that, it still keeps off the HUD. Below 520 px wide, labels are drawn at 78% size, but the active one's title is never under 13 px.
- The radio toast is always about the active site. When another site becomes active the old line stops at once and the new one starts. When the tank leaves all sites, the line finishes. A line plays again on a later visit only if it was cut off before it was shown in full and the site's report has not been opened. The toast is hidden while a card is open (`ui/transmission.ts`).

### 7.2 Field report (`ui/report.ts`, `ui/popup.ts`, `ui/modal.ts`, `world/portrait.ts`)
Opens when a shell hits a site and pauses game input. Time keeps running, so the water keeps moving.
- **Content, in reading order:** picture of the building with its name on a small sign, title, `blurb`, list of clues, what it is built with, actions.
- **Look.** One green plate (`src/styles/plate.css`). The picture stands in a navy-outlined window with a bright sky, flat clouds and round hills. The clues are on a cream plate.
- **Picture.** The game's own renderer draws a copy of the real building into an off-screen target when the card opens: three-quarter view from the front, daylight, no fog, transparent around the building. The picture has the shape of its window on the card and is taken again when that changes. The sky, clouds and hills behind it are CSS (`land.svg`, `cloud.svg`). The shaders compile once behind the entry curtains, so opening costs a few milliseconds.
- **Numbers.** Each clue of the site's `place` has a yellow number block on the picture and a row with the same number. A row says what the thing is and then what it means. Hovering, focusing or tapping one lights up the other. A clue without a position on the building keeps its row and gets no number on the picture.
- **Without a `place`** (scenery fallback, §7.4) the card shows the picture without numbers or sign and leaves out the list.
- **Layout.** From 720 px wide, and on a phone on its side, there are two columns: the picture on the left, everything else on the right. Otherwise there is one column with the picture on top. The actions stay in reach at the bottom of the card at every size, and the first clue shows without scrolling on a 360×640 phone.
- **Actions.** One is yellow, the main action: the link where there is one, else **[Keep exploring]**. The link opens in a new tab (`mailto:` does not). A project without a `url` shows a flat stone tag with a lock, which is not a button. **[Keep exploring]**, Esc and a press outside the card close it. Presses in the first 400 ms are ignored, so a player who is still firing does not hit a button.
- **Motion.** The card pops in, then the numbers land on the building one after another. `prefers-reduced-motion` turns both off.
- **Accessibility.** The card is a native modal `<dialog>`: focus moves in, stays in and returns on close. The picture has a text alternative with the building's name and clues. Text contrast is at least 4.5:1.

### 7.3 `data/projects.ts` — the single source of truth

```ts
export interface Project {
  id: string;
  title: string;        // hovering label + popup title
  blurb: string;        // 1–2 sentences shown in the popup (SITREP)
  tech: string[];       // chips (ARMAMENT)
  url?: string;         // where the button on the card leads; omit → CLASSIFIED
  ctaLabel?: string;    // words on that button; omit → they follow from the url
  building?: PoiBuilding; // a key of PLACES, or a scenery model; omit → auto-alternate scenery by index
  radioLine?: string;   // Commander Reza's proximity quip; invalid → stripped w/ warning, never drops the entry
  company?: string;     // real company it was built for; puts it on the résumé page, and aiming at its building shows the hold-fire warning (§8.5)
  gameHidden?: boolean; // no building on the map
}
```

**POI count, placement, labels, hit zones and cards derive from this array and from `data/landmarks.ts`.** No game code may reference a specific project id or count.

Buildings and what stands on them (`src/data/places.ts` is the source of truth for names, signs and clues; titles, blurbs, tech and links are in `projects.ts` and `landmarks.ts`):

| site id | `building` | named on the card and radio |
|---|---|---|
| `jwallet-mobile` | `wallet-bank` | Bank, main branch |
| `jwallet-miniapp` | `wallet-branch` | Bank, mini branch |
| `jwallet-backend` | `wallet-vault` | Bank vault |
| `easyidrbot` | `bot-station` | Robot radio station |
| `adx-asia-2026` | `office-hq` | ADX head office |
| `adx-asia` | `billboard-yard` | Billboard yard |
| `commander-hq` | `command-post` | Command post |
| `kikitori` | `listening-booth` | Listening booth |
| `trayfold` | `fold-hangar` | Folding hangar |
| `dumb-dumb-man` | `arcade-hall` | Arcade hall |
| `slice` | `clock-tower` | Clock tower |
| `pour` | `water-tower` | Water tower |
| `ai-workshop` (landmark) | `ai-workshop` | Assembly line |
| `resume-post-office` (landmark) | `post-office` | Post office |
| `japan-signpost` (landmark) | `japan-signpost` | Signpost |
| `benteng` | `brick-fort` | Brick fort |

### 7.4 Adding a project later

One step is enough for a building on the map:

1. Append one `Project` object to `src/data/projects.ts` with `id`, `title`, `blurb` and `tech`, plus `url` if there is a public link.

The next load has one more labelled building that opens its card, and, if it has a `company`, one more entry on the résumé page. Without a `building` it uses a scenery house or wreck, and the card has a portrait but no pins or list.

To give it a building of its own:

2. Add an entry to `PLACES` in `src/data/places.ts`: `name`, `sign`, and two or more `clues`. Each `meaning` restates a fact from the blurb or tech list.
3. Write the builder in `src/world/buildings/` and register it in `index.ts` there. It returns one position per clue, in the same order; the pins go there.
4. Set `building` to the new key, and write a `radioLine` that says the building's name and mentions a clue, in at most 210 characters, ending with "Over."

Tests check steps 2 to 4.

Rules that make this hold:
- Placement (§5.3) iterates over the sites, never a hardcoded count. The map fits 13 projects and 16 sites with landmarks. Mark extra projects `gameHidden`; `validateProjects` warns above the limit.
- Sites are placed one after the other from one random sequence, so the order of the list decides where they stand. Projects come first, then landmarks, then the projects in `LATE_JOINERS` (`sites.ts`). Add the id of a new project to the end of that list, or the other buildings move in every shared `?seed=` link.
- Labels, portraits and cards are made from data and the live building at runtime. Nothing is pre-baked per project.
- `projects.ts`, `landmarks.ts`, `places.ts` and `sites.ts` are pure data without imports from the game. Startup validation skips a malformed entry with a `console.error` instead of crashing the world.

## 8. UI copy & screens (exact text)

### 8.1 Start screen (loading + two choices, §2b)
```
PLAYER 2                                   (bricks; on phones held upright PLAYER over 2)
  Reza Ahmad Nurfauzan                     (white lettering, navy outline; no plate, it is not a button)
[ Deploying tank... 47% ]  →  (pixel tank) [ Start ]       yellow
                                           [ Back to résumé ]    blue, link → / (the résumé page)
```
Behind it is a picture of the real game (`public/start/wide.webp`, `tall.webp` for portrait), written in `game.html` so that it shows before the script runs, over a flat grass colour. The name comes from `data/profile.ts`. `Back to résumé` works while assets load; contact links are on that page, not here; the progress bar stands where `Start` will be. No scrolling at 360x640 and 844x390.

The pixel tank is the menu cursor (`ui/menuCursor.ts`, shared with the pause menu). It drives up to `Start` when loading ends and sits beside the focused or hovered choice. Up and down arrows move it. Enter and Space press the focused control, or with no focus the choice the tank points at. No other key starts the game, and nothing happens while Cmd, Ctrl or Alt is held, so browser shortcuts stay safe. Esc leads to the résumé page, also while loading.

On enter, a **Battle City stage wipe** plays: NES-gray curtains close (~350 ms), a `STAGE 1` card shows, black on the gray (at least 700 ms; the world is built behind it, and if that takes longer a small tank drives below the words over `Loading`), curtains open (~450 ms) onto the world.

### 8.2 HUD (`ui/hud.ts`, `ui/minimap.ts`, `audio.ts`)
Plates (`styles/plate.css`): blue for the controls, cream for the sites, yellow for sound.

- **Controls**, top left: key caps `W A S D` **Drive**, left and right arrows **Turret**, `Space` **Fire**, `Esc` **Menu**, and below them the link `Résumé page` with a page icon. After the first shot the plate folds to a `Controls` button, which shows the keys again (then `Hide controls`), and the link. The link is always one tap away. On touch it reads `Left stick` **Drive**, `Drag right side` **Turret**, `Red button` **Fire**; the words are hidden while the intro says the same, and after the first shot only the link stays.
- **Sites**, under the map: `Stage <seed>` (click = copy shareable URL, flash "copied!"), `n/N`, and one pixel house per site in rows of four. A house lights up and hops once when a site is visited; if a card is open, it hops when the card closes. Its accessible text is `n of N sites visited`.
- **Map**, top right: round, the whole world at once, standing still and turned like the camera, so up on the screen is up on the map. The real terrain and roads in flat colours, the higher the lighter, with the lake and the dashed border. Red marks are sites, yellow ones visited; projects are dots, landmarks are diamonds. Only the navy arrow moves: it is the tank and points the way it faces.
- **Sound** and **pause**: two square buttons next to the map. The second opens the pause menu (§8.6).
- Below 700 px wide or 500 px high everything is smaller, the sites move to the top left and the controls below them (beside them on a phone held sideways). In a narrow window the two buttons are under the map.
- **Touch phones** show only what is used while driving, in one row at the top: one house with `n/N`, the pause button and a 96 px map, and below them the stick and FIRE. No controls plate, seed, sound button or résumé link: the pause menu has the controls, the sound and the résumé.

### 8.3 Intro transmission (bubble anchored to the tank, above it on wide screens and below it on phones; ~45 chars/s typewriter — first SPACE/click completes the line, next advances; one lamp per step)
Cream plate with the pixel commander (`ui/pixels.ts`), a tail that points at the tank and the header `Commander Reza Transmission`, the name in red. On touch phones the bubble is small (13 px, at most 330 px wide, 420 px sideways) and the header is the name, the lamps and the hint in one line. The size of the plate is that of the whole line from the first letter (`ui/typewriter.ts`); with too little room the plate comes over the tank and never over the edge of the screen or, on phones, the HUD, the stick and the FIRE button. ◄ and ► are drawn as line icons.
1. `*bzzt* Commander Reza here — glad you pressed start, soldier. By day I ship web and mobile apps. Out here, I drive the tank. Over.` — touch: the same without `glad you pressed start, soldier`.
2. `Controls, listen up: WASD drives. ◄ ► swings the turret. SPACE fires. Go on — squeeze one off. Over.` — touch: `Left stick drives. Drag the right side to swing the turret. Then tap FIRE. Over.`
3. `No missions. No score. No ending. Every building with a floating sign is one of my projects, or a landmark about how I work, and the things standing on it tell you what it does. Put a shell near one and I'll send you the field report. Out.` — touch: `Every building with a floating sign is one of my projects, or a landmark about how I work. Put a shell near one and I'll send you the field report. Out.`
After step 3 the bubble dismisses permanently (per-visit; no persistence needed). A round blue close button on its top right corner (`Skip the intro` for screen readers) does that at once.

### 8.4 Field report card
Behaviour in §7.2. Copy:
- Sign on the picture: `<place.name>`.
- Under the clues: `Built with <tech, comma separated>`. A landmark with a `chipsLabel` shows that label and its chips as steps in order instead (`Build loop: spec, plan, implement, verify, ship`). Commander HQ, which is not a build, has no such line.
- Buttons: the site's `ctaLabel` (`Play the game` for games), or words for where the link leads (`View on GitHub`, `Open in Telegram`, `Open Google Play`, `View LinkedIn`, else `Visit website`), each with an icon (arrow, page for a PDF, letter for `mailto:`), or the tag `Classified, no public link`; and `Keep exploring`.

### 8.5 Radio toasts + finale
- Proximity toast (cream plate with the pixel commander, bottom-center; on tablets above the stick and the FIRE button; not on touch phones, where the site's sign and its report say enough): header `Commander Reza` in red, then `<place.name>`, typewriter body from the site's `radioLine`, auto-dismiss ~5.5 s after completing; tap = skip/dismiss; the round close button on its corner puts it away at once, and that line does not come back; one line at a time, for the active site (§7.1); never pauses input. A line is about two short sentences and the call to fire.
- Hold-fire warning (above the toast, a STOP octagon over a red plate, `ui/holdFire.ts`): shown while a shell fired now would reach the building of a project with a `company` (Jagad, ADX Asia) whose report has not been opened yet. Header `Hold fire, friendly building`, body `<company> is a real company I've built for. A shell only opens the report.` On touch phones it is the header alone, in one line; screen readers still get the body. It never blocks the shot. The flight is predicted ten times a second (`projectiles.aimedAt`); scenery in the way is not looked at.
- Finale (all sites visited, shown after the last report closes; input-pausing; once per visit): title `Tour complete`, body `*bzzt* That's every site in the sector, soldier. Tour complete. If you like what you've seen, open a channel. Commander Reza, out.`, buttons `Open a channel` (mailto, the yellow one) / `LinkedIn` / `Resume (PDF)` / `Keep roaming`. Above the title all 16 pixel houses land and the pixel tank drives in.

### 8.6 Pause menu (`ui/pause.ts`)
Esc, the pause button and leaving the tab while playing open it, also during the intro. A cream plate over the dimmed game, title `Paused`, entries in a list with the pixel tank as cursor:

| Entry | Does |
|---|---|
| `Resume game` (yellow, has the focus) | closes the menu |
| `Controls` | shows or hides the keys, or the touch controls, below the list |
| `Sound: on` / `Sound: off` | switches the music, like the button in the HUD, which is gray while the music is off; the choice is kept for the next visit |
| `Title screen` | loads the start screen again, same address |
| `Read my résumé` | goes to `/` |

- While it is open no time passes in the world: `main.ts` draws the same frame and advances nothing, the intro's typewriter included. The music plays more quietly; it stops while the tab is hidden.
- Esc, `Resume game` and a press outside the plate close it, and the focus returns to where it was. No key pressed in the menu fires a shot; a held Space is not a press.
- Esc on a field report or the finale closes only that card. The finale waits until the menu is closed.
- Up and down arrows move the tank and the focus, Tab works too. A mouse that rests where the menu opens does not move them.

## 9. Architecture / file map

```
src/
├─ main.ts               # the game (game.html): bootstrap, render loop, system wiring, resize
├─ classic.ts            # the résumé page, the main page (index.html)
├─ ui/transmission.ts, ui/holdFire.ts → ui/radio.ts   # transmission toasts, hold-fire warning, finale card (§8.5)
├─ config.ts             # every tunable named in this PRD (speeds, radii, wave params…)
├─ input.ts              # key state Set + edge-trigger helper; "paused" flag popup/dialog can set
├─ camera.ts             # isometric follow, fov 20, CAMERA_OFFSET, lerped; a tall screen gets a wider view, so that an upright phone shows more than the tank; the height on a slow spring, so bumps rock the tank and not the picture
├─ util/rng.ts           # mulberry32, seed from URL/random
├─ util/assets.ts        # GLTFLoader + LoadingManager wrapper; loads all GLBs, exposes by name
├─ world/terrain.ts      # the ground: mesh, sampleGround(x, z), prepare (roads, lots), finish (floors, paint)
├─ world/landform.ts     # the natural land from the seed · world/lattice.ts: its vertices
├─ world/earthworks.ts   # level lots and floors, graded roads, banks
├─ world/water.ts        # the lake (§5.4), addRipple(x, z, A)
├─ world/scatter.ts      # §5.3 seeded placement of POIs; collider registry
├─ world/scenery/        # §5.3 decoration and §5.7 destruction: catalog (what each kind takes), layout,
│                        #   parade (tanks on display), wrecks, ruins, wires, debris, puffs
├─ world/poi.ts          # buildings, hit test, the active site
├─ world/label.ts        # hovering labels · world/lotMarker.ts: ground brackets
├─ world/portrait.ts     # picture of a building for its card
├─ world/rocks.ts        # rocks: shapes, height under the belts, shell hits
├─ tank/tank.ts          # the tank: puts the parts below together, gun, recoil, dust, marks, wake
├─ tank/physics.ts       # hull, wheels, grip, water, fixed steps · tank/gear.ts: measurements from the model
├─ tank/driver.ts        # sticks → belt speeds · tank/obstacles.ts: colliders, ram, world bound
├─ tank/surface.ts       # ground + rocks + heaps as one height
├─ tank/belt.ts, tank/rig.ts   # shape of the belts, and posing the model
├─ tank/projectile.ts    # pool, ballistics, impact routing (POI / water / ground)
├─ fx/explosion.ts       # muzzle flash, ground explosion, splash (pooled)
├─ ui/loading.ts  ui/dialog.ts  ui/hud.ts  ui/hudRects.ts  ui/minimap.ts
├─ ui/pause.ts           # pause menu (§8.6)
├─ ui/icons.ts  ui/pixels.ts  ui/menuCursor.ts  ui/typewriter.ts  ui/cardButton.ts   # shared parts of the interface
├─ style.css → styles/   # base (type, colours), plate (the one material), then one sheet per screen
├─ fonts/                # M PLUS Rounded 1c, latin, OFL
├─ ui/report.ts → ui/popup.ts → ui/modal.ts   # field report: words, DOM, dialog behaviour
└─ data/projects.ts  landmarks.ts  places.ts → sites.ts   # §7.3
```
`game.html` holds the canvas plus one `<div id="ui">` layer containing the UI roots; `classic.html` only forwards to `/`. Keep modules dependency-light: systems communicate through small interfaces passed in `main.ts`, not globals.

## 10. Implementation phases (each ends runnable + verifiable)

| Phase | Scope | Acceptance criteria |
|---|---|---|
| **P1 Scaffold & world** | Vite+TS, load terrain/water GLB, lighting (1 directional w/ shadows + hemisphere), fog + matching background, isometric camera at spawn | `npm run dev` shows the terrain with lake; 60 fps; no console errors |
| **P2 Tank** | Load tank, scale, WASD drive + terrain follow + pitch/roll, camera follows, bounds clamp | Drive everywhere on land; tank tilts on slopes; camera glides |
| **P3 Combat & FX** | Turret arrows, SPACE fire from muzzle, ballistics, muzzle flash, ground explosion, recoil | Shell arcs and explodes on land with shards/fireball/smoke; cooldown works |
| **P4 Water** | §5.4 sim + water rule + wake rings + splash | Ambient waves visible; driving in slows the tank, then floats it, ripples trail it; shells splash with ring + droplets; same fps |
| **P5 World gen & POIs** | Seeded scatter, colliders+slide, POI buildings with labels, hit → popup with real data | Same `?seed=` ⇒ identical world; nothing spawns in lake/spawn zone; shooting near a building opens the right card; Visit opens correct URL in new tab; **appending a 7th test entry to `projects.ts` (only `id/title/blurb/tech/url`) and reloading yields a new labeled, shootable POI with no other code changes — then remove the test entry** |
| **P6 Personal UX** | Loading screen, intro bubble (3 steps, projected anchor), HUD + seed chip, popup polish | Full cold-load flow matches §2 end to end |
| **P7 Mobile** | §5.6 touch controls, coarse-pointer copy swaps, pixel-ratio/shadow reduction, safe-area/rotate hint | On a phone (or DevTools touch emulation): full flow of §2 playable by touch at steady frame rate; popup taps don't fire the cannon |
| **P8 Ship** | `gltf-transform optimize` pass on GLBs (script in package.json), payload check < 3 MB, deploy config, README | `npm run build && npm run preview` clean; deployed URL works on desktop + phone |

Suggested verification when driving this with the Chrome/browser MCP or manually: cold load → read the three intro bubbles → drive a lap including through the lake → fire at 2 POIs → open both popups → click a Visit link → reload with the same seed and confirm identical layout.

## 11. Non-goals (v1) / stretch
- **Non-goals:** backend/analytics, sound (stretch: engine hum + shot + splash via WebAudio, muted by default), enemy AI, damage/health, save state, React.
- **Stretch:** day/night toggle, birds.

## 12. Open items for Reza
1. ~~Replace the TODO URLs~~ — done (real links live; backend intentionally CLASSIFIED with no link).
2. Optional: a favicon + `<meta>` OG tags ("Reza's World — drive a tank through my portfolio") before sharing the link.
