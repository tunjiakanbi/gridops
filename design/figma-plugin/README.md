# GridOps Mockup Generator (Figma plugin)

Generates the GridOps design file: a mock operations console for distributed infrastructure, built as a portfolio piece. All data, names and places are synthetic.

## Run it

1. In the Figma desktop app, create a new, empty design file.
2. Go to **Plugins → Development → Import plugin from manifest…** and choose `manifest.json` from this folder.
3. Go to **Plugins → Development → GridOps Mockup Generator**. It takes roughly 30–90 seconds and closes with "GridOps mockup generated".

It uses Inter and Roboto Mono, which Figma provides.

## What it creates

| Page | Contents |
|---|---|
| Cover | Title card with the stack and the screen list |
| Foundations | Every color token as a swatch, in Dark and Light, plus text style specimens |
| Components | Icons (16), Status Badge (Good / Warning / Serious / Critical), Button (Primary / Secondary / Ghost) |
| Screens | 01 Console, 02 Topology, 03 Replay, 04 Globe. The top row is Dark and the bottom row is Light |

- **Variables:** a `GridOps` collection with **Dark** and **Light** modes (25 color tokens: bg, border, text, accent, status, series, chart, map, globe). Every fill and stroke is bound to a variable, so switching a frame's mode re-themes it.
- **Text styles:** 10 styles (`Title/Large`, `Heading/Panel`, `Body/*`, `Label/Caption`, `Data/Hero`, `Data/Mono*`, `Display/Cover`).
- **Prototype:** the nav rail on every screen links to the other screens in the same theme, and "Open in replay" in the Topology inspector goes to Replay. There are two flow starting points, "GridOps · Dark" and "GridOps · Light".

## Notes

- Chart series use a palette checked for color-blind separation (blue / orange / aqua). Status colors are always paired with a text label.
- Text tokens meet WCAG AA contrast on the surfaces they sit on, in both modes.
- Running it a second time in the same file reuses the variables and text styles but adds new pages, so start from an empty file to regenerate.
