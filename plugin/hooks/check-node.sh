#!/bin/sh
# SessionStart: explain a missing or too-old Node.js, which the plugin's
# bundled scripts in dist/ need. Says nothing when Node is fine. Uses only
# shell built-ins, since it runs exactly when the usual tools may be missing.

found=$(node --version 2>/dev/null)
version=${found#v}
major=${version%%.*}
rest=${version#*.}
minor=${rest%%.*}

# A version is MAJOR.MINOR[.PATCH], all digits. Only those digits go into the
# message, so whatever `node` printed can't break the JSON.
case "$version" in
  *.*) parsed=yes ;;
  *) parsed=no ;;
esac
case "$major$minor" in
  '' | *[!0-9]*) parsed=no ;;
esac

if [ "$parsed" = yes ]; then
  if [ "$major" -gt 22 ] || { [ "$major" -eq 22 ] && [ "$minor" -ge 18 ]; }; then
    exit 0
  fi
  problem="node v$major.$minor"
elif [ -z "$found" ]; then
  problem="no node command on PATH"
else
  problem="a node whose version can't be read"
fi

message="The scorpion plugin needs Node.js 22.18 or later on PATH, but found $problem. Install Node.js from https://nodejs.org and restart Claude Code; until then the plugin's scripts can't run."
printf '{"systemMessage":"%s","hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"%s"}}\n' "$message" "$message"
