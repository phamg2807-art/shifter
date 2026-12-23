(() => {
  // Drawn over the engine's own error page, and only there. Its code is read from the page, since the host is told a vaguer one.
  // Unsafe certificates and anything unknown keep the engine's page, with the choices it gives.
  if (!document.querySelector('#main-frame-error')) return;
  const code = /ERR_[A-Z_]+/.exec(document.documentElement.innerHTML)?.[0] ?? '';
  const [title, hint] = {
    ERR_NAME_NOT_RESOLVED: ['Không tìm thấy trang này', 'Kiểm tra lại địa chỉ có gõ nhầm không. Nếu trang khác cũng không mở được, hãy kiểm tra mạng.'],
    ERR_INTERNET_DISCONNECTED: ['Không có kết nối mạng', 'Kiểm tra Wi-Fi hoặc dây mạng. Trang tự tải lại khi có mạng.'],
    ERR_ADDRESS_UNREACHABLE: ['Không tới được trang này', 'Máy chủ không nằm trong mạng này, hoặc mạng đang chặn đường tới nó.'],
    ERR_CONNECTION_TIMED_OUT: ['Trang trả lời quá lâu', 'Máy chủ có thể đang quá tải. Thử lại sau ít phút.'],
    ERR_TIMED_OUT: ['Trang trả lời quá lâu', 'Máy chủ có thể đang quá tải. Thử lại sau ít phút.'],
    ERR_CONNECTION_REFUSED: ['Trang từ chối kết nối', 'Máy chủ đang tắt hoặc không nhận kết nối. Nếu đây là máy chủ của bạn, hãy kiểm tra nó đã chạy chưa.'],
    ERR_CONNECTION_RESET: ['Kết nối bị ngắt giữa chừng', 'Thử tải lại. Nếu vẫn lỗi, mạng hoặc tường lửa có thể đang chặn trang này.'],
    ERR_CONNECTION_CLOSED: ['Kết nối bị ngắt giữa chừng', 'Thử tải lại. Nếu vẫn lỗi, mạng hoặc tường lửa có thể đang chặn trang này.'],
    ERR_NETWORK_CHANGED: ['Mạng vừa thay đổi', 'Thử tải lại trang.'],
    ERR_EMPTY_RESPONSE: ['Trang không gửi gì về', 'Máy chủ có lỗi. Thử lại sau ít phút.'],
    ERR_TOO_MANY_REDIRECTS: ['Trang chuyển hướng mãi không dừng', 'Xoá cookie của trang này rồi thử lại. Bấm hình ổ khoá trên thanh địa chỉ để xoá.'],
  }[code] ?? [];
  if (!title) return;
  const e = (t, css, text) => { const x = document.createElement(t); x.style.cssText = css; if (text) x.textContent = text; return x; };
  const dark = matchMedia('(prefers-color-scheme: dark)').matches, box = e('div', `all:initial;position:fixed;inset:0;display:grid;place-content:center;justify-items:start;gap:14px;padding:32px;background:${dark ? '#1b1d21' : '#fff'};color:${dark ? '#eceef2' : '#16233b'};font:16px/1.55 "Segoe UI",sans-serif`);
  const again = e('button', 'all:initial;cursor:pointer;margin-top:8px;padding:10px 20px;border-radius:12px;background:#1a4bff;color:#fff;font:600 15px "Segoe UI",sans-serif', 'Thử lại');
  again.onclick = () => location.reload(); again.onfocus = () => { again.style.outline = '3px solid #9db4ff'; }; again.onblur = () => { again.style.outline = ''; };
  box.append(e('h1', 'margin:0;font-size:26px;font-weight:600;line-height:1.25', title), e('p', 'margin:0;max-width:46ch;opacity:.75', hint), again, e('small', 'opacity:.5;font-size:12px', code));
  document.documentElement.append(box); document.title = title; again.focus();
  addEventListener('online', () => location.reload());
})()
