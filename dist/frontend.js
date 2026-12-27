/*
 * RP Formatter & Autoclose for Lumiverse (Spindle, frontend only)
 *  - Wraps narration in *...* and dialogue in "..." (only ever ADDS * and ")
 *  - Leaves code, HTML, {{macros}}, [brackets], and already-formatted text alone
 *  - Auto-closes * ** *** ~~ ` " ' ( [ { {{ while you type
 * By Decayintime. GPL-3.0.
 */

/* ======================= AUTOCLOSE (pure logic) ======================= */
const OPEN = { '*': '*', '"': '"', '`': '`', '_': '_', "'": "'", '(': ')', '[': ']', '{': '}' };
const SYMMETRIC = new Set(['*', '"', '`', '_', "'"]);
const CLOSERS = new Set([')', ']', '}', '*', '"', '`', '_', "'", '~']);
const isWord = ch => !!ch && /[\p{L}\p{N}]/u.test(ch);

export function plan(v, s, e, k) {
  if (s !== e) {
    if (!(k in OPEN)) return null;
    return { from: s, to: e, text: k + v.slice(s, e) + OPEN[k], selStart: s + 1, selEnd: e + 1 };
  }
  const next = v[s], prev = v[s - 1];
  if (k === '~') {
    if (next === '~') return { from: s, to: s, text: '', caret: s + 1 };
    if (prev === '~' && v[s - 2] !== '~' && !isWord(v[s - 2]) && !isWord(next)) return { from: s, to: s, text: '~~~', caret: s + 1 }; // ~|  ->  ~~|~~
    return null;
  }
  if (k === '*' && prev === '*' && next === '*') { // *|* -> **|** -> ***|***
    let before = 0, after = 0;
    while (v[s - 1 - before] === '*') before++;
    while (v[s + after] === '*') after++;
    if (before === after && before < 3 && !isWord(v[s - 1 - before])) return { from: s, to: s, text: '**', caret: s + 1 };
  }
  if (next === k && CLOSERS.has(k)) return { from: s, to: s, text: '', caret: s + 1 }; // step over closer
  if (k in OPEN) {
    if (SYMMETRIC.has(k) && isWord(prev)) return null; // closing a word, or an apostrophe
    if (isWord(next)) return null;
    return { from: s, to: s, text: k + OPEN[k], caret: s + 1 };
  }
  return null;
}
export function planBackspace(v, s, e) {
  if (s !== e || s < 1) return null;
  const o = v[s - 1];
  return o in OPEN && v[s] === OPEN[o] ? { from: s - 1, to: s + 1, text: '', caret: s - 1 } : null;
}

// Given the box before a keystroke and its value after, return the fixed-up edit (or null).
export function afterInput(pre, now) {
  const { v, s, e } = pre;
  const head = v.slice(0, s), tail = v.slice(e);
  let p = null;
  if (now.length === head.length + 1 + tail.length && now.startsWith(head) && now.endsWith(tail)) p = plan(v, s, e, now[s]);
  else if (s === e && now === v.slice(0, s - 1) + v.slice(s)) p = planBackspace(v, s, e);
  if (!p) return null;
  return { value: v.slice(0, p.from) + p.text + v.slice(p.to), start: p.selStart ?? p.caret, end: p.selEnd ?? p.caret };
}

/* ======================= CONTRACTIONS (pure logic) ======================= */
const NEXT = "(?=[ \\t]+\\p{L})"; // never contract at the end of a clause: "Yes, I am."
const NOT_AFTER = "(?<!\\b(?:who|what|where|how|than|as)[ \\t])"; // "who I am to you"
const rule = (a, b, out, next = NEXT, before = NOT_AFTER) => [new RegExp(`${before}(?<![\\p{L}'’])(${a})[ \\t]+(?:${b})(?![\\p{L}'’])${next}`, 'giu'), out];
const RULES = [
  rule('I', 'am', "'m"),
  rule('you|we|they', 'are', "'re"),
  rule('he|she|it|that|there|what|who|where|here', 'is', "'s"),
  rule('I|you|he|she|it|we|they|that', 'will', "'ll"),
  rule('I|you|we|they', 'have', "'ve", '(?=[ \\t]+(?:been|got|never|seen|had|done)\\b)'),
  rule('do|does|did|is|are|was|were|has|have|had|would|could|should', 'not', "n't", '', ''),
];
function contractPlain(t) {
  t = t.replace(/\b(c)annot\b/gi, "$1an't").replace(/\b(c)an not\b/gi, "$1an't").replace(/\b(w)ill not\b/gi, "$1on't");
  for (const [re, suf] of RULES) t = t.replace(re, (m, a) => a + suf);
  return t;
}
const KEEP = /(`[^`\n]*`|<[^>\n]+>|https?:\/\/[^\s)]+|\(\([^\n]*?\)\)|\[[^\]\n]*\]|\{\{[\s\S]*?\}\})/g;
export const contract = text => regions(text).map(ch => ch.prot ? ch.t : ch.t.split(KEEP).map((x, i) => i % 2 ? x : contractPlain(x)).join('')).join('');

/* ======================= FORMATTER (pure logic) ======================= */
const P1 = new Set(['i', 'me', 'my', 'mine', 'myself', 'we', 'us', 'our', 'ours', 'ourselves', "let's", 'lets']);
const P2 = new Set(['you', 'your', 'yours', 'yourself', 'yourselves', 'ya', "y'all", 'yall']);
const P3 = new Set(['he', 'she', 'they', 'him', 'her', 'his', 'hers', 'them', 'their', 'theirs', 'himself', 'herself', 'themselves']);
const INTERJ = new Set(['yes', 'yeah', 'yep', 'yup', 'nope', 'no', 'okay', 'ok', 'fine', 'hey', 'hi', 'hello', 'please', 'thanks', 'thank', 'sorry', 'well', 'oh', 'ah', 'ahh', 'wait', 'stop', 'come', 'look', 'listen', 'damn', 'shit', 'fuck', 'fucking', 'hell', 'god', 'jesus', 'christ', 'wow', 'huh', 'hmm', 'hm', 'mm', 'uh', 'um', 'tch', 'shh', 'relax', 'good', 'sure', 'right', 'now', 'stay', 'move', 'tell', 'let', 'give', 'get', 'take', 'kiss', 'fuck']);
const WORD = /[\p{L}\p{M}\p{N}]+(?:['’][\p{L}]+)*/gu;
const VERBS = 'said|says|asked|asks|replied|replies|whispered|whispers|murmured|murmurs|muttered|mutters|growled|growls|snapped|snaps|hissed|hisses|breathed|breathes|added|adds|answered|answers|demanded|demands|called|shouted|shouts|yelled|yells|laughed|chuckled|grunted|grunts|rasped|rasps|teased|teases|warned|warns|insisted|admitted|confessed|ordered|told|stated|suggested|offered|commented|remarked|continued|sighed|groaned|purred|drawled|rumbled|cried|sobbed|pleaded|begged|exclaimed|interrupted|spat|barked|gasped|stammered|stuttered|mumbled|mumbles|husked|panted|moaned';
const TAG_COMMA = new RegExp(`^([\\s\\S]*?[,!?…]["”']?)(\\s+)((?:[Hh]e|[Ss]he|[Tt]hey|\\p{Lu}[\\p{L}'’-]*)\\s+(?:\\p{L}+ly\\s+)?(?:${VERBS})\\b[\\s\\S]*)$`, 'u');
const TAG_BARE = new RegExp(`^([\\s\\S]+?)(\\s+)((?:[Hh]e|[Ss]he|[Tt]hey)\\s+(?:\\p{L}+ly\\s+)?(?:${VERBS})(?:\\s+\\p{L}+ly)?[.!?…]*\\s*)$`, 'u');

const BLOCK = new Set(['div', 'table', 'details', 'summary', 'style', 'script', 'section', 'center', 'pre', 'p', 'blockquote', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'font', 'b', 'i', 'u', 'em', 'strong', 'a', 'small', 'big', 'sup', 'sub', 'mark', 'code', 'ruby', 'marquee']);
const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'wbr']);
const INLINE = new RegExp([
  '`[^`\\n]+`', '<[^>\\n]+>', 'https?:\\/\\/[^\\s)]+', '\\(\\([^\\n]*?\\)\\)', '\\[[^\\]\\n]*\\]',
  '\\*{1,3}[^*\\n]+?\\*{1,3}', '~~[^~\\n]+~~', '__[^_\\n]+__', '(?<![\\p{L}\\p{N}])_[^_\\n]+_(?![\\p{L}\\p{N}])',
  '"[^"\\n]*"', '“[^”\\n]*”', '«[^»\\n]*»'
].join('|'), 'gu');
const LINE_SKIP = /^\s*(#{1,6}\s|>|\||-{3,}|={3,}|[-+*]\s|\d+[.)]\s|\[.*\]\s*$)/;

export const DEFAULTS = { enabled: true, formatMine: true, formatChar: false, wrapNarration: true, wrapDialogue: true, autoClose: true, perspective: 'third', splitSaid: true, contractions: false, extraWords: '' };

function regions(text) {
  const spans = [];
  for (const m of text.matchAll(/```[\s\S]*?(?:```|$)/g)) spans.push([m.index, m.index + m[0].length]);
  const re = /<(\/?)([a-z][a-z0-9]*)\b[^>]*?(\/?)>/gi;
  let m, depth = 0, start = -1;
  while ((m = re.exec(text))) {
    const closing = m[1] === '/', name = m[2].toLowerCase();
    if (!BLOCK.has(name)) continue;
    if (closing) { if (depth > 0 && --depth === 0) { spans.push([start, re.lastIndex]); start = -1; } }
    else if (m[3] !== '/' && !VOID.has(name)) { if (depth === 0) start = m.index; depth++; }
  }
  if (depth > 0 && start >= 0) spans.push([start, text.length]);
  spans.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const sp of spans) { const l = merged[merged.length - 1]; if (l && sp[0] <= l[1]) l[1] = Math.max(l[1], sp[1]); else merged.push([...sp]); }
  const chunks = []; let at = 0;
  for (const [a, b] of merged) { if (a > at) chunks.push({ t: text.slice(at, a), prot: false }); chunks.push({ t: text.slice(a, b), prot: true }); at = b; }
  if (at < text.length) chunks.push({ t: text.slice(at), prot: false });
  return chunks;
}

const MACRO = /\{\{[\s\S]*?\}\}/g;
const noMacros = s => s.replace(/\{\{\s*char\s*\}\}/gi, 'he').replace(MACRO, ' ');
function counts(s, extra) {
  s = noMacros(s);
  let p1 = 0, p2 = 0, p3 = 0;
  for (const m of s.matchAll(WORD)) {
    const w = m[0].toLowerCase().replace(/’/g, "'"), base = w.split("'")[0];
    if (P1.has(w) || P1.has(base)) p1++;
    else if (P2.has(w) || P2.has(base)) p2++;
    else if (P3.has(w) || P3.has(base)) p3++;
  }
  const low = s.toLowerCase();
  const hasExtra = extra.some(x => x.includes(' ') ? low.includes(x) : (low.match(WORD) || []).includes(x));
  const words = low.match(WORD) || [];
  const first = words[0], second = words[1];
  const p2Lead = !!first && (P2.has(first) || P2.has(first.split("'")[0]));
  const interj = !!first && INTERJ.has(first) && words.length <= 10 && !(first === 'no' && ['one', 'longer', 'more', 'matter'].includes(second));
  return { p1, p2, p3, hasExtra, interj, p2Lead, excl: /[?!]["'”’)\]]*\s*$/.test(s.trim()) };
}

function classify(s, cfg, extra) {
  const c = counts(s, extra), per = cfg.perspective;
  let strongD, weakD, narr;
  if (per === 'second') { strongD = c.p1 > 0 || c.hasExtra; weakD = c.interj; narr = c.p2 > 0; }
  else if (per === 'first') { strongD = c.hasExtra; weakD = (c.p2 > 0 && (c.p2Lead || c.excl)) || c.interj; narr = c.p1 > 0; }
  else { strongD = c.p1 > 0 || c.hasExtra; weakD = (c.p2 > 0 && (c.p2Lead || c.excl)) || c.interj; narr = c.p3 > 0; }
  return { type: strongD || (weakD && !narr) ? 'D' : 'N', strong: !!strongD, interj: c.interj };
}

function sentences(seg) {
  const out = []; let at = 0;
  const re = /[.!?…]+["'”’)\]]*(\s+)(?=[^\p{Ll}\s])/gu;
  let m;
  while ((m = re.exec(seg))) { out.push(seg.slice(at, re.lastIndex)); at = re.lastIndex; }
  if (at < seg.length) out.push(seg.slice(at));
  return out;
}

function pieces(seg, cfg, extra) {
  const out = [];
  for (const s of sentences(seg)) {
    const { type } = classify(s, cfg, extra);
    if (cfg.splitSaid) {
      const m = TAG_COMMA.exec(s) || TAG_BARE.exec(s);
      if (m && /[\p{L}]/u.test(m[1])) {
        const g = classify(m[1], cfg, extra);
        if (g.type === 'D' && (g.strong || g.interj || /[?!…]["”']?\s*$/.test(m[1]))) { out.push({ type: 'D', text: m[1] + m[2] }, { type: 'N', text: m[3] }); continue; }
      }
    }
    out.push({ type, text: s });
  }
  const merged = [];
  for (const p of out) { const l = merged[merged.length - 1]; if (l && l.type === p.type) l.text += p.text; else merged.push({ ...p }); }
  return merged;
}

function wrap(text, type, cfg) {
  if (!/[\p{L}\p{N}]/u.test(text.replace(MACRO, ''))) return text;
  if (type === 'D' ? !cfg.wrapDialogue : !cfg.wrapNarration) return text;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
  const q = type === 'D' ? '"' : '*';
  return m[1] + q + m[2] + q + m[3];
}

function formatSegment(seg, cfg, extra) {
  if (!/[\p{L}\p{N}]/u.test(seg.replace(MACRO, '')) || /[*"“”]/.test(seg)) return seg;
  return pieces(seg, cfg, extra).map(p => wrap(p.text, p.type, cfg)).join('');
}
function formatLine(line, cfg, extra) {
  if (!line.trim() || LINE_SKIP.test(line)) return line;
  let out = '', at = 0;
  for (const m of line.matchAll(INLINE)) {
    out += formatSegment(line.slice(at, m.index), cfg, extra) + m[0];
    at = m.index + m[0].length;
  }
  return out + formatSegment(line.slice(at), cfg, extra);
}

const strip = s => s.replace(/[*"]/g, '');
export function formatText(text, userCfg) {
  const cfg = { ...DEFAULTS, ...userCfg };
  if (!text || !text.trim()) return text;
  const extra = String(cfg.extraWords || '').split(/[,\n]/).map(x => x.trim().toLowerCase()).filter(Boolean);
  const base = cfg.contractions ? contract(text) : text;
  const out = regions(base).map(ch => ch.prot ? ch.t : ch.t.split('\n').map(l => formatLine(l, cfg, extra)).join('\n')).join('');
  return strip(out) === strip(base) ? out : base; // safety: wrapping may only add * and "
}

/* ======================= EXTENSION GLUE ======================= */
const SKEY = 'rp_formatter_autoclose_settings_v1';
const loadSettings = () => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SKEY) || '{}') }; } catch { return { ...DEFAULTS }; } };
const saveSettings = s => { try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch { /* storage blocked */ } };
const ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M4 12h10M4 17h13"/><path d="M18 14l3 3-3 3"/></svg>';

export function setup(ctx) {
  const S = loadSettings();
  const toast = (t, ms = 2800) => {
    const n = document.createElement('div');
    n.textContent = t;
    n.style.cssText = 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:2147483200;padding:8px 14px;border-radius:10px;background:#000c;color:#fff;font-size:13px;max-width:90vw';
    document.body.append(n); setTimeout(() => n.remove(), ms);
  };
  const setValue = (el, v) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(el, v);
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: null }));
  };

  /* ---- autoclose ---- */
  // Never block the keystroke: mobile keyboards can ignore or undo that, which makes the pair blink.
  let pre = null;
  const usable = el => S.autoClose && el instanceof HTMLTextAreaElement && !el.readOnly && !el.disabled;
  const onBeforeInput = e => {
    const el = e.target;
    pre = usable(el) ? { el, v: el.value, s: el.selectionStart, e: el.selectionEnd } : null;
  };
  const onInput = e => {
    const snap = pre; pre = null;
    if (!snap || snap.el !== e.target || !/^(insertText|insertCompositionText|deleteContentBackward)$/.test(e.inputType)) return;
    const fix = afterInput(snap, snap.el.value);
    if (!fix) return;
    if (fix.value !== snap.el.value) setValue(snap.el, fix.value);
    snap.el.setSelectionRange(fix.start, fix.end);
  };
  document.addEventListener('beforeinput', onBeforeInput, true);
  document.addEventListener('input', onInput, true);

  /* ---- format my message on send ---- */
  const composerEl = () => [...document.querySelectorAll('textarea')]
    .filter(t => { const r = t.getBoundingClientRect(); return r.width > 80 && r.height > 15 && !t.closest('[role="dialog"],dialog'); })
    .sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
  const formatComposer = () => {
    const el = composerEl(); if (!el) return false;
    const v = el.value; if (!v.trim() || v.trim().startsWith('/')) return false;
    const f = formatText(v, S);
    if (f !== v) { setValue(el, f); return true; }
    return false;
  };
  const onKey = e => {
    if (!S.enabled || !S.formatMine || e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    if (e.target instanceof HTMLTextAreaElement && e.target === composerEl()) formatComposer();
  };
  const onClick = e => {
    if (!S.enabled || !S.formatMine) return;
    const b = e.target.closest && e.target.closest('button'); const t = composerEl();
    if (!b || !t) return;
    const br = b.getBoundingClientRect(), tr = t.getBoundingClientRect();
    if (br.left >= tr.right - 6 && br.bottom > tr.top && br.top < tr.bottom) formatComposer(); // button to the right of the box = send
  };
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('click', onClick, true);

  /* ---- message helpers (format last message / character messages) ---- */
  const textOf = r => typeof r === 'string' ? r : (r?.content ?? r?.text ?? r?.mes ?? '');
  async function replaceMessage(id, content) {
    const chat = await ctx.getActiveChat();
    const chatId = chat?.id ?? chat?.chatId ?? chat;
    const attempt = async () => {
      try { await ctx.chats.updateMessage(chatId, id, { content }); }
      catch (e) { if (/PERMISSION_DENIED/.test(String(e?.message || e))) throw e; await ctx.chats.updateMessage(chatId, id, content); }
    };
    try { await attempt(); }
    catch (e) {
      if (!/PERMISSION_DENIED/.test(String(e?.message || e))) throw e;
      try { await ctx.permissions.request(['chats']); } catch { await ctx.permissions.request('chats'); } // ask the user to grant it
      await attempt();
    }
    return true;
  }
  async function formatLast(force) {
    try {
      const id = await ctx.messages.getLatestMessageId();
      if (!id) return toast('No message found.');
      const cur = textOf(await ctx.messages.getContent(id));
      const f = formatText(cur, force ? { ...S, enabled: true } : S);
      if (f === cur) return toast('Nothing to change.');
      await replaceMessage(id, f);
      toast('Last message formatted.');
    } catch (e) { toast('Could not edit the message: ' + (e?.message || e), 5000); console.warn('[RPFormatter]', e); }
  }
  const seen = new Map();
  const poll = setInterval(async () => {
    if (!S.enabled || !S.formatChar) return;
    try {
      const id = await ctx.messages.getLatestMessageId(); if (!id) return;
      let recent = await ctx.messages.getRecent(1); recent = Array.isArray(recent) ? recent[recent.length - 1] : recent;
      const mine = recent && (recent.is_user ?? recent.isUser ?? (recent.role ? recent.role === 'user' : undefined));
      if (mine !== false) return; // only when we are sure it's a character message
      const cur = textOf(await ctx.messages.getContent(id));
      const prev = seen.get(id);
      seen.set(id, cur);
      if (prev !== cur) return; // wait until the text stops changing (generation finished)
      const f = formatText(cur, S);
      if (f !== cur) { seen.set(id, f); await replaceMessage(id, f); }
    } catch { /* ignore, try again next tick */ }
  }, 2500);

  /* ---- settings sheet, opened from the composer's action menu ---- */
  const LABEL = 'Formatter Settings';
  const css = document.createElement('style');
  css.textContent = `.rpf-back{position:fixed;inset:0;z-index:2147483100;background:rgba(0,0,0,.45);display:none}
.rpf-sheet{position:fixed;left:8px;right:8px;bottom:8px;max-height:80vh;max-height:80dvh;display:flex;flex-direction:column;border-radius:14px;background:var(--lumiverse-bg,#1a1a1c);border:1px solid var(--lumiverse-border,#444);color:var(--lumiverse-text,#eee);overflow:hidden;box-sizing:border-box}
.rpf-head{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;font-weight:600;font-size:16px}
.rpf-head button{width:36px;height:36px;border-radius:10px;border:1px solid var(--lumiverse-border,#444);background:var(--lumiverse-fill-subtle,#222);color:inherit;font-size:16px;cursor:pointer}
.rpf-body{overflow-y:auto;overscroll-behavior:contain;min-height:0}
.rpf{padding:0 12px 12px;display:flex;flex-direction:column;gap:6px;color:var(--lumiverse-text,#eee);font-size:14px}
.rpf label{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px;border:1px solid var(--lumiverse-border,#444);border-radius:10px;background:var(--lumiverse-fill-subtle,#222)}
.rpf small{display:block;color:var(--lumiverse-text-muted,#aaa);font-size:12px;margin-top:2px}
.rpf input[type=checkbox]{width:20px;height:20px;flex:none}
.rpf select,.rpf input[type=text]{font:inherit;font-size:16px;padding:8px;border-radius:8px;border:1px solid var(--lumiverse-border,#444);background:var(--lumiverse-bg,#1a1a1c);color:inherit;max-width:55%}
.rpf button{font:inherit;padding:12px;border-radius:10px;border:1px solid var(--lumiverse-border,#444);background:var(--lumiverse-fill-subtle,#222);color:inherit;cursor:pointer}`;
  document.head.append(css);

  let back = null, downOnBack = false;
  function buildBox() {
    const box = document.createElement('div'); box.className = 'rpf';
    const row = (title, hint, control) => { const l = document.createElement('label'); const d = document.createElement('div'); d.textContent = title; if (hint) { const sm = document.createElement('small'); sm.textContent = hint; d.append(sm); } l.append(d, control); box.append(l); };
    const sw = key => { const i = document.createElement('input'); i.type = 'checkbox'; i.checked = !!S[key]; i.onchange = () => { S[key] = i.checked; saveSettings(S); }; return i; };
    row('Enabled', 'Main formatter switch. Auto-close has its own toggle.', sw('enabled'));
    row('Format my messages', 'Formats what you send.', sw('formatMine'));
    row('Format character messages', 'Experimental. Off by default.', sw('formatChar'));
    row('Wrap narration in *asterisks*', '', sw('wrapNarration'));
    row('Wrap dialogue in "quotes"', '', sw('wrapDialogue'));
    row('Auto-close', '* ** *** ~~ ` " \' ( [ { {{', sw('autoClose'));
    const sel = document.createElement('select');
    for (const [v, t] of [['third', 'Third person'], ['second', 'Second person'], ['first', 'First person']]) { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.append(o); }
    sel.value = S.perspective; sel.onchange = () => { S.perspective = sel.value; saveSettings(S); };
    row('Narration perspective', 'Helps tell narration from dialogue.', sel);
    row('Split speech and "said X"', '"I love you, he said" becomes two parts.', sw('splitSaid'));
    row('Use contractions', '"I am" becomes "I\'m". This changes your words.', sw('contractions'));
    const ex = document.createElement('input'); ex.type = 'text'; ex.placeholder = 'word1, word2'; ex.value = S.extraWords;
    ex.onchange = () => { S.extraWords = ex.value; saveSettings(S); };
    row('Extra non-English words', 'Comma separated, always treated as dialogue.', ex);
    const b1 = document.createElement('button'); b1.textContent = 'Format last message'; b1.onclick = () => formatLast(true);
    const b2 = document.createElement('button'); b2.textContent = 'Format text in the composer now'; b2.onclick = () => toast(formatComposer() ? 'Composer formatted.' : 'Nothing to change.');
    box.append(b1, b2);
    return box;
  }
  function closeSettings() { if (back) back.style.display = 'none'; }
  function openSettings() {
    if (back && back.style.display === 'block') return;
    if (!back) {
      back = document.createElement('div'); back.className = 'rpf-back';
      back.addEventListener('pointerdown', e => { downOnBack = e.target === back; });
      back.addEventListener('click', e => { if (downOnBack && e.target === back) closeSettings(); downOnBack = false; });
      const sheet = document.createElement('div'); sheet.className = 'rpf-sheet';
      const head = document.createElement('div'); head.className = 'rpf-head'; head.append('RP Formatter & Autoclose');
      const x = document.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.onclick = closeSettings; head.append(x);
      const body = document.createElement('div'); body.className = 'rpf-body'; body.append(buildBox());
      sheet.append(head, body); back.append(sheet); document.body.append(back);
    }
    back.style.display = 'block';
  }

  let action = null, tab = null;
  const H = {}; for (const k of ['onClick', 'onTrigger', 'onSelect', 'handler', 'run', 'onPress', 'onAction', 'action', 'callback', 'execute', 'onActivate', 'onInvoke']) H[k] = openSettings;
  try {
    action = ctx.ui.registerInputBarAction({ id: 'rp-formatter-settings', label: LABEL, title: LABEL, name: LABEL, description: 'Narration, dialogue and auto-close',
      tooltip: LABEL, iconSvg: ICON, icon: ICON, ...H }) || true;
  } catch { action = null; }
  if (!action) { // backup if the menu entry can't be registered
    try {
      tab = ctx.ui.registerDrawerTab({ id: 'rpfmt', title: 'RP Formatter', shortName: 'Format', headerTitle: 'RP Formatter & Autoclose', description: 'Formatting settings', keywords: ['format', 'autoclose'], iconSvg: ICON });
      const open = document.createElement('button'); open.textContent = 'Open settings'; open.onclick = openSettings; open.style.cssText = 'margin:14px;padding:12px;width:calc(100% - 28px)'; tab.root.append(open);
    } catch { tab = null; }
  }
  // Safety net: if the menu item's own handler doesn't fire, catch the tap on its label.
  const onMenuClick = e => {
    let n = e.target;
    for (let i = 0; i < 6 && n && n !== document.body; i++, n = n.parentElement) {
      if (n.closest && n.closest('.rpf-back')) return;
      const t = (n.textContent || '').trim();
      if (t.startsWith(LABEL) && t.length < LABEL.length + 80) { setTimeout(openSettings, 60); return; }
    }
  };
  document.addEventListener('click', onMenuClick, true);

  console.log('[RPFormatter] loaded');
  return () => {
    document.removeEventListener('beforeinput', onBeforeInput, true);
    document.removeEventListener('input', onInput, true);
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('click', onClick, true);
    clearInterval(poll);
    document.removeEventListener('click', onMenuClick, true);
    try { action && action.destroy && action.destroy(); } catch { /* ignore */ }
    try { tab && tab.destroy(); } catch { /* ignore */ }
    if (back) back.remove(); css.remove();
  };
}
