# Góp sức

Báo lỗi và ý tưởng: mở issue. Lỗ hổng bảo mật: xem [SECURITY.md](SECURITY.md). Issues and pull requests in English are welcome too.

## Trước khi gửi pull request

1. Việc lớn thì mở issue trước để bàn. Xem [GOALS.md](GOALS.md) để biết dự án đang đi đâu.
2. Chạy `.\check.ps1`. Nó chạy test JavaScript, test Rust, build, rồi lái một bản Shifter thật với dữ liệu tạm. Cần Node 24 trở lên.
3. Một pull request làm một việc.

`check.ps1` không đụng tới dữ liệu Shifter bạn đang dùng.

## Quy ước

- **Rust giữ logic và quyền**, JavaScript chỉ vẽ và nhận thao tác. Mã giao diện là JavaScript thuần, không thêm thư viện hay bước build.
- Tính năng không được làm trang chủ tốn thêm quá 10 MB RAM khi chưa dùng tới, và không làm mở máy chậm hơn 30 ms.
- Không thêm nút mới vào thanh chính nếu chưa gộp hay bỏ được một nút.
- Chú thích trong mã viết bằng tiếng Anh, chữ trên giao diện viết bằng tiếng Việt.
- Đổi dạng dữ liệu đã lưu thì phải đọc được dữ liệu cũ. Tên cũ như `ship.db`, `ship.local` được giữ vì lý do này.
- Kết nối mạng mới do Shifter tự mở phải được ghi vào [PRIVACY.md](PRIVACY.md).

## Icon

Mỗi icon trong `ui/icons.js` là một danh sách nét, tối đa năm nét, trong khung 24 x 24. Nét thứ nhất có lớp `a`, thứ hai `b`, và cứ thế. `ui/motion.css` cho biết từng nét làm gì khi rê chuột vào nút. Icon mới cần có một chuyển động ở đó, và chuyển động nên nói lên việc nút đó làm.

## Thư viện mới

Chạy `node tests/licences.mjs` sau khi đổi `Cargo.lock` để cập nhật [THIRD-PARTY.md](THIRD-PARTY.md).

## Phát hành (chỉ người giữ khoá)

1. Tăng `version` trong `Cargo.toml`, thêm mục cùng số ở đầu `CHANGELOG.md`.
2. `cargo build --release --locked`
3. `node tools/release.mjs target/release/shifter.exe <khoá.pem>`
4. Tạo release `v<số bản>` trên GitHub với hai file trong `target/phat-hanh`.

Khi gửi mã, bạn đồng ý cho dự án dùng nó theo giấy phép [MIT](LICENSE).
