#!/usr/bin/env bash
set -euo pipefail

dist=$1
before='{}'
[ -f .sm-size/size.json ] && before=$(cat .sm-size/size.json)

now=$(DIST=$dist node --input-type=module <<'JS'
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const out = { js: 0, css: 0 };
for (const f of walk(process.env.DIST)) {
  const group = /\.(m?js)$/.test(f) ? "js" : /\.css$/.test(f) ? "css" : null;
  if (group) out[group] += gzipSync(readFileSync(f), { level: 9 }).length;
}
console.log(JSON.stringify(out));
JS
)
mkdir -p .sm-size
echo "$now" | tee .sm-size/size.json

report=$(jq -rn --argjson now "$now" --argjson was "$before" --argjson js "$JS_KB" --argjson css "$CSS_KB" '
  def kb: . / 1024 * 10 | round / 10;
  def row(g; lim):
    "| \(g | ascii_upcase) | \(if $was[g] then ($was[g] | kb | tostring) + " kB" else "–" end) | \($now[g] | kb) kB | \(lim) kB | \(if ($now[g] | kb) > lim then "✗ over" else "✓" end) |";
  "<!-- sm-size -->\n### Bundle size (gzipped)\n\n| Group | Before (main) | After | Limit | |\n| --- | --- | --- | --- | --- |\n\(row("js"; $js))\n\(row("css"; $css))"')
echo "$report" | tee -a "$GITHUB_STEP_SUMMARY"

if [ -n "${PR:-}" ]; then
  id=$(gh api --paginate "repos/$GITHUB_REPOSITORY/issues/$PR/comments" \
    --jq '[.[] | select(.user.login == "github-actions[bot]" and (.body | startswith("<!-- sm-size -->")))][0].id // empty' | head -n 1) || id=""
  if [ -n "$id" ]; then
    gh api -X PATCH "repos/$GITHUB_REPOSITORY/issues/comments/$id" -f body="$report" > /dev/null || echo "::warning::couldn't update the size comment"
  else
    gh api "repos/$GITHUB_REPOSITORY/issues/$PR/comments" -f body="$report" > /dev/null || echo "::warning::couldn't post the size comment (needs pull-requests: write)"
  fi
fi

fail=0
for g in js css; do
  if [ "$g" = js ]; then lim=$JS_KB; else lim=$CSS_KB; fi
  kb=$(jq -n --argjson now "$now" --arg g "$g" '$now[$g] / 1024 * 10 | round / 10')
  if awk "BEGIN{exit !($kb > $lim)}"; then
    echo "::error title=Bundle over budget::Gzipped ${g^^} is ${kb} kB, over its ${lim} kB limit."
    fail=1
  fi
done
exit $fail
