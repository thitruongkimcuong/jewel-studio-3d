# Cai skill jewelry-3d-video vao thu muc ca nhan cua Antigravity, Codex, Claude Code (Windows).
$ErrorActionPreference = "Stop"
$Src = Split-Path -Parent $PSScriptRoot
$Dests = @(
  "$HOME\.gemini\config\skills",
  "$HOME\.agents\skills",
  "$HOME\.claude\skills"
)
foreach ($Dest in $Dests) {
  New-Item -ItemType Directory -Force -Path $Dest | Out-Null
  $Target = Join-Path $Dest "jewelry-3d-video"
  if (Test-Path $Target) { Remove-Item -Recurse -Force $Target }
  Copy-Item -Recurse $Src $Target
  Write-Host "Da cai: $Target"
}
Write-Host "Xong. Mo Antigravity/Codex/Claude Code va goi /jewelry-3d-video hoac mo ta viec dung video."
