# AMA-1 desert system: final status (v37)

Honest status. "Tested" means exercised by an automated browser test in the dev sandbox (software renderer, no GPU, no speakers).

## Developer settings (where to change things)
- src/desert_config.js: DESERT_CFG (terrain/dune parameters), SURFACES (grip, sinking, drag per surface), VILLAGES, CAMPS, PADS (positions/radii).
- src/models.js CAR_TYPES: vehicle dimensions, power, mass, kit.
- src/drive.js: steering, gears, drive type per vehicle; OFFROAD list.
- src/contracts.js: DSITES and the "desert" contract category (kinds water/supply/safari, kg, rates).
- src/rescue.js: rescue quote and cost formula.
- QUAL table in src/game.js: low/med/high (draw radius, pixel ratio, shadow size, traffic, pedestrians, birds).

## Measured cost (draw calls / triangles, same scene)
| quality | village | dunes | city |
|---|---|---|---|
| low | 351 / 192k | 236 / 92k | 607 / 221k |
| med | 360 / 208k | 345 / 149k | 727 / 269k |
| high | 468 / 277k | 393 / 162k | 776 / 325k |
FPS in the sandbox is not meaningful (software rendering). Automatic quality drop exists when FPS stays under 22 for 8 s.

## Tested
terrain/surfaces/bog physics, 8 desert vehicles, villages/camps/stations, night sky, rain/wetness/puddles/fog, rescue cycle, field repair, map POIs + GPS, water contract with cargo mass, safari contract end to end (payment 2500 -> 2811), tyre change at a shop (cost 85, tyre becomes sand), GPS and wetness restored after reload, 18-step regression, old suites.

## Not tested / known gaps
Audible sound quality; real GPU frame rate on user devices; heavy rescue truck variant; rescue of flipped or sunk cars; visible cargo on the vehicle; rescue state not saved; interior camera inside desert vehicles not reviewed; helicopter, train, balloon, tall tower, waterfalls, lighthouse, yachts, snow peaks not built.
