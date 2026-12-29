#!/bin/sh
# Bundles and runs make.ts with whatever it is given.
cd "$(dirname "$0")/../.." && npx esbuild tools/clothes/make.ts --bundle --platform=node --format=esm --packages=external --log-level=error --outfile=node_modules/.cache/clothes.mjs && exec node node_modules/.cache/clothes.mjs "$@"
