# Bảo mật

## Báo lỗ hổng

Đừng mở issue công khai. Trên trang GitHub của dự án, vào **Security**, chọn **Report a vulnerability** để gửi riêng cho người giữ dự án. Hãy ghi phiên bản, các bước làm lại, và điều kẻ xấu có thể làm được.

Đây là dự án một người làm. Bạn sẽ được trả lời sớm nhất có thể, nhưng không có cam kết về số ngày.

*English: please report vulnerabilities privately through **Security > Report a vulnerability** on GitHub, not in a public issue.*

## Bản nào được vá

Chỉ bản mới nhất trên nhánh `main`. Chưa có bản phát hành ổn định.

## Những gì đã biết là còn thiếu

Danh sách này để bạn tự quyết định có nên dùng Shifter lúc này không.

- **SmartScreen đang tắt.** Trang lừa đảo vẫn bị chặn bằng danh sách trên máy, nhưng file tải xuống độc hại thì không được cảnh báo.
- **Giao diện có quyền lớn.** Lab và Workflow chạy được lệnh trên máy. Các quyền này chưa được phần Rust kiểm tra riêng từng cái, và hộp xác nhận do giao diện vẽ.
- **Lịch sử, ghi chú và trò chuyện chưa mã hoá** trên ổ đĩa. Người đọc được thư mục dữ liệu sẽ đọc được chúng. Khoá API thì có mã hoá.
- **File exe chưa có chữ ký số của Windows**, nên Windows có thể cảnh báo khi bạn mở bộ cài lần đầu.
- **Chưa có ai bên ngoài rà soát mã.**

## Những gì đã có

- Bản cập nhật được ký bằng khoá riêng của người giữ dự án. Shifter kiểm chữ ký và mã băm trước khi thay file, từ chối bản cũ hơn, và tự quay về bản trước nếu bản mới sập hai lần liền.
- Giao diện chạy trong hồ sơ tách khỏi các trang web, và có chính sách nội dung (CSP) không cho chạy mã lạ.
- Tiện ích được kiểm tra chữ ký của cửa hàng trước khi cài, và hiện quyền để bạn đồng ý.
- AI không được điền mật khẩu, thẻ hay bấm thanh toán. Nút gửi, xoá, đăng phải hỏi từng lần. Nút Dừng hiện trên mọi trang khi AI đang điều khiển.
- Lệnh trong workflow do AI viết ra phải được bạn cho phép trước lần chạy đầu.
