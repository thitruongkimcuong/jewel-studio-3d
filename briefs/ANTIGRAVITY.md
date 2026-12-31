# Brief Antigravity — test máy thật của Thắng (không sửa code)

Đọc `AGENTS.md` trước. Mày chạy trên máy Windows + GPU thật của Thắng; Codex code,
Claude audit, Muse merge/deploy. Không sửa file trong repo, không commit.

## Việc

1. Cài skill: chạy `powershell -File .agents\skills\jewelry-3d-video\scripts\install-skill.ps1`,
   xác nhận Antigravity nhận `/jewelry-3d-video`.
2. Cài Playwright một lần trong repo: `npm i -D playwright` (máy có Edge/Chrome
   sẵn thì không cần tải Chromium).
3. Lấy một file `.3dm` thật nhiều đá tấm tách riêng từng viên (Thắng chỉ file),
   chạy preset ghép đá 1080p:
   `node .agents/skills/jewelry-3d-video/scripts/render-video.mjs --input <file.3dm> --out <mau>-assemble.mp4 --preset assemble --aspect portrait --quality 1080 --fps 30`
4. Kiểm video bằng mắt + `ffprobe`: đá rơi đúng ổ, thứ tự quanh vòng hợp lý,
   viên chủ đặt cuối, không cắt khung, đá không cháy trắng, nền/màu vàng đúng.
5. Thử thêm một biến thể đổi màu vàng (`--metal rose`) và một video 360
   (`--mode render360 --seconds 8`) trên cùng file.

## Nộp

Video mẫu + báo cáo ngắn: file test (mã mẫu, số đá tấm/chủ engine nhận), thông
số video thật từ ffprobe, thời gian render, lỗi hình ảnh thấy được kèm ảnh chụp
mốc lỗi. File CAD thật không đưa vào repo, không gửi ra ngoài.
