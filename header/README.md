# Profile header

An animated, seasonal SVG banner, rebuilt every day by a GitHub Action. It
uses real astronomy for the moon and planets. Dark-theme visitors see the night
scene (`dist/header-night.svg`), light-theme visitors see the day one.

```
npm run build        # node build.js: writes dist/ for today
npm run preview      # also writes preview.html: every season, both modes, a month of moons
npm run watch        # rebuild dist/ and preview.html whenever you save a file
node build.js --date 2027-04-15 --season fall   # test another date / force a season
```

Zero dependencies. Node 18 or newer.

## How it fits together

```
build.js          stitches everything together (the only code the Action runs)
template.svg      outer shell: {{styles}} and {{layers}} go in here
manifest.json     size, text, and the stacking order of the layers
seasons.json      date ranges → palette, tree style, effect; plus date overrides
palettes/*.json   colors only: a "night" set and a "day" set
parts/*.svg|js    one layer each
data/skyline.json the hill outlines (generated, see "Mountains" below)
lib/              astronomy and helpers used by parts
dist/             the output the README points at
```

On each run, `build.js`:

1. Works out the date (in `seasons.json` → `timezone`), the season and any
   override, the palette, tonight's moon phase and where the planets are.
2. Goes through `manifest.json` → `layers`, back to front, once for night and
   once for day, skipping entries whose `modes` / `seasons` don't match.
3. Loads each part. `.svg` parts get `{{tokens}}` filled in. `.js` parts are
   called as `part(ctx, params)` and return SVG text.
4. Scopes each part so parts can't collide. Every `id="x"` becomes
   `id="<part>__x"` (and `url(#x)` / `href="#x"` follow), and every `<style>`
   block is pulled up into one `<style>` (identical blocks are kept once).
5. Writes the result into `template.svg` and saves `dist/`.

If anything is wrong (a typo'd token, a missing part, a part that throws, a
misspelled mode or season name, a malformed date in `seasons.json`), the build
stops with a message naming the file, so a broken header never ships.

## manifest.json

```json
{
  "width": 1000,
  "height": 300,
  "text": {
    "title": "hi, i'm tim",
    "subtitle": "I build things for your internet"
  },
  "layers": [
    "sky",
    { "part": "stars", "modes": ["night"] },
    { "part": "mountains", "params": { "layer": "far" } },
    { "slot": "effect", "params": { "depth": "back" } }
  ]
}
```

Each entry in `layers` is either:

- **a string**: shorthand for `{ "part": "<name>" }`, always included.
- **an object** with exactly one of:
  - `part`: a file in `parts/` (`.svg` or `.js`)
  - `slot`: a name the season fills in. `{ "slot": "effect" }` renders whatever
    the current season's `effect` is (`"snow"`, or a list like
    `["snow", "meteors"]`). If the season doesn't set it, nothing renders.

  and, optionally:
  - `modes`: `["night"]` and/or `["day"]`
  - `seasons`: e.g. `["summer"]`
  - `params`: passed to the part (and used to name its instance, e.g. `mountains-far__tile`)

Conditions combine: `{ "part": "birds", "modes": ["day"], "seasons": ["summer"] }`
only appears on summer days.

## seasons.json

```json
{
  "timezone": "America/New_York",
  "seasons": {
    "winter": {
      "from": "12-01",
      "palette": "winter",
      "trees": "snowcap",
      "effect": "snow"
    }
  },
  "overrides": [
    {
      "from": "08-11",
      "to": "08-13",
      "effect": ["fireflies", "meteors"],
      "note": "Perseid meteor shower"
    }
  ]
}
```

A season runs from its `from` date (MM-DD) until the next one starts. An
override merges its values into the season on matching dates. Use `date` for a
single day or `from`/`to` for a range (ranges may wrap the new year), and
`seasons` to limit it. Values the manifest uses as slots (`effect`) pick parts.
Other values are settings that parts read from `ctx.season` (e.g. `trees`:
`pine`, `snowcap`, `cherry`, `mixed`, `foliage`).

## Adding a part

**Static part:** create `parts/birds.svg`. Use tokens for anything that changes:

```svg
<style>
.birds-fly { animation: birds-fly 40s linear infinite; }
@keyframes birds-fly { from { transform: translateX(1050px); } to { transform: translateX(-100px); } }
</style>
<g class="birds-fly" stroke="{{palette.title}}" fill="none">
  <path d="M0 60 q6 -6 12 0 q6 -6 12 0"/>
</g>
```

Tokens: `{{palette.<key>}}` (arrays by index: `{{palette.sky.0}}`),
`{{season.<key>}}`, `{{text.<key>}}`, `{{mode}}`, `{{width}}`, `{{height}}`, `{{date}}`.

**Computed part:** create `parts/birds.js` exporting `(ctx, params) => svgString`. `ctx` holds:

| key                       | what                                                                             |
| ------------------------- | -------------------------------------------------------------------------------- |
| `mode`                    | `"night"` or `"day"`                                                             |
| `palette`                 | the colors for this season and mode                                              |
| `season`                  | `{ name, palette, trees, effect, … }` after overrides                            |
| `date`                    | `{ y, m, d, mmdd, iso }` in the configured time zone                             |
| `moon`                    | `{ age, phaseAngle, illumination, waxing, name, lon }`                           |
| `sky`                     | `{ sunLon, planets: [{ name, lon, elongation, side }], frame: { hour, label } }` |
| `skyline`                 | `data/skyline.json`                                                              |
| `random(name)`            | a seeded random generator, so output is stable from build to build               |
| `width`, `height`, `text` | from the manifest                                                                |

Then add one line to `manifest.json`. You never need to edit `build.js`.

Ids are scoped for you, including `url(#id)` references inside the part's own
`<style>`. Class names and keyframe names aren't, so start them with the part's
name (`birds-fly`), as the existing parts do. In CSS, select elements by class
rather than `#id`.

## The sky

- **Moon** (`parts/moon.js`): the real phase, lit on the correct side (waxing on
  the right). The halo grows sharply toward full, because a full moon is about
  ten times brighter than a half moon. Around new moon it isn't drawn.
- **When:** the sky is drawn for the best hour tonight (7pm–5am) to see the
  moon: evenings while it's waxing, before dawn while it's waning.
- **Planets** (`parts/planets.js`): Mercury, Venus, Mars, Jupiter and Saturn,
  drawn only if they're above the horizon at that hour and far enough from the
  Sun to see. They're positioned on the same map as the moon, so real close
  approaches show up as close pairs. Positions use JPL's published approximate
  orbital elements (good from 1800 to 2050).
- **Stars:** roughly 40 under a full moon, roughly 95 at new moon.

## Mountains

The hills come from `data/skyline.json`, which the build only reads. It's
generated by `node tools/terrain.mjs` from the settings in `data/terrain.json`:
`style` (rolling, ridged, massifs or minimal), `seed` (re-rolls the arrangement)
and `scale` (overall height). After changing them, run the tool, then
`node build.js`.

## The daily Action

`.github/workflows/header.yml` runs every morning, on any push to your default
branch that changes `header/` (except `dist/`), and from the "Run workflow"
button. It commits `dist/` only when something changed. If you push while it's
running, it rebases onto your commit, rebuilds and tries again. The moon changes daily, so it commits
nearly every day, which also stops GitHub from switching off the schedule
after 60 quiet days.
