#!/bin/sh
# The police's sums: scripts/police.ts (lettering, cars, lamps, siren) scripts/uniform.ts (clothes and kit), scripts/motor.ts (the motorbike and its rider) and scripts/room.ts (room for it all in the rays' tables: a minute), bundled and run.
cd "$(dirname "$0")/.." && for n in police uniform motor room; do npx esbuild scripts/$n.ts --bundle --platform=node --format=esm --packages=external --log-level=error --outfile=node_modules/.cache/$n.mjs && node node_modules/.cache/$n.mjs || exit 1; done
