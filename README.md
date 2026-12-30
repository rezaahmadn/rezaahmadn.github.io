# PLAYER 2

Reza Ahmad Nurfauzan's portfolio: his résumé as a page, and a small 3D game behind it. In the game you drive a tank around a low-poly town, and every building is one project or landmark. Shell a building and its field report opens: a picture of that building, what the things on it stand for, and the project itself. The main page (`index.html`) is the résumé; the game is `game.html`.

Built with three.js, TypeScript and Vite, without a framework. [PRD.md](PRD.md) is the full specification.

## Run it

```sh
npm install
npm run dev      # local server
npm test         # vitest
npm run build    # type check and static build in dist/
```

| Control | Keyboard | Touch |
|---|---|---|
| Drive | W A S D | left side of the screen |
| Turret | ← → | drag on the right side |
| Fire | Space | FIRE button |
| Menu | Esc | pause button |

`game.html?seed=7` gives the same world every time. `src/devflags.ts` lists the other URL flags for development. In the browser console, `__open('slice')` opens the report of a site by its id.

## Add a project

Append an entry to `src/data/projects.ts`:

```ts
{
  id: 'my-project',
  title: 'My project',
  blurb: 'One or two sentences about it.',
  tech: ['TypeScript'],
  url: 'https://example.com', // leave out if there is no public link
},
```

The project gets a house or a wreck from the scenery, a label and a field report, and a `company` puts it on the résumé page too. The map fits 13 projects; `gameHidden: true` keeps one off it. Also add the project's id to the end of `LATE_JOINERS` in `src/data/sites.ts`, so that the other buildings stay where they are in shared `?seed=` links.

To give it its own building:

1. Describe the building in `src/data/places.ts`: its name, the sign on it, and two or three things on the lot with the project fact each one stands for.
2. Model it in `src/world/buildings/` and register the builder in `index.ts` there. The builder returns the position of each of those things, in the same order. The field report puts its numbered pins there.
3. Set `building` on the project, and write a `radioLine` that says the building's name, mentions one of the things and ends with "Over."

`npm test` fails if the building, its description and its radio line do not match.
