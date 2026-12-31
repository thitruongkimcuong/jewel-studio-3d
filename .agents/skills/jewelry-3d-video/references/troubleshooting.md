# Sự cố thường gặp

## Mở file .3dm báo thiếu mesh / mô hình rỗng
File Rhino lưu dạng Save Small hoặc chưa tạo render mesh. Cách xử lý phía người
dùng: mở trong Rhino, để chế độ Shaded/Rendered, Save As, bỏ chọn "Save Small" và
"Save Geometry Only"; hoặc xuất GLB có mesh. Báo rõ cho người dùng, đừng render
tiếp mô hình thiếu rồi giao như đủ.

## Đá đen/xám, mất màu
- Mesh đá không kín hoặc ngược pháp tuyến → shader ray tracing dự phòng về vật
  liệu thường. Thử giảm `gem-brightness`, tăng `facet-contrast`.
- Chạy headless không GPU (SwiftShader): đá kém lửa hơn máy thật. Ưu tiên chạy
  trên máy có Chrome/Edge thật (`--headed` để xem trực tiếp).
- GLB tự mang vật liệu gốc: đổi `--gem diamond/ruby/...` để ép loại đá.

## Đá chủ biến mất trong frame đầy đủ
Đá chưa phân loại được (nhóm `unknown`) bị tắt trong mask. Frame tự thiết kế luôn
để `unknown: true`. Nếu vẫn thiếu, kiểm tra dòng cảnh báo "cần xem lại" trong
thông tin mô hình script in ra.

## Sản phẩm bị cắt khung / quá nhỏ
- File có nền/backdrop lớn: engine tự loại phụ trợ khỏi khung, nhưng backdrop là
  mesh thường thì khung bị kéo rộng. Ẩn nhóm nền trong giao diện rồi xuất, hoặc
  nhờ người dùng xuất file không kèm nền.
- Nhẫn nằm ngang trong khung 9:16 sẽ nhỏ; cân nhắc 1:1 hoặc xoay mẫu trong CAD.

## Xuất ra .webm thay vì .mp4
Chromium mã nguồn mở không có codec H.264 nên engine dự phòng WebM. Muốn MP4:
chạy bằng Chrome/Edge thật, hoặc chuyển đổi sau bằng ffmpeg:
`ffmpeg -i in.webm -c:v libx264 -pix_fmt yuv420p -c:a aac out.mp4`.

## Render treo / quá lâu
Mesh trên ~1 triệu tam giác + ray tracing 1080p trên CPU rất chậm. Hạ
`--quality 720`, rút timeline, hoặc chạy trên máy có GPU. Script có
`--timeout-min` (mặc định 15) để không treo vô hạn.

## Đổi màu vàng/đá không ăn
Script chỉ đổi các nhóm thuần một loại vật liệu để tránh đổi nhầm đá thành vàng.
Nhóm lẫn (vỏ + đá chung một group) bị bỏ qua kèm cảnh báo. Xử lý: tách group/layer
trong Rhino theo vật liệu, hoặc đổi tay trong giao diện web rồi xuất.

## Playwright chưa cài
`npm i -D playwright && npx playwright install chromium`. Trên Windows có Edge sẵn
thì chỉ cần gói `playwright`, script tự dùng kênh `msedge`.
