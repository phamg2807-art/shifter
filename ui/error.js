(() => {
  // Drawn over the engine's own error page, and only there. Its code is read from the page, since the host is told a vaguer one.
  // Unsafe certificates and anything unknown keep the engine's page, with the choices it gives.
  if (!document.querySelector('#main-frame-error')) return;
  const code = /ERR_[A-Z_]+/.exec(document.documentElement.innerHTML)?.[0] ?? '';
  const [title, hint] = {
    ERR_NAME_NOT_RESOLVED: [tr("This page can't be found"), tr("Check the address for typing mistakes. If other pages don't open either, check your network.")],
    ERR_INTERNET_DISCONNECTED: [tr("You're offline"), tr("Check your Wi-Fi or network cable. The page reloads by itself once you're back online.")],
    ERR_ADDRESS_UNREACHABLE: [tr("This page can't be reached"), tr('The server is not on this network, or the network is blocking the way to it.')],
    ERR_CONNECTION_TIMED_OUT: [tr('The page took too long to answer'), tr('The server may be overloaded. Try again in a few minutes.')],
    ERR_TIMED_OUT: [tr('The page took too long to answer'), tr('The server may be overloaded. Try again in a few minutes.')],
    ERR_CONNECTION_REFUSED: [tr('The connection was refused'), tr('The server is off or not accepting connections. If it is your own server, check that it is running.')],
    ERR_CONNECTION_RESET: [tr('The connection was interrupted'), tr('Try reloading. If it keeps failing, your network or firewall may be blocking this page.')],
    ERR_CONNECTION_CLOSED: [tr('The connection was interrupted'), tr('Try reloading. If it keeps failing, your network or firewall may be blocking this page.')],
    ERR_NETWORK_CHANGED: [tr('Your network changed'), tr('Try reloading the page.')],
    ERR_EMPTY_RESPONSE: [tr('The page sent nothing back'), tr('The server has a problem. Try again in a few minutes.')],
    ERR_TOO_MANY_REDIRECTS: [tr('The page keeps redirecting'), tr("Delete this site's cookies and try again. Click the lock in the address bar to delete them.")],
  }[code] ?? [];
  if (!title) return;
  const e = (t, css, text) => { const x = document.createElement(t); x.style.cssText = css; if (text) x.textContent = text; return x; };
  const dark = matchMedia('(prefers-color-scheme: dark)').matches, box = e('div', `all:initial;position:fixed;inset:0;display:grid;place-content:center;justify-items:start;gap:14px;padding:32px;background:${dark ? '#1b1d21' : '#fff'};color:${dark ? '#eceef2' : '#16233b'};font:16px/1.55 "Segoe UI",sans-serif`);
  const again = e('button', 'all:initial;cursor:pointer;margin-top:8px;padding:10px 20px;border-radius:12px;background:#1a4bff;color:#fff;font:600 15px "Segoe UI",sans-serif', tr('Try again'));
  again.onclick = () => location.reload(); again.onfocus = () => { again.style.outline = '3px solid #9db4ff'; }; again.onblur = () => { again.style.outline = ''; };
  box.append(e('h1', 'margin:0;font-size:26px;font-weight:600;line-height:1.25', title), e('p', 'margin:0;max-width:46ch;opacity:.75', hint), again, e('small', 'opacity:.5;font-size:12px', code));
  document.documentElement.append(box); document.title = title; again.focus();
  addEventListener('online', () => location.reload());
})()
