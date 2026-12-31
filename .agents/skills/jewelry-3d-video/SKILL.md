---
name: jewelry-3d-video
description: Dựng video trang sức từ file CAD 3D (.3dm Rhino, .glb, .gltf, .obj, .stl) bằng Jewel Studio 3D — timeline phác thảo → CAD đặc → render thật, turntable 360°, xuất MP4/WebM 9:16, 1:1, 16:9 cho Reel/TikTok/Shorts/YouTube. Use when asked to render/dựng video nhẫn, mặt dây, bông tai, lắc từ file 3D/CAD, làm video quá trình chế tác 3D, video xoay sản phẩm, hoặc biến thể màu vàng/loại đá/nền của cùng một mẫu.
---

# Jewelry 3D Video — dựng video trang sức từ CAD

Skill này biến một file CAD trang sức thành video hoàn chỉnh bằng Jewel Studio 3D
(engine render WebGL2 + ray tracing đá quý chạy trong trình duyệt). Agent điều khiển
trình duyệt headless qua script kèm theo, không cần thao tác tay trên giao diện.

Engine: https://thitruongkimcuong.com/render3d/ · Mã nguồn:
https://github.com/thitruongkimcuong/jewel-studio-3d (thư mục `dist/` là bản chạy).

## Nguyên tắc cứng

1. **Hình học trung thực tuyệt đối.** Không vẽ lại, không thêm/bớt/phóng đá, không
   sửa CAD gốc. Mọi frame đều render từ chính mesh của file. Nếu mesh thiếu/hỏng,
   báo rõ thay vì bịa hình.
2. **Chạy local mặc định.** Script tự phục vụ thư mục `dist/` trên localhost nên file
   CAD không rời khỏi máy. Chỉ dùng bản live khi không có `dist/` — và phải cảnh báo
   người dùng rằng bản live **lưu lại file được mở** trên máy chủ.
3. **Kiểm chứng đầu ra.** Xong video phải kiểm bằng `ffprobe` (thời lượng, độ phân
   giải, fps, codec) và trích vài khung hình xem thật (sản phẩm có bị cắt khung,
   đá có cháy trắng, nền đúng màu không) trước khi báo hoàn thành.
4. **Không tự ý đăng.** Dựng xong giao file; đăng Facebook/TikTok/YouTube chỉ khi
   người dùng ra lệnh riêng.

## Đầu vào và mặc định

| Hạng mục | Mặc định | Ghi chú |
|---|---|---|
| File CAD | (bắt buộc, trừ khi test bằng mẫu) | `.3dm` cần render mesh; `.glb/.gltf` tự chứa; `.obj/.stl` |
| Kiểu video | `story` (timeline quá trình) | `render360` xoay tròn; `selected` một frame |
| Tỷ lệ | `portrait` 9:16 | `square` 1:1, `landscape` 16:9 |
| Độ phân giải | 1080p | 720p khi máy yếu/mesh nặng |
| FPS | 30 | 24 cho cảm giác điện ảnh |
| Preset timeline | `process` 8s | xem `references/timeline-presets.md` |
| Nền | trắng `#f7f7f5` | đen `#161c20`, xanh `#102f2c`, hoặc hex thương hiệu |
| Ánh sáng | `studio` | `contrast`, `bright` |

Thiếu thông tin thì dùng mặc định trên và nói rõ đã dùng gì, đừng hỏi vòng vo.
Chỉ hỏi khi thiếu file CAD hoặc brief mâu thuẫn (ví dụ đòi 9:16 lẫn 16:9 một file).

## Quy trình

### 1. Chuẩn bị (một lần mỗi máy)

```bash
node -v            # cần Node >= 18
npm ls playwright  # nếu chưa có:
npm i -D playwright && npx playwright install chromium
```

Trên Windows/macOS có sẵn Chrome/Edge, script tự dùng kênh `chrome`/`msedge`
(GPU thật, ray tracing đá đẹp và nhanh hơn headless SwiftShader). Máy không GPU
vẫn chạy được bằng Chromium đóng gói, chậm hơn và đá kém lửa hơn — nói rõ khi báo cáo.

### 2. Dựng video

```bash
node <skill>/scripts/render-video.mjs \
  --input /duong/dan/NNU-0001.3dm \
  --out /duong/dan/NNU-0001-story.mp4 \
  --preset process --aspect portrait --quality 1080 --fps 30
```

Biến thể cùng một mẫu (đổi màu vàng / đá / nền, chạy nhiều lượt):

```bash
node <skill>/scripts/render-video.mjs --input mau.3dm --out mau-vang-hong.mp4 --metal rose --bg "#161c20"
node <skill>/scripts/render-video.mjs --input mau.3dm --out mau-ruby.mp4 --gem ruby
node <skill>/scripts/render-video.mjs --input mau.3dm --out mau-360.mp4 --mode render360 --seconds 8
```

Brief phức tạp (timeline tự thiết kế, nhiều biến thể) viết thành JSON rồi truyền
`--brief brief.json` — schema và ví dụ ở `examples/brief.example.json`,
cách thiết kế timeline ở `references/timeline-presets.md`.

Script in ra JSON kết quả ở dòng cuối: đường dẫn file, kích thước, thời lượng,
thông tin mô hình (số mesh đá/kim loại, tam giác) và cảnh báo nếu có. Đọc JSON đó
để báo cáo, đừng đoán.

### 3. Kiểm chứng

```bash
ffprobe -v error -show_entries stream=width,height,r_frame_rate,codec_name -show_entries format=duration -of default=noprint_wrappers=1 out.mp4
ffmpeg -y -i out.mp4 -vf "fps=1,scale=270:-1,tile=4x2" -frames:v 1 contact.png
```

Mở `contact.png` xem thật: sản phẩm nằm trọn khung mọi frame, đá chủ không cháy
trắng nguyên mặt bàn, không frame nào trống/đen, chuyển cảnh đúng ý. Lỗi thường
gặp và cách sửa: `references/troubleshooting.md`.

### 4. Hậu kỳ tùy chọn (khi brief yêu cầu)

Video xuất ra không có tiếng. Ghép nhạc/chữ bằng ffmpeg, giữ nguyên hình:

```bash
# nhạc nền, cắt theo độ dài video, fade out 1s cuối
ffmpeg -i out.mp4 -i nhac.mp3 -filter_complex "[1:a]atrim=0:8,afade=t=out:st=7:d=1[a]" -map 0:v -map "[a]" -c:v copy -shortest out-music.mp4
# chữ mã sản phẩm góc dưới (font tùy máy)
ffmpeg -i out.mp4 -vf "drawtext=text='NNU-0001':fontsize=42:fontcolor=white:borderw=2:x=(w-text_w)/2:y=h-90" -c:a copy out-text.mp4
```

Không chèn giá bán vào video trừ khi brief ghi rõ giá và người dùng đã chốt giá đó.

### 5. Báo cáo

Một bản gọn: file đầu ra (đường dẫn), thông số thật từ ffprobe, preset/biến thể đã
dùng, cảnh báo (mesh thiếu, đá chưa phân loại, chạy CPU/SwiftShader), và việc còn
chờ người dùng (duyệt hình, chốt nhạc, đăng ở đâu).

## Thiết kế timeline theo mục đích

- **Video quá trình (mặc định):** phác thảo chì → CAD đặc → render, mỗi frame 1,6s,
  chuyển cảnh quét ngang. Kể câu chuyện "từ bản vẽ thành sản phẩm".
- **Video bán hàng nhanh:** render đầy đủ xoay chậm 3 frame (3/4 → trước → trên),
  nền thương hiệu, 6s. Sản phẩm xuất hiện ngay giây đầu.
- **Video so sánh:** CAD đặc ↔ render quét qua lại, hợp nội dung giáo dục/uy tín.
- **Ghép đá từng viên (`--preset assemble`):** ổ trống → đá tấm rơi vào lần lượt
  quanh vòng → đặt đá chủ → ngắm thành phẩm. Cần file tách riêng từng viên đá
  (mesh riêng); đá gộp chung một mesh thì không tách từng viên được, báo rõ.
- **Cận đá:** frame render góc trên + 3/4, tăng tương phản facet, hợp khoe viên chủ.

Chi tiết từng preset và cách viết frame tùy chỉnh: `references/timeline-presets.md`.

## Cài skill cho từng công cụ

Cùng một thư mục skill, chỉ khác chỗ đặt. Chạy script cài đặt kèm theo:

```bash
bash <skill>/scripts/install-skill.sh        # macOS/Linux
powershell -File <skill>\scripts\install-skill.ps1   # Windows
```

| Công cụ | Thư mục cá nhân (mọi project) | Thư mục theo project |
|---|---|---|
| Antigravity | `~/.gemini/config/skills/` | `.agents/skills/` |
| Codex | `~/.agents/skills/` | `.agents/skills/` |
| Claude Code | `~/.claude/skills/` | `.claude/skills/` |

Trong repo jewel-studio-3d, skill đã nằm sẵn ở `.agents/skills/` (Antigravity +
Codex nhận ngay) và `.claude/skills/` (Claude Code). Mở repo bằng công cụ nào cũng
gọi được `/jewelry-3d-video` hoặc mô tả việc dựng video là agent tự nạp skill.


## Ver3 — AI tự dựng B-roll khớp câu thoại

Skill này cho AI sử dụng, không phải người dùng trực tiếp. Khi có kịch bản
thoại + file CAD, AI tự chia câu, gán hình theo công đoạn/mặt sản phẩm câu
thoại nhắc tới, đo thời lượng thoại, viết brief segments và chạy
`scripts/render-broll.mjs` để sinh B-roll từng câu kèm `manifest.json`.
Quy trình và bảng gán câu thoại → hình: `references/voiceover-broll.md`.
Brief mẫu: `examples/voiceover-brief.example.json`.


Thắng chốt 31/12/2026: bỏ phần đo kích thước trên video, chưa thể chính xác. Chỉ giữ hàng đá + nhãn size.

## Ver4 — Gem reporter xếp hàng theo size

Frame `assemble:'accent'`, `assembleLayout:'rows'`, `assembleHover:2.5`:
đá tấm tự gom nhóm theo size mm đo từ mesh, xếp hàng kèm nhãn
"số viên · size mm", lơ lửng rồi lắp lần lượt theo nhóm vào nhẫn.
Frame `dimensions:true` hiển thị thông số rộng/cao mm khi xoay 4 góc.
Brief mẫu: `examples/gem-reporter-rows.json`.
