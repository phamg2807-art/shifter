(() => {
  // Drawn over the engine's own network error page, and only there. Its code is read from the page, since the host is told a vaguer one.
  // Unsafe certificates, TLS/security interstitials, and anything unknown keep the engine's page, with the choices it gives.
  const errorEl = document.querySelector('#main-frame-error');
  if (!errorEl || document.getElementById('shifter-error-host')) return;
  if (document.querySelector('#proceed-link, #final-paragraph, .ssl, .safebrowsing')) return;

  const rawText = errorEl.querySelector('.error-code')?.textContent || errorEl.textContent || document.documentElement.innerHTML;
  const code = /\bERR_[A-Z0-9_]+\b/.exec(rawText)?.[0] || /\bERR_[A-Z0-9_]+\b/.exec(document.documentElement.innerHTML)?.[0] || '';
  if (!code || /^ERR_(CERT|SSL|INSECURE|UNSAFE|BAD_SSL|CT_|HSTS|PINNING|BLOCKED_|SAFEBROWSING)/.test(code)) return;

  const INFO = {
    ERR_INTERNET_DISCONNECTED: {
      kind: 'offline',
      tone: 'warn',
      title: tr("You're offline"),
      hint: tr("Check your Wi-Fi or network cable. The page reloads by itself once you're back online."),
      tips: [
        tr('Reconnect to Wi-Fi, plug in your network cable, or turn off aeroplane mode.'),
        tr('Wait a moment — Shifter will reload this page as soon as your connection returns.'),
      ],
    },
    ERR_NAME_NOT_RESOLVED: {
      kind: 'dns',
      tone: 'info',
      title: tr("This page can't be found"),
      hint: tr("Check the address for typing mistakes. If other pages don't open either, check your network."),
      tips: [
        tr('Check the web address for typos or extra characters.'),
        tr('Check whether a VPN, proxy, or DNS setting is blocking this domain.'),
        tr('Try opening another website to see if your internet connection is working.'),
      ],
    },
    ERR_DNS_TIMED_OUT: {
      kind: 'dns',
      tone: 'warn',
      title: tr("This page can't be found"),
      hint: tr('The domain name could not be looked up. Check your network or DNS settings and try again.'),
      tips: [
        tr('Check whether a VPN, proxy, or DNS setting is blocking this domain.'),
        tr('Try opening another website to see if your internet connection is working.'),
      ],
    },
    ERR_DNS_SERVER_FAILED: {
      kind: 'dns',
      tone: 'warn',
      title: tr("This page can't be found"),
      hint: tr('The domain name could not be looked up. Check your network or DNS settings and try again.'),
      tips: [
        tr('Check whether a VPN, proxy, or DNS setting is blocking this domain.'),
        tr('Try opening another website to see if your internet connection is working.'),
      ],
    },
    ERR_NAME_RESOLUTION_FAILED: {
      kind: 'dns',
      tone: 'warn',
      title: tr("This page can't be found"),
      hint: tr('The domain name could not be looked up. Check your network or DNS settings and try again.'),
      tips: [
        tr('Check the web address for typos or extra characters.'),
        tr('Check whether a VPN, proxy, or DNS setting is blocking this domain.'),
      ],
    },
    ERR_ADDRESS_UNREACHABLE: {
      kind: 'unreachable',
      tone: 'info',
      title: tr("This page can't be reached"),
      hint: tr('The server is not on this network, or the network is blocking the way to it.'),
      tips: [
        tr('Check if a firewall, VPN, or local network rule is blocking this host.'),
        tr('Try opening another website to see if your internet connection is working.'),
      ],
    },
    ERR_ADDRESS_INVALID: {
      kind: 'unreachable',
      tone: 'info',
      title: tr("This page can't be reached"),
      hint: tr('The address is not valid or points to an unreachable destination.'),
      tips: [
        tr('Check the web address for typos or extra characters.'),
        tr('Check if a firewall, VPN, or local network rule is blocking this host.'),
      ],
    },
    ERR_NETWORK_ACCESS_DENIED: {
      kind: 'blocked',
      tone: 'danger',
      title: tr('Network access was blocked'),
      hint: tr('A firewall, antivirus or network policy is blocking Shifter from reaching this page.'),
      tips: [
        tr('Check if a firewall, VPN, or local network rule is blocking this host.'),
        tr('Review your Windows proxy settings or temporarily disconnect your VPN.'),
      ],
    },
    ERR_CONNECTION_TIMED_OUT: {
      kind: 'timeout',
      tone: 'warn',
      title: tr('The page took too long to answer'),
      hint: tr('The server may be overloaded. Try again in a few minutes.'),
      tips: [
        tr('Wait a moment and reload, as the server may be busy or restarting.'),
        tr('Try opening another website to see if your internet connection is working.'),
        tr('Check if a firewall, VPN, or local network rule is blocking this host.'),
      ],
    },
    ERR_TIMED_OUT: {
      kind: 'timeout',
      tone: 'warn',
      title: tr('The page took too long to answer'),
      hint: tr('The server may be overloaded. Try again in a few minutes.'),
      tips: [
        tr('Wait a moment and reload, as the server may be busy or restarting.'),
        tr('Try opening another website to see if your internet connection is working.'),
      ],
    },
    ERR_CONNECTION_REFUSED: {
      kind: 'refused',
      tone: 'danger',
      title: tr('The connection was refused'),
      hint: tr('The server is off or not accepting connections. If it is your own server, check that it is running.'),
      tips: [
        tr('If this is a local app or dev server, make sure it is running on the right port.'),
        tr('Wait a moment and reload, as the server may be busy or restarting.'),
        tr('Check if a firewall, VPN, or local network rule is blocking this host.'),
      ],
    },
    ERR_CONNECTION_RESET: {
      kind: 'interrupted',
      tone: 'warn',
      title: tr('The connection was interrupted'),
      hint: tr('Try reloading. If it keeps failing, your network or firewall may be blocking this page.'),
      tips: [
        tr('Wait a moment and reload, as the server may be busy or restarting.'),
        tr('Check if a firewall, VPN, or local network rule is blocking this host.'),
      ],
    },
    ERR_CONNECTION_CLOSED: {
      kind: 'interrupted',
      tone: 'warn',
      title: tr('The connection was interrupted'),
      hint: tr('Try reloading. If it keeps failing, your network or firewall may be blocking this page.'),
      tips: [
        tr('Wait a moment and reload, as the server may be busy or restarting.'),
        tr('Check if a firewall, VPN, or local network rule is blocking this host.'),
      ],
    },
    ERR_CONNECTION_ABORTED: {
      kind: 'interrupted',
      tone: 'warn',
      title: tr('The connection was interrupted'),
      hint: tr('Try reloading. If it keeps failing, your network or firewall may be blocking this page.'),
      tips: [
        tr('Wait a moment and reload, as the server may be busy or restarting.'),
        tr('Check if a firewall, VPN, or local network rule is blocking this host.'),
      ],
    },
    ERR_CONNECTION_FAILED: {
      kind: 'interrupted',
      tone: 'warn',
      title: tr('The connection was interrupted'),
      hint: tr('Try reloading. If it keeps failing, your network or firewall may be blocking this page.'),
      tips: [
        tr('Try opening another website to see if your internet connection is working.'),
        tr('Check if a firewall, VPN, or local network rule is blocking this host.'),
      ],
    },
    ERR_NETWORK_CHANGED: {
      kind: 'offline',
      tone: 'info',
      title: tr('Your network changed'),
      hint: tr('Try reloading the page.'),
      tips: [
        tr('Wait a moment and reload, as the server may be busy or restarting.'),
        tr('Try opening another website to see if your internet connection is working.'),
      ],
    },
    ERR_EMPTY_RESPONSE: {
      kind: 'interrupted',
      tone: 'warn',
      title: tr('The page sent nothing back'),
      hint: tr('The server has a problem. Try again in a few minutes.'),
      tips: [
        tr('Wait a moment and reload, as the server may be busy or restarting.'),
        tr('Try opening the page in a private tab to rule out stale cookies or extensions.'),
      ],
    },
    ERR_INVALID_RESPONSE: {
      kind: 'interrupted',
      tone: 'warn',
      title: tr('The page sent an unreadable reply'),
      hint: tr('The server returned an unexpected response. Try reloading in a moment.'),
      tips: [
        tr('Wait a moment and reload, as the server may be busy or restarting.'),
        tr('Try opening the page in a private tab to rule out stale cookies or extensions.'),
      ],
    },
    ERR_RESPONSE_HEADERS_TRUNCATED: {
      kind: 'interrupted',
      tone: 'warn',
      title: tr('The page sent an unreadable reply'),
      hint: tr('The server returned an unexpected response. Try reloading in a moment.'),
      tips: [
        tr('Wait a moment and reload, as the server may be busy or restarting.'),
        tr('Try opening the page in a private tab to rule out stale cookies or extensions.'),
      ],
    },
    ERR_TOO_MANY_REDIRECTS: {
      kind: 'redirect',
      tone: 'info',
      title: tr('The page keeps redirecting'),
      hint: tr("Delete this site's cookies and try again. Click the lock in the address bar to delete them."),
      tips: [
        tr('Try opening the page in a private tab to rule out stale cookies or extensions.'),
        tr('Check the web address for typos or extra characters.'),
      ],
    },
    ERR_PROXY_CONNECTION_FAILED: {
      kind: 'proxy',
      tone: 'warn',
      title: tr("The proxy server isn't responding"),
      hint: tr('Check your proxy or VPN settings in Windows, then try again.'),
      tips: [
        tr('Review your Windows proxy settings or temporarily disconnect your VPN.'),
        tr('Try opening another website to see if your internet connection is working.'),
      ],
    },
    ERR_TUNNEL_CONNECTION_FAILED: {
      kind: 'proxy',
      tone: 'warn',
      title: tr("The proxy server isn't responding"),
      hint: tr('Check your proxy or VPN settings in Windows, then try again.'),
      tips: [
        tr('Review your Windows proxy settings or temporarily disconnect your VPN.'),
        tr('Try opening another website to see if your internet connection is working.'),
      ],
    },
  };

  const spec = INFO[code];
  if (!spec) return;

  const ICONS = {
    offline: '<path d="M3.5 9.5a13 13 0 0 1 17 0"/><path d="M6.8 13a8.5 8.5 0 0 1 10.4 0"/><path d="M10.2 16.5a3.8 3.8 0 0 1 3.6 0"/><circle cx="12" cy="19.2" r="1" fill="currentColor" stroke="none"/><path d="M4 4l16 16"/>',
    dns: '<circle cx="12" cy="12" r="8"/><path d="M4.3 12h15.4"/><path d="M12 4c3.6 3.6 3.6 12.4 0 16"/><path d="M12 4c-3.6 3.6-3.6 12.4 0 16"/><path d="M16.5 16.5 20.5 20.5"/>',
    timeout: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3.2 2"/>',
    unreachable: '<circle cx="12" cy="12" r="8"/><path d="M8.5 15.5 15.5 8.5"/><path d="M10 8.5h5.5V14"/>',
    refused: '<rect x="4.5" y="5" width="15" height="6" rx="2"/><rect x="4.5" y="13" width="15" height="6" rx="2"/><path d="M8 8h.01M8 16h.01"/><path d="M4 4l16 16"/>',
    interrupted: '<path d="M3.5 12h4l2.2-5 3.6 10 2.2-5h5"/>',
    redirect: '<path d="M17 4.5 20 7.5 17 10.5"/><path d="M4 11V9.5a2 2 0 0 1 2-2h14"/><path d="M7 19.5 4 16.5 7 13.5"/><path d="M20 13v1.5a2 2 0 0 1-2 2H4"/>',
    proxy: '<path d="M12 3.5 5 6v5.5c0 4.3 2.8 7.4 7 9 4.2-1.6 7-4.7 7-9V6z"/><path d="M9.5 9.5l5 5M14.5 9.5l-5 5"/>',
    blocked: '<path d="M12 3.5 5 6v5.5c0 4.3 2.8 7.4 7 9 4.2-1.6 7-4.7 7-9V6z"/><path d="M12 8.5v4"/><circle cx="12" cy="15.4" r=".7" fill="currentColor" stroke="none"/>',
    reload: '<path d="M19 12a7 7 0 1 1-2.2-5.1M19 4v4h-4"/>',
    back: '<path d="M14.5 5.5 8 12l6.5 6.5"/><path d="M8.5 12H18"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.8"/><path d="M15.5 5.5a2 2 0 0 0-2-1h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 1 2"/>',
    check: '<path d="m6 12.5 4 4 8-9"/>',
    chev: '<path d="m9.5 6.5 5.5 5.5-5.5 5.5"/>',
  };

  const svg = (name, cls) => {
    const t = document.createElement('template');
    t.innerHTML = `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.unreachable}</svg>`;
    return t.content.firstChild;
  };

  const safeUrl = (() => {
    const raw = location.href || '';
    if (!raw || raw.startsWith('chrome-error://')) {
      return errorEl.querySelector('strong')?.textContent?.trim() || '';
    }
    try {
      const u = new URL(raw);
      u.username = '';
      u.password = '';
      return u.href;
    } catch {
      return raw;
    }
  })();

  const hostLabel = (() => {
    try {
      const u = new URL(safeUrl);
      return u.host || safeUrl;
    } catch {
      return errorEl.querySelector('strong')?.textContent?.trim() || safeUrl;
    }
  })();

  const lang = typeof SHIP_LANG === 'string' ? SHIP_LANG : (navigator.language || 'en');
  const occurredAt = new Date();
  const occurredIso = occurredAt.toISOString();
  const occurredLocal = (() => {
    try {
      return occurredAt.toLocaleTimeString(lang === 'vi' ? 'vi-VN' : undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      return occurredIso;
    }
  })();

  const buildDiagnostics = () => [
    `Shifter Error Diagnostics`,
    `Code: ${code}`,
    `Summary: ${spec.title}`,
    hostLabel ? `Host: ${hostLabel}` : null,
    `Connection: ${navigator.onLine ? 'online' : 'offline'}`,
    `Time: ${occurredIso}`,
    `Language: ${lang}`,
    navigator.userAgent ? `Engine: ${navigator.userAgent}` : null,
  ].filter(Boolean).join('\n');

  const CSS = `
    :host {
      all: initial;
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      display: block;
      color-scheme: light dark;
      --bg: #f3f7fc;
      --bg-glow: rgba(27, 77, 255, .07);
      --card: #ffffff;
      --surface: #f5f8fd;
      --ink: #12233d;
      --ink2: #33476a;
      --dim: #566883;
      --faint: #7c8ba3;
      --line: rgba(18, 35, 61, .10);
      --wash: rgba(18, 35, 61, .055);
      --wash-hover: rgba(18, 35, 61, .095);
      --blue: #1b4dff;
      --blue-hover: #1440df;
      --blue-soft: rgba(27, 77, 255, .10);
      --on-blue: #ffffff;
      --warn: #b45309;
      --warn-soft: rgba(217, 119, 6, .12);
      --danger: #c8231a;
      --danger-soft: rgba(238, 63, 43, .11);
      --green: #159a6c;
      --green-soft: rgba(21, 154, 108, .12);
      --shadow: 0 20px 52px rgba(29, 70, 144, .09), 0 1px 2px rgba(18, 35, 61, .04);
      --sans: "Google Sans Flex", "Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, sans-serif;
      --mono: "Cascadia Code", "Consolas", ui-monospace, monospace;
      font: 450 14.5px/1.55 var(--sans);
      color: var(--ink);
      -webkit-font-smoothing: antialiased;
    }
    @media (prefers-color-scheme: dark) {
      :host {
        --bg: #14151a;
        --bg-glow: rgba(92, 133, 255, .10);
        --card: #1b1d23;
        --surface: #15171d;
        --ink: #eceef4;
        --ink2: #c7cbd6;
        --dim: #9aa0ae;
        --faint: #787f8f;
        --line: rgba(235, 240, 255, .09);
        --wash: rgba(235, 240, 255, .07);
        --wash-hover: rgba(235, 240, 255, .12);
        --blue: #4674ff;
        --blue-hover: #5b84ff;
        --blue-soft: rgba(70, 116, 255, .16);
        --on-blue: #ffffff;
        --warn: #f5b942;
        --warn-soft: rgba(245, 185, 66, .14);
        --danger: #ff7363;
        --danger-soft: rgba(255, 115, 99, .14);
        --green: #3ecb93;
        --green-soft: rgba(62, 203, 147, .14);
        --shadow: 0 24px 60px rgba(0, 0, 0, .44), 0 1px 0 rgba(255, 255, 255, .03) inset;
      }
    }
    *, *::before, *::after { box-sizing: border-box; }
    .stage {
      width: 100%;
      height: 100%;
      overflow: auto;
      display: grid;
      place-items: safe center;
      padding: clamp(16px, 4vw, 40px);
      background:
        radial-gradient(64% 48% at 50% 0%, var(--bg-glow), transparent 72%),
        var(--bg);
    }
    .card {
      width: min(560px, 100%);
      padding: clamp(22px, 4vw, 34px);
      border-radius: 24px;
      background: var(--card);
      border: 1px solid var(--line);
      box-shadow: var(--shadow);
      display: grid;
      gap: 20px;
      animation: err-in .24s cubic-bezier(.2, .85, .2, 1) both;
    }
    @keyframes err-in {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: none; }
    }
    .head {
      display: grid;
      gap: 14px;
    }
    .toprow {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .badge {
      width: 48px;
      height: 48px;
      border-radius: 16px;
      display: grid;
      place-items: center;
      background: var(--blue-soft);
      color: var(--blue);
      flex: none;
    }
    .badge[data-tone="warn"] { background: var(--warn-soft); color: var(--warn); }
    .badge[data-tone="danger"] { background: var(--danger-soft); color: var(--danger); }
    .badge svg {
      width: 24px;
      height: 24px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.75;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .codechip {
      font: 550 11.5px/1 var(--mono);
      letter-spacing: .02em;
      color: var(--dim);
      background: var(--wash);
      border: 1px solid var(--line);
      padding: 6px 10px;
      border-radius: 999px;
      user-select: text;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    h1 {
      margin: 0;
      font-size: clamp(22px, 3vw, 27px);
      font-weight: 620;
      line-height: 1.24;
      letter-spacing: -.02em;
      color: var(--ink);
    }
    .hostline {
      margin: -4px 0 0;
      font: 500 13px/1.4 var(--mono);
      color: var(--dim);
      word-break: break-all;
      user-select: text;
    }
    .hint {
      margin: 0;
      color: var(--ink2);
      font-size: 14.5px;
      line-height: 1.58;
      max-width: 56ch;
    }
    .live {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      width: fit-content;
      padding: 6px 12px;
      border-radius: 12px;
      font-size: 12.5px;
      font-weight: 520;
      background: var(--warn-soft);
      color: var(--warn);
    }
    .live[hidden] { display: none; }
    .live.online { background: var(--green-soft); color: var(--green); }
    .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: currentColor;
      flex: none;
    }
    .tips {
      padding: 14px 16px;
      border-radius: 16px;
      background: var(--surface);
      border: 1px solid var(--line);
      display: grid;
      gap: 8px;
    }
    .tips-title {
      font-size: 12px;
      font-weight: 600;
      color: var(--dim);
      letter-spacing: .01em;
    }
    .tips ul {
      margin: 0;
      padding-left: 18px;
      display: grid;
      gap: 5px;
      color: var(--ink2);
      font-size: 13.5px;
      line-height: 1.5;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 9px;
    }
    .btn {
      appearance: none;
      border: 1px solid var(--line);
      background: var(--wash);
      color: var(--ink);
      font: 550 13.5px/1 var(--sans);
      height: 40px;
      padding: 0 16px;
      border-radius: 13px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      cursor: pointer;
      transition: background .16s ease, border-color .16s ease, transform .14s ease, opacity .16s ease;
      white-space: nowrap;
    }
    .btn:hover:not(:disabled) { background: var(--wash-hover); }
    .btn:active:not(:disabled) { transform: scale(.98); }
    .btn:disabled { opacity: .45; cursor: default; }
    .btn:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; }
    .btn.primary {
      background: var(--blue);
      border-color: transparent;
      color: var(--on-blue);
      padding: 0 19px;
    }
    .btn.primary:hover:not(:disabled) { background: var(--blue-hover); }
    .btn.copied {
      background: var(--green-soft);
      border-color: transparent;
      color: var(--green);
    }
    .btn svg {
      width: 16px;
      height: 16px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
      flex: none;
    }
    .btn.busy svg { animation: err-spin .85s linear infinite; }
    @keyframes err-spin { to { transform: rotate(360deg); } }
    details.diag {
      border-top: 1px solid var(--line);
      padding-top: 14px;
    }
    details.diag summary {
      list-style: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      font-weight: 550;
      color: var(--dim);
      cursor: pointer;
      padding: 4px 6px 4px 0;
      border-radius: 8px;
      user-select: none;
    }
    details.diag summary::-webkit-details-marker { display: none; }
    details.diag summary:hover { color: var(--ink); }
    details.diag summary:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; }
    details.diag summary svg {
      width: 15px;
      height: 15px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
      transition: transform .2s ease;
    }
    details.diag[open] summary svg { transform: rotate(90deg); }
    .diag-body {
      margin-top: 12px;
      padding: 13px 15px;
      border-radius: 14px;
      background: var(--surface);
      border: 1px solid var(--line);
      display: grid;
      gap: 10px;
    }
    .meta {
      margin: 0;
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 6px 14px;
      font-size: 12.5px;
      line-height: 1.45;
    }
    .meta dt {
      color: var(--dim);
      font-weight: 500;
      white-space: nowrap;
    }
    .meta dd {
      margin: 0;
      color: var(--ink2);
      font-family: var(--mono);
      font-size: 12px;
      word-break: break-all;
      user-select: text;
    }
    .raw {
      margin: 0;
      padding: 10px 12px;
      border-radius: 10px;
      background: var(--wash);
      color: var(--dim);
      font: 11.5px/1.5 var(--mono);
      white-space: pre-wrap;
      word-break: break-all;
      user-select: text;
      max-height: 160px;
      overflow: auto;
    }
    .sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    @media (max-width: 440px) {
      .actions { display: grid; grid-template-columns: 1fr; }
      .btn { width: 100%; }
      .meta { grid-template-columns: 1fr; gap: 2px; }
      .meta dd { margin-bottom: 6px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .card, .btn, details.diag summary svg, .btn.busy svg { animation: none; transition: none; }
    }
  `;

  const el = (tag, props = {}, ...kids) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node[k] = v;
      else if (k in node && k !== 'role' && !k.startsWith('aria-') && !k.startsWith('data-')) node[k] = v;
      else node.setAttribute(k, v === true ? '' : String(v));
    }
    for (const kid of kids) if (kid != null) node.append(kid);
    return node;
  };

  const host = el('div', { id: 'shifter-error-host' });
  const shadow = host.attachShadow({ mode: 'open' });
  const style = el('style', { text: CSS });

  const badge = el('div', { class: 'badge', 'data-tone': spec.tone }, svg(spec.kind, 'ic'));
  const codeChip = el('span', { class: 'codechip', text: code });
  const heading = el('h1', { id: 'err-title', text: spec.title });
  const hostLine = hostLabel ? el('p', { class: 'hostline', text: hostLabel }) : null;
  const hint = el('p', { class: 'hint', text: spec.hint });

  const liveText = el('span', { text: tr('Waiting for a connection…') });
  const liveBanner = el('div', { class: 'live', hidden: navigator.onLine && code !== 'ERR_INTERNET_DISCONNECTED' }, el('span', { class: 'dot' }), liveText);

  const tipsSection = spec.tips?.length
    ? el('section', { class: 'tips', 'aria-label': tr('What you can try') },
      el('div', { class: 'tips-title', text: tr('What you can try') }),
      el('ul', {}, ...spec.tips.map(t => el('li', { text: t }))))
    : null;

  let reloading = false;
  const retryIcon = svg('reload', 'ic');
  const retryLabel = el('span', { text: tr('Try again') });
  const retryBtn = el('button', {
    class: 'btn primary',
    type: 'button',
    onclick: () => {
      if (reloading) return;
      reloading = true;
      retryBtn.classList.add('busy');
      retryBtn.disabled = true;
      retryLabel.textContent = tr('Retrying…');
      location.reload();
    },
  }, retryIcon, retryLabel);

  const canGoBack = history.length > 1;
  const backBtn = el('button', {
    class: 'btn',
    type: 'button',
    disabled: !canGoBack,
    onclick: () => { if (history.length > 1) history.back(); },
  }, svg('back', 'ic'), el('span', { text: tr('Go back') }));

  const announce = el('div', { class: 'sr', role: 'status', 'aria-live': 'polite' });

  const copyText = text => {
    if (navigator.clipboard?.writeText) {
      return navigator.clipboard.writeText(text).then(() => true, () => fallbackCopy(text));
    }
    return Promise.resolve(fallbackCopy(text));
  };

  const fallbackCopy = text => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      // The engine's original body is inert while our panel is visible.
      shadow.append(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return !!ok;
    } catch {
      return false;
    }
  };

  const connVal = el('dd', { text: navigator.onLine ? tr('Online') : tr('Offline') });
  const rawPre = el('pre', { class: 'raw', text: buildDiagnostics() });
  const diagDetails = el('details', { class: 'diag' },
    el('summary', {}, svg('chev', 'ic'), el('span', { text: tr('Technical details') })),
    el('div', { class: 'diag-body' },
      el('dl', { class: 'meta' },
        el('dt', { text: tr('Error code') }), el('dd', { text: code }),
        safeUrl ? el('dt', { text: tr('Address') }) : null, safeUrl ? el('dd', { text: safeUrl }) : null,
        el('dt', { text: tr('Connection') }), connVal,
        el('dt', { text: tr('Time') }), el('dd', { text: occurredLocal }),
      ),
      rawPre,
    ),
  );

  let copyTimer = 0;
  let copyIcon = svg('copy', 'ic');
  const copyLabel = el('span', { text: tr('Copy diagnostics') });
  const copyBtn = el('button', {
    class: 'btn',
    type: 'button',
    onclick: async () => {
      const text = buildDiagnostics();
      rawPre.textContent = text;
      const ok = await copyText(text);
      clearTimeout(copyTimer);
      copyBtn.classList.toggle('copied', ok);
      const nextIcon = svg(ok ? 'check' : 'copy', 'ic');
      copyIcon.replaceWith(nextIcon);
      copyIcon = nextIcon;
      const msg = ok ? tr('Diagnostics copied') : tr("Couldn't copy");
      copyLabel.textContent = msg;
      announce.textContent = msg;
      if (!ok) diagDetails.open = true;
      copyTimer = setTimeout(() => {
        copyBtn.classList.remove('copied');
        const resetIcon = svg('copy', 'ic');
        copyIcon.replaceWith(resetIcon);
        copyIcon = resetIcon;
        copyLabel.textContent = tr('Copy diagnostics');
      }, 2200);
    },
  }, copyIcon, copyLabel);

  const card = el('main', { class: 'card', 'aria-labelledby': 'err-title' },
    el('header', { class: 'head' },
      el('div', { class: 'toprow' }, badge, codeChip),
      heading,
      hostLine,
      hint,
      liveBanner,
    ),
    tipsSection,
    el('div', { class: 'actions' }, retryBtn, backBtn, copyBtn),
    diagDetails,
    announce,
  );

  shadow.append(style, el('div', { class: 'stage' }, card));

  if (document.body) {
    document.body.setAttribute('aria-hidden', 'true');
    if ('inert' in document.body) document.body.inert = true;
  }
  document.documentElement.append(host);
  // History retains the title across language changes.
  document.title = hostLabel ? `${hostLabel} — ${code}` : code;
  retryBtn.focus();

  const onOnline = () => {
    connVal.textContent = tr('Online');
    rawPre.textContent = buildDiagnostics();
    liveBanner.hidden = false;
    liveBanner.classList.add('online');
    liveText.textContent = tr('Back online, reloading…');
    announce.textContent = tr('Back online, reloading…');
    if (!reloading) {
      reloading = true;
      location.reload();
    }
  };
  const onOffline = () => {
    connVal.textContent = tr('Offline');
    rawPre.textContent = buildDiagnostics();
    liveBanner.hidden = false;
    liveBanner.classList.remove('online');
    liveText.textContent = tr('Waiting for a connection…');
  };
  addEventListener('online', onOnline);
  addEventListener('offline', onOffline);

  addEventListener('keydown', ev => {
    if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if ((ev.key === 'r' || ev.key === 'R') && !ev.repeat) {
      ev.preventDefault();
      retryBtn.click();
    }
  });
})();
