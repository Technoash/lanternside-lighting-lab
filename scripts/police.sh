#!/bin/sh
# The police's sums: scripts/police.ts (lettering, cars, lamps, siren) and scripts/uniform.ts (clothes and kit), bundled and run.
cd "$(dirname "$0")/.." && for n in police uniform; do npx esbuild scripts/$n.ts --bundle --platform=node --format=esm --packages=external --log-level=error --outfile=node_modules/.cache/$n.mjs && node node_modules/.cache/$n.mjs || exit 1; done
