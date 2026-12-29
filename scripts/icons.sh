#!/usr/bin/env bash
# Renders the toolbar/store icons from assets/*.svg (16 px from its own, thicker-stroked drawing). Needs rsvg-convert.
set -euo pipefail
cd "$(dirname "$0")/.."
rsvg-convert -w 16 -h 16 assets/icon-16.svg -o public/icon/16.png
for s in 32 48 128; do rsvg-convert -w "$s" -h "$s" assets/icon.svg -o "public/icon/$s.png"; done
