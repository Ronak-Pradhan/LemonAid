# Demo photo credits

All three photos come from Wikimedia Commons, by Tomwsulcer, released under CC0 (public domain dedication, no attribution required; credited anyway). Re-saved as smaller JPEGs with the camera EXIF data removed. No people, no addresses.

| File | Source | Change |
|---|---|---|
| `before-leak-under-sink.jpg` | [Kitchen renovation leaky valve beneath kitchen sink](https://commons.wikimedia.org/wiki/File:Kitchen_renovation_leaky_valve_beneath_kitchen_sink.JPG) | Re-saved, EXIF removed |
| `after-attempt1-new-valve.jpg` | [Kitchen renovation replacing valve beneath sink with two compression fitting pipes detached](https://commons.wikimedia.org/wiki/File:Kitchen_renovation_replacing_valve_beneath_sink_with_two_compression_fitting_pipes_detached.JPG) | 782px wide, re-saved |
| `after-attempt2-reconnected.jpg` | Same source as attempt 1 | Cropped and resized so it is a different photo |

Tested on 2026-12-13 with the live pre-check (Gemini), locally and on https://lemonaid-nyc.netlify.app: both after photos pass ("same spot", "problem looks fixed"). The reused before photo is rejected every time. The vision model is not fully deterministic, so the seed script stops with the reasons if a pass ever fails.
