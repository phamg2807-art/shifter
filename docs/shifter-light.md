# Shifter nhẹ khi mở nhiều tab

## Đợt 1 — Tìm đúng tab

- Mở tổng quan bằng Ctrl+Shift+O. Tìm theo tiêu đề và địa chỉ, sau đó lọc tab đang phát tiếng hoặc đang ngủ. Số lượng tính theo kết quả tìm kiếm trong phạm vi được phép xem.
- Tab chia đôi được tính một lần. Chỉ một ô phát tiếng là đủ để xuất hiện trong nhóm phát tiếng. Mọi ô phải là trang web đã ngủ hoặc chưa nạp để tab thuộc nhóm đang ngủ.
- Chế độ nhẹ dùng danh sách gọn. Không yêu cầu ảnh chụp cho thẻ xem trước. Đổi chế độ hiệu năng sẽ xóa bộ nhớ đệm ảnh.
- Nghiệm thu bằng kiểm tra ngoại tuyến và WebView2 trên hồ sơ tạm. Kiểm tra tìm kiếm, đổi bộ lọc, mở tab bằng Enter và thoát bằng Esc. Không để số lượng tiết lộ tab riêng tư.

## Đợt 2 — Đo chi phí khi duyệt

So sánh bản gốc và bản cập nhật trên cùng máy, cùng phiên bản WebView2, cùng tập trang cục bộ. Chạy mỗi trường hợp 5 lần với 1, 20 và 100 tab. Tách chế độ nhẹ và đầy đủ.

1. Ghi thời gian từ khi mở đến lúc nhập được địa chỉ và từ khi nhấn Ctrl+Shift+O đến khi hiển thị kết quả.
2. Sau 60 giây không thao tác, ghi CPU và bộ nhớ riêng của toàn bộ cây tiến trình trong 30 giây. Lặp lại khi một tab đang phát âm thanh.
3. Báo cáo trung vị và khoảng dao động. Điều tra mọi mức tăng trên 5% trước khi phát hành. Đây là ngưỡng đề xuất, chưa phải kết quả đo.

## Đợt 3 — Giảm tải khi có nhiều kết quả

Nếu đo được độ trễ khi gõ, ưu tiên tái sử dụng thẻ và chỉ dựng ảnh gần vùng nhìn thấy. Kiểm tra lại điều hướng bàn phím, tab chia đôi, chế độ riêng tư và khả năng giữ nội dung biểu mẫu trước khi mở rộng cơ chế ngủ.
