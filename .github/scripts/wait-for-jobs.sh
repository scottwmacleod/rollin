#!/usr/bin/env bash
set -euo pipefail

names=$1
want=$2
deadline=$(( $(date +%s) + ${3:-480} ))

while [ "$(date +%s)" -lt "$deadline" ]; do
  jobs=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/jobs?filter=latest&per_page=100" \
    --jq ".jobs[] | select(.name | test(\"$names\")) | \"\(.status) \(.conclusion) \(.name)\"") || jobs=""
  bad=$(echo "$jobs" | grep '^completed ' | grep -v '^completed success ' || true)
  if [ -n "$bad" ]; then
    echo "$bad"
    echo "::error::A job beside this one didn't pass, so ci can't."
    exit 1
  fi
  if [ "$(echo "$jobs" | grep -c '^completed success ')" = "$want" ]; then
    echo "$jobs"
    exit 0
  fi
  sleep 1
done
echo "$jobs"
echo "::error::Gave up waiting for $want jobs matching $names to pass. If they were waiting for a runner, re-run this one."
exit 1
