# Changelog

Versions before 0.5.0 are described in Vietnamese.

## 0.6.18

- Find audible and sleeping tabs in the tab overview. Light mode skips preview captures.
- Inspect elements and review connection details in Shifter Dev Tools.
- Local commands are off by default and require Windows confirmation each time. Scheduled workflows cannot run shell commands unattended.
- WebView2 can use Microsoft SmartScreen again. Addresses and download information may be sent to Microsoft.
- Restored windows redraw the full sky. The onboarding sun stays in position during transitions.
- Network errors now offer recovery steps and diagnostic details in English and Vietnamese.

## 0.6.12

- The home page keeps its search and its widgets when it stands beside another page.
- Drag the tab you are looking at into the page to split it. Before, this worked only with the other tabs.
- Shifter stops most pages that open an ad at every click. Unseen links over the page are taken away, and windows that have nothing to do with what you pressed are refused, with a way to open them anyway.
- Dragging a finished download out of the list no longer gets stuck.
- An unseen layer over a page no longer turns the frame and the open tab black.

## 0.6.11

- The sky rises into the top bar again on the home page. The island and the search go up out of sight with it, and come back down with the next tab.
- The island looks like the rest of Shifter: a raised piece in the colours of your theme. Ink is still there in Settings, Top bar and tabs.
- Click the name of the site in the island to copy its address.
- The sign in the small island beside the open search stands in the middle.

## 0.6.1

- Going to the home page and back is smooth. The top bar stays where it is instead of being swallowed by the sky and pushed out again, and the clouds are drawn in small pieces and hold still while tabs change.
- The island and the search stand together in the middle of the top bar. At rest the island says which site you are on, with its lock, the time and the weather. The button beside it opens the search, and the island draws in while you type.
- The island is easier to read: solid ink with clear letters, or the colours of Shifter if you prefer.
- Drag a finished download out of the list into a folder, another app or a web page. The panel no longer lets the page shine through its text.
- New in Settings: Top bar and tabs. Choose what the island shows and how it looks, where the search opens, which buttons stand in the bar, how tall tabs are, and whether bookmarks show names or icons.

## 0.6.0

- A new top bar. The middle belongs to an island: the time and the sky, what is playing, files on their way, messages, notifications of websites, and what the AI is doing. Click it to steer the music, look ahead at the weather, ask the AI a quick question or free memory.
- The address rests folded at the right. Opening it brings the search to the middle and dims everything else.
- Bookmark tabs take less height, and show icons alone when there is no room for every name. Folders keep their names.
- Likely causes of a frozen top bar and sidebar, and of an empty grey window after coming back from another app, are fixed. If the interface ever stops drawing, Shifter now notices and starts it again by itself, without closing your pages.
- A download cut off by closing Shifter stays on the list, ready to be started again.
- Spaces: drop a tab on a space to move it there, change their order, put a whole space to sleep, and see which one is playing sound.
- Pages shown in a minimised window rest until you come back.
- Tabs you leave alone give all their memory back after 15 minutes instead of an hour, and sooner when the computer runs short. Tabs with unsent text, sound or a download are kept.
- A tab that gave its memory back opens where you left it, and still goes back and forward.
- YouTube runs smoother with the ambient light on: reading its colours no longer makes the page wait for the graphics card. On slow graphics cards that wait may have been what froze the video.
- Putting tabs to sleep by hand frees their memory at once, also on sites with a background worker such as YouTube.

## 0.5.7

- The window no longer turns into an empty gradient after it was minimised. The interface used to shrink with the window and sometimes stayed small.
- Another tab coming forward while a page fills the screen brings the interface back instead of leaving an empty window.
- The music card beside the sidebar can be used over any website. The mouse used to reach the page under it, and the card closed.
- Back, reload and bookmark sit beside Shifter's mark at the top of the sidebar. With a folded or hidden sidebar they stay in the top bar.
- A new switch in Settings, Appearance: the open tab and the edge beside the page can keep Shifter's own colour instead of the website's.
- YouTube's ambient light follows the Performance setting at once, and the video tools say when the lightest mode keeps it off.
- Settings, About, Crash reports also lists when a page or the graphics part of the web engine failed. It names no page and stays on this computer.

## 0.5.6

- The bookmark tabs are lower and tidier. The bookmarks bar of another browser stands on the row itself, and folders inside folders open in place with a way back.
- Folder menus and the home page menu open where they belong, without a pale sheet beside them.
- The open bookmark slides from one tab to the next and swells out of the edge, as the open tab does at the side.
- Leaving the home page, the raised top edge settles like a wave instead of dropping like a box.
- YouTube's player has a download button of its own, beside Shifter's video tools.

## 0.5.5

- Your bookmarks can be tabs along the bottom edge, joined to the frame. The one you are on opens into the page and wears its colour. Folders open upwards, and Settings, Startup and tabs turns the row off.
- YouTube videos can be saved in every quality they have, up to 4K and beyond, or as sound only: the original, M4A or MP3. The first time, Shifter asks before it fetches the free tools this needs.
- Shifter now shows up in Windows Search and can be your default browser. It asks a few times at most, and Windows always leaves the last word to you.
- Hocmai classrooms have tools of their own: hide the chat, a zoomed or dark board, pictures of the board, notes, and a question to your AI about what is on it.
- A right-click on the home page opens everything you can do there, Personalize included. The Personalize button is gone from the page.
- The weather can follow where you are, or a town, district or commune you search for.
- Panels, menus and the search field now leave as smoothly as they arrive.
- The AI chat draws formulas instead of showing their code, and names a chat in the language you write in.
- Site icons are drawn sharp at the size they are shown in.
- The soft light around the search field no longer ends in a square, and columns on the home page scroll instead of cutting parts off.

## 0.5.4

- The home page is yours to arrange. Parts stand on both sides of the search field; drag them where you like, and pick from more than fifteen: calendar, countdown, world clock, habits, scratch pad, picture, music and others. A column with too much in it hides the parts that do not fit whole and tells you so.
- Personalize, at the bottom left of the home page, makes themes of your own: sky colours, accent, frame, corners, and a picture or a film as the background, up to 4K at 120 fps. Seven finished themes are there to start from.
- Songs of your own play on the home page, and go quiet while a tab makes a sound.
- News of a new version now shows every time and stays in the sidebar until you update or skip it.
- The clouds are painted anew and look like real ones, with less work for the graphics card.
- One rounded typeface everywhere: Google Sans Flex.
- Pressing a shortcut again closes what it opened, and holding it down no longer opens it over and over.
- Moving between tabs, folding the sidebar and opening Shifter are one smooth movement. The Quick motion setting no longer breaks animations.
- The overview of tabs has the whole window to itself and leaves the window buttons free.
- Bookmarks, history, downloads and extensions are laid out around one centre line.
- Site icons are sharp, and the Shifter logo wears the colour of your theme.

## 0.5.3

- The home page has more to offer. A pane at its foot shows the weather for a town you name, your tasks, the last pages you left and your notes. Each part can be turned off.
- The clouds move as smoothly as your screen can show them, and rise and fall in slow swells.
- Coming back to a home tab shows it at once. Its entrance only plays when the tab is new.
- Shifter opens on one calm ground with a line of welcome, not a run of colours.
- New typefaces: Nunito for reading, Fraunces for the clock and headings. Both are built in and know Vietnamese.
- Icons answer the pointer with one small movement; the spinning, shaking and endless ones are gone. The open space at the foot of the sidebar shows its name.
- New versions show up the same day. Shifter now looks for one at every start and every three hours, not once a day. One you put off with Later stays away for a day.
- The background choices in the Home panel no longer overlap; long names take two lines.

## 0.5.2

- Pages no longer flash blank when you scroll. Shifter took a small picture of the page's edge to colour the tab, and that emptied the whole page for a moment on sites with a picture or video at their left edge.
- Japanese lyrics are drawn cleanly. The lit words sit exactly on the dim ones, and kanji and kana share one typeface.

## 0.5.1

- Downloads finish again. Programs such as .exe and .msi files used to stop at 100% and vanish when Shifter closed; now every file ends properly, Windows still checks it before it runs, and a file keeps coming when you close the tab it came from.
- The download button opens a panel that follows all your files at once. Each has its speed, the time left, pause, resume and cancel, and finished files open from there. The ring on the button shows how far they are together.
- The open tab is now a live part of its page. The line between them is gone and its colour changes in the same frame as the page, also beside a playing video.
- Dark sites no longer flash white. Moving to another page, reloading and switching tabs keep the colour of the site.
- YouTube keeps its picture quality after listening mode, which used to leave later videos, previews and Shorts at 360p.
- The clouds on the home page drift past smoothly, with less work for the graphics card than before.
- The sidebar, download and paste icons are redrawn, with room around their parts while they move.
- A tab that only held a link to a file closes by itself.

## 0.5.0

- Shifter now speaks English. Vietnamese is one click away in Settings, Appearance, Language, and your choice is kept for every profile.
- First-time setup asks for your language on its first page.
- Error pages, exports and the tools on YouTube follow the language you chose.
- The website, the installer and the documents are in English, with a Vietnamese website and Vietnamese documents beside them.

## 0.4.2

- Tắt chuyển động không còn làm thanh bên và thanh trên tối đi.
- Chấm trạng thái ở Model, Tiến trình và Workflow tròn lại.
- Icon loại file ở Tải xuống, góc dưới trái của khung cắt ảnh và bước hỏi trước trong workflow hiện đúng hình.

## 0.4.1

- Shifter tự báo khi có bản mới, bạn chọn cập nhật hoặc bỏ qua. Bản mới được kiểm tra chữ ký trước khi cài, các tab mở lại như cũ, và Shifter tự quay về bản trước nếu bản mới không chạy được.
- Kéo tab mượt và chắc tay: thẻ tab bám theo chuột, các tab khác nhường chỗ, thả ra thì về đúng ô. Nhấn Esc để thôi. Danh sách dài tự cuộn khi kéo tới mép.
- Tab đang mở hoà màu với trang và đổi màu cùng lúc với trang, cả khi cạnh trang là ảnh hay đèn nền YouTube.
- Cột nút trên YouTube Shorts trượt cùng video khi mở bình luận.
- Rê chuột vào khối nhạc ở thanh bên để mở bảng điều khiển: tua, đổi âm lượng, lùi, sang bài và chọn bài tiếp theo của YouTube mà không rời trang đang xem.
- Tìm bản mới bất cứ lúc nào ở Cài đặt, Giới thiệu. Tắt được phần tự tìm.

## 0.4.0

- Thư viện: dấu trang, lịch sử, tải xuống và tiện ích nằm chung một trang, một tab, dưới bầu trời của trang chủ. Lịch sử và tải xuống chia theo hôm nay, hôm qua, từng ngày. Tìm được file đã tải.
- 69 icon đều có chuyển động riêng khi rê chuột, nói lên việc nút đó làm. Đã bắt đầu thì chạy hết, không giật khi chuột rời đi. Tắt được trong Cài đặt.
- Ô đang chọn trượt sang lựa chọn mới. Trang trống có hình tự vẽ nét và chỉ việc cần làm tiếp.
- Cài đặt xếp lại theo nhóm, chọn nền bằng hình. Menu Shifter xếp theo thứ tự của thư viện.
- Thanh địa chỉ chỉ gợi ý lệnh khi gõ từ hai chữ và đúng đầu một từ. Danh sách không còn bị cắt dòng cuối.
- Tìm kiếm, phép tính, giờ ngủ của tab, giờ chạy workflow, ghép câu trả lời và luật an toàn của AI chuyển sang Rust. Giao diện có thêm chính sách nội dung (CSP).
- AI điều khiển trình duyệt khi được phép: nhìn trang, chụp ảnh có đánh số, bấm, điền, cuộn, đổi địa chỉ, tự ghi kế hoạch và hỏi lại khi thiếu thông tin. Có nút Dừng trên mọi trang. Nút gửi, xoá, đăng hỏi từng lần. Mật khẩu, thẻ và thanh toán luôn để người dùng tự làm.
- Cài tiện ích thẳng từ Chrome Web Store và Edge Add-ons, có kiểm tra chữ ký, hiện quyền trước khi cài và tự cập nhật.
- Lab AI, YouTube nâng cao, Xem phim, Học tập, Dev Tools thành các gói thêm hoặc gỡ được ở trang Tiện ích.
- Giao diện Shifter tách khỏi hồ sơ của trang web, nên tiện ích không chạm tới được.
- Nhiều cửa sổ (Ctrl+N), kéo tab ra ngoài để tách, chuyển tab giữa các cửa sổ. Dấu trang, ghi chú và cài đặt đồng bộ giữa các cửa sổ.
- Hồ sơ riêng: mỗi người có tài khoản, dấu trang, lịch sử, tiện ích và cài đặt riêng.
- Bộ cài không cần quyền quản trị, chọn được ổ đĩa, gỡ được và hỏi giữ hay xoá dữ liệu.
- Nhóm tab có màu. Trang dấu trang có tìm, sửa, thư mục, kéo thả và xuất file.
- Lịch sử xem theo ngày, tìm không dấu, có cả tab đang mở và tab vừa đóng.
- Thông báo của trang web hiện qua Shifter, bấm vào thì tới đúng tab.
- Tải xuống tạm dừng và tải tiếp được. Trang lỗi mạng nói rõ lý do.
- Chế độ đọc (F9): chỉ còn bài viết, đổi cỡ chữ và nền, đọc thành tiếng.
- Xem nhanh liên kết: giữ Alt rồi bấm, trang hiện nổi phía trên và mở thành tab được mà không tải lại.
- Bảng web bên cạnh (Ctrl+Shift+B): giữ một trang ở bên phải khi đổi tab.
- Lab có nút thử từng máy chủ AI. Trang chủ khi để yên gần như không tốn CPU.
- Sửa lỗi đổi địa chỉ khi trang đang được tạo thì vẫn mở trang cũ.
- Cử chỉ chuột phải (tắt sẵn), luật mở trang ở không gian đã chọn, đổi được phím của mọi lệnh.
- YouTube: làm mượt chuyển động lên 60, 120 fps hoặc theo màn hình (thử nghiệm, tắt sẵn). Nghe nhạc có lời nhẹ hơn.
- Phần chào làm lại: một cửa sổ Shifter thu nhỏ đổi theo từng lựa chọn, thử được ngay, rồi phóng to thành trình duyệt thật.
- Chặn trang lừa đảo và phát tán mã độc bằng danh sách nằm trên máy. Địa chỉ bạn vào không gửi đi đâu.
- Mọi tab bỏ mã theo dõi khỏi liên kết, ưu tiên kết nối mã hoá, báo trang đừng bán dữ liệu. Trang gọi video không thấy địa chỉ mạng nội bộ.
- Sửa: đóng trang đang toàn màn hình làm mất giao diện, tìm trong cài đặt, tắt máy bị coi là sập, cookie từ Firefox vào sai hồ sơ.
- Mã YouTube chỉ nạp ở tab có YouTube. Đọc card đồ hoạ không còn phải mở chương trình khác.
- Sao lưu mỗi ngày, tự lấy lại dữ liệu khi hỏng, tự mở lại khi nhân web sập.

## 0.3.0

- Chat AI làm lại: ô nhập luôn ở đáy, chữ hiện dần, danh sách cuộc chat theo ngày, tìm được và tự đặt tên.
- AI có công cụ: xem và đọc tab, tìm web, đọc trang, tìm trong dữ liệu đã lưu, mở tab, tạo ghi chú, thêm việc. Đọc dữ liệu phải xin phép, thứ vừa tạo hoàn tác được.
- Đính kèm ảnh và file chữ, sửa câu đã gửi, xem lại các bản trả lời, đổi model khi trả lời lại.
- Nút Dừng có tác dụng ngay. Tab ẩn danh không bao giờ được AI đọc.

## 0.2.0

- Đổi tên từ Ship thành Shifter. Dữ liệu, cài đặt và phiên đăng nhập giữ nguyên.
- Sửa lỗi sập khi đóng tab ẩn danh cuối cùng.
- Nút thu nhỏ, phóng to và đóng nhận chuột tới sát góc màn hình. Rê vào nút phóng to hiện bảng chia cửa sổ của Windows 11.

## 0.1.0

- Bản Ship cuối cùng trước khi đổi tên.
