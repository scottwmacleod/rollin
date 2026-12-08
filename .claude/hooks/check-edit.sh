#!/bin/sh
file=$(bun -e 'const input = await Bun.stdin.json(); console.log(input.tool_input?.file_path ?? "")')
[ -f "$file" ] || exit 0
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
case "$file" in
  */node_modules/* | */vendor/* | */.claude/skills/* | */.next/* | */dist/*) exit 0 ;;
  *.ts | *.tsx | *.js | *.jsx | *.mjs | *.cjs | *.css) ;;
  *) exit 0 ;;
esac
canary=$(grep -o 'bun@[0-9.]*-canary[0-9.]*' package.json | head -n 1)
fail() {
  printf '%s\n' "$1" >&2
  exit 2
}
case "$file" in
  *.css) ;;
  *) out=$(bun x "$canary" lint --no-script "$file" 2>&1) || fail "$out" ;;
esac
out=$(bun --bun x biome lint "$file" 2>&1) || fail "$out"
out=$(bun vendor/base/tooling/lint/no-comments.mjs 2>&1) || fail "$out"
exit 0
