# Timeline presets và brief JSON

## Preset có sẵn (truyền `--preset`)

| Preset | Thời lượng | Diễn tiến | Hợp với |
|---|---|---|---|
| `process` (mặc định) | 8s | Phác thảo chì vàng → CAD đặc vàng → CAD đủ xoàn → render vàng → render đầy đủ, quét ngang | Video quá trình, giới thiệu mẫu mới |
| `luxury` | 6s | Render 3/4 → trước → trên, xoay chậm, hòa mờ | Bán hàng nhanh, Reel/TikTok |
| `compare` | 6,4s | CAD ↔ render quét qua lại ở 2 góc | Giáo dục khách, chứng minh làm thật |
| `closeup` | 6s | Render trên → 3/4 → trước, xoay chậm | Khoe viên chủ, đá màu |
| `assemble` | ~10s | Phác thảo → ổ đá trống → đá tấm rơi vào từng viên quanh vòng → đặt đá chủ → render đầy đủ góc trên | Video ghép đá, khoe tay nghề gắn đá |
| `wire` | 6,4s | Lưới CAD vàng → lưới đủ đá → CAD đặc → render | Khách kỹ thuật, thợ, đối tác |

## Cấu trúc một frame (khi tự thiết kế trong brief)

```json
{
  "name": "Render đầy đủ",
  "mode": "render",
  "mask": {"metal": true, "prong": true, "accent": true, "center": true, "unknown": true, "aux": false},
  "angle": "iso",
  "seconds": 1.6,
  "transition": "wipe",
  "orbit": false
}
```

- `mode`: `sketch` phác thảo chì · `wire` lưới CAD · `cad` CAD đặc nhiều màu · `render` render thật.
- `mask`: thành phần hiện trong frame — `metal` vàng/kim loại, `prong` chấu,
  `accent` đá tấm, `center` đá chủ, `unknown` đá chưa phân loại, `aux` phụ trợ.
  Luôn để `unknown: true` ở frame đầy đủ, kẻo đá chưa nhận diện biến mất.
- `angle`: `iso` 3/4 · `front` trước · `side` bên · `top` trên.
  Góc tùy chỉnh dùng `angle: "current"` kèm `pose: {"dir": [x,y,z], "offset": [0,0,0], "zoom": 1}`.
- `seconds`: 0,5–30 mỗi frame; tổng timeline tối đa 120s.
- `transition`: chuyển sang frame sau — `wipe` quét ngang · `fade` hòa mờ · `cut` cắt.
- `orbit`: xoay chậm trong frame (hợp frame render 2s trở lên).
- `assemble`: `"accent"` đá tấm (kèm đá chưa rõ) rơi vào ổ lần lượt theo tiến độ
  frame; `"center"` chỉ viên chủ rơi vào (dùng sau frame ghép đá tấm); `"stones"` tất cả đá, viên chủ luôn cuối. 15% cuối frame giữ nguyên.
  Frame ghép đá nên dài 3–5s để mỗi viên có thời gian rơi; mask phải bật
  `accent`/`unknown` (và `center` nếu `"stones"`).
- `assembleOrder`: `around` quanh vòng (halo/pavé) · `left-right` trái sang phải
  (đai ngang) · `center-out` tâm ra ngoài · `outside-in` ngoài vào tâm.
- `linkPrevious: true`: góc đầu frame nối tiếp góc cuối frame trước (chuyển động liền mạch).

## Nguyên tắc thiết kế timeline

1. **3 giây đầu quyết định giữ người xem.** Video bán hàng: sản phẩm render xuất
   hiện ngay. Video quá trình: phác thảo chì là móc câu tò mò, nhưng đừng quá 2 frame
   đầu chưa thấy sản phẩm thật.
2. **Một ý mỗi frame.** Đổi mode hoặc đổi góc hoặc thêm thành phần — đừng đổi cả ba
   cùng lúc, người xem mất dấu sản phẩm.
3. **Kết bằng render đầy đủ**, giữ 1,6–2s để khách ngắm và chụp màn hình.
4. **Nhịp:** 1,6s/frame là nhịp chuẩn 8s; video 15s thì 5 frame × 3s kèm orbit.
5. **Tỷ lệ:** 9:16 cho Reel/TikTok/Shorts (sản phẩm dọc, chừa khoảng trống trên/dưới
   cho chữ của nền tảng), 1:1 feed, 16:9 YouTube/web.

## Brief JSON đầy đủ

Xem `examples/brief.example.json`. Mọi khóa đều tùy chọn trừ `out` và `input`
(hoặc `demo: true` khi test). Tham số dòng lệnh ghi đè brief.
