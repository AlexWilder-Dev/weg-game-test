# ENSŌ

**[Play it in your browser](https://alexwilder-dev.github.io/weg-game-test/)**

![A vermilion dragon curled around a red sun in an ink-washed landscape](docs/card.jpg)

A painter died before finishing the world, and the colour drained out of it. You are the last brushstroke: a vermilion dragon with a body made of ink.

Fly a ring around the lost spirits and close it with your own body. Everything inside is remembered. Colour floods back into the land, the spirits fold themselves into paper cranes, and the music fills out behind you.

There are five seasons, five guardians and one last circle. A run takes ten to twelve minutes and ends with a painting made from every circle you drew, which you can save.

![Colour spreading through a grey landscape as a circle closes](docs/circle.jpg)

| | |
|---|---|
| ![Spring](docs/spring.jpg) | ![The Phoenix, summer](docs/phoenix.jpg) |
| ![A corridor of torii gates, autumn](docs/torii.jpg) | ![The Nine-Tailed Fox, autumn](docs/fox.jpg) |
| ![The Gashadokuro, winter](docs/gashadokuro.jpg) | ![The painting at the end of a run](docs/painting.jpg) |

## Controls

| | Mouse | Keyboard | Touch | Gamepad |
|---|---|---|---|---|
| Lead the dragon | Move | WASD or arrows | Drag anywhere | Left stick |
| Dash, untouchable | Click | Space | Tap a second finger | A or RT |
| Stillness, slows time | Hold right-click | Hold Shift | Hold the ink pool | Hold X, LT or RB |
| Pause | Esc | Esc or P | Pause button | Start |

- Rounder circles score more. 94% round or better is a Perfect.
- Catch several spirits in one circle, and keep circles coming, to multiply the score.
- Your length is your life. Being hit shortens you, and freeing spirits makes you longer.

The game adjusts its own resolution to keep the frame rate up. Settings has a manual choice, along with volume and difficulty.

## Run it yourself

- **One file, no server:** open `dist/enso.html`. It works offline.
- **From source, no build step:** `node tools/serve.mjs`, then open <http://localhost:5173>.

To fold the source back into `dist/enso.html` after a change:

```sh
npm install --no-save esbuild@0.25.10
node tools/build.mjs
```

Pushing to `main` does the same and publishes the page to GitHub Pages (`.github/workflows/pages.yml`).

## How it is made

Apart from two typefaces there are no asset files. Every model, texture, instrument and note is generated in code.

| | |
|---|---|
| `src/render` | The ink-wash look: outlines, paper, bleeding colour, light |
| `src/world` | The endless landscape and its five seasons |
| `src/game` | The dragon, reading circles, spirits, guardians, the finale |
| `src/audio` | Synthesised instruments and the score they play |
| `src/ui` | Brush lettering, menus, the painting |
| `tools` | Build, local server, and the bot used for playtesting |

## Credits

[three.js](https://threejs.org) (MIT). Yuji Boku and Shippori Mincho typefaces (SIL Open Font License 1.1). Licence texts are in `vendor/` and `assets/fonts/`.
