#!/usr/bin/env bash
# Builds dist/mod_brandfilter.zip, installable from Joomla's System → Install → Extensions.
set -euo pipefail

cd "$(dirname "$0")"
mkdir -p dist
rm -f dist/mod_brandfilter.zip
(cd mod_brandfilter && zip -qr -X ../dist/mod_brandfilter.zip .)
echo "dist/mod_brandfilter.zip"
