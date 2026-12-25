#!/usr/bin/env bash
set -euo pipefail

budget=$1
took=$(( $(date +%s) - SM_STARTED ))
echo "Took ${took}s (budget ${budget}s)"
echo "| $GITHUB_JOB | ${took}s | ${budget}s |" >> "$GITHUB_STEP_SUMMARY"
if [ "$took" -gt "$budget" ]; then
  echo "::error title=Over budget::Took ${took}s, over the ${budget}s budget. Find what got slower; don't raise the budget to hide it."
  exit 1
fi
