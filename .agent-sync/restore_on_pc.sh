#!/usr/bin/env bash
# Restore Claude Code and Gemini (Antigravity CLI) project conversations & memory
# on another computer (e.g., university PC) after `git clone` / `git pull`.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SYNC_DIR="$REPO_DIR/.agent-sync"

# 1. Claude Code project sessions & memory
# Claude encodes an absolute project path by replacing '/' with '-'
CLAUDE_SLUG="$(printf '%s' "$REPO_DIR" | sed 's|/|-|g')"
CLAUDE_TARGET="$HOME/.claude/projects/$CLAUDE_SLUG"
mkdir -p "$CLAUDE_TARGET/memory"

if [ -d "$SYNC_DIR/claude/sessions" ]; then
  cp -v "$SYNC_DIR/claude/sessions/"*.jsonl "$CLAUDE_TARGET/"
fi
cp -v "$SYNC_DIR/MEMORY.md" "$CLAUDE_TARGET/memory/MEMORY.md"

# 2. Gemini (Antigravity CLI) transcript archive
GEMINI_CONV_ID="b5e26506-63e7-4e27-90be-37fc61d782a8"
GEMINI_TARGET="$HOME/.gemini/antigravity-cli/brain/$GEMINI_CONV_ID/.system_generated/logs"
mkdir -p "$GEMINI_TARGET"
cp -v "$SYNC_DIR/gemini/$GEMINI_CONV_ID/"*.jsonl "$GEMINI_TARGET/"

echo ""
echo "Restored cleanly for: $REPO_DIR"
echo "  - Claude Code sessions & memory -> $CLAUDE_TARGET"
echo "  - Gemini CLI transcripts        -> $GEMINI_TARGET"
echo ""
echo "Tip: Start a new Gemini or Claude session inside $REPO_DIR and tell it:"
echo "  'Read .agent-sync/MEMORY.md to restore full project context.'"
echo "Or resume the latest Claude session directly:"
echo "  claude --resume 4425eb51-fe29-412e-89fc-c0b362c08da4"
