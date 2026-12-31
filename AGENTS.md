# AGENTS.md — Jewel Studio 3D: phân vai 3 agent + Muse điều phối

Repo này có 4 bên cùng làm: **Codex, Claude, Antigravity** và **Muse** (điều phối,
merge, deploy). Thắng chốt phân vai ngày 31/12/2026. Mục tiêu: chạy song song mà
không đè code, không vênh schema, không tốn quota đọc lại toàn repo.

## Luật chung (áp dụng mọi agent)

1. **Một file chỉ một chủ sửa.** Ngoài vùng của mình chỉ được đọc. Muốn sửa file
   của bên khác: ghi đề xuất vào báo cáo, Muse quyết.
2. **Hợp đồng schema khóa cứng** (mục dưới). Ai muốn đổi phải qua Muse trước,
   không tự đổi rồi báo sau.
3. **Nhánh riêng, không đẩy thẳng `main`.** Codex: `codex/engine-assemble`.
   Claude: không tạo nhánh code, chỉ nộp báo cáo. Antigravity: không commit code,
   chỉ nộp video + báo cáo test. Muse là người merge và deploy duy nhất.
4. **`docs/` là bản sao của `dist/` cho GitHub Pages.** Không ai sửa tay `docs/`;
   Muse đồng bộ một chiều `dist/` → `docs/` khi merge.
5. **Hình học trung thực:** không vẽ lại, không thêm/bớt/phóng đá, không sửa CAD
   gốc. Mọi frame render từ chính mesh của file.
6. **Ẩn danh:** trang và repo không nhắc Bình An Diamond, mt1008 hay tên Thắng.
7. **Báo cáo gọn một bản:** đã làm gì, file nào đổi, bằng chứng kiểm chứng
   (lệnh + kết quả thật), rủi ro còn lại. Không báo "xong" khi chưa kiểm chứng.

## Hợp đồng schema timeline (khóa 31/12/2026)

Mỗi frame trong timeline (`localStorage` khóa `jewel-studio-timeline-v11`):

```json
{
  "id": "string", "name": "string",
  "mode": "sketch | wire | cad | render",
  "mask": {"metal": true, "prong": true, "accent": true,
           "center": true, "unknown": true, "aux": false},
  "angle": "iso | front | side | top | current",
  "pose": {"dir": [0,0,1], "offset": [0,0,0], "zoom": 1},
  "seconds": 1.6,
  "transition": "wipe | fade | cut",
  "orbit": false, "linkPrevious": false,
  "assemble": "accent | center | stones",
  "assembleOrder": "around | left-right | center-out | outside-in"
}
```

- `assemble` vắng mặt = tắt ghép đá. `accent` = đá tấm + đá chưa rõ rơi vào ổ
  lần lượt; `center` = chỉ viên chủ; `stones` = tất cả, viên chủ cuối.
- 15% cuối frame ghép đá giữ nguyên thành phẩm.
- `sanitizeFrames()` trong `dist/timeline.mjs` là nơi duy nhất chuẩn hóa schema.

## Vùng sở hữu

| Bên | Được sửa | Chỉ đọc | Đầu ra nộp |
|---|---|---|---|
| Codex | `dist/stage-view.js`, `dist/timeline.mjs`, `dist/studio.js`, `dist/index.html` | skill, briefs | Nhánh `codex/engine-assemble` + báo cáo |
| Claude (Pro) | `briefs/CLAUDE-REPORT.md` (báo cáo của mình) | toàn repo | Báo cáo audit P0/P1/P2 + tiêu chí nghiệm thu |
| Antigravity | Không sửa code; file test/video để ngoài repo | toàn repo | Video 1080p file thật + báo cáo test |
| Muse | `.agents/skills/`, `.claude/skills/`, `briefs/`, `AGENTS.md`, `docs/` (đồng bộ), deploy | — | Merge, deploy TTKC + GitHub + Pages, báo cáo gộp |

Skill dùng chung: `.agents/skills/jewelry-3d-video/` (Antigravity + Codex) và
bản sao `.claude/skills/jewelry-3d-video/` (Claude Code). Muse giữ hai bản khớp nhau.

## Trạng thái tại thời điểm chốt phân vai (31/12/2026)

- Engine V13 live: https://thitruongkimcuong.com/render3d/ + GitHub Pages.
- Bản nháp local chưa deploy: animation ghép đá từng viên (engine) + skill
  `jewelry-3d-video` với preset `assemble`. Đã test mẫu tự dựng 16 đá tấm:
  MP4 720×1280, 10s, 240 frame, đá rơi lần lượt quanh vòng, chủ đặt cuối.
- Chưa kiểm chứng: file `.3dm` thật nhiều đá tấm trên GPU thật; mẫu 100+ viên;
  đá gộp chung một mesh (không tách từng viên được — phải báo rõ cho người dùng).

## Cổng nghiệm thu trước deploy

1. Audit Claude không còn P0 chưa xử lý.
2. Antigravity xuất được video 1080p từ file `.3dm` thật, hình không cắt khung,
   đá không cháy trắng, thứ tự ghép đúng.
3. Muse kiểm `ffprobe` + ảnh trích mốc, đồng bộ `docs/`, deploy, kiểm live.
4. Sau khi test đạt (Thắng chốt 31/12/2026): tách repo private thương mại chứa
   tính năng trả tiền (Premium/Ma 3); repo public này giữ vai mồi uy tín và kéo
   lead về TTKC. Không tách trước cổng nghiệm thu.
