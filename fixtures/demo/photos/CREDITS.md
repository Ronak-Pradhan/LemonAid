# Demo photo credits

The three plumbing photos come from Wikimedia Commons, by Tomwsulcer, released under CC0 (public domain dedication, no attribution required; credited anyway). Re-saved as smaller JPEGs with all EXIF and camera data removed. No people, no addresses.

| File | Source | Change |
|---|---|---|
| `before-leak-under-sink.jpg` | [Kitchen renovation leaky valve beneath kitchen sink](https://commons.wikimedia.org/wiki/File:Kitchen_renovation_leaky_valve_beneath_kitchen_sink.JPG) | Re-saved, EXIF removed |
| `after-attempt1-new-valve.jpg` | [Kitchen renovation replacing valve beneath sink with two compression fitting pipes detached](https://commons.wikimedia.org/wiki/File:Kitchen_renovation_replacing_valve_beneath_sink_with_two_compression_fitting_pipes_detached.JPG) | 4:3 crop around the new valve (692x519), thread tape tinted gray, re-saved |
| `after-attempt2-valve-closeup.jpg` | Same source as attempt 1 | Tighter 4:3 crop on the new valve and its handle (613x460), thread tape tinted gray, re-saved |

The two heat photos (`heat-before-65f.jpg`, 65F on the thermostat; `heat-after-69f.jpg`, 69F) were taken by the team on a real apartment thermostat for `scripts/seed-demo.mjs --story heat`. Re-saved as JPEGs at most 1200 px on the long side, EXIF removed. No people, no addresses.

Why the edits: the after photos are 4:3 because every screen shows photos at 4:3, so viewers see what the model saw. The new valve's thread tape is green in the source, and the model sometimes read it as the green corrosion from the before photo (2 of 10 runs before the tint), so it is tinted gray like ordinary white tape. Nothing else in the photos is changed.

## Measured with the live pre-check: Claude (the app's model)

2026-12-13, same protocol as the Gemini round below: the pre-check prompt that judges the reported problem (`netlify/server/lib/ai/precheck.ts`), 10 runs per photo against `before-leak-under-sink.jpg` and the story's detected problem, with the resident's language set to Spanish (so every verdict also carries its reasons in English and Spanish). "Pass" and "fail" are the model's own verdicts (same spot and problem gone). "Error" is the call failing (the app then shows an estimate); there were none. Median latency is the whole pre-check, measured from a laptop in New York. Request as shipped (`netlify/server/lib/ai/anthropic.ts`): the prompt first, then the two photos labelled "Image 1:" and "Image 2:", structured JSON output, effort medium.

| After photo | `claude-haiku-5-5` (default) | `claude-sonnet-5-5` |
|---|---|---|
| `after-attempt1-new-valve.jpg` (should pass) | 10 pass, 0 fail, 0 error; median 3.9 s | 0 pass, 10 fail, 0 error; median 2.1 s |
| `after-attempt2-valve-closeup.jpg` (should pass) | 10 pass, 0 fail, 0 error; median 4.3 s | 0 pass, 10 fail, 0 error; median 2.1 s |
| `before-leak-under-sink.jpg` re-sent (should fail; the seed's rejected photo) | 0 pass, 10 fail, 0 error; median 1.8 s | 0 pass, 10 fail, 0 error; median 1.7 s |
| A different sink (Commons, not in the repo; should fail) | 0 pass, 10 fail, 0 error; median 2.4 s | 0 pass, 10 fail, 0 error; median 2.1 s |

`claude-haiku-5-5` is the default: every verdict right, about 4 s on a repair photo. `claude-sonnet-5-5` (and `claude-opus-5-5`, 0 of 4 on attempt 2 in a short probe) reads the new valve as a different fixture (a single-outlet valve with one copper line, where the before photo shows a corroded dual-outlet valve) and says it is not the same spot, although the prompt allows a part replaced in the same place.

How the request was tuned, all with `claude-haiku-5-5` on the two repair photos (the two photos that should fail were right in every round): photos before the prompt at effort low, wrong on both in a first probe; photos first at effort high, 9 and 7 of 10 right; prompt first at effort low, 5 and 10 of 10; prompt first at effort medium, 10 and 10 of 10 in two separate 10-run rounds. Photo analysis of `before-leak-under-sink.jpg` (one run each, English and Spanish, about 4 s) finds the right problem: plumbing, corroded shut-off valve fittings under the sink with green deposits.

## Measured with the live pre-check: Gemini (before the switch to Claude)

2026-12-13, `gemini-3.5-flash-lite` (then the default model), with the pre-check prompt that judges the reported problem (`netlify/server/lib/ai/precheck.ts`), 10 runs per photo against `before-leak-under-sink.jpg` and the story's detected problem. "Pass" and "fail" are the model's own verdicts (same spot and problem gone). "Unavailable" is the model answering 429 or 503: the app then shows an estimate, and the seed script starts the story over.

| After photo | Pass | Fail | Unavailable |
|---|---|---|---|
| `after-attempt1-new-valve.jpg` | 9 | 0 | 1 |
| `after-attempt2-valve-closeup.jpg` | 8 | 0 | 2 |
| `before-leak-under-sink.jpg` re-sent (the seed's rejected photo) | 0 | 9 | 1 |
| A different sink (Commons, not in the repo) | 0 | 9 | 1 |

An earlier 10-run round on the same photos, with the prompt worded "is the reported problem still visible", gave 10/10 and 10/10 passes and 9/9 fails for the re-sent before photo. Since Dec 13 the pre-check has no freshness or reuse checks: the seed's rejected photo (the before photo sent as "after") fails on the model's verdict alone, because the problem is still visible.
