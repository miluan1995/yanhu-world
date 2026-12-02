# Render-mode integration plan (app side) — PLAN ONLY

Status 2026-12-02 22:xx CST: **not applied.** Two other agents are editing `main.js`, `saltlake.js`, `lighting.js`
and friends; this file lists the exact changes for whoever owns `app/src` next. Line numbers were read from the
working tree at the time of writing (main.js 348 lines, saltlake.js 517, weather.js 59, materials.js 229, sun.js 17,
props.js 162, gi.js 93). They move as those agents work, so each item also gives a grep pattern.

Goal: with `?render=1`, every frame is a pure function of the sequence time `t` (renderAt contract, seeconvm
§7/§9; scenario-labs kinetic engines, MIT). Acceptance: `qa/seek_check.mjs` PASS (frame k cold == frame k after
k-1, and k twice on one page) and `qa/freeze.py` shows no unplanned freeze on a moving shot.

## The contract `render.mjs` expects

```js
// set only after world data, GLBs (window.__yhPending === 0), textures, fonts and the GI bake are done
window.__ready = true;            // or window.__error = 'reason' (render.mjs fails at once instead of timing out)
window.renderAt = (t) => {...};   // seconds on the sequence clock; may return a Promise; renders exactly one frame
window.__subjectRect = () => ({ x, y, w, h });   // optional: CSS-px bbox of the subject (qa/subject_width.py)
```

URL: `?render=1&shot=<id>&fps=24` plus the shot's `app_query` (`sl`, `t`, `gi`, `season`, `w`, `q`).
render.mjs warms up by calling `renderAt(t_first)` `--warmup` times (default 8) before it captures.

## Changes, file by file

### 1. `main.js` — the animation loop (`main.js:284`, grep `renderer.setAnimationLoop(`)
- Factor the loop body (lines 285–342) into `function frame(dt, simT)`; keep `renderer.setAnimationLoop(() => { timer.update(); frame(Math.min(timer.getDelta(), 0.05), timer.getElapsed()); })` **only when not render mode**.
- `const RENDER = new URLSearchParams(location.search).has('render');` near `main.js:34` (`const Q = ...get('q')`).
- In render mode: `renderer.setAnimationLoop(null)`; `window.renderAt = (t) => frame(1 / FPS, t)` where `FPS = +q.get('fps') || 24`.
  `dt` must be the constant `1/FPS`, never wall time; anything that integrates `dt` must instead be written from `t`.
- Inside `frame` in render mode:
  - **Camera** (`main.js:306–312`, grep `camera.position.lerp(`): the third-person lerp `1 - Math.pow(0.0001, dt)` depends on history → skip it; set the camera from the shot (item 8).
  - **Player** (`main.js:287–304`): input, gravity `vy`, `pushOut` all integrate state → skip; place the e-bike/car from `shots.json.tracks[track]` at `t` (interpolate keys; heading from `heading_rad`). Leg swing `timer.getElapsed()` (`main.js:296`) → use `t`.
  - **HUD**: `fpsAcc/placeT/clockT` (`main.js:336–342`) → skip; hide `#hud,#panel,#help,#credit,#joy,#jump` (reuse the `body.shot` rule at `main.js:249`).
  - **GI bake trigger** (`main.js:328–333`, waits for `__frames > 2` and `__yhPending <= 0`): in render mode run the bake once during startup (call `frame` 3× at t=0 off-screen, then bake), then set `window.__ready = true`. Today the ready flag is `window.__yhReady` (`main.js:253–254`, `332`); keep it and add `__ready` after it.
  - **Pixel ratio** (`main.js:26`, `setPixelRatio(Math.min(devicePixelRatio, ...2))`): in render mode use `devicePixelRatio` exactly (render.mjs sets it with `--dsf`) so the canvas is W·dsf × H·dsf.
  - `setTimeout(... loading.remove(), 700)` (`main.js:281`): in render mode remove `#loading` synchronously before `__ready`.
- **Sun time** (`simDate()` `main.js:268–274`, grep `beijingNow()`): render mode reads `?date=YYYY-MM-DD&time=HH:MM` (Beijing) or `shots.json.light` and never calls `Date.now()`. Optional time-lapse: `time + t * rate`.

### 2. `saltlake.js` — three private rAF loops
- `saltlake.js:111` (grep `const tick = () => { this.done = false;`): PlanarMirror resets `done` every rAF so `update()` renders once per frame. In render mode there is no rAF; expose `mirror.reset()` and call it at the top of `renderAt` (or reset `done` inside `frame`). Without this the mirror shows the previous frame's reflection (a one-frame lag → seek check fail).
- `saltlake.js:500–501` (grep `const tickC = () =>`): cloud underside emissive follows `L.sunI`. Move the body into a function called from `frame()` after `lighting.update(...)`; drop its rAF in render mode.
- `saltlake.js:513–514` (grep `U.uTime.value = (performance.now() - t0)`): water ripple time. In render mode set `U.uTime.value = t` from `renderAt` (export a `setTime(t)` or write `window.__sl.U.uTime.value = t`, `__sl` already exposes `U`).
- Any later animated shader in this file: same rule — uniform from `t`, no rAF, no `performance.now()`.

### 3. `weather.js` — random particles + real clock + live fetch
- `weather.js:10` (grep `Math.random() - 0.5) * 60`): seed it (mulberry32 with a fixed seed, e.g. `?seed=` default 1).
- `weather.js:49–56` `update(dt, …)`: particles integrate `y -= fall*dt` and snow uses `performance.now()` (`weather.js:50`). Make positions closed-form in `t`: `y = wrap(y0 - fall*t, -10, 20)`, snow drift `x0 + 0.3*(-cos(t+i)+cos(i))`. Scenario rule: particles are closed-form, no accumulated state.
- `weather.js:14` `fetchLive()` + `setInterval(15 min)`: live Open-Meteo data changes the look between runs. Render mode: skip the fetch; use the shot's `w` (`clear|rain|snow|fog`) as a fixed manual mode. (Today the fallback clicks `[data-w=clear]` after load.)

### 4. `materials.js:33` — facade noise
- grep `Math.random() < .5 ? '0,0,0'`: replace `Math.random` with the seeded `rnd()` already used at `materials.js:60` (or a module-level mulberry32). Otherwise every load draws a different facade texture (seek check sees it on any shot with 钟楼小区 facades).

### 5. `sun.js:2` — `beijingNow()` uses `Date.now()`
- Keep it for live mode. Add `export function beijingAt(dateStr, timeStr)` and have `simDate()` call it in render mode (item 1).

### 6. `props.js` — season + light pool
- `props.js:98` season from `Date.now()` (grep `new Date(Date.now() + 8 * 3600e3)`): render mode passes `?season=` (already supported) — make render mode require it so the clock never decides.
- `props.js:150–161` `update(day, k, cam, dt)`: the 8 night PointLights are re-assigned every 0.5 s of accumulated `dt` → depends on history. Render mode: re-assign every frame (pass `dt` large, or add a `force` flag).

### 7. Subject bbox (for `qa/subject_width.py`)
- `window.__subjectRect = () => { box.setFromObject(subject); project 8 corners with camera; return {x,y,w,h} in CSS px }` where `subject` is the e-bike/car group (`player`) or the 钟楼 landmark root for `zl_*`.

### 8. `?shot=` camera from shots.json
- Fetch `tools/cine/shots.json` in render mode (copy it to `app/public/data/cine/shots.json` at build time, or import it through Vite with `?raw`; it contains no reference pixels, only numbers).
- Camera at `t`: port `camAt()` from `tools/cine/lib/cine.mjs` (linear or Catmull-Rom over `path` keys, focal lerp). Then `camera.position.set(...pos); camera.fov = 2*atan(20.25/(2*focal_mm)) deg; camera.near = 0.3; camera.updateProjectionMatrix(); camera.lookAt(...target)`. World frame = app frame (x east, y up, z south), so **no** 钟楼-local conversion (that conversion is only for the legacy `?cam=` fallback).
- Keep `?cam=` working for the review stills (saltlake-r1 `shots.py` and `work/realism2/tools/shots2.mjs` use it).

### 9. Things that are already fine
- `lighting.js` exposure (`lighting.js:236–241`) is computed per frame from the sun, no temporal adaptation: deterministic. No TAA/TRAA pass found (grep `TAA|accum|temporal` in lighting.js: none), so `--warmup` mostly covers CSM/mirror first-frame setup.
- `gi.js:59/90` `performance.now()` only times the bake (log), no effect on pixels.

### 10. Verify after integrating
```
node tools/cine/qa/seek_check.mjs --shot cg01_lowlead --k 12 --out out/qa --mode renderat
node tools/cine/render.mjs --shot cg01_lowlead --dur 2 --size 640x360 --out out/cg01.mp4 --force
bash tools/cine/qa/run_qa.sh out/cg01.mp4 out/qa
```
Pass bar: seek `identical` or mean_abs ≤ 0.5 and frac_gt8 ≤ 0.001; freeze 0 unplanned; flash ≤ 3/s; subject width ≥ shot min.
