# Demo photo credits

All three photos come from Wikimedia Commons, by Tomwsulcer, released under CC0 (public domain dedication, no attribution required; credited anyway). Re-saved as smaller JPEGs with all EXIF and camera data removed. No people, no addresses.

| File | Source | Change |
|---|---|---|
| `before-leak-under-sink.jpg` | [Kitchen renovation leaky valve beneath kitchen sink](https://commons.wikimedia.org/wiki/File:Kitchen_renovation_leaky_valve_beneath_kitchen_sink.JPG) | Re-saved, EXIF removed |
| `after-attempt1-new-valve.jpg` | [Kitchen renovation replacing valve beneath sink with two compression fitting pipes detached](https://commons.wikimedia.org/wiki/File:Kitchen_renovation_replacing_valve_beneath_sink_with_two_compression_fitting_pipes_detached.JPG) | 4:3 crop around the new valve (692x519), thread tape tinted gray, re-saved |
| `after-attempt2-valve-closeup.jpg` | Same source as attempt 1 | Tighter 4:3 crop on the new valve and its handle (613x460), thread tape tinted gray, re-saved |

Why the edits: the after photos are 4:3 because every screen shows photos at 4:3, so viewers see what the model saw. The new valve's thread tape is green in the source, and the model sometimes read it as the green corrosion from the before photo (2 of 10 runs before the tint), so it is tinted gray like ordinary white tape. Nothing else in the photos is changed.

## Measured with the live pre-check

2026-12-13, `gemini-3.5-flash-lite` (the default model), with the pre-check prompt that judges the reported problem (`netlify/server/lib/ai/precheck.ts`), 10 runs per photo against `before-leak-under-sink.jpg` and the story's detected problem. "Pass" and "fail" are the model's own verdicts (same spot and problem gone). "Unavailable" is the model answering 429 or 503: the app then shows an estimate, and the seed script starts the story over.

| After photo | Pass | Fail | Unavailable |
|---|---|---|---|
| `after-attempt1-new-valve.jpg` | 9 | 0 | 1 |
| `after-attempt2-valve-closeup.jpg` | 8 | 0 | 2 |
| `before-leak-under-sink.jpg` re-sent (the seeded "reused photo") | 0 | 9 | 1 |
| A different sink (Commons, not in the repo) | 0 | 9 | 1 |

An earlier 10-run round on the same photos, with the prompt worded "is the reported problem still visible", gave 10/10 and 10/10 passes and 9/9 fails for the re-sent before photo. The seeded "reused photo" also fails the exact checks every time (same bytes as a stored photo, captured two days earlier), whatever the model says.
