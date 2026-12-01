# Cost vs speed: LinkedIn loop

A 10 second seamless loop for a LinkedIn post (1080 x 1350, 4:5, 30 fps) about
the hook "Most B2B companies pay more for their website every year and get a
slower site in return."

| File | What it is |
| --- | --- |
| `animation.html` | The whole animation. Open it in a browser to preview. |
| `render.mjs` | Renders every frame with Playwright, then encodes the GIF and MP4. |
| `out/cost-vs-speed.gif` | The post asset (gifski, full quality, about 7 MB). |
| `out/cost-vs-speed.mp4` | The same loop as H.264, if you'd rather upload native video. |
| `out/cost-vs-speed-first-frame.png` | Frame 0, the still LinkedIn can show before playback. |

## Changing text, numbers or timing

Everything editable is in the `CONFIG` object at the top of `animation.html`:

- `text`: headline lines, accent words, subline, closer, disclaimer, brand.
- `series`: the five yearly values for each line. Both lines share one scale
  from 0 to `yMax`, so raise `yMax` if a value goes above it.
- `timeline`: when each scene starts, in seconds. `total` is the loop length.
- `motion`: reveal speed, word stagger, blur amounts and camera strength.

The headline's final re-entry is timed from `total`, so the loop always closes
on frame 0.

## Preview

Open `animation.html` in a browser. Space pauses, the arrow keys step one
frame. Add `?t=6.2` to the URL to freeze on a moment.

## Render

You need Node, ffmpeg and Playwright. gifski is optional but gives a much
cleaner GIF (ffmpeg's palette encoder is the fallback).

```bash
npm i --no-save playwright && npx playwright install chromium
```

```bash
brew install gifski ffmpeg   # or: cargo install gifski
```

```bash
node social/linkedin/cost-vs-speed/render.mjs
```

`--stills 0,3.2,8` writes single frames to `out/stills/` for a quick check, and
`--max-mb 10` sets the GIF size cap. The script lowers gifski quality only if
the GIF goes over the cap.

## Brand sources

Colors and the type stack come straight from `src/styles/main.css`, which the
page links to, so a token change there carries over on the next render. The
fonts are the site's own Blauer Nue files in `public/fonts/`, and the mark is
`public/WaveWeb_Logo.png`.
