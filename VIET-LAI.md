# Kế hoạch viết lại mã nguồn

Lập ngày 23/12/2026, sau khi đọc hết từng dòng mã (30 file JS, 14 file Rust, 1 file CSS). Mục đích: mã gọn hơn, ứng dụng nhẹ hơn, tính năng và dữ liệu giữ nguyên.

## Cách làm

Không viết lại một lần. Viết lại từng phần, mỗi bước là một commit chạy được, lùi lại được.

1. Mỗi bước chỉ dời hoặc gộp mã, không kèm tính năng mới.
2. Trước và sau mỗi bước chạy `check.ps1` và `node tests/live.mjs`. Đỏ thì sửa hoặc lùi, không đi tiếp.
3. Phần nào chưa có bài kiểm tra thì viết bài kiểm tra trước, chạy trên mã cũ, rồi mới sửa.
4. Dữ liệu người dùng không đổi dạng: bảng `hist`, `kv`, tải xuống, icon trong `ship.db`; tên khoá `state`, `settings`, `marks`, `chats`, `flows`, `cards`; thư mục `web`, `ext`, `ho-so`, `backup`. Bản mới đọc được dữ liệu cũ và ngược lại.
5. Tên bên trong (`ship.local`, `ship:`, `ShipWindow`) giữ nguyên.

## Tiến độ

Bước 1 và 2 xong ngày 23/12/2026. Mốc để lùi: nhãn git `truoc-viet-lai`.

| | Trước | Sau bước 1 và 2 |
|---|---|---|
| `web.rs` | 1.610 dòng | 210 dòng; phần còn lại ở `page`, `command`, `shell`, `prefs`, `system` |
| `main.rs` | 966 dòng | 347 dòng; cửa sổ và chuột ở `window.rs` |
| Hàm nhận lệnh | một `match` 390 dòng | 7 nhóm, nhóm dài nhất 80 dòng |
| `app.js` | 104 KB | 4 KB và 13 file, lớn nhất 18 KB |
| Tổng mã | 920 KB, 11.967 dòng | 926 KB, 12.276 dòng (phần dôi ra là khai báo import và chú thích đầu file) |
| Khởi động lần sau (giữa của 7 lần) | 468 ms | 470 ms |
| Bộ nhớ lúc vừa mở, theo Shifter tự đo | 119 MB | 120 MB |

Hai bước này chỉ làm mã gọn và dễ sửa, chưa làm ứng dụng nhẹ hơn. Phần nhẹ nằm ở bước 3 và 4.

Còn lại: `wndproc` (155 dòng) và `run` (120 dòng) vẫn dài, cả hai là danh sách việc nối tiếp nhau; `App` chưa gom trường; `chat.js`, `flow.js`, `youtube.js` vẫn trên 30 KB; các file tính năng vẫn lấy hàm qua `app.js`; ba hàm chạy mã trong trang giữ riêng vì cách báo lỗi khác nhau.

## Lưới an toàn đã có

| Lệnh | Kiểm tra | Thời gian |
|---|---|---|
| `cargo test` | logic Rust: lọc, dữ liệu, nhập, khoá, địa chỉ | dưới 1 giây khi đã build |
| `node tests/wires.test.mjs` | mọi lệnh JS gửi có chỗ nhận ở Rust, mọi sự kiện Rust gửi có chỗ nhận ở JS, mọi file và import đều có | dưới 1 giây |
| `node tests/live.mjs [exe]` | chạy Shifter thật với dữ liệu giả trên một màn hình ẩn: tab, kéo tab, chia màn hình, tìm, đọc, chụp, ẩn danh, chặn, nhập Firefox, mọi trang và mục cài đặt, đóng, sập, tắt máy | 15 giây |

Chưa có, phải viết trước khi đụng tới phần đó: YouTube thật, chat AI với máy chủ giả, workflow, thẻ học, nhiều cửa sổ, tải xuống, tiện ích.

## Hiện trạng và mục tiêu

| | Hiện nay | Mục tiêu |
|---|---|---|
| Tổng mã | khoảng 11.800 dòng, 910 KB | dưới 750 KB |
| `app.js` | 104 KB, 10 việc khác nhau | không file nào quá 30 KB |
| `web.rs` | 84 KB, một `match` 390 dòng | không hàm nào quá 80 dòng |
| `app.css` | 93 KB trong một file | tách theo trang, dưới 80 KB |
| File exe | 6,6 MB (bản 0.3.0) | không tăng |
| Khởi động lần sau | 380 đến 480 ms | không chậm hơn |
| RAM ở trang chủ | 342 MB, 8 tiến trình | giảm 15 MB trở lên |
| CPU khi để yên | 0,08 % | không tăng |

Mục tiêu là con số để đo, chưa phải lời hứa. Bước nào không làm nhẹ được thì chỉ cần gọn hơn.

## Các bước

### 1. Rust: tách `web.rs` và `main.rs`

- `view.rs` tạo view và môi trường, `page.rs` sự kiện của trang, `command.rs` nhận lệnh, `prefs.rs` tuỳ chọn và quyền, `load.rs` tải xuống, `dialog.rs` ba hộp chọn file gộp làm một.
- `command` chia theo nhóm: cửa sổ, trang, dữ liệu, nhập, tiện ích, Lab. Mỗi nhóm một hàm trả `Result<Value, String>`, trả lời ở đúng một chỗ.
- Gộp: `from64` với `unbase64`, ba bộ đọc chuỗi `read`/`flag`/`text`, hai chỗ mở DPAPI, ba chỗ duyệt tiến trình, hai chỗ duyệt danh sách tiện ích.
- `App` có 36 trường: gom thành `Mouse`, `Windowing`, `Pages`, `Data`.
- Khối nhập dữ liệu trong `run()` về `import.rs`.
- `asset()` thành bảng, trả dữ liệu mượn thay vì sao chép.

### 2. JS: tách `app.js`

`icons.js`, `hull.js` (hình khung và tab), `skin.js` (màu), `side.js`, `bar.js`, `omni.js`, `history.js`, `events.js`; `app.js` chỉ còn trạng thái và khởi động. Sau bước này các file khác thôi import vòng qua `app.js`.

Gộp bản lặp: `spark` với `line`, bốn hàm tạo SVG, ba hàm chạy mã trong trang, bốn nhóm nút `seg`, các chỗ "chép rồi báo".

### 3. Chuyển logic từ JS sang Rust

Xếp theo lợi ích. Mỗi mục có bài kiểm tra Rust riêng.

| Phần | Vì sao |
|---|---|
| Xếp hạng gợi ý ở thanh địa chỉ | chạy ở mỗi phím bấm, dữ liệu vốn nằm trong SQLite |
| Dấu trang: cây, tìm, xuất, nhập | hết phải chở cả cây qua lại mỗi lần lưu |
| Giờ ngủ của tab | không cần giao diện thức |
| Chạy workflow và lịch | chạy được cả khi cửa sổ ẩn, giao diện ngủ |
| Ghép luồng trả lời của AI, luật rủi ro | logic thuần, cần chắc chắn |
| Lịch ôn thẻ | logic thuần |
| Phân tích màu của trang | tính toán thuần |

**Đã chuyển (23/12/2026):** gợi ý thanh địa chỉ và phép tính (`sum.rs`, `marks.rs`), tìm và xuất dấu trang (`marks.rs`), giờ ngủ của tab và giờ chạy workflow (`beat.rs`), ghép luồng trả lời của AI (`reply.rs`), luật rủi ro (`care.rs`).

**Còn ở JS, có lý do:** sửa cây dấu trang (kéo thả cần giữ đúng từng mục đang hiện), lịch ôn thẻ (hai dòng), màu của trang (phần nặng do canvas của trình duyệt làm), các bước của workflow (dùng trang web và hộp thoại của giao diện).

Ở lại JS: thứ chạy trong trang web (`page.js`, `youtube.js`, `smooth.js`, `read.js`, `hands.js`), bầu trời WebGL, và việc vẽ giao diện.

### 4. CSS

Tách `base`, `side`, `bar`, `home`, `lab`, `study`, `hello`, nạp theo trang. Gộp ba thanh nổi (`#aihand`, `#storebar`, `#stroke`) và các hộp giữa màn hình. Không có lớp chết: đã quét tự động.

### 5. Đo và dọn

Đo lại bảng trên, so với bản trước khi viết lại. Xoá `tests` không còn đúng, cập nhật `GOALS.md`.

## Đã dọn khi đọc mã

- Mã YouTube (82 KB) không còn được chèn vào mọi trang, chỉ vào tab có YouTube.
- Đọc card đồ hoạ thẳng từ `nvml.dll`, hết phải mở `nvidia-smi` liên tục.
- Bảng nhận sự kiện tạo một lần thay vì mỗi sự kiện một lần.
- Tìm trong cài đặt chỉ dựng các mục một lần cho mỗi lượt tìm.
- Bảng theo dõi tải xuống, nhóm tab và Dev Tools thôi phình ra mãi.

## Khi nào dừng

Dừng và hỏi lại nếu một bước cần đổi dạng dữ liệu, bỏ một tính năng, hoặc làm chậm khởi động quá 30 ms.

## Kết quả đo 23/12/2026

So với bản ngay trước khi viết lại, 7 lần chạy mỗi bản, xen kẽ, cùng máy, trang chủ:

| | Trước | Sau |
|---|---|---|
| Khởi động lần sau (trung vị) | 479 ms | 469 ms |
| RAM ở trang chủ (trung vị) | 119 MB | 119 MB |
| File exe | 6,6 MB | 7,5 MB |

Chênh lệch khởi động nằm trong sai số. Cái được là logic có kiểm kiểu và có bài kiểm tra riêng, không phải tốc độ. Mục tiêu tổng mã dưới 750 KB và `app.css` dưới 80 KB chưa đạt. File exe lớn thêm 0,8 MB, trái với mục tiêu không tăng; chưa tìm nguyên nhân.
