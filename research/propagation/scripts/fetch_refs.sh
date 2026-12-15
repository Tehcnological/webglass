#!/bin/sh
# Clone the NTIA reference implementations at pinned commits into .cache/src.
set -e
cd "$(dirname "$0")/.."
mkdir -p .cache/src
cd .cache/src
[ -d p528 ] || git clone -q https://github.com/NTIA/p528.git
[ -d itm ] || git clone -q https://github.com/NTIA/itm.git
(cd p528 && git checkout -q 34c6e281ce9fe089ca06d915bb9061cb57750a52)
(cd itm && git checkout -q 62168e686e8af4a234cf3f8067d80b543a5d52ef)
sha256sum p528/LICENSE.md itm/LICENSE.md
