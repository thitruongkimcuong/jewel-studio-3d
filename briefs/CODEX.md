# Brief Codex — code engine ghép đá

Đọc `AGENTS.md` trước. Mày là chủ code engine; Claude audit, Antigravity test máy
thật, Muse merge/deploy. Không đụng skill, briefs, `docs/`, không đẩy `main`.

## Phạm vi file được sửa

`dist/stage-view.js`, `dist/timeline.mjs`, `dist/studio.js`, `dist/index.html`.
Nhánh: `codex/engine-assemble`.

## Hiện trạng cần rà soát

Bản nháp ghép đá từng viên đã có trong working tree (chưa commit): frame có
`assemble: accent|center|stones` + `assembleOrder`, đá rơi vào ổ theo tiến độ
frame, 15% cuối giữ nguyên. Đã test mẫu tự dựng 16 đá tấm: MP4 720×1280 10s đạt.

## Việc

1. Rà soát diff hiện tại, sửa lỗi nếu có, giữ nguyên schema đã khóa trong AGENTS.md.
2. Hiệu năng: mẫu thật 100–200 viên tấm + 500+ object kim loại không được giật
   khi phát timeline và không đội thời gian xuất video quá 2 lần bản không ghép.
   Tránh tính lại bounding box/sắp xếp đá mỗi frame hình nếu đo được là nút thắt.
3. Ca biên: đá gộp chung một mesh; đá chưa phân loại (`unknown`); frame PNG xuất
   lẻ; chuyển cảnh wipe/fade sang frame ghép đá; chọn frame ghép đá trong editor
   phải hiện đủ đá (progress=1), bấm Phát mới chạy animation.
4. Không đổi hành vi timeline cũ: 5 frame mặc định, nối góc, so sánh CAD/render.

## Nộp

Nhánh `codex/engine-assemble` + báo cáo: file đổi, cách đo hiệu năng (số liệu
thật, máy nào), ca biên đã test và kết quả. Không tự deploy, không sửa `docs/`.
