#!/usr/bin/env bash
set -euo pipefail

prefix=$1
want=$2
deadline=$(( $(date +%s) + ${3:-300} ))

while [ "$(date +%s)" -lt "$deadline" ]; do
  jobs=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/jobs?filter=latest&per_page=100" \
    --jq ".jobs[] | select(.name | startswith(\"$prefix\")) | \"\(.status) \(.conclusion) \(.name)\"") || jobs=""
  bad=$(echo "$jobs" | grep '^completed ' | grep -v '^completed success ' || true)
  if [ -n "$bad" ]; then
    echo "$bad"
    echo "::error::A $prefix job didn't pass, so ci can't."
    exit 1
  fi
  if [ "$(echo "$jobs" | grep -c '^completed success ')" = "$want" ]; then
    echo "$jobs"
    exit 0
  fi
  sleep 1
done
echo "$jobs"
echo "::error::Gave up waiting for $want $prefix jobs to pass."
exit 1
