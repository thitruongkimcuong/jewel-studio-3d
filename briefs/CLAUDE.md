# Brief Claude — audit độc lập (chỉ đọc, không sửa code)

Đọc `AGENTS.md` trước. Mày audit, Codex code, Antigravity test máy thật, Muse
merge/deploy. Chỉ được ghi báo cáo của mày: `briefs/CLAUDE-REPORT.md`.

## Điều kiện ghế

Chỉ chạy trên gói Claude Pro hiện hành. Kiểm chứng gói trước khi bắt đầu
(`claude auth status` thấy subscriptionType/planTier = pro, hoặc menu tài khoản
trên claude.ai). Không phải Pro thì dừng và báo, tuyệt đối không chạy Free thay.

## Việc audit

1. Diff ghép đá từng viên trong `dist/stage-view.js`, `dist/timeline.mjs`,
   `dist/studio.js`, `dist/index.html`: đúng schema khóa chưa, có phá timeline
   cũ (nối góc, wipe/fade, PNG frame, so sánh) không.
2. Rủi ro hình học: đá gộp mesh, đá `unknown`, mesh instance/block Rhino, đá
   nằm ngoài ổ khi rơi (offset trục Y có đúng mọi hướng mẫu không), khôi phục
   vị trí/scale sau mỗi lần vẽ có sót trường hợp nào không.
3. Hiệu năng: sắp xếp/tính box mỗi frame hình với 100–200 viên tấm có thành
   nút thắt không; đề xuất đo cụ thể.
4. Skill `.agents/skills/jewelry-3d-video/`: script có chạy được trên Windows
   (Chrome/Edge) và macOS/Linux không, thông báo lỗi có dẫn người dùng đúng
   cách sửa không, có lộ thông tin riêng tư nào không.
5. Tiêu chí nghiệm thu đo được cho cổng deploy trong AGENTS.md.

## Nộp

`briefs/CLAUDE-REPORT.md`: lỗi xếp P0 (chặn deploy) / P1 (nên sửa) / P2 (tùy),
mỗi lỗi kèm file + dòng + cách tái hiện. Không sửa code, không commit nhánh code.
