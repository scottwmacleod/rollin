#!/usr/bin/env bash
set -euo pipefail

dist=$1
skip=${2:-}

jq -n --arg dist "$dist" --arg skip "$skip" '{ci: {
  collect: {numberOfRuns: 1, settings: {chromeFlags: "--no-sandbox --headless=new"}, staticDistDir: $dist,
    autodiscoverUrlBlocklist: ($skip | split(" ") | map(select(. != "")))},
  assert: {aggregationMethod: "median", assertions: {
    "categories:performance": ["error", {minScore: 0.9}],
    "categories:accessibility": ["error", {minScore: 0.95}],
    "categories:best-practices": ["error", {minScore: 0.9}],
    "categories:seo": ["error", {minScore: 0.9}]}},
  upload: {target: "filesystem", outputDir: ".lighthouseci-report"}}}' > .sm-lighthouserc.json

until [ -s "$RUNNER_TEMP/sm-chrome-warm" ]; do sleep 0.2; done
if [ "$(cat "$RUNNER_TEMP/sm-chrome-warm")" != 0 ]; then
  echo "::error title=Chrome not warmed::Couldn't read Chrome's binary into the page cache, so the first run would be scored on a cold disk."
  exit 1
fi

lhci="bunx @lhci/cli@0.16.1"
$lhci collect --config=.sm-lighthouserc.json
status=0
$lhci assert --config=.sm-lighthouserc.json || status=$?
$lhci upload --config=.sm-lighthouserc.json || true
exit $status
