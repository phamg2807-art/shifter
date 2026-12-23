# Shifter

Trình duyệt cho Windows viết bằng Rust, chạy trên nhân Chromium có sẵn trong máy (WebView2). Khung kính trong, trời mây thật ở trang chủ, và các không gian riêng cho duyệt web, AI, học tập, xem phim.

[English](README.md)

![Trang chủ ban ngày](docs/anh/vi/trang-chu.webp)

| Ban đêm | Thư viện | Cài đặt |
|---|---|---|
| ![Nền tối](docs/anh/vi/toi.webp) | ![Dấu trang](docs/anh/vi/thu-vien.webp) | ![Chọn giao diện bằng hình](docs/anh/vi/cai-dat.webp) |

## Tình trạng

**[Tải Shifter](https://sipium-shifter.vercel.app/vi/)** hoặc lấy bộ cài ở [Releases](https://github.com/phamg2807-art/shifter/releases/latest). Đây là bản dùng sớm. Hãy đọc trước khi dùng làm trình duyệt hằng ngày:

- Đợt rà soát bảo mật chưa làm xong. [SECURITY.vi.md](SECURITY.vi.md) ghi rõ những gì còn thiếu.
- File exe chưa có chữ ký số của Windows, nên Windows có thể cảnh báo khi mở bộ cài. Chọn **Thông tin thêm**, rồi **Vẫn chạy**.
- Giao diện mở ra bằng tiếng Anh. Đổi sang tiếng Việt ở **Settings, Appearance, Language**.
- Chỉ chạy trên Windows 10 và 11, 64 bit.

Việc còn lại nằm trong [GOALS.md](GOALS.md), những gì đã đổi nằm trong [CHANGELOG.md](CHANGELOG.md).

## Có gì

- **Không gian làm việc**: mỗi không gian có màu, trang chủ và bộ tab riêng. Chia tới bốn trang trong một tab.
- **Chặn quảng cáo và trang lừa đảo** bằng danh sách nằm trên máy, bỏ mã theo dõi khỏi liên kết.
- **Lab AI**: trò chuyện với model trên máy (LM Studio, Ollama) hoặc máy chủ kiểu OpenAI, để AI đọc và thao tác trên trang khi bạn cho phép, workflow tự chạy theo giờ.
- **YouTube**: phụ đề riêng, chế độ nghe nhạc có lời, đèn nền, chỉnh âm thanh.
- **Học tập**: đồng hồ tập trung, thẻ ôn, chế độ làm bài.
- **Dev Tools**: mạng, console, lưu trữ và tiến trình của từng trang.
- Chế độ đọc, xem nhanh liên kết, bảng web bên cạnh, nhóm tab, cửa sổ ẩn danh, nhiều hồ sơ, cài tiện ích từ Chrome Web Store.
- Nhập dữ liệu từ Vivaldi, Chrome, Edge, Brave, Firefox và các trình duyệt cùng họ.
- Ba nền sáng, tối, OLED. Máy yếu có chế độ nhẹ, người không thích chuyển động có thể tắt hẳn.

Lab, YouTube, Xem phim, Học tập và Dev Tools là các gói bật tắt được trong Thư viện, mục Tiện ích.

## Tự build

Cần có:

- [Rust](https://rustup.rs/) bản MSVC. Đã build với 1.100.1.
- Visual Studio Build Tools, phần C++.
- WebView2 Runtime. Windows 11 có sẵn.

```powershell
cargo build --release --locked
.\target\release\shifter.exe
```

Dữ liệu nằm trong thư mục `data` cạnh file exe. Nếu thư mục đó không ghi được, dữ liệu nằm ở `%LOCALAPPDATA%\Shifter`.

Đổi tên file exe thành tên có chữ `Setup` thì nó thành bộ cài.

## Mã nguồn

| Thư mục | Nội dung |
|---|---|
| `src/` | Phần Rust: cửa sổ, trang web, cơ sở dữ liệu, bộ chặn, nhập dữ liệu, máy chủ AI, lịch chạy |
| `site/` | Website giới thiệu. HTML, CSS, WebGL thuần |
| `ui/` | Giao diện: HTML, CSS, JavaScript thuần, không thư viện, không bước build. Được đóng thẳng vào file exe |
| `tests/` | Kiểm tra giao diện, và `live.mjs` lái một bản Shifter thật với dữ liệu tạm |

Trong mã còn vài chỗ mang tên cũ là `ship` (`ship.db`, `ship.local`). Chúng được giữ để không làm hỏng dữ liệu của bản trước.

Muốn góp sức, xem [CONTRIBUTING.md](CONTRIBUTING.md).

## Riêng tư

Shifter không thu thập số liệu và không có máy chủ riêng. [PRIVACY.vi.md](PRIVACY.vi.md) liệt kê từng kết nối mà Shifter tự mở và cách tắt.

## Giấy phép

[MIT](LICENSE). Thư viện, phông chữ và danh sách chặn có giấy phép riêng, xem [THIRD-PARTY.md](THIRD-PARTY.md).

Shifter không liên quan tới Microsoft, Google, YouTube hay dự án Chromium.
