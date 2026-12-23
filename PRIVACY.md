# Riêng tư

Cập nhật: 23/12/2026, cho bản 0.4.2. [English below](#privacy-in-english)

Shifter không có máy chủ riêng, không có tài khoản, không đếm lượt dùng, không gửi báo cáo lỗi. Lịch sử, dấu trang, ghi chú, trò chuyện với AI và cài đặt nằm trong thư mục dữ liệu trên máy bạn. Khoá API được mã hoá bằng tài khoản Windows của bạn (DPAPI).

## Những kết nối Shifter tự mở

Bảng này là phần do Shifter mở, ngoài các trang bạn vào.

| Gửi tới | Gửi gì | Khi nào | Cách tắt |
|---|---|---|---|
| Google (`suggestqueries.google.com`) | Chữ bạn gõ ở thanh địa chỉ | Khi gõ từ 2 chữ, trừ ẩn danh. **Bật sẵn** | Cài đặt, Tìm kiếm, Gợi ý khi gõ |
| `easylist.to`, `ublockorigin.github.io`, `raw.githubusercontent.com` (ABPVN) | Không gửi gì về bạn, chỉ tải danh sách chặn quảng cáo | Khi bản trên máy cũ hơn 3 ngày | Chưa tắt được |
| `malware-filter.gitlab.io` | Không gửi gì về bạn, chỉ tải danh sách trang lừa đảo. Địa chỉ bạn vào được so ngay trên máy | Khi bản trên máy cũ hơn 3 ngày | Chưa tắt được |
| SponsorBlock (`sponsor.ajay.app`) | 4 ký tự đầu của mã băm tên video, không phải tên video | Khi mở video YouTube, kể cả trong ẩn danh. **Bật sẵn** | Bảng công cụ YouTube, Bỏ qua đoạn tài trợ |
| LRCLIB (`lrclib.net`) | Tên bài hát và kênh | Chỉ khi bạn bấm tìm lời, không bao giờ trong ẩn danh | Đừng bấm |
| YouTube (`i.ytimg.com`) | Mã video, để lấy ảnh xem trước | Khi mở toàn cảnh tab hoặc trang chủ Xem phim | Gỡ gói Xem phim |
| Cửa hàng Chrome và Edge | Mã các tiện ích bạn đã cài | Mỗi ngày một lần nếu có tiện ích từ cửa hàng | Gỡ tiện ích |
| GitHub (`github.com`) | Không gửi gì về bạn, chỉ hỏi bản Shifter mới nhất và tải nó khi bạn bấm Cập nhật | Mỗi ngày một lần. **Bật sẵn** | Cài đặt, Giới thiệu, Tự tìm bản mới |
| Máy chủ AI do bạn thêm | Câu hỏi, và phần trang hay ảnh bạn cho AI đọc | Khi bạn chat hoặc chạy workflow | Không thêm máy chủ, hoặc gỡ gói Lab |
| `127.0.0.1` | Hỏi xem LM Studio hay Ollama có đang chạy | Khi mở phần model | Gỡ gói Lab |

Vài lệnh trong menu gửi thứ bạn đang xem tới Google, chỉ khi bạn bấm: Dịch trang gửi địa chỉ trang, Tìm bằng hình ảnh gửi địa chỉ ảnh, Dịch sang tiếng Việt gửi đoạn chữ bạn chọn.

Máy chủ của các bên trên luôn thấy địa chỉ IP của bạn, như khi bạn mở một trang web.

## Phần của Microsoft

Trang web chạy trên WebView2 Runtime của Microsoft. Thành phần này tự cập nhật và có thể gửi dữ liệu chẩn đoán theo cài đặt của Windows. Shifter không điều khiển được phần đó. SmartScreen của Microsoft đang tắt, nên địa chỉ bạn vào không được gửi tới Microsoft để kiểm tra. Đổi lại, file tải xuống độc hại chưa được cảnh báo, xem [SECURITY.md](SECURITY.md).

## Ẩn danh

Tab ẩn danh dùng hồ sơ riêng, xoá khi đóng tab ẩn danh cuối cùng. AI, gợi ý khi gõ và tìm lời bài hát đều tắt ở đó. Ẩn danh không giấu bạn với nhà mạng hay với trang bạn vào.

## Xoá dữ liệu

Cài đặt, Riêng tư có phần xoá từng loại. Muốn xoá hết, đóng Shifter rồi xoá thư mục dữ liệu. Đường dẫn của nó nằm ở Cài đặt, Giới thiệu.

---

## Privacy in English

Shifter has no server, no accounts, no usage counting and no crash reporting. Everything you make stays in the data folder on your computer. API keys are encrypted with your Windows account (DPAPI).

Besides the pages you open, Shifter itself connects to:

- **Google suggestions**, with what you type in the address bar. On by default, off in private tabs, can be switched off in Settings.
- **EasyList, uBlock, ABPVN and malware-filter** hosts, to download block lists. Nothing about you is sent, and addresses are checked on your computer. This cannot be switched off yet.
- **SponsorBlock**, with the first 4 characters of a hash of the video id. On by default, can be switched off in the YouTube tools. It also works in private tabs.
- **LRCLIB**, with the song and channel name, only when you ask for lyrics.
- **YouTube's image host**, for thumbnails in the tab overview and the film home page.
- **The Chrome and Edge stores**, once a day, with the ids of the store extensions you installed.
- **GitHub**, once a day, to ask for the newest Shifter version. Nothing about you is sent. On by default, can be switched off in Settings, About.
- **AI servers you add yourself**, with your questions and whatever you let the AI read.
- **Your own computer**, to find a running LM Studio or Ollama.
- **Google Translate and Google Lens**, only when you choose those commands, with the page address, the image address or the text you selected.

The WebView2 Runtime is Microsoft's. It updates itself and may send diagnostic data according to your Windows settings. SmartScreen is off, so addresses are not sent to Microsoft, and harmful downloads are not flagged yet.
