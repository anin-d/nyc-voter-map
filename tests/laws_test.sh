#!/usr/bin/env bash
# Runs the nightly job against the stand-in APIs, never the real ones, then checks what it wrote.
# bash tests/laws_test.sh <folder with a copy of github.com/jehiah/nyc_legislation>
set -euo pipefail; cd "$(dirname "$0")/.."
python3 tests/laws_mock.py "$1" 8231 & M=$!; trap 'kill $M' EXIT; sleep 5
export LEGISTAR_PAUSE=0 LEGISTAR_BASE=http://127.0.0.1:8231/nyc OPENLEG_BASE=http://127.0.0.1:8231/api OPENLEG_KEY=test
rm -rf site/live/laws; out=$(LEGISTAR_TOKEN=bad python3 pipeline/laws_sync.py site/live/laws 2>&1 || true)
case "$out" in *"key was refused"*"became law"*) echo "PASS a refused Council key is reported, and the state half still updates";; *) echo "FAIL refused key"; exit 1;; esac
export LEGISTAR_TOKEN=test; python3 pipeline/laws_sync.py site/live/laws; python3 tests/laws_sync_check.py "$1" site/live/laws
