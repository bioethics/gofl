#!/bin/sh
# Plays every course with the bot, four at a time.  sh tests/all.sh [seeds] [ball]
cd "$(dirname "$0")/.." || exit 1
printf '%s\n' classic desert vault spire hills ponds polarity mars underground storm windward tropicalia cartography |
  xargs -P 4 -I{} luajit tests/session.lua {} "${1:-1}" "${2:-classic}" | sed -u 's/^\(.\{330\}\).*/\1/'
