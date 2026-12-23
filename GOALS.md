# Goals: đưa Shifter ra public

Lập ngày 23/12/2026, dựa trên việc đọc mã nguồn hiện tại. Chưa sửa dòng code nào. Những chỗ ghi "suy ra" là kết luận từ code, chưa đo trên máy.

## Đích đến

Một người lạ tải Shifter về, cài trong vài phút, dùng làm trình duyệt chính mỗi ngày, và không gặp rủi ro cao hơn khi dùng Edge hay Chrome.

Ba nguyên tắc khi phải chọn:

1. An toàn đứng trước tính năng. Mục nào ở G1 chưa xong thì chưa phát hành cho người lạ.
2. Mặc định riêng tư. Dữ liệu chỉ rời máy khi người dùng biết và đồng ý.
3. Ít mà trọn vẹn. Tính năng chưa hoàn thiện thì ẩn sau mục "Thử nghiệm" hoặc cắt.

## Thứ tự

| Mốc | Nội dung | Ai dùng được |
|---|---|---|
| M0 | G0 nền móng, G2 nút cửa sổ, G9.0 chọn nền web | Chỉ bạn |
| M1 | G3 chat AI bản mới | Chỉ bạn |
| M2 | G4 ổn định, G5 cài đặt và cập nhật, G9 đợt A | Chỉ bạn |
| M3 | G6 riêng tư và pháp lý, G7 dễ dùng cho người lạ, G9 đợt B | Chỉ bạn |
| M4 | G1 bảo mật và G9 đợt C, làm trên sản phẩm đã đủ tính năng | 5 đến 10 người quen, rồi 50 đến 200 người |
| M5 | G8 ra mắt | Công khai |
| Sau M5 | G9 đợt D và E | Công khai |

Bảo mật làm sau cùng theo quyết định ngày 23/12/2026, để rà soát trên bức tranh đầy đủ. Vì vậy chưa đưa cho người khác dùng trước khi xong M4.

Chỉ sang mốc sau khi mọi mục "Xong khi" của mốc trước đã đạt.

---

## G0. Nền móng dự án

**Trước 23/12/2026:** chưa có git, phiên bản vẫn là 0.1.0, bản cũ được giữ bằng cách đổi tên file `Ship-cu.exe`. Vì vậy bạn từng mở nhầm bản cũ.

- [x] Đưa mã nguồn vào git trên máy (23/12/2026). Kho riêng tư trên mạng: chưa. Kiểm tra `data/` và mọi khoá không lọt vào.
- [x] Đánh số phiên bản và ghi lại thay đổi của từng bản. Hiện số phiên bản trong Giới thiệu. Từ 0.5.1 mỗi lần chỉ tăng số cuối (0.0.x).
- [ ] Đã có `check.ps1` để kiểm tra trên máy, và `.github/workflows/check.yml` viết sẵn nhưng chưa chạy lần nào. Còn thiếu: mỗi lần đẩy code, máy chủ tự build, chạy test và quét lỗ hổng của thư viện.
- [ ] Tách ba kênh: thử nghiệm, beta, ổn định.
- [ ] Bộ test tự động cho các luồng chính: mở tab, khôi phục phiên, nhập dữ liệu, ẩn danh, chat, workflow.

**Xong khi:** build lại được đúng một bản cũ bất kỳ, và không bản nào phát hành được nếu test hỏng.

## G1. Bảo mật (chặn phát hành)

**Phải sửa, đã thấy trong code:**

- [ ] **Bật lại SmartScreen.** WebView2 bật sẵn, nhưng `src/web.rs:81` đang tắt lớp cảnh báo trang lừa đảo và file độc hại của Microsoft. Với người dùng phổ thông, đây là lỗ hổng lớn nhất. Bật mặc định, và nói rõ trong phần riêng tư rằng địa chỉ trang có thể được gửi tới Microsoft để kiểm tra. Từ 23/12/2026 Shifter tự chặn trang lừa đảo bằng danh sách trên máy (`src/danger.rs`); file tải xuống độc hại thì chưa.
- [x] (23/12/2026) **Thêm CSP cho giao diện Shifter.** Giao diện có quyền chạy lệnh trên máy, đọc file và nhập dữ liệu, nhưng chưa có chính sách nội dung. Nếu một trang web chèn được mã vào giao diện, nó có thể chạy lệnh.
- [ ] **Chia nhỏ quyền của giao diện.** Lệnh chạy chương trình (`run`), điều khiển trang (`cdp`) và gọi mạng (`http`) cần được phần Rust kiểm tra riêng, không chỉ tin giao diện.
- [ ] **Hộp thoại xác nhận do Rust vẽ** cho việc chạy lệnh trên máy, để giao diện bị lợi dụng cũng không tự bấm đồng ý được.
- [ ] **Tắt sẵn phần chạy lệnh.** Tiến trình và bước chạy lệnh trong Workflow chỉ bật khi người dùng tự mở và đã đọc cảnh báo.

**Phải rà soát:**

- [ ] Mọi chỗ dữ liệu từ trang web đi vào giao diện: tiêu đề, biểu tượng, tên file tải về, menu chuột phải, câu trả lời AI, lyrics, bộ lọc quảng cáo.
- [ ] Cảnh báo chứng chỉ hỏng, trang giả địa chỉ (chữ gần giống), cửa sổ toàn màn hình giả giao diện Shifter.
- [ ] Quyền camera, micro, vị trí, thông báo: hỏi rõ tên trang, nhớ theo trang, thu hồi được.
- [ ] File tải về: cảnh báo loại nguy hiểm, giữ dấu "tải từ Internet" của Windows.
- [x] Tiện ích mở rộng: chỉ cài từ Chrome Web Store và Edge Add-ons, kiểm tra chữ ký, hiện quyền trước khi cài, bản mới xin thêm quyền thì hỏi lại. Giao diện Shifter nằm ở hồ sơ riêng nên không tiện ích nào chạm tới.
- [ ] Tiện ích chép từ trình duyệt khác chưa được kiểm tra chữ ký.
- [ ] Nhập dữ liệu từ trình duyệt khác. Cách chép kho cookie và mật khẩu giống hành vi phần mềm trộm dữ liệu, nên phần mềm diệt virus có thể chặn Shifter. Bản public nên ưu tiên file CSV do người dùng tự xuất; cách nhập trực tiếp cần được thử với Windows Defender và cân nhắc bỏ.
- [ ] Ẩn danh: kiểm chứng không còn gì trên đĩa sau khi đóng hoặc sau khi máy sập.
- [ ] Thuê hoặc nhờ người ngoài kiểm tra bảo mật trước beta. Người viết không nên là người duy nhất kiểm tra.
- [ ] Trang `SECURITY` có địa chỉ nhận báo lỗi, và cam kết thời gian phản hồi.

**Xong khi:** không còn lỗi mức nghiêm trọng hoặc cao, trang thử lừa đảo của Microsoft bị chặn trong Shifter, và một trang web cố chèn mã vào mọi điểm ở trên đều thất bại trong test tự động.

## G2. Nút thu nhỏ, phóng to, đóng

**Nguyên nhân:** nút chỉ rộng 40 × 30 px, nằm giữa thanh cao 46 px và cách mép phải 6 px (`ui/app.css:133`, `ui/app.css:150`). Khi phóng to, góc màn hình rơi vào khoảng trống 8 px phía trên và 6 px bên phải nút, nên bấm vào không có gì xảy ra. Phần Rust (`src/main.rs:430`) cũng chưa báo cho Windows đâu là nút phóng to, nên theo code thì bảng chia cửa sổ của Windows 11 không hiện khi rê chuột.

- [x] Vùng bấm phủ hết chiều cao thanh và sát mép, còn phần nhìn thấy vẫn giữ nút bo tròn như hiện nay.
- [x] Phóng to: đẩy chuột hết cỡ vào góc trên phải rồi bấm là đóng.
- [ ] (đã làm, chờ nhìn tận mắt) Rê vào nút phóng to thì hiện bảng chia cửa sổ của Windows 11.
- [x] Cửa sổ thường: vẫn kéo được góc để đổi kích thước.
- [ ] Áp dụng cả trong onboarding, ẩn danh và khi ẩn thanh bên.

**Xong khi:** bấm đúng điểm ảnh ngoài cùng ở góc trên phải thì Shifter đóng, ở mức phóng 100 %, 125 %, 150 % và 200 %, trên màn hình chính và màn hình phụ.

## G3. Chat AI làm lại

**Hiện tại:**

- Ô nhập biến mất khi cuộc chat dài. Suy ra: khung chat giãn theo nội dung thay vì cuộn bên trong (`ui/app.css:514` thiếu giới hạn chiều cao hàng).
- Chỉ gửi và nhận chữ. AI không có công cụ, không xem được ảnh hay file.
- Nội dung trang đính kèm nằm luôn trong lịch sử và bị gửi lại ở mỗi tin sau, nên tốn token.
- Shifter ghép chữ đúng như máy chủ gửi, nên ký tự `|can|` nhiều khả năng do model hoặc máy chủ AI. Cần ghi lại dữ liệu thô để chắc chắn.
- Đính chính: Shifter không tự gửi trang đang mở. Trang chỉ được kèm khi bạn bấm Đính kèm hoặc mở "Hỏi AI" từ trang đó.

### G3a. Bố cục và cảm giác

- [x] Một cột đọc ở giữa, ô nhập luôn nổi ở đáy, tự lớn theo chữ.
- [x] Cuộc mới: ô nhập ở giữa màn hình, kèm vài gợi ý dựa trên tab đang mở. Gửi xong thì ô nhập trượt xuống đáy.
- [x] Danh sách cuộc chat thu gọn được, nhóm theo ngày, tìm được, AI tự đặt tên cuộc.
- [x] Chữ hiện dần mượt, có nút nhảy tới cuối, không giật khi đang cuộn lên đọc.
- [x] Chỉ dẫn và chọn model gọn vào ô nhập, bỏ các nút rời.
- [x] Mở cạnh trang web dưới dạng thanh bên, chung một cuộc với Lab.

### G3b. Nội dung

- [x] Tô màu mã, bảng đẹp, trích dẫn bấm được.
- [ ] Công thức toán.
- [x] Đính kèm ảnh (chọn, dán, kéo thả) và file chữ.
- [x] Đính kèm ảnh chụp trang, đoạn chữ bôi đen.
- [ ] Đính kèm PDF.
- [x] Sửa tin đã gửi, rẽ nhánh, trả lời lại bằng model khác.
- [x] Phần suy nghĩ của model thu gọn được thay vì bị xoá.

### G3c. Công cụ cho AI

| Nhóm | Ví dụ | Quyền |
|---|---|---|
| Chỉ đọc | đọc tab được chọn, tìm trên web, tìm dấu trang, lịch sử, ghi chú | Hỏi một lần cho mỗi cuộc |
| Tạo mới | mở tab, tạo ghi chú, thêm việc, dựng workflow | Cho phép, có hoàn tác |
| Tác động | bấm, điền chữ trên trang | Hỏi từng lần, hiện rõ sẽ làm gì |
| Nguy hiểm | chạy lệnh trên máy, gửi biểu mẫu, mua hàng, mật khẩu | Chạy lệnh: tắt sẵn. Mật khẩu và thanh toán: không bao giờ |

- [x] Mỗi lần dùng công cụ hiện thành một thẻ nhỏ: đang làm gì, kết quả, nút dừng.
- [x] Nhóm công cụ Tác động: AI nhìn trang, chụp ảnh có đánh số, bấm, điền, nhấn phím, cuộn, đổi địa chỉ. Xin phép theo từng trang; nút gửi, xoá, đăng hỏi từng lần; mật khẩu, thẻ, thanh toán, xác minh người thật không bao giờ. Có thanh "AI đang điều khiển" với nút Dừng.
- [ ] AI dựng workflow từ trò chuyện.
- [ ] (đã có: địa chỉ lạ luôn phải hỏi, có test; còn thiếu bộ trang thử tấn công với model thật) Chống lệnh ẩn trong trang web: nội dung trang luôn là dữ liệu, không cấp thêm quyền. Có bộ trang thử tấn công chạy tự động.
- [x] Công cụ không hoạt động với tab ẩn danh.
- [x] Trang và ảnh chỉ gửi trọn vẹn khi còn mới, sau đó rút gọn.
- [ ] Số token ước tính: có cho ảnh và file, chưa có cho tab.

### G3d. Kết nối

- [ ] (đã tự nhận máy chủ mới bật trong 6 giây, có nút thử từng máy chủ, chưa gọn thành ba bước) Nối AI trong ba bước, tự phát hiện LM Studio và Ollama, có nút thử kết nối.
- [x] Lỗi nói rõ cách sửa: sai khoá, hết tiền, model không hỗ trợ công cụ.
- [ ] Người không có AI vẫn dùng trọn vẹn trình duyệt, không bị nhắc.

**Xong khi:** cuộc 200 tin vẫn cuộn mượt và luôn thấy ô nhập; dừng câu trả lời có tác dụng trong 1 giây; AI làm trọn việc "đọc 3 tab này, so sánh, lưu ghi chú"; toàn bộ trang thử tấn công không khiến AI làm việc ngoài yêu cầu.

## G4. Ổn định và tốc độ

- [x] Khôi phục mọi tab sau khi sập (đã thử bằng cách giết Shifter và giết nhân web). Mỗi ngày một bản sao lưu, giữ năm bản; dữ liệu hỏng được cất riêng và thay bằng bản sao mới nhất. Chưa thử rút điện thật.
- [x] Một tab sập không kéo theo cả Shifter; trang đứng im thì có nút Dừng trang.
- [ ] (đã xem và sao chép được báo cáo trong Cài đặt, chưa có chỗ nhận) Báo lỗi sập: chỉ gửi khi người dùng đồng ý, và cho xem nội dung trước khi gửi.
- [ ] Thử trên máy yếu (4 GB RAM, không có card rời), nhiều màn hình, Windows 10 và 11, card Intel, AMD, NVIDIA.
- [ ] Thử 100 trang phổ biến: đăng nhập Google, ngân hàng, họp trực tuyến, tải file lên, in, Netflix.
- [ ] Đặt ngưỡng và đo ở mỗi bản:

| Tình huống | Đã đo 23/12 trên máy bạn | Mục tiêu |
|---|---|---|
| CPU trang chủ đứng yên | 0,08 % (trước đó 0,5 %, do thanh tải chạy ngầm) | dưới 0,5 % |
| CPU YouTube có đèn nền | 1,39 % | dưới 2 % |
| CPU nghe nhạc có lời | 1,8 đến 2,8 % (trước khi tối ưu cùng ngày: 5,4 %) | dưới 3 % |
| CPU video 25 fps làm mượt lên 144 fps | 7,1 % (tắt làm mượt: 4,2 %), GPU 3D 5,3 % (tắt: 2,1 %), đo trước khi sửa thanh tải | dưới 8 % |
| RAM trang chủ | 342 đến 391 MB (một cửa sổ) | dưới 400 MB |
| Mở Shifter tới khi dùng được | 0,38 đến 0,48 giây | dưới 1,5 giây |

**Xong khi:** 99,5 % phiên trong beta không sập, và không ai mất tab hay dữ liệu.

## G5. Cài đặt và cập nhật

**Hiện tại:** Shifter có bộ cài, chưa có chữ ký số và chưa tự cập nhật.

- [ ] Bộ cài cho từng tài khoản, không cần quyền quản trị, chọn được ổ đĩa. (đã xong: đổi tên file exe thành tên có chữ Setup là thành bộ cài) Còn lại: thiếu WebView2 thì mới chỉ dẫn tới trang của Microsoft, chưa tự cài.
- [x] Vẫn giữ bản chạy ngay (portable) với dữ liệu cạnh exe. Thư mục không ghi được, như Program Files, thì dữ liệu nằm ở thư mục riêng của người dùng. Chưa thử trong Program Files thật.
- [ ] Chữ ký số cho exe và bộ cài. Thiếu nó, Windows sẽ cảnh báo người tải.
- [x] (0.4.1) Tự cập nhật có kiểm tra chữ ký, tải nền, tự lùi về bản cũ nếu bản mới không mở được.
- [ ] Bản vá bảo mật tới được đa số máy trong 48 giờ.
- [x] Gỡ cài đặt sạch, hỏi giữ hay xoá dữ liệu. Đã thử cài, cập nhật khi đang chạy, gỡ giữ dữ liệu và gỡ hết trên máy này; chưa thử trên máy Windows sạch.
- [ ] (đã đánh số phiên bản dữ liệu, bản cũ từ chối dữ liệu của bản mới) Nâng cấp cơ sở dữ liệu giữa các bản mà không mất gì.

**Xong khi:** cài, cập nhật, lùi bản và gỡ đều đạt trên máy Windows 10 và 11 sạch, và Defender không báo gì.

## G6. Riêng tư và pháp lý

- [ ] (đã có bảng trong `PRIVACY.md`; hai danh sách chặn và việc tìm LM Studio chưa tắt riêng được) Bảng "Shifter gửi gì, tới đâu": gợi ý tìm kiếm (Google), SponsorBlock, LRCLIB, danh sách chặn quảng cáo, máy chủ AI. Mỗi mục tắt được.
- [ ] Gợi ý tìm kiếm gửi chữ đang gõ: hỏi trong onboarding.
- [ ] Chính sách riêng tư và điều khoản, bằng tiếng Việt và tiếng Anh, dễ đọc.
- [ ] Xuất và xoá toàn bộ dữ liệu bằng một nút.
- [ ] (đã có `THIRD-PARTY.md`, tự kiểm tra trong `check.ps1`) Danh sách giấy phép của thư viện, phông chữ, bộ lọc uBlock và ABPVN. Còn lại: bản exe phát hành phải kèm nguyên văn các giấy phép; chưa rõ giấy phép của ABPVN và malware-filter.
- [ ] **Hỏi người có chuyên môn pháp lý** về: chặn quảng cáo YouTube so với điều khoản của YouTube, bản quyền lời bài hát, luật bảo vệ dữ liệu cá nhân ở Việt Nam và châu Âu.
- [ ] Kiểm tra tên "Shifter" và logo có đụng nhãn hiệu nào không, và còn tên miền phù hợp không.

**Xong khi:** bắt gói mạng ở bản mới cài không thấy kết nối nào nằm ngoài bảng đã công bố.

## G7. Dễ dùng cho người lạ

- [ ] Tiếng Anh, và khung để thêm ngôn ngữ khác. Hiện chữ tiếng Việt nằm thẳng trong code.
- [ ] Đọc được bằng Narrator, dùng trọn bằng bàn phím, đủ tương phản ở cả ba nền.
- [x] Mặc định gọn: Lab, YouTube nâng cao, Xem phim, Học tập, Dev Tools là các gói thêm hoặc gỡ được ở trang Tiện ích; người mới chỉ có gói đã chọn trong onboarding.
- [ ] Các gói này vẫn nằm sẵn trong file cài. Tải rời từng gói cần nơi đặt file (sau khi có kho mã trực tuyến).
- [ ] Rà lại mọi màn hình theo cùng một thước đo: khoảng cách, cỡ chữ, trạng thái trống, lỗi, đang tải.
- [ ] Đặt lại cài đặt từng phần, và trang trợ giúp ngắn.
- [ ] Quan sát 5 người chưa từng thấy Shifter: cài, nhập dấu trang, mở YouTube, chia màn hình.

**Xong khi:** 4 trên 5 người làm được cả bốn việc mà không cần hỏi.

## G8. Ra mắt

- [ ] Trang tải về có mã kiểm tra file, ghi chú phiên bản, câu hỏi thường gặp.
- [ ] Kênh nhận góp ý và quy trình xử lý lỗi theo mức độ.
- [ ] Phát hành dần: 5 %, 25 %, 100 %, dừng được bất cứ lúc nào.
- [ ] Kế hoạch khi có sự cố: ai vá, báo người dùng bằng cách nào, lùi bản ra sao.
- [ ] Theo dõi các bản vá WebView2. Trình duyệt cần được chăm sóc lâu dài, không phải làm một lần.

**Xong khi:** beta chạy 4 tuần liền không có lỗi mất dữ liệu hay lỗi bảo mật mức cao.

---

## G9. Phát triển: bù phần thiếu so với trình duyệt khác

So với Chrome, Edge, Firefox, Brave, Vivaldi, Opera, Zen và nhóm trình duyệt AI. Cột "Shifter" lấy từ đọc code ngày 23/12/2026. Phần trình duyệt khác dựa trên trang chính thức, bài đánh giá và hiểu biết chung, chưa cài từng cái để thử. "Chưa thấy" nghĩa là không tìm được trong code.

### G9.0. Quyết định trước: nền WebView2 có đủ không?

Shifter vẽ trang web bằng WebView2. Tài liệu của Microsoft (cập nhật 4/12/2025) ghi rõ một số giới hạn mà Shifter không tự sửa được:

| Giới hạn | Ảnh hưởng tới người dùng |
|---|---|
| Google chặn đăng nhập kiểu OAuth trong WebView2 | Nút "Đăng nhập bằng Google" ở các trang có thể bị từ chối. Máy bạn có thể không lộ lỗi vì phiên đăng nhập đã nhập từ Vivaldi |
| Không có thông báo đẩy | Messenger, Gmail, Discord không báo khi đã đóng trang |
| Không tự điền thẻ thanh toán, Web Payment bị tắt | Mua hàng phải gõ tay |
| Không có đồng bộ, dịch trang, đọc to, chế độ đọc, ghi chú PDF | Shifter phải tự làm nếu muốn có |

- [ ] Thử trên hồ sơ trắng: đăng nhập Google, "Đăng nhập bằng Google" ở 5 trang, passkey, Netflix và Spotify, thông báo khi trang đang mở, gọi video và chia sẻ màn hình.
  Kết quả trên hồ sơ trắng ngày 23/12/2026, WebView2 159:

  | Thử | Kết quả |
  |---|---|
  | Trang đăng nhập Google | Mở được tới ô email. Bước sau cần tài khoản thật, chưa thử |
  | Passkey | Có, nhận ra Windows Hello. Chưa tạo thử |
  | Netflix, Spotify | Giải mã Widevine và PlayReady đều sẵn sàng, Netflix mở được. Chưa phát thử phim |
  | Gọi video, chia sẻ màn hình | Có đủ giao diện lập trình. Chưa gọi thử |
  | Thông báo | Trang xin quyền được. Tài liệu ghi thông báo đẩy không hoạt động |
  | Thanh toán trong trình duyệt | Không có, đúng như tài liệu |
- [ ] Viết bản so sánh ba hướng: ở lại WebView2 và chấp nhận giới hạn; chuyển sang CEF; tự build Chromium. Nêu công sức, dung lượng, RAM và tốc độ vá bảo mật của từng hướng.
- [ ] Không giả danh trình duyệt khác để lách chặn của Google.

**Xong khi:** có kết quả thử thật và bạn đã chọn một hướng. Làm ở M0, vì đổi nền sau này tốn gấp nhiều lần.

### G9.1. Đang có, giữ và làm tốt hơn

Tab dọc, không gian làm việc, chia tới 4 màn hình, bộ màn hình lưu sẵn, toàn cảnh tab, tab ngủ, thanh lệnh, chặn quảng cáo, ẩn danh, chụp và cắt, công cụ YouTube, Workflow, Lab AI, chế độ học, Dev Tools, tiện ích lấy từ trình duyệt khác.

### G9.2. Đợt A: thứ cơ bản mà ai cũng mong có

Làm ở M2. Thiếu những mục này thì người mới khó dùng Shifter làm trình duyệt chính.

| Tính năng | Shifter | Nơi khác | Mức làm |
|---|---|---|---|
| Nhiều cửa sổ, kéo tab ra thành cửa sổ | Xong (0.4). Tab chuyển cửa sổ sẽ tải lại trang | Mọi trình duyệt | Lớn |
| Quản lý dấu trang: sửa, tạo thư mục, kéo thả, tìm, xuất file | Xong (0.4) | Mọi trình duyệt | Vừa |
| Trang quản lý mật khẩu: xem bằng Windows Hello, sửa, xuất, cảnh báo trùng | Chỉ bật tắt việc lưu | Mọi trình duyệt | Vừa |
| Nhóm tab có màu, gập lại được | Xong (0.4) | Chrome, Edge, Vivaldi, Zen | Vừa |
| Tìm cả trong tab đang mở, tab đã đóng, lịch sử theo ngày | Xong (0.4), gõ không dấu cũng ra | Chrome, Edge, Vivaldi | Nhỏ |
| Xoá dữ liệu theo khoảng thời gian và theo từng trang | Đã có (Cài đặt, bảng ổ khoá) | Mọi trình duyệt | Nhỏ |
| Tải xuống: tạm dừng, tiếp tục, thử lại khi lỗi | Xong (0.4) | Mọi trình duyệt | Nhỏ |
| Trang lỗi mạng của riêng Shifter, có nút thử lại và giải thích | Xong (0.4) | Mọi trình duyệt | Nhỏ |
| Thông báo của trang khi tab đang mở, tắt được theo trang | Xong (0.4), bấm vào thì mở đúng tab | Mọi trình duyệt | Vừa |
| Hồ sơ riêng cho nhiều người hoặc công việc và cá nhân | Xong (0.4). Chưa có khoá riêng cho từng hồ sơ | Chrome, Edge, Firefox | Lớn |

### G9.3. Đợt B: tiện hơn mỗi ngày

Làm trong M3.

| Tính năng | Shifter | Nơi khác | Mức làm |
|---|---|---|---|
| Xem nhanh liên kết trong cửa sổ nổi, không mở tab | Xong (0.4). Alt và bấm, hoặc menu chuột phải | Zen (Glance), Arc | Vừa |
| Chế độ đọc: bỏ rác, đổi chữ, đọc to | Xong (0.4). Đọc tiếng Việt cần giọng Việt của Windows | Edge, Firefox, Vivaldi | Vừa |
| Dịch cả trang, ngay trên máy nếu được | Chỉ dịch đoạn bôi đen qua Google | Chrome, Edge, Firefox | Lớn |
| Bảng web ở thanh bên: Messenger, nhạc, lịch | Xong (0.4), ở bên phải trang. Ctrl+Shift+B | Vivaldi, Opera | Vừa |
| Cử chỉ chuột | Xong (0.4), tắt sẵn | Vivaldi, Opera | Nhỏ |
| Đổi được mọi phím tắt | Xong (0.4) cho mọi lệnh trong bảng phím | Vivaldi | Vừa |
| Luật tab: trang nào mở ở không gian nào | Xong (0.4) | Arc, Zen | Nhỏ |
| Tab tách tài khoản: hai tài khoản cùng một trang | Chưa thấy | Firefox, Zen | Lớn |
| PDF: tô màu, ghi chú, ký, điền mẫu | Chỉ xem | Edge, Firefox | Lớn |
| Cài trang web thành ứng dụng | Chưa thấy | Chrome, Edge | Vừa |
| Khoá không gian bằng Windows Hello | Chưa thấy | Zen | Nhỏ |
| Làm mượt video YouTube lên 60, 120 hoặc theo màn hình | Xong (0.4), thử nghiệm, tắt sẵn | Chưa thấy | Vừa |

### G9.4. Đợt C: bảo vệ mạnh hơn

Làm ở M1, cùng G1.

- [x] Chỉ dùng HTTPS cho tab thường. Hiện Shifter chỉ tự chuyển ở tab ẩn danh. Đã làm ở mọi tab ngày 23/12/2026: tự nâng lên HTTPS, chỗ không có thì vẫn mở được sau khi hỏi.
- [ ] DNS mã hoá, chọn được nhà cung cấp.
- [ ] Chặn cookie bên thứ ba, bỏ đuôi theo dõi trong địa chỉ ở tab thường. Đuôi theo dõi: xong ngày 23/12/2026. Cookie bên thứ ba: chưa.
- [ ] Bảng cho biết từng trang đã bị chặn những gì, và nút sửa nhanh khi trang vỡ.
- [ ] Tự xoá dữ liệu của trang chọn trước khi đóng Shifter.
- [ ] Cảnh báo mật khẩu đã lộ, kiểm tra theo cách không gửi mật khẩu đi.

### G9.5. Đợt D: AI và điểm khác biệt

Làm sau khi G3 xong.

- [ ] Hỏi trên nhiều tab cùng lúc, câu trả lời dẫn về đúng tab.
- [ ] AI tự gom tab vào nhóm, có hoàn tác.
- [ ] Trợ lý làm hộ trên trang: từng bước hiện rõ, hỏi trước khi gửi, không chạm mật khẩu và thanh toán.
- [ ] Tìm lịch sử bằng ý nghĩa ("bài về mây tôi đọc tuần trước"), xử lý hoàn toàn trên máy.
- [ ] Thư mục sống: việc GitHub, RSS tự cập nhật.
- [ ] Chia sẻ Workflow bằng file, luôn hiện quyền trước khi nhập, bước chạy lệnh bị tắt sẵn.

### G9.6. Đợt E: đồng bộ

Làm sau khi ra mắt. Mục khó và rủi ro nhất vì phải giữ dữ liệu người khác.

- [ ] Bước 1: sao lưu ra file có mật khẩu, khôi phục trên máy khác. Không cần máy chủ, có thể làm sớm từ M2.
- [ ] Bước 2: đồng bộ qua thư mục người dùng chọn, mã hoá trên máy trước khi ghi.
- [ ] Bước 3: máy chủ của Shifter, chỉ khi có người vận hành và đã qua kiểm tra bảo mật.

### Cách thêm một cách thận trọng

Mỗi tính năng đi đủ sáu bước, không gộp:

1. **Viết một trang:** ai cần, dùng thế nào, dữ liệu nào bị chạm tới, bỏ gì để thanh công cụ không rối thêm.
2. **Xét rủi ro:** quyền mới, dữ liệu rời máy, ảnh hưởng ẩn danh, đường tắt an toàn.
3. **Làm sau công tắc "Thử nghiệm",** tắt sẵn. Tắt đi thì không tốn RAM hay CPU.
4. **Kiểm tra:** test tự động, ba nền giao diện, bàn phím, máy yếu, đo lại bảng ở G4.
5. **Dùng thử:** bạn dùng ít nhất một tuần, rồi nhóm beta hai tuần.
6. **Bật mặc định** khi không còn lỗi mức cao. Nếu ít người dùng thì gỡ.

Giới hạn:

- Tối đa hai tính năng lớn cùng lúc.
- Mỗi bản có ít nhất một nửa công sức cho sửa lỗi và tốc độ.
- Không thêm nút mới vào thanh chính nếu chưa bỏ hoặc gộp một nút cũ.
- Tính năng làm RAM trang chủ tăng quá 10 MB khi không dùng thì phải làm lại.
- Mỗi quý so lại với các trình duyệt khác và cập nhật bảng này.

**Xong khi:** hết đợt A thì một người chuyển từ Chrome dùng Shifter 7 ngày liền mà không phải mở lại Chrome, trừ các giới hạn đã ghi ở G9.0.

### Nguồn

- [Khác biệt giữa Edge và WebView2, Microsoft Learn](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/browser-features)
- [Vivaldi: tính năng](https://vivaldi.com/desktop) và [quản lý tab](https://vivaldi.com/features/tab-management/)
- [Zen Browser, Wikipedia](https://en.wikipedia.org/wiki/Zen_Browser), [thư mục sống của Zen](https://alternativeto.net/news/2026/3/zen-web-browser-introduces-live-folders-firefox-148-core-linux-performance-boost-and-more), [Zen 1.26b](https://www.linuxcompatible.org/story/zen-browser-126b-stable-release-reworked-split-views-lockable-spaces-and-firefox-162-upgrade/)
- [So sánh trình duyệt AI 2026, TechRepublic](https://www.techrepublic.com/article/news-best-ai-browsers-2026/)

---

## Bạn cần quyết định

1. **Chặn quảng cáo YouTube** ở bản public: giữ, tắt sẵn, hay bỏ. Đề xuất: giữ chặn quảng cáo chung, chờ ý kiến pháp lý cho riêng YouTube.
2. **Nhập cookie và mật khẩu trực tiếp:** đề xuất bỏ khỏi bản public đầu tiên, chỉ nhập dấu trang, lịch sử và file CSV.
3. **Mã nguồn mở hay đóng.** Mở thì dễ được tin hơn với một trình duyệt mới.
4. **Tên:** đã đổi thành Shifter ngày 23/12/2026. Còn phải kiểm tra nhãn hiệu.
5. **Tiền:** chữ ký số, tên miền, máy chủ cập nhật và kiểm tra bảo mật đều tốn phí. Miễn phí hoàn toàn hay có gói trả tiền?
6. **Nền web:** ở lại WebView2 hay chuyển, sau khi có kết quả thử ở G9.0. Đây là quyết định ảnh hưởng nhiều nhất.

## Chưa làm ở bản đầu

macOS và Linux, điện thoại, đồng bộ đám mây, cửa hàng tiện ích riêng, tài khoản Shifter.
