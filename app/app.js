/* Golden Ticket — make a ticket, hand it over phone to phone, open it, answer it.
   Everything lives in the link (#t=…); nothing is sent to a server. */
(() => {
  'use strict';

  const FLAVOURS = {
    love: {
      code: 'l', label: 'Love', sub: 'Something real', kind: 'to a love date', icon: 'i-heart',
      lines: [
        'I’d like to know you properly. One real date?',
        'No phones on the table, just us and a long conversation.',
        'I keep thinking about you. Let me take you somewhere quiet.',
      ],
    },
    crush: {
      code: 'c', label: 'Crush', sub: 'Butterflies, no pressure', kind: 'to a crush date', icon: 'i-star',
      lines: [
        'You make me nervous in the best way. Coffee?',
        'I’ve wanted to ask you this all week.',
        'A walk, a coffee, and we see where it goes.',
      ],
    },
    dinner: {
      code: 'd', label: 'Dinner', sub: 'A table for two', kind: 'to a dinner date', icon: 'i-fork',
      lines: [
        'Dinner’s on me. You pick dessert.',
        'A table for two and nowhere else to be.',
        'I know a place. Let me take you there.',
      ],
    },
  };
  const LIMITS = { to: 30, note: 140, when: 40, where: 50, from: 30, phone: 20 };
  const STORE_TICKETS = 'goldenTicket.tickets.v1';
  const STORE_SENDER = 'goldenTicket.sender.v1';
  const NTAG = [[144, 'Fits any NFC sticker (NTAG213 or larger).'], [504, 'Use an NTAG215 or NTAG216 sticker.'], [888, 'Use an NTAG216 sticker.']];

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

  // ---------- Encoding: ticket <-> link ----------
  function toBase64Url(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function fromBase64Url(s) {
    let b64 = s.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }

  const clean = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  function cleanPhone(p) {
    const raw = clean(p, LIMITS.phone);
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 3) return '';
    return (raw.startsWith('+') ? '+' : '') + digits;
  }

  function encodeTicket(t) {
    return toBase64Url(JSON.stringify([1, t.serial, FLAVOURS[t.flavour].code, t.to, t.note, t.when, t.where, t.from, t.phone]));
  }
  function decodeTicket(payload) {
    const arr = JSON.parse(fromBase64Url(payload));
    if (!Array.isArray(arr) || arr[0] !== 1) throw new Error('Unknown ticket format');
    const flavour = Object.keys(FLAVOURS).find((k) => FLAVOURS[k].code === arr[2]);
    if (!flavour) throw new Error('Unknown kind of date');
    const t = {
      serial: clean(arr[1], 4).replace(/\D/g, '').padStart(4, '0'),
      flavour,
      to: clean(arr[3], LIMITS.to),
      note: clean(arr[4], LIMITS.note),
      when: clean(arr[5], LIMITS.when),
      where: clean(arr[6], LIMITS.where),
      from: clean(arr[7], LIMITS.from),
      phone: cleanPhone(arr[8]),
    };
    if (!t.to || !t.from) throw new Error('Ticket is missing names');
    return t;
  }
  const ticketUrl = (t) => `${location.origin}${location.pathname}#t=${encodeTicket(t)}`;

  function newSerial() {
    const n = new Uint16Array(1);
    crypto.getRandomValues(n);
    return String(n[0] % 10000).padStart(4, '0');
  }

  // ---------- Local storage (this phone only) ----------
  function load(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: skip */ }
  }
  const getTickets = () => load(STORE_TICKETS, []).filter((e) => e && e.ticket && FLAVOURS[e.ticket.flavour]);
  const findTicket = (id) => getTickets().find((e) => e.id === id);

  // ---------- Toast ----------
  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2600);
  }

  // ---------- Ticket rendering ----------
  function renderTicket(t, opts) {
    const node = $('#ticket-template').content.firstElementChild.cloneNode(true);
    fillTicket(node, t, opts);
    return node;
  }

  function fillTicket(node, t, { live = false } = {}) {
    const f = FLAVOURS[t.flavour];
    const ticket = $('.ticket', node);
    ticket.dataset.flavour = f ? t.flavour : 'none';
    $('.t-medal use', node).setAttribute('href', `#${f ? f.icon : 'i-sparkle'}`);

    const set = (key, value, placeholder) => {
      const el = $(`[data-f="${key}"]`, node);
      const shown = value || (live ? placeholder || '' : '');
      el.textContent = shown;
      el.classList.toggle('is-placeholder', live && !value && !!placeholder);
      return el;
    };
    set('to', t.to, 'Their name');
    set('kind', f ? f.kind : '', 'Pick the kind of date');
    set('note', t.note).hidden = !t.note;
    set('when', t.when);
    set('where', t.where);
    set('from', t.from, 'you');
    set('serial', t.serial || '0000');
    $('[data-row="when"]', node).hidden = !t.when;
    $('[data-row="where"]', node).hidden = !t.where;
    $('.t-details', node).hidden = !t.when && !t.where;
    ticket.setAttribute('aria-label', f && t.to
      ? `Golden ticket admitting ${t.to} ${f.kind}${t.from ? `, from ${t.from}` : ''}`
      : 'Golden ticket preview');
  }

  function shine(ticketWrap) {
    const t = $('.ticket', ticketWrap);
    if (!t || reducedMotion()) return;
    t.classList.remove('is-shining');
    void t.offsetWidth; // restart the animation
    t.classList.add('is-shining');
  }

  // Jagged tear line shared by both halves of the wrapper.
  function setTearPaths(el) {
    const steps = 16;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const jitter = ((i * 37) % 7) / 7; // deterministic, uneven
      const x = 50 + (i % 2 ? -1 : 1) * (2.5 + jitter * 3);
      pts.push(`${x.toFixed(1)}% ${((i / steps) * 100).toFixed(1)}%`);
    }
    el.style.setProperty('--tear-left', `polygon(0 0, ${pts.join(', ')}, 0 100%)`);
    el.style.setProperty('--tear-right', `polygon(100% 0, 100% 100%, ${pts.slice().reverse().join(', ')})`);
  }

  function buildWrapper(t) {
    const btn = $('#wrapper-template').content.firstElementChild.cloneNode(true);
    $('[data-w="label"]', btn).textContent = `Unwrap the golden ticket for ${t.to}`;
    $$('.wrapper-face', btn).forEach((face) => {
      const label = document.createElement('span');
      label.className = 'wrapper-label';
      const eyebrow = document.createElement('span');
      eyebrow.className = 'w-eyebrow';
      eyebrow.textContent = 'Something golden for';
      const name = document.createElement('span');
      name.className = 'w-name';
      name.textContent = t.to;
      const cta = document.createElement('span');
      cta.className = 'w-cta';
      cta.innerHTML = '<svg aria-hidden="true"><use href="#i-sparkle"/></svg>';
      cta.append('Tap to unwrap');
      label.append(eyebrow, name, cta);
      face.append(label);
    });
    setTearPaths(btn);
    return btn;
  }

  // ---------- Views & routing ----------
  const VIEWS = ['create', 'share', 'receive', 'broken'];
  let current = null; // the ticket entry on the share screen
  let lastRoute = '';

  function showView(name) {
    VIEWS.forEach((v) => { $(`#view-${v}`).hidden = v !== name; });
    document.body.dataset.view = name;
    window.scrollTo(0, 0);
  }

  function route() {
    const key = location.href + JSON.stringify(history.state);
    if (key === lastRoute) return;
    lastRoute = key;

    const m = location.hash.match(/^#t=([A-Za-z0-9_-]+)$/);
    if (m) {
      let t;
      try { t = decodeTicket(m[1]); } catch { t = null; }
      return t ? showReceive(t) : showBroken();
    }
    if (location.hash.startsWith('#t=')) return showBroken();
    const st = history.state;
    const entry = st && st.view === 'share' && findTicket(st.id);
    return entry ? showShare(entry) : showCreate();
  }

  function navigate(state) {
    history.pushState(state, '', location.pathname + location.search);
    route();
  }

  // ---------- Create ----------
  const form = () => $('#ticket-form');
  let previewNode = null;

  function readForm() {
    const v = (name) => clean(form().elements[name].value, LIMITS[name]);
    return {
      flavour: $('#f-flavour').value,
      to: v('to'), note: v('note'), when: v('when'), where: v('where'), from: v('from'),
      phone: cleanPhone(form().elements.phone.value),
    };
  }

  function setFlavourOnPage(flavour) {
    document.body.dataset.flavour = FLAVOURS[flavour] ? flavour : 'none';
  }

  function updatePreview() {
    const d = readForm();
    if (!previewNode) {
      previewNode = renderTicket({ ...d, serial: '0000' }, { live: true });
      $('#preview-slot').replaceChildren(previewNode);
    } else {
      fillTicket(previewNode, { ...d, serial: '0000' }, { live: true });
    }
    setFlavourOnPage(d.flavour);
    $('#note-count').textContent = form().elements.note.value.length;
  }

  function showCreate() {
    showView('create');
    document.title = 'Golden Ticket';
    updatePreview();
    renderHistory();
  }

  function setupPicker() {
    const picker = $('#flavour-picker');
    const btn = $('#flavour-button');
    const list = $('#flavour-list');
    const input = $('#f-flavour');
    const options = $$('[role="option"]', list);
    let active = 0;

    const highlight = () => {
      options.forEach((o, i) => o.classList.toggle('is-active', i === active));
      list.setAttribute('aria-activedescendant', options[active].id);
      options[active].scrollIntoView({ block: 'nearest' });
    };
    const open = () => {
      list.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      active = Math.max(0, options.findIndex((o) => o.dataset.value === input.value));
      highlight();
      list.focus();
    };
    const close = (refocus = true) => {
      list.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      if (refocus) btn.focus();
    };
    const choose = (i) => {
      const value = options[i].dataset.value;
      input.value = value;
      options.forEach((o) => o.setAttribute('aria-selected', String(o.dataset.value === value)));
      paintPickerButton(value);
      setFieldError('flavour', false);
      close();
      updatePreview();
      if (previewNode) shine(previewNode);
    };

    btn.addEventListener('click', () => (list.hidden ? open() : close()));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); }
    });
    list.addEventListener('keydown', (e) => {
      const last = options.length - 1;
      const keys = {
        ArrowDown: () => { active = Math.min(last, active + 1); highlight(); },
        ArrowUp: () => { active = Math.max(0, active - 1); highlight(); },
        Home: () => { active = 0; highlight(); },
        End: () => { active = last; highlight(); },
        Enter: () => choose(active),
        ' ': () => choose(active),
        Escape: () => close(),
      };
      if (e.key === 'Tab') return close(false);
      if (keys[e.key]) { e.preventDefault(); keys[e.key](); }
    });
    options.forEach((o, i) => {
      o.addEventListener('click', () => choose(i));
      o.addEventListener('pointermove', () => { if (active !== i) { active = i; highlight(); } });
    });
    document.addEventListener('pointerdown', (e) => {
      if (!list.hidden && !picker.contains(e.target)) close(false);
    });
  }

  function paintPickerButton(value) {
    const f = FLAVOURS[value];
    const icon = $('#flavour-button-icon');
    icon.classList.toggle('is-empty', !f);
    icon.dataset.flavour = f ? value : '';
    $('use', icon).setAttribute('href', `#${f ? f.icon : 'i-sparkle'}`);
    $('#flavour-button-title').textContent = f ? f.label : 'Choose one';
    $('#flavour-button-sub').textContent = f ? f.sub : 'Love, crush or dinner';
  }

  function setFieldError(name, on) {
    const err = $(`#err-${name}`);
    if (err) err.hidden = !on;
    const field = name === 'flavour' ? $('#flavour-button') : form().elements[name];
    if (on) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
  }

  function validate(d) {
    const rawPhone = form().elements.phone.value.trim();
    const problems = [
      ['to', !d.to],
      ['flavour', !FLAVOURS[d.flavour]],
      ['from', !d.from],
      ['phone', rawPhone !== '' && !d.phone],
    ];
    problems.forEach(([name, bad]) => setFieldError(name, bad));
    return problems.filter(([, bad]) => bad).map(([name]) => name);
  }

  let suggestIndex = 0;
  function suggestLine() {
    const f = FLAVOURS[$('#f-flavour').value];
    const pool = f ? f.lines : Object.values(FLAVOURS).flatMap((x) => x.lines);
    const current = form().elements.note.value;
    let line = pool[suggestIndex % pool.length];
    if (line === current) line = pool[++suggestIndex % pool.length];
    suggestIndex++;
    form().elements.note.value = line;
    updatePreview();
  }

  function restoreSender() {
    const s = load(STORE_SENDER, {});
    if (s.from) form().elements.from.value = s.from;
    if (s.phone) form().elements.phone.value = s.phone;
  }

  function setupForm() {
    const f = form();
    f.addEventListener('input', (e) => {
      if (e.target.name && e.target.getAttribute('aria-invalid')) setFieldError(e.target.name, false);
      updatePreview();
    });
    $('#suggest').addEventListener('click', suggestLine);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const d = readForm();
      const bad = validate(d);
      if (bad.length) {
        const first = bad[0] === 'flavour' ? $('#flavour-button') : f.elements[bad[0]];
        first.focus();
        return;
      }
      save(STORE_SENDER, { from: d.from, phone: f.elements.phone.value.trim() });
      const ticket = { ...d, serial: newSerial() };
      const entry = { id: `${Date.now().toString(36)}${ticket.serial}`, ticket, created: Date.now() };
      save(STORE_TICKETS, [entry, ...getTickets()].slice(0, 40));
      navigate({ view: 'share', id: entry.id });
    });
  }

  function resetForNextTicket() {
    const f = form();
    ['to', 'note', 'when', 'where'].forEach((n) => { f.elements[n].value = ''; });
    $('#f-flavour').value = '';
    $$('#flavour-list [role="option"]').forEach((o) => o.setAttribute('aria-selected', 'false'));
    paintPickerButton('');
    ['to', 'flavour', 'from', 'phone'].forEach((n) => setFieldError(n, false));
  }

  function renderHistory() {
    const entries = getTickets();
    const list = $('#history-list');
    $('#history').hidden = entries.length === 0;
    list.replaceChildren(...entries.map((entry) => {
      const t = entry.ticket;
      const f = FLAVOURS[t.flavour];
      const li = document.createElement('li');

      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'history-open';
      open.innerHTML = `<span class="picker-icon" data-flavour="${t.flavour}"><svg aria-hidden="true"><use href="#${f.icon}"/></svg></span><span class="history-text"><span class="history-name"></span><span class="history-meta"></span></span>`;
      $('.history-name', open).textContent = t.to;
      const date = new Date(entry.created).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      $('.history-meta', open).textContent = `${f.label} date · ${date}`;
      open.addEventListener('click', () => navigate({ view: 'share', id: entry.id }));

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'history-remove';
      remove.setAttribute('aria-label', `Remove the ticket for ${t.to} from this phone`);
      remove.innerHTML = '<svg aria-hidden="true"><use href="#i-close"/></svg>';
      remove.addEventListener('click', () => {
        save(STORE_TICKETS, getTickets().filter((e) => e.id !== entry.id));
        renderHistory();
        toast(`Removed the ticket for ${t.to}`);
        $('#ticket-form').elements.to.focus();
      });

      li.append(open, remove);
      return li;
    }));
  }

  // ---------- Share ----------
  function showShare(entry) {
    current = { ...entry, url: ticketUrl(entry.ticket) };
    const t = entry.ticket;
    showView('share');
    document.title = `Ticket for ${t.to} · Golden Ticket`;
    setFlavourOnPage(t.flavour);
    const node = renderTicket(t);
    $('#share-slot').replaceChildren(node);
    requestAnimationFrame(() => shine(node));
    $('#share-title').textContent = `Ticket ready for ${t.to}.`;
    $('#act-preview').href = current.url;
    $('#nfc-status').hidden = true;
    paintNfc();
    $('#share-title').focus({ preventScroll: true });
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(current.url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = current.url;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.append(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
  }

  async function shareTicket() {
    const t = current.ticket;
    const data = {
      title: `A golden ticket for ${t.to}`,
      text: `${t.from} wrote you a golden ticket. Open it here:`,
      url: current.url,
    };
    if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
      try { await navigator.share(data); } catch (err) {
        if (err.name !== 'AbortError') { await copyLink(); toast('Sharing didn’t open, so the link is copied instead.'); }
      }
    } else {
      await copyLink();
      toast('This browser can’t open the share sheet. Link copied instead.');
    }
  }

  // QR code, with the screen kept awake while it's showing.
  let wakeLock = null;
  async function keepAwake(on) {
    try {
      if (on && 'wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
      else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
    } catch { /* not critical */ }
  }
  function showQr() {
    const qr = window.GoldenQR.encode(current.url, { ecl: 'M' });
    $('#qr-code').innerHTML = window.GoldenQR.toSvg(qr, { border: 3, dark: '#2b1611', light: '#fff8e7' });
    $('#qr-name').textContent = current.ticket.to;
    $('#qr-dialog').showModal();
    keepAwake(true);
  }

  // NFC: Chrome on Android can write the link to a sticker; every modern phone can read it.
  // Bytes an NDEF URL record needs on a Type 2 tag (no prefix compression assumed: a safe upper bound).
  function nfcBytes(url) {
    const payload = new TextEncoder().encode(url).length + 1;
    const record = 3 + (payload > 255 ? 4 : 1) + payload;
    return record + (record > 254 ? 4 : 2) + 1;
  }
  function nfcAdvice(url) {
    const size = nfcBytes(url);
    const fit = NTAG.find(([max]) => size <= max);
    return fit ? fit[1] : 'This ticket is too long for a sticker. Shorten the note to fit.';
  }
  function paintNfc() {
    const btn = $('#act-nfc');
    const supported = 'NDEFReader' in window;
    btn.setAttribute('aria-disabled', String(!supported));
    $('#nfc-sub').textContent = supported
      ? `Stick it on a paper ticket so any phone can tap it open. ${nfcAdvice(current.url)}`
      : 'Writing stickers needs Chrome on Android. Any iPhone or Android phone can tap a written sticker to open the ticket.';
  }
  function setNfcStatus(msg, tone) {
    const el = $('#nfc-status');
    el.hidden = false;
    el.textContent = msg;
    el.dataset.tone = tone || '';
  }
  async function writeNfc() {
    if (!('NDEFReader' in window)) {
      setNfcStatus('This browser can’t write NFC. Use Chrome on an Android phone, or show the QR code instead.', 'error');
      return;
    }
    if (nfcBytes(current.url) > NTAG[NTAG.length - 1][0]) {
      setNfcStatus('This ticket is too long for a sticker. Shorten the note and make it again.', 'error');
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    setNfcStatus('Hold an NFC sticker flat against the back of your phone…');
    try {
      await new window.NDEFReader().write({ records: [{ recordType: 'url', data: current.url }] }, { signal: ctrl.signal });
      setNfcStatus('Written. Any phone can tap the sticker to open the ticket.', 'ok');
      if (navigator.vibrate) navigator.vibrate(30);
    } catch (err) {
      const msg = {
        AbortError: 'No sticker found within 30 seconds. Tap “Write to an NFC sticker” to try again.',
        NotAllowedError: 'NFC is blocked for this site. Allow it in Chrome’s site settings, then try again.',
        NotSupportedError: 'NFC is turned off or not available. Turn it on in your phone’s settings.',
        NetworkError: 'The sticker moved away or is too small. Hold it still and try again.',
      }[err.name];
      setNfcStatus(msg || `Couldn’t write the sticker. ${nfcAdvice(current.url)}`, 'error');
    } finally {
      clearTimeout(timer);
    }
  }

  function setupShare() {
    $('#act-share').addEventListener('click', shareTicket);
    $('#act-qr').addEventListener('click', showQr);
    $('#act-nfc').addEventListener('click', writeNfc);
    $('#act-copy').addEventListener('click', async () => { await copyLink(); toast('Link copied'); });
    $('#act-new').addEventListener('click', () => {
      resetForNextTicket();
      navigate({ view: 'create' });
      form().elements.to.focus();
    });
    const dialog = $('#qr-dialog');
    $('#qr-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => keepAwake(false));
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && dialog.open) keepAwake(true);
    });
  }

  // ---------- Receive ----------
  function smsLink(phone, body) {
    return `sms:${phone}${isIOS() ? '&' : '?'}body=${encodeURIComponent(body)}`;
  }

  function vcard(t) {
    const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
    return [
      'BEGIN:VCARD', 'VERSION:3.0',
      `N:;${esc(t.from)};;;`, `FN:${esc(t.from)}`,
      `TEL;TYPE=CELL:${t.phone}`,
      `NOTE:${esc(`Gave you a golden ticket for a ${FLAVOURS[t.flavour].label.toLowerCase()} date`)}`,
      'END:VCARD', '',
    ].join('\r\n');
  }

  function saveContact(t) {
    const blob = new Blob([vcard(t)], { type: 'text/vcard;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${t.from.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'contact'}.vcf`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  function showReceive(t) {
    showView('receive');
    document.title = `A golden ticket for ${t.to}`;
    setFlavourOnPage(t.flavour);

    const stage = $('#receive-stage');
    const ticketNode = renderTicket(t);
    ticketNode.classList.add('is-wrapped');
    const wrapper = buildWrapper(t);
    stage.replaceChildren(ticketNode, wrapper);
    $('#receive-after').hidden = true;

    wrapper.addEventListener('click', () => {
      wrapper.classList.add('is-torn');
      ticketNode.classList.remove('is-wrapped');
      ticketNode.classList.add('is-revealed');
      if (navigator.vibrate) navigator.vibrate([12, 40, 18]);
      setTimeout(() => shine(ticketNode), 350);
      setTimeout(() => {
        wrapper.remove();
        $('#receive-after').hidden = false;
        $('#receive-title').focus({ preventScroll: true });
      }, reducedMotion() ? 0 : 900);
    }, { once: true });

    const kind = FLAVOURS[t.flavour].label.toLowerCase();
    $('#receive-title').textContent = `${t.from} wrote you a golden ticket.`;
    const hasPhone = !!t.phone;
    $('#rsvp').hidden = !hasPhone;
    $('#rsvp-none').hidden = hasPhone;
    if (hasPhone) {
      $('#rsvp-label').textContent = `Text ${t.from} your answer`;
      $('#rsvp-yes').href = smsLink(t.phone, `Yes! I’m in for the ${kind} date${t.when ? ` (${t.when})` : ''}. 🎟️ — ${t.to}`);
      $('#rsvp-later').href = smsLink(t.phone, `I’d love a rain check on that ${kind} date. Ask me again soon? — ${t.to}`);
      $('#rsvp-no').href = smsLink(t.phone, `Thank you for the golden ticket, ${t.from}. I’ll pass this time, but it made my day. — ${t.to}`);
      $('#save-contact-label').textContent = `Save ${t.from}’s number`;
      $('#save-contact').onclick = () => saveContact(t);
    } else {
      $('#rsvp-none').textContent = `${t.from} didn’t leave a number, so tell them your answer in person.`;
    }
  }

  function showBroken() {
    showView('broken');
    document.title = 'Ticket link incomplete · Golden Ticket';
    setFlavourOnPage('none');
  }

  // ---------- Start ----------
  function init() {
    setupPicker();
    setupForm();
    setupShare();
    restoreSender();
    window.addEventListener('popstate', route);
    window.addEventListener('hashchange', route);
    route();

    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || local)) {
      navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is optional */ });
    }
  }

  init();
})();
