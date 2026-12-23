#!/bin/sh
# Packs the game into dist/gofl.love, which LÖVE opens directly.
set -e
cd "$(dirname "$0")/.."
mkdir -p dist
rm -f dist/gofl.love
zip -9 -q -r dist/gofl.love main.lua conf.lua src data assets
ls -l dist/gofl.love
