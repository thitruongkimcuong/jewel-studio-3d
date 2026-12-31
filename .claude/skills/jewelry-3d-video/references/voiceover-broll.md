# Ver3 — AI tự dựng B-roll khớp câu thoại

Skill này thiết kế cho **AI sử dụng**, không phải người dùng trực tiếp. Khi một AI
dựng video (Antigravity, Codex, Claude Code) có kịch bản thoại về một sản phẩm
trang sức và file CAD của nó, AI tự chạy skill này để sinh B-roll khớp từng câu
thoại, không cần người chọn góc/preset thủ công.

## Quy trình AI phải tự làm

1. **Đọc kịch bản thoại**, chia theo câu/ý. Mỗi câu một segment B-roll.
2. **Gán hình cho từng câu** theo bảng dưới. Câu nói về công đoạn nào thì hình
   chạy đúng công đoạn đó; câu mô tả chi tiết/mặt nào thì camera ở mặt đó.
3. **Đo thời lượng thoại** từng câu (file voice + whisper/ffprobe, hoặc ước
   lượng 2,4 từ/giây tiếng Việt nếu chưa có voice). Segment dài bằng câu thoại
   cộng 0,3s đệm đầu/cuối.
4. **Viết brief segments** (xem `examples/voiceover-brief.example.json`) rồi chạy:
   `node scripts/render-broll.mjs --input <file.3dm> --brief <brief.json> --out-dir <thư mục>`
5. **Ghép**: đặt mỗi segment dưới đúng câu thoại trong timeline dựng (ffmpeg/
   HyperFrames/CapCut), kiểm tra khung hình trích mốc trước khi báo xong.

## Bảng gán câu thoại → hình

| Nội dung câu thoại | Frame/preset dùng | Góc |
|---|---|---|
| Lên bản vẽ / thiết kế / phác thảo | `cad` + `cadGrid:true`, đủ đá tấm + chủ | front-right → front-left |
| Dựng 3D / mô hình / chi tiết kỹ thuật | `cad` nền kẻ ô, xoay nhẹ | front-right → front-left |
| Gắn đá / đính đá / từng viên | `assemble:'accent'`, `assembleHover:2` | front-right |
| Viên chủ / đá chính / tâm điểm | `assemble:'center'` rơi chậm | front-right rồi side |
| Mặt trước / tổng thể | render đầy đủ | front |
| Góc nghiêng / dáng / độ cao ổ | render đầy đủ | side |
| Mặt trên / bố cục đá | render đầy đủ | top |
| Hoàn thiện / thành phẩm / lung linh | render đầy đủ, orbit nhẹ | iso |
| So sánh màu vàng / loại đá | render đầy đủ, đổi `--metal`/`--gem` | iso |

## Luật cứng

- Hình học trung thực tuyệt đối: mọi frame render từ chính mesh CAD, không vẽ
  lại, không thêm/bớt/phóng đá.
- Chạy local mặc định; CAD không rời máy. Không tự dùng bản live lưu file.
- HUD/trục XYZ tắt trong video xuất.
- Mỗi segment xuất riêng một file + `manifest.json` ghi câu thoại, thời lượng,
  file, để AI ghép khớp mà không đoán.
- Kiểm chứng bằng ffprobe + ảnh trích mốc; báo cáo gộp, không tự đăng.
