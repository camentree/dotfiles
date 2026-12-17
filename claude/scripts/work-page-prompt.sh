#!/usr/bin/env bash
set -uo pipefail

mode="${1:-}"
input="$(cat)"
session="$(printf '%s' "$input" | sed -n 's/.*"session_id"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -1)"
[ -n "$session" ] || exit 0

markers="$HOME/.claude/prompt-waiting"
marker="$markers/$session"
server="http://localhost:${WORK_PORT:-4990}/api/waiting"

case "$mode" in
  waiting)
    mkdir -p "$markers"
    : > "$marker"
    printf '%s' "$input" | curl -s -m 2 -o /dev/null -X POST "$server" -H 'Content-Type: application/json' --data-binary @- || true
    ;;
  clear)
    [ -f "$marker" ] || exit 0
    rm -f "$marker"
    curl -s -m 2 -o /dev/null -X POST "$server" -H 'Content-Type: application/json' -d "{\"session_id\":\"$session\",\"clear\":true}" || true
    ;;
esac
exit 0
