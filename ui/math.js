// Formulas. A subset of LaTeX, the one models write, becomes MathML, which the engine draws by itself.
const G = Object.fromEntries('alpha α beta β gamma γ delta δ epsilon ϵ varepsilon ε zeta ζ eta η theta θ vartheta ϑ iota ι kappa κ lambda λ mu μ nu ν xi ξ pi π rho ρ sigma σ varsigma ς tau τ upsilon υ phi ϕ varphi φ chi χ psi ψ omega ω ell ℓ hbar ℏ imath ı jmath ȷ Re ℜ Im ℑ aleph ℵ infty ∞ partial ∂ nabla ∇ emptyset ∅ varnothing ∅ degree °'.split(' ').reduce((l, x, i) => (i % 2 ? l.at(-1).push(x) : l.push([x]), l), []));
const UP = Object.fromEntries('Gamma Γ Delta Δ Theta Θ Lambda Λ Xi Ξ Pi Π Sigma Σ Upsilon Υ Phi Φ Psi Ψ Omega Ω'.split(' ').reduce((l, x, i) => (i % 2 ? l.at(-1).push(x) : l.push([x]), l), []));
const O = Object.fromEntries('times × cdot ⋅ div ÷ pm ± mp ∓ ast ∗ star ⋆ circ ∘ bullet ∙ oplus ⊕ ominus ⊖ otimes ⊗ le ≤ leq ≤ leqslant ⩽ ge ≥ geq ≥ geqslant ⩾ ne ≠ neq ≠ equiv ≡ approx ≈ sim ∼ simeq ≃ cong ≅ propto ∝ ll ≪ gg ≫ lt < gt > in ∈ notin ∉ ni ∋ subset ⊂ subseteq ⊆ supset ⊃ supseteq ⊇ cup ∪ cap ∩ setminus ∖ land ∧ wedge ∧ lor ∨ vee ∨ neg ¬ lnot ¬ forall ∀ exists ∃ nexists ∄ to → rightarrow → longrightarrow ⟶ leftarrow ← gets ← leftrightarrow ↔ Rightarrow ⇒ implies ⟹ Longrightarrow ⟹ Leftarrow ⇐ impliedby ⟸ Leftrightarrow ⇔ Longleftrightarrow ⟺ iff ⟺ mapsto ↦ uparrow ↑ downarrow ↓ nearrow ↗ searrow ↘ perp ⊥ bot ⊥ top ⊤ parallel ∥ nparallel ∦ mid ∣ nmid ∤ angle ∠ triangle △ square □ therefore ∴ because ∵ dots … ldots … cdots ⋯ vdots ⋮ ddots ⋱ prime ′ colon : vert | lvert | rvert | Vert ‖ lVert ‖ rVert ‖ langle ⟨ rangle ⟩ lfloor ⌊ rfloor ⌋ lceil ⌈ rceil ⌉ lbrace { rbrace } lbrack [ rbrack ] backslash \\ rightleftharpoons ⇌ checkmark ✓'.split(' ').reduce((l, x, i) => (i % 2 ? l.at(-1).push(x) : l.push([x]), l), []));
const BIG = { sum: '∑', prod: '∏', coprod: '∐', bigcup: '⋃', bigcap: '⋂', bigoplus: '⨁', bigvee: '⋁', bigwedge: '⋀' }, INT = { int: '∫', iint: '∬', iiint: '∭', oint: '∮' };
const FN = new Set('sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh coth log ln lg exp det dim ker deg arg hom gcd lcm'.split(' ')), LIM = new Set('lim limsup liminf max min sup inf'.split(' '));
const OVER = { vec: '→', overrightarrow: '→', overleftarrow: '←', hat: '^', widehat: '^', bar: '¯', overline: '¯', tilde: '~', widetilde: '~', dot: '˙', ddot: '¨', overbrace: '⏞', check: 'ˇ' }, UNDER = { underline: '_', underbrace: '⏟' };
const GAP = { ',': '.17em', ':': '.22em', '>': '.22em', ';': '.28em', ' ': '.28em', '!': '-.17em', quad: '1em', qquad: '2em', enspace: '.5em', thinspace: '.17em' };
const FACE = { mathbf: 'b', boldsymbol: 'b', bm: 'b', mathbb: 'bb', mathcal: 'cal', mathscr: 'cal', mathrm: 'rm', mathsf: 'rm', mathtt: 'rm', operatorname: 'rm', mathit: '' }, BB = { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' };
const ROOM = { pmatrix: '()', bmatrix: '[]', Bmatrix: '{}', vmatrix: '||', Vmatrix: '‖‖', cases: '{' };
const SKIP = new Set(['displaystyle', 'textstyle', 'scriptstyle', 'limits', 'nolimits', 'nonumber', 'notag', 'centering', 'big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'Bigl', 'Bigr', 'biggl', 'biggr', 'Biggl', 'Biggr', 'rm', 'bf', 'it']);
const row = l => l.length === 1 ? l[0] : ['mrow', {}, ...l], still = { stretchy: 'false' };

/** A formula as [name, attributes, ...children]. Nothing in it can break the drawing: what is not known stays readable. */
export function tree(src) {
  const T = src.replace(/(\d)\{([.,])\}(?=\d)/g, '$1\uE002$2').match(/\\[a-zA-Z]+\*?|\\[^]|\d+(?:(?:\.|\uE002[.,])\d+)*|\s+|[^]/gu) ?? [];
  let i = 0, deep = 0;
  const space = () => { while (T[i] !== undefined && !T[i].trim()) i++; };
  const raw = () => { space(); if (T[i] !== '{') return T[i] === undefined ? '' : T[i++]; let d = 0, s = ''; do { const t = T[i++]; if (t === '{' && d++ === 0) continue; if (t === '}' && --d === 0) break; s += t; } while (i < T.length); return s.replaceAll('\uE002', ''); };
  const fence = () => { space(); const t = T[i++] ?? '.'; return t === '.' ? '' : t[0] === '\\' ? O[t.slice(1)] ?? { '|': '‖' }[t[1]] ?? t.slice(1) : t; };
  const arg = short => { space(); if (short && /^\d\d/.test(T[i] ?? '')) { const t = T[i]; T[i] = t.slice(1); return ['mn', {}, t[0]]; } return T[i] === undefined || T[i] === '}' ? ['mrow', {}] : atom() ?? ['mrow', {}]; };
  /** Everything up to one of the ends, which is taken as well. */
  const until = (...ends) => {
    const l = [];
    if (++deep > 60) throw 'too deep';
    while (space(), i < T.length) {
      if (ends.includes(T[i])) { i++; deep--; return l; }
      if (T[i] === '}' && !ends.includes('}')) { i++; continue; }
      const a = scripts(); if (a) l.push(a);
    }
    deep--;
    return l;
  };
  const scripts = () => {
    let base = atom(), sub, sup;
    for (space(); T[i] === '_' || T[i] === '^' || T[i] === "'" || T[i] === '\\limits' || T[i] === '\\nolimits'; space()) {
      const t = T[i++];
      if (t === "'") { let p = '′'; while (T[i] === "'") { p += '′'; i++; } sup = sup ? ['mrow', {}, sup, ['mo', {}, p]] : ['mo', {}, p]; if (T[i] === '^') { i++; sup = ['mrow', {}, sup, arg()]; } } else if (t === '_') sub = arg(); else if (t === '^') sup = arg();
    }
    if (!sub && !sup) return base;
    base ??= ['mrow', {}];
    const o = base.lims;
    return sub && sup ? [o ? 'munderover' : 'msubsup', {}, base, sub, sup] : sub ? [o ? 'munder' : 'msub', {}, base, sub] : [o ? 'mover' : 'msup', {}, base, sup];
  };
  const face = (f, s) => f === 'bb' ? ['mi', { mathvariant: 'normal' }, [...s].map(c => BB[c] ?? (/[A-Z]/.test(c) ? String.fromCodePoint(0x1D538 + c.charCodeAt(0) - 65) : c)).join('')] : f === 'b' ? ['mi', { mathvariant: 'normal', class: 'b' }, s] : ['mi', f === 'rm' ? { mathvariant: 'normal' } : {}, s];
  const table = kind => {
    const rows = [[]]; let cell = [];
    if (/^(array|tabular)$/.test(kind)) raw();
    if (++deep > 60) throw 'too deep';
    for (;;) {
      space();
      if (i >= T.length) break;
      if (T[i] === '\\end') { i++; raw(); break; }
      if (T[i] === '&') { i++; rows.at(-1).push(cell); cell = []; continue; }
      if (T[i] === '\\\\') { i++; space(); if (T[i] === '[') while (i < T.length && T[i++] !== ']'); rows.at(-1).push(cell); cell = []; rows.push([]); continue; }
      if (T[i] === '\\hline' || T[i] === '}') { i++; continue; }
      const a = scripts(); if (a) cell.push(a);
    }
    deep--;
    rows.at(-1).push(cell);
    if (rows.at(-1).every(c => !c.length)) rows.pop();
    const side = /^(align|split|gather|eqn)/.test(kind) ? 'al' : /cases|array/.test(kind) ? 'left' : '';
    const t = ['mtable', side ? { class: side } : {}, ...rows.map(r => ['mtr', {}, ...r.map(c => ['mtd', {}, ...c])])], f = ROOM[kind.replace('*', '')] ?? (kind === 'cases' ? '{' : '');
    return f ? ['mrow', {}, ['mo', { stretchy: 'true' }, f[0]], t, ...(f[1] ? [['mo', { stretchy: 'true' }, f[1]]] : [])] : t;
  };
  const atom = () => {
    const t = T[i++];
    if (t === '{') return row(until('}'));
    if (/^\d/.test(t)) return ['mn', {}, t.replaceAll('\uE002', '')];
    if (/^\p{L}/u.test(t)) return ['mi', {}, t];
    if (t[0] !== '\\') return t === '_' || t === '^' ? (i--, null) : t === '&' || t === '\uE002' ? null : t === '~' ? ['mspace', { width: '.28em' }] : ['mo', '()[]|/'.includes(t) ? still : {}, { '-': '−', '*': '∗', "'": '′' }[t] ?? t];
    const c = t.slice(1).replace(/\*$/, '');
    if (G[c]) return ['mi', {}, G[c]];
    if (UP[c]) return ['mi', { mathvariant: 'normal' }, UP[c]];
    if (O[c]) return ['mo', '|‖⟨⟩⌊⌋⌈⌉{}[]'.includes(O[c]) ? still : {}, O[c]];
    if (BIG[c]) return Object.assign(['mo', { movablelimits: 'true' }, BIG[c]], { lims: true });
    if (INT[c]) return ['mo', {}, INT[c]];
    if (FN.has(c)) return ['mrow', {}, ['mi', { mathvariant: 'normal' }, c], ['mspace', { width: '.12em' }]];
    if (LIM.has(c)) return Object.assign(['mo', { movablelimits: 'true', lspace: '0', rspace: '.17em' }, c], { lims: true });
    if (GAP[c]) return ['mspace', { width: GAP[c] }];
    if ('{}%$#&_|'.includes(c) && c.length === 1) return ['mo', still, c === '|' ? '‖' : c];
    if (SKIP.has(c)) return null;
    if (/^[dtc]?frac$/.test(c)) { const a = arg(true), b = arg(true); return c === 'dfrac' ? ['mstyle', { displaystyle: 'true' }, ['mfrac', {}, a, b]] : ['mfrac', {}, a, b]; }
    if (/^[dt]?binom$/.test(c)) { const a = arg(true), b = arg(true); return ['mrow', {}, ['mo', { stretchy: 'true' }, '('], ['mfrac', { linethickness: '0' }, a, b], ['mo', { stretchy: 'true' }, ')']]; }
    if (c === 'sqrt') { space(); if (T[i] === '[') { i++; const n = row(until(']')); return ['mroot', {}, arg(true), n]; } return ['msqrt', {}, arg(true)]; }
    if (/^(text|textrm|textbf|textit|mbox|hbox)$/.test(c)) return ['mtext', c === 'textbf' ? { class: 'b' } : {}, raw().replace(/\\([%$#&_{}])/g, '$1').replace(/\$/g, '').replace(/^ | $/g, '\u00a0')];
    if (c in FACE) { const at = i, s = raw(); if (/^[\p{L}\d ]*$/u.test(s) && FACE[c]) return face(FACE[c], s.trim()); i = at; const a = arg(); return FACE[c] === 'b' ? ['mstyle', { class: 'b' }, a] : a; }
    if (OVER[c]) return Object.assign(['mover', { accent: 'true' }, arg(true), ['mo', { stretchy: /^(wide|over|vec|bar)/.test(c) ? 'true' : 'false' }, OVER[c]]], { lims: c === 'overbrace' });
    if (UNDER[c]) return Object.assign(['munder', { accentunder: 'true' }, arg(true), ['mo', { stretchy: 'true' }, UNDER[c]]], { lims: c === 'underbrace' });
    if (c === 'overset' || c === 'stackrel') { const a = arg(), b = arg(); return ['mover', {}, b, a]; }
    if (c === 'underset') { const a = arg(), b = arg(); return ['munder', {}, b, a]; }
    if (/^x?(right|left)arrow$/i.test(c) && c[0] === 'x') return ['mover', {}, ['mo', { stretchy: 'true' }, c === 'xrightarrow' ? '→' : '←'], arg()];
    if (/^f?boxed$|^fbox$/.test(c)) return ['mrow', { class: 'boxed' }, arg()];
    if (c === 'cancel' || c === 'phantom' || c === 'mathop' || c === 'mathrel' || c === 'mathbin' || c === 'substack') return ['mrow', c === 'phantom' ? { class: 'ghost' } : {}, arg()];
    if (c === 'color' || c === 'textcolor') { raw(); return T[i] === '{' ? arg() : null; }
    if (c === 'tag') return ['mtext', {}, `\u2003(${raw()})`];
    if (c === 'pmod') return ['mrow', {}, ['mtext', {}, '\u2002(mod '], arg(), ['mtext', {}, ')']];
    if (c === 'bmod' || c === 'mod') return ['mo', {}, 'mod'];
    if (c === 'not') { const a = arg(); return typeof a[2] === 'string' ? [a[0], a[1], `${a[2]}\u0338`] : a; }
    if (c === 'left') {
      const a = fence(), l = [];
      if (++deep > 60) throw 'too deep';
      while (space(), i < T.length && T[i] !== '\\right') { if (T[i] === '}') { i++; continue; } if (T[i] === '\\middle') { i++; l.push(['mo', { stretchy: 'true' }, fence()]); continue; } const x = scripts(); if (x) l.push(x); }
      deep--; i++;
      const b = i <= T.length ? fence() : '';
      return ['mrow', {}, ...(a ? [['mo', { stretchy: 'true' }, a]] : []), row(l), ...(b ? [['mo', { stretchy: 'true' }, b]] : [])];
    }
    if (c === 'right' || c === 'middle') { const f = fence(); return f ? ['mo', still, f] : null; }
    if (c === 'begin') return table(raw());
    if (c === 'end') { raw(); return null; }
    if (c === '\\') return ['mspace', { width: '1em' }];
    return ['mtext', {}, t];
  };
  // Lines that stand outside a table of their own are stacked.
  if (/\\\\/.test(src) && !/\\begin/.test(src)) return table('gather');
  return row(until());
}

const NS = 'http://www.w3.org/1998/Math/MathML';
const build = ([n, a, ...kids]) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids.map(k => typeof k === 'string' ? k : build(k))); return e; };
/** The formula as an element. One that cannot be read is shown as it was written. */
export function formula(src, block) {
  try {
    const m = build(['math', block ? { display: 'block' } : {}, tree(src.trim())]);
    m.setAttribute('aria-label', src.trim());
    if (!block) return m;
    const d = document.createElement('div'); d.className = 'tex'; d.append(m); return d;
  } catch { const c = document.createElement('code'); c.textContent = src; return c; }
}

/** Takes the formulas out of a text and leaves marks in their place. Prices ("$5 and $10") and code stay as they are; one still being written counts up to where it is. */
export function lift(text) {
  const found = [];
  const out = text.replace(/`[^`\n]+`|\$\$((?:(?!\n\s*\n)[^])+?)(?:\$\$|$)|\\\[((?:(?!\n\s*\n)[^])+?)(?:\\\]|$)|\\\(((?:(?!\n)[^])+?)\\\)|(?<![\\$\w])\$(?![\s$])((?:\\[^\n]|[^$\\\n])+?)(?<!\s)\$(?![\d$])/g, (all, a, b, c, d) => {
    const s = a ?? b ?? c ?? d;
    if (s === undefined || !s.trim()) return all;
    found.push([s, a !== undefined || b !== undefined]);
    return `\uE000${found.length - 1}\uE001`;
  });
  return [out, found];
}
