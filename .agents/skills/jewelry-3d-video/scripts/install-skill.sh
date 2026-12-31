#!/usr/bin/env bash
# Cài skill jewelry-3d-video vào thư mục cá nhân của Antigravity, Codex, Claude Code.
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"
for dest in "$HOME/.gemini/config/skills" "$HOME/.agents/skills" "$HOME/.claude/skills"; do
  mkdir -p "$dest"
  rm -rf "$dest/jewelry-3d-video"
  cp -R "$SRC" "$dest/jewelry-3d-video"
  echo "Đã cài: $dest/jewelry-3d-video"
done
echo "Xong. Mở Antigravity/Codex/Claude Code và gọi /jewelry-3d-video hoặc mô tả việc dựng video."
