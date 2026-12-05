# Project-wide Engineering Audit — 2026-12-04

> Scope: repository-wide architecture, product requirements, build/data pipeline, browser runtime, reliability, visual QA, performance, CI/CD, documentation, and delivery gates.
>
> This document is an engineering baseline, not a claim that every scenario has been runtime-tested. Findings are separated into static observations and validations still required.

## 1. Executive summary

The project is a browser-based, Three.js 3D digital reconstruction / explorable world for Yuncheng (运城), with Salt Lake (盐湖) as a major geographic area. It is no longer accurately described as a small white-box city demo.

The project has four coupled engineering systems:

1. Geographic content production: source datasets, preprocessing, terrain, roads, buildings, districts, landmarks, facades, and binary asset generation.
2. Browser runtime: Three.js scene, camera and player controls, vehicle modes, lighting/weather, regional streaming, LOD and asset lifecycle.
3. Visual quality pipeline: repeatable camera shots, reference-image comparison, FLIP measurements, review artifacts and human blind review.
4. Delivery pipeline: npm/Vite build, generated-data validation, GitHub Actions, Pages deployment and screenshot jobs.

The highest-risk area is the boundary between data production and browser consumption. A green deployment of the current main branch does not prove that all regions load, that transient failures recover, that the PR branches build, or that target visual quality and real-GPU performance have been achieved.

### Current release posture

- Main branch is to remain protected from this audit work.
- Four existing implementation PRs are still review candidates, not accepted releases.
- PR branch build/runtime verification is incomplete.
- The current project visual target (FLIP <= 0.10 and blind review) is a target, not a verified achieved result.
- SwiftShader screenshot automation is useful for deterministic rendering regression, but it is not a substitute for real-GPU performance measurements.

## 2. Product scope and requirements

### 2.1 Product intent

Deliver a convincing, navigable, browser-based 3D representation of Yuncheng, with the Salt Lake region and connected urban / geographic areas represented at useful geographic and visual fidelity.

### 2.2 Geographic and content scope

The project status documentation describes the following content scope; each item must be checked against actual generated data and runtime coverage before being marked complete:

- Core urban area and city building dataset.
- Northern Salt Lake area and streamed building districts.
- Xiezhou corridor.
- Zhongtiao Mountain terrain.
- Salt Lake terrain / shoreline / environmental content.
- Guandi Airport and other named landmarks / destination areas.
- Roads, buildings, terrain, landmarks, and supporting props.

The project status documentation reports approximately 47k buildings in the core city and approximately 182k buildings in the northern Salt Lake area. Treat these as documented estimates until regenerated manifests or runtime counters confirm the current counts.

### 2.3 User-facing capabilities

The intended user experience includes:

- Browser-based 3D exploration.
- Walking and vehicle travel modes (including electric two-wheeler and car modes where implemented).
- Desktop and touch/mobile controls.
- Regional / district streaming rather than loading all geographic content at startup.
- Terrain, building, road and landmark rendering.
- Weather / time-of-day presentation where implemented.
- Shareable and repeatable visual review viewpoints.

For each capability, acceptance must cover both successful operation and failure / recovery behavior.

### 2.4 Visual acceptance

The project status documentation identifies FLIP <= 0.10 plus blind review as the final quality goal, with a looser intermediate milestone. The documented current FLIP range is materially above the final goal. These figures are project-reported status, not independently reproduced measurements in this audit.

Required evidence:
- Fixed reference images and camera definitions.
- Reproducible render settings and image dimensions.
- Per-shot FLIP results, summary statistics and comparison images.
- Explicit fail threshold in automation (not just a CSV report).
- Human blind review for perceptual quality and obvious geographic / architectural errors.
- Separate treatment of nondeterministic effects such as weather, animation, and temporal lighting.

## 3. System architecture

### 3.1 Data production

Expected flow:

`source datasets -> preprocessing / generators -> validated region manifests and binary assets -> app/public/data`

Main areas to audit:
- `pipeline/`: data preparation and region generation.
- `tools/facades/`: facade generation rules and derived assets.
- `app/public/data/`: committed or generated browser-consumable data.
- Region manifests and binary files: dimensions, data type, coordinate reference, bounds, counts, checksums and generator provenance.

### 3.2 Browser runtime

Expected flow:

`app/src/main.js -> core scene / render loop -> region modules -> terrain/building/road/landmark assets`

Key runtime modules include:
- `main.js`: application bootstrap and core data.
- `city.js`: core city building / district loading.
- `district.js`: streamed district data and building chunks.
- `ring.js`: ring / far-area patches.
- `xiezhou.js`: Xiezhou terrain and building content.
- `saltlake.js`, `ridge.js`, `bake.js`: additional geographic content and support paths.
- `controls.js`: player and touch / desktop controls.
- `lighting.js`, `weather.js`: presentation and environmental state.

This is a module map based on repository structure and inspected source files. Exact dependency ownership and lifecycle contracts should be documented in code as part of follow-up work.

### 3.3 Quality and delivery

- `.github/workflows/`: CI, Pages deployment, screenshot / review jobs.
- `.github/actions/`: reusable build and data actions.
- `tools/shots/` and `tools/cine/`: shot automation and visual QA.
- `app/package.json` / lockfile / Vite config: frontend dependency and build contract.

## 4. Findings and risk register

Severity meanings:
- **P0**: blocks trustworthy builds, data correctness, or reliable application startup / core loading.
- **P1**: materially affects regional reliability, release confidence, quality measurement, performance or project maintainability.
- **P2**: important product polish, accessibility, documentation and longer-term maintainability.

### P0 — Build and data correctness

#### P0-1: One authoritative data-build contract

Risk: local development, CI, Pages and screenshot jobs can drift in how generated data is produced or validated.

Required:
- One documented and reusable data build entry point.
- Pin source archives and verify SHA256 before extraction.
- Pin / declare Python and npm dependencies.
- Validate generated data after both cache-hit and cache-miss paths.
- Include all generator inputs and scripts in cache keys, including dynamically imported generators.
- Fail with clear diagnostics when an input is absent, malformed or has a mismatched checksum.
- Avoid leaving partially generated output that a later run can mistake for valid output.

Acceptance:
- Clean environment build passes.
- Cache-cold and cache-warm builds both pass.
- Repeated build produces equivalent manifests / deterministic outputs where determinism is expected.
- Generated artifacts are not accidentally committed unless explicitly required.
- `npm ci`, data build, data validation and `npm run build` all pass on the same candidate SHA.

#### P0-2: Validate producer-consumer data contracts

Risk: data files may exist but not match the dimensions, types, schemas or coordinate assumptions expected by browser loaders.

Required validation:
- Every manifest reference resolves to an existing file.
- Binary byte length matches declared width, height and element size.
- Terrain data type and dimensions match the consumer implementation.
- Building chunk records validate their full schema, including optional / count fields.
- Coordinates and geographic bounds are finite and within expected ranges.
- Counts are non-negative and internally consistent.
- Duplicate chunk identifiers and duplicate manifest entries are rejected.
- Empty / truncated / HTML error payloads are rejected as data.
- Generator version, input checksum and output schema version are traceable.

Acceptance:
- Unit fixtures cover valid data, truncated binaries, wrong dimensions, malformed JSON, duplicate IDs, missing files and invalid coordinates.
- Validator exits non-zero on each invalid fixture.
- A full generated dataset validates before browser build / deployment.

#### P0-3: Runtime loading must have bounded recovery

Risk: network errors, 404s, 429s and 5xx responses can leave a region permanently absent, cause repeated requests, or leave internal state stuck in loading / done.

Required loader contract:
- Check HTTP status before parsing JSON or consuming binary payloads.
- Retry only transient failures (network errors, 408, 429 and selected 5xx).
- Treat permanent 4xx (especially 404) as fail-fast unless the resource is explicitly optional.
- Use bounded exponential backoff with jitter and a total retry budget.
- Ensure there is one clear owner of retries; do not stack independent retry loops without a shared budget.
- Prevent duplicate concurrent requests for the same asset.
- Support cancellation / stale-request invalidation when the player leaves a region or a newer request supersedes the old one.
- Expose observable state: idle, loading, retry_wait, loaded, failed.
- A terminal failure must not be silently marked loaded or permanently done.
- A later explicit retry / re-entry may recover a previously failed transient resource.
- Record useful diagnostics (region, asset, attempt, status, elapsed time).

Acceptance:
- Simulated offline, timeout, 404, 429, 500 and recovery-after-failure tests.
- Assert exact upper bound on attempts and no retry for permanent errors.
- Assert duplicate callers share a single in-flight request.
- Assert region state returns to a retryable state after transient failure.
- Assert polling stops when all chunks are loaded or terminally failed.

### P1 — Regional runtime and release confidence

#### P1-1: Region lifecycle consistency

All region modules should follow the same documented lifecycle model. The current modules have different polling and completion semantics, which increases the risk of one region becoming stuck or polling forever.

Required:
- Common region / chunk state helper or a written shared contract.
- Explicit terminal failure and retry scheduling.
- Polling or scheduling stops when no work remains.
- Region transitions do not leak stale geometry, materials, textures or event listeners.
- Re-entering a region does not create duplicate scene objects or duplicate requests.

#### P1-2: Version and build provenance

Risk: README, package version, HTML version and runtime build metadata have been inconsistent.

Required:
- One source of truth for semantic version.
- Build commit SHA and build timestamp embedded at build time.
- Runtime diagnostic surface (for example `window.__yhBuild`) must match the deployed artifact.
- README and project status documentation must describe the same release line.
- Release / deployment artifacts must identify the exact source commit.

#### P1-3: Visual QA must be a gate

Risk: metrics can be generated without failing the job when a threshold is exceeded.

Required:
- Configurable FLIP threshold and explicit non-zero exit on failure.
- Reference images and shot definitions versioned or stored in a controlled artifact system.
- Summary report contains mean, median, P95, worst shot and per-shot status.
- Missing references or mismatched dimensions fail clearly.
- Human blind review remains required for major visual releases.

#### P1-4: Real-GPU performance baseline

Do not optimize memory disposal, streaming radius, shadows or geometry based only on intuition or SwiftShader screenshots.

Measure at minimum:
- 1080p average FPS, P95 frame time and minimum FPS.
- Initial download / decoded resource volume.
- JS heap and GPU memory where the browser exposes reliable measurements.
- Cold-start and warm-start loading time.
- 20-minute stability run.
- Repeated travel between core city, Salt Lake districts, Xiezhou and ring / mountain areas.
- At least one representative desktop GPU and one representative integrated / mobile-class device.

Keep SwiftShader CI regression results separate from real-GPU performance results. Do not publish a performance claim without device, browser, resolution, scene, duration and measurement method.

#### P1-5: Mobile and accessibility

Required:
- Safe-area insets on notched devices.
- Touch targets sized for fingers and controls that do not overlap core HUD.
- Readable text / contrast under bright sky and varied backgrounds.
- Keyboard alternatives and accessible labels for interactive controls.
- Correct pointer / touch cancellation and multi-touch behavior.
- Reduced-motion / low-performance mode where feasible.

### P2 — Product polish and maintainability

- Improve README with accurate project scope, current capabilities, setup and reproducible development commands.
- Keep `docs/STATUS.md` as a dated status report with links to evidence, not an undated source of truth.
- Add module ownership and data contract documentation.
- Add error / loading UI for unavailable regions rather than silently showing empty space.
- Audit asset disposal and event listener cleanup after baseline measurements exist.
- Add browser compatibility matrix and supported device expectations.
- Keep source attribution and licensing / data provenance visible.

## 5. Existing pull request review

The following PRs are review candidates and are not accepted releases. Do not merge them solely because GitHub reports a clean mergeability state.

### PR #1 — P0-3 loader retry
https://github.com/miluan1995/yanhu-world/pull/1

Direction is useful: bounded retries and explicit region state are needed. Review focus:
- Avoid nested retry loops (helper retry plus outer region retry) multiplying total attempts.
- Ensure Xiezhou retries every actual payload request, not only its metadata.
- Confirm permanent 4xx does not enter an outer retry cycle.
- Ensure ring state transitions, terminal failure and polling shutdown are coherent.
- Add failure simulation tests and run build / browser tests.

### PR #2 — P0-1 unified data build
https://github.com/miluan1995/yanhu-world/pull/2

High-value infrastructure change. Review focus:
- Run the full build from a clean environment.
- Verify all source pack URLs, SHA256 values, extraction paths and Python dependencies.
- Verify cache key covers every generator input and dynamic import dependency.
- Verify validator against actual generated outputs and negative fixtures.
- Run cache-hit and cache-miss paths.
- Confirm Pages and screenshot workflows use the same action and expected output paths.

### PR #3 — P1-2 version metadata
https://github.com/miluan1995/yanhu-world/pull/3

Reasonable change, but version alignment alone is insufficient. Review focus:
- Confirm Vite placeholder replacement works in production build.
- Confirm runtime build metadata is present and correct.
- Update README scope / setup / feature list, not just version string.
- Verify commit metadata behavior for local builds and CI builds.

### PR #4 — P0/P1 shared data fetch retry
https://github.com/miluan1995/yanhu-world/pull/4

Useful shared abstraction. Review focus:
- Confirm all intended world-data fetches use the helper.
- Confirm status handling and retry budget are correct.
- Confirm callers handle rejected promises and update region state.
- Avoid overlap / nested retries with PR #1.
- Test 404 fail-fast, 429 / 5xx retry, network recovery and abort behavior.

## 6. Required test matrix

| Layer | Test | Expected evidence |
|---|---|---|
| Static | ESLint / syntax / import graph | Clean output and exact SHA |
| Dependencies | `npm ci` | Lockfile-consistent install |
| Data build | Clean build | Logs, duration, source checksums |
| Data validation | Full generated dataset | Machine-readable validation report |
| Frontend build | `npm run build` | Build log and output artifact |
| Loader unit tests | 404 / 429 / 500 / offline / recovery | Attempt count and state transitions |
| Browser smoke | Startup and core city | Console / network log, screenshot |
| Regional smoke | Salt Lake, Xiezhou, ring, ridge, districts | Region load status and screenshots |
| Regression | Fixed camera shot set | Per-shot image diff and FLIP report |
| GPU performance | 1080p representative scenes | FPS / P95 frame / heap / GPU data |
| Stability | 20-minute travel and region transitions | No runaway requests, stuck states or material memory growth |
| Mobile | Touch / safe-area / HUD | Device and browser evidence |

## 7. Execution order

1. Freeze and record the exact main SHA used for the audit.
2. Complete PR #2 data build and validator review; run clean and cached builds.
3. Finalize a single loader contract shared by PR #1 and PR #4; eliminate retry multiplication.
4. Run unit tests for transient and permanent failures.
5. Run full browser build and regional smoke tests on the candidate branches.
6. Complete PR #3 metadata and documentation alignment.
7. Establish real-GPU baseline before performance optimization.
8. Add FLIP threshold gating and blind review.
9. Address mobile UI / accessibility and longer-term asset lifecycle improvements.

## 8. Branching, review and merge policy

- Do not commit audit or remediation changes to `main`.
- Each independently reviewable fix gets its own branch and pull request.
- Keep PRs Draft until the relevant test evidence is attached.
- Do not merge without explicit project-owner approval.
- A clean mergeability result is not equivalent to passing tests.
- Report static review, build validation, browser runtime and real-GPU validation as separate statuses.
- Any test not actually run must be marked **Not run**, never inferred as passed.

## 9. Evidence required for sign-off

A PR can move from Draft to ready-for-review only when it includes:
- Exact tested commit SHA.
- Commands and environment used.
- Build / test logs.
- Data validation report where applicable.
- Browser screenshots and console / network evidence for runtime changes.
- Performance report with hardware and test conditions where applicable.
- Known limitations and remaining risks.

## 10. Audit limitations

This audit is based on repository tree, selected source modules, project documentation, workflow definitions and the current PR patches visible through GitHub. It is a broad static review, not a complete execution-based verification.

Not completed as part of this document:
- Local `npm ci` or `npm run build` on a clean workstation.
- Full data regeneration from all upstream source packs.
- Browser testing of every region and failure mode.
- Real-GPU performance profiling.
- Independent reproduction of the reported FLIP measurements.
- Full legal / license review of every upstream dataset and asset.

These items remain explicit acceptance work, not assumed successes.

---

**Audit date:** 2026-12-04  
**Repository:** `miluan1995/yanhu-world`  
**Target branch:** `main` (read-only for this audit)  
**Audit branch:** `docs/project-wide-audit-2026-12-04`
