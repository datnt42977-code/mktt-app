// Báo Giá MKTT — form logic, format vi-VN, localStorage, VAT toggle, dynamic mác rows
(function () {
  'use strict';

  const STORAGE_KEY = 'baogia-mktt-v2';
  // Không giới hạn thực tế số mác (đủ cho cả dải M100–M700). Đặt cao để
  // các slice/guard cũ vẫn an toàn nhưng không chặn anh Đạt thêm mác.
  const MAX_ROWS = 99;
  // Người liên hệ mặc định — luôn điền sẵn nhưng có thể sửa cho từng báo giá.
  const DEFAULT_CONTACT = '0903.071.734 Mr Đạt';

  // Gợi ý mác — bấm chip để thêm nhanh
  // 14/12/2026: đủ dải M100–M600, C5–C50, B7.5–B50; chỉ hiện 1 hệ, tick chọn hệ cần
  const SUGGESTION_GROUPS = {
    M: ['M100', 'M150', 'M200', 'M250', 'M300', 'M350', 'M400', 'M450', 'M500', 'M550', 'M600'].map((m) => m + 'R28'),
    B: ['B7.5', 'B10', 'B12.5', 'B15', 'B20', 'B22.5', 'B25', 'B27.5', 'B30', 'B35', 'B40', 'B45', 'B50'],
    C: ['C5', 'C8', 'C10', 'C12', 'C15', 'C16', 'C20', 'C25', 'C30', 'C35', 'C40', 'C45', 'C50'],
  };
  const CHIP_GROUP_LS = 'mktt_baogia_chip_group';

  // Bảng quy đổi mác bê tông theo TCVN 5574 (B↔M) + EC2 (cấp bền C). Nguồn: TCVN 5574:2012 / EC2.
  // M = cường độ nén mẫu lập phương 150mm (kG/cm²). C = fck,cyl / fck,cube (Eurocode).
  const MAC_TABLE = [
    { M: 'M100', B: 'B7.5', C: 'C8/10', mpa: '10' },
    { M: 'M150', B: 'B12.5', C: 'C12/15', mpa: '15' },
    { M: 'M200', B: 'B15', C: 'C16/20', mpa: '20' },
    { M: 'M250', B: 'B20', C: 'C20/25', mpa: '25' },
    { M: 'M300', B: 'B22.5', C: 'C25/30', mpa: '30' },
    { M: 'M350', B: 'B25', C: '—', mpa: '32' },
    { M: 'M400', B: 'B30', C: 'C30/37', mpa: '37' },
    { M: 'M450', B: 'B35', C: 'C35/45', mpa: '45' },
    { M: 'M500', B: 'B40', C: 'C40/50', mpa: '50' },
    { M: 'M600', B: 'B45', C: 'C45/55', mpa: '55' },
  ];

  // ---------- number format ----------
  const digitsOnly = (s) => String(s || '').replace(/\D/g, '');
  const formatVN = (s) => {
    const d = digitsOnly(s);
    if (!d) return '';
    return d.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  };

  function attachNumberFormatter(input) {
    input.addEventListener('input', () => {
      const before = input.value;
      const caret = input.selectionStart ?? before.length;
      const digitsBeforeCaret = digitsOnly(before.slice(0, caret)).length;
      const formatted = formatVN(before);
      input.value = formatted;
      let pos = 0, seen = 0;
      while (pos < formatted.length && seen < digitsBeforeCaret) {
        if (/\d/.test(formatted[pos])) seen++;
        pos++;
      }
      try { input.setSelectionRange(pos, pos); } catch (_) {}
      onAnyChange();
    });
  }

  // ---------- simple bind: form → preview (non-mác fields) ----------
  const bindings = [
    ['f-customer', 'q-customer'],
    ['f-project', 'q-project'],
  ];

  function syncBinding([fId, qId, isNum]) {
    const input = document.getElementById(fId);
    const out = document.getElementById(qId);
    if (!input || !out) return;
    const val = input.value.trim();
    if (isNum) {
      out.textContent = val || '________';
    } else {
      out.textContent = val || (qId === 'q-customer' || qId === 'q-project' ? '________________________' : '__');
    }
  }

  // ---------- ngày báo giá (1 ô dd/mm/yyyy) ----------
  // Tách chuỗi "dd/mm/yyyy" thành {day, month, year}; thiếu phần nào để rỗng.
  function parseDate(s) {
    const p = String(s || '').split('/');
    return { day: (p[0] || '').trim(), month: (p[1] || '').trim(), year: (p[2] || '').trim() };
  }

  // Tự chèn dấu "/" khi gõ: 03072026 → 03/07/2026
  function attachDateFormatter(input) {
    input.addEventListener('input', () => {
      const d = digitsOnly(input.value).slice(0, 8);
      let out = d;
      if (d.length > 4) out = d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4);
      else if (d.length > 2) out = d.slice(0, 2) + '/' + d.slice(2);
      input.value = out;
      onAnyChange();
    });
  }

  function syncDate() {
    const input = document.getElementById('f-date');
    if (!input) return;
    const { day, month, year } = parseDate(input.value);
    setText('q-day', day || '__');
    setText('q-month', month || '__');
    setText('q-year', year || '____');
  }

  const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

  function formatToday() {
    const now = new Date();
    const pad = (v) => String(v).padStart(2, '0');
    return pad(now.getDate()) + '/' + pad(now.getMonth() + 1) + '/' + now.getFullYear();
  }

  function syncAll() {
    bindings.forEach(syncBinding);
    syncDate();
    syncVat();
    syncContact();
    syncExtra();
    syncMacPreview();
    syncPump();
    syncPumpPrices();
    fitToTwoPages();
  }

  // ---------- ẩn/hiện phần bơm ----------
  // Tick "Có báo giá bơm" → hiện ô nhập giá + mục "Đơn giá sử dụng bơm"
  // (tiêu đề lẫn bảng) trong báo giá. Bỏ tick → ẩn hoàn toàn.
  function syncPump() {
    const on = isChecked('f-pump-on');
    const wrap = document.getElementById('f-pump-wrap');
    if (wrap) wrap.hidden = !on;
    // Bảng giá bơm cố định (bơm cần + bơm ngang) — ẩn/hiện cả khối trong báo giá.
    const block = document.getElementById('q-pump-block');
    if (block) block.style.display = on ? '' : 'none';
  }

  // ---------- đơn giá bơm (sửa được) ----------
  // Giá gốc = đúng bảng cố định trước đây. Báo giá/mẫu/lịch sử cũ chưa có
  // field `pumps` sẽ tự lấy giá gốc này → không bị trống.
  const DEFAULT_PUMPS = {
    can1: { m3: '115.000', ca: '3.200.000' }, // bơm cần 37-42m
    can2: { m3: '125.000', ca: '3.500.000' }, // bơm cần 47m
    can3: { m3: '130.000', ca: '3.800.000' }, // bơm cần 52m
    can4: { m3: '140.000', ca: '4.100.000' }, // bơm cần 56m
    san1: { m3: '115.000', ca: '3.200.000' }, // bơm ngang sàn 1-4
    san2: { m3: '125.000', ca: '3.700.000' }, // bơm ngang sàn 5-9
  };
  const PUMP_KEYS = ['m3', 'ca'];

  // Trộn giá đã lưu lên giá gốc: thiếu dòng/ô nào thì dùng giá gốc.
  function normalizePumps(p) {
    const out = {};
    Object.keys(DEFAULT_PUMPS).forEach((id) => {
      out[id] = {};
      PUMP_KEYS.forEach((k) => {
        const saved = p && p[id] && p[id][k];
        out[id][k] = saved != null ? formatVN(saved) : DEFAULT_PUMPS[id][k];
      });
    });
    return out;
  }

  const pumpInputs = () => document.querySelectorAll('#form input[data-pump]');

  function collectPumps() {
    const out = normalizePumps(null);
    pumpInputs().forEach((el) => { out[el.dataset.pump][el.dataset.k] = formatVN(el.value); });
    return out;
  }

  function applyPumps(p) {
    const n = normalizePumps(p);
    pumpInputs().forEach((el) => { el.value = n[el.dataset.pump][el.dataset.k]; });
  }

  // Ô trong báo giá lấy đúng số đang nhập; để trống thì hiện gạch chờ điền.
  function syncPumpPrices() {
    const p = collectPumps();
    document.querySelectorAll('#quote td[data-pump]').forEach((td) => {
      td.textContent = p[td.dataset.pump][td.dataset.k] || '________';
    });
  }

  // ---------- người liên hệ ----------
  // Mặc định tick sẵn → dùng DEFAULT_CONTACT, ẩn ô nhập.
  // Bỏ tick → hiện ô nhập để tự điền; trống thì vẫn fallback về mặc định.
  function syncContact() {
    const useDefault = isChecked('f-contact-default');
    const wrap = document.getElementById('f-contact-wrap');
    if (wrap) wrap.hidden = useDefault;
    const custom = val('f-contact').trim();
    setText('q-contact', (!useDefault && custom) ? custom : DEFAULT_CONTACT);
  }

  // ---------- ghi chú thêm ----------
  // Mỗi dòng người dùng nhập → 1 gạch đầu dòng nối vào cuối danh sách Ghi chú.
  function syncExtra() {
    const input = document.getElementById('f-extra');
    const list = document.getElementById('q-notes-list');
    if (!input || !list) return;
    // xoá các bullet phụ đã thêm lần trước
    list.querySelectorAll('.q-note-extra').forEach((el) => el.remove());
    input.value.split('\n').forEach((line) => {
      const t = line.trim();
      if (!t) return;
      const li = document.createElement('li');
      li.className = 'q-note-extra';
      li.textContent = t;
      list.appendChild(li);
    });
  }

  // ---------- Cỡ chữ do NGƯỜI DÙNG chỉnh (A- / A+ / ↺) ----------
  // Hệ số --uscale nhân ĐÈ lên cỡ auto (--fit). 100% = giữ nguyên cỡ tự co
  // vừa 2 trang; tăng/giảm để chữ to/nhỏ hơn theo ý (có thể tràn sang trang 3).
  const USCALE_KEY = 'mktt_baogia_uscale_v1';
  const USCALE_MIN = 0.7, USCALE_MAX = 1.5, USCALE_STEP = 0.05, USCALE_DEFAULT = 1;
  function getUscale() {
    let v = parseFloat(localStorage.getItem(USCALE_KEY) || '');
    if (!Number.isFinite(v)) v = USCALE_DEFAULT;
    return Math.min(USCALE_MAX, Math.max(USCALE_MIN, v));
  }
  function applyUscale(s) {
    const q = document.getElementById('quote');
    if (q) q.style.setProperty('--uscale', s.toFixed(3));
    const label = document.getElementById('font-val');
    if (label) label.textContent = Math.round(s * 100) + '%';
  }
  function setUscale(s) {
    s = Math.min(USCALE_MAX, Math.max(USCALE_MIN, Math.round(s * 100) / 100));
    try { localStorage.setItem(USCALE_KEY, String(s)); } catch (_) {}
    applyUscale(s);
    fitToTwoPages();
  }

  // Bố cục PDF CỐ ĐỊNH 2 trang A4, kết quả giống hệt nhau mỗi lần xuất:
  //  - Trang 1: đầu công ty → bê tông → phụ gia → ghi chú
  //  - Trang 2: bơm cần + bơm ngang → thanh toán → chữ ký
  // Đo trong khung A4 chuẩn (class .measuring ép cỡ desktop, bỏ luật mobile),
  // mỗi trang tự chọn cỡ chữ lớn nhất vừa 1 trang (sàn 0.85 để chữ không bé).
  function fitToTwoPages() {
    const quote = document.getElementById('quote');
    if (!quote) return;
    const pxPerMm = 96 / 25.4;
    const maxPx = 268 * pxPerMm; // 297 − lề trên 10 − lề dưới 12 − dự phòng 7mm

    const brk = document.getElementById('q-pump-block');
    quote.querySelectorAll('.q-break').forEach((el) => el.classList.remove('q-break'));
    // Không báo giá bơm → trang 2 bắt đầu từ Hình thức thanh toán.
    const pay = document.getElementById('q-pay-heading');
    if (brk && getComputedStyle(brk).display !== 'none') brk.classList.add('q-break');
    else if (pay) pay.classList.add('q-break');
    const breakEl = quote.querySelector('.q-break');

    quote.classList.add('measuring');
    quote.style.setProperty('--uscale', '1');
    const kids = Array.from(quote.children).filter((el) => !el.classList.contains('q-hanging-stamp'));
    const bi = breakEl ? kids.indexOf(breakEl) : kids.length;
    const p1 = kids.slice(0, bi), p2 = kids.slice(bi);
    const setFit = (els, f) => els.forEach((el) => el.style.setProperty('--fit', f.toFixed(3)));
    const qTop = () => quote.getBoundingClientRect().top;
    // padding-top 10mm của #quote nằm trong trang 1; trang 2 có padding riêng của .q-break
    const splitTop = () => (breakEl ? breakEl.getBoundingClientRect().top : quote.getBoundingClientRect().bottom) - qTop() - 10 * pxPerMm;
    const page2H = () => quote.scrollHeight - (breakEl.getBoundingClientRect().top - qTop()) - 12 * pxPerMm;
    const solve = (els, measure) => {
      let lo = 0.85, hi = 1.25, best = lo;
      setFit(els, hi);
      if (measure() <= maxPx) return;
      for (let k = 0; k < 14; k++) {
        const mid = (lo + hi) / 2;
        setFit(els, mid);
        if (measure() <= maxPx) { best = mid; lo = mid; } else { hi = mid; }
      }
      setFit(els, best);
    };
    // MỘT cỡ chữ chung cho cả 2 trang (đồng nhất), lấy cỡ lớn nhất mà cả 2 trang đều vừa.
    const all = p1.concat(p2);
    quote.style.setProperty('--fit', '1');
    solve(all, () => Math.max(splitTop(), breakEl ? page2H() : 0));
    quote.classList.remove('measuring');
    applyUscale(getUscale()); // trả lại hệ số cỡ chữ do user chọn (A-/A+)
  }

  // ---------- VAT ----------
  function syncVat() {
    const checked = document.getElementById('f-vat').checked;
    const note = document.getElementById('q-vat-note');
    note.textContent = checked ? 'Giá đã bao gồm VAT' : 'Giá chưa bao gồm VAT';
  }

  // ---------- dynamic mác rows ----------
  // manual = người dùng đã tự gõ giá dòng này → không cho bậc giá ghi đè.
  let rows = []; // [{name, price, slump, manual}]
  // Nhãn độ sụt hiển thị nguyên văn; "19±1" là loại đặc biệt.
  const SLUMP_OPTIONS = ['10±2', '12±2', '14±2', '16±2', '18±2', '19±1', '20±2'];
  const DEFAULT_SLUMP = '10±2';
  // Chuẩn hoá state cũ (chỉ lưu số như "10") sang nhãn mới ("10±2").
  const normalizeSlump = (s) => {
    if (!s) return DEFAULT_SLUMP;
    if (SLUMP_OPTIONS.includes(s)) return s;
    const withTol = s + '±2';
    return SLUMP_OPTIONS.includes(withTol) ? withTol : DEFAULT_SLUMP;
  };

  // ---------- bậc giá theo mác (mốc = M250) ----------
  const ladder = () => window.MacPriceLadder;

  // Dòng có thể được bậc giá tự điền: hệ M, không phải dòng mốc, chưa bị khoá tay.
  function isDerivable(row, idx) {
    const L = ladder();
    if (!L || L.parseMacGrade(row.name) == null) return false;
    if (idx === findAnchorIndex()) return false;
    return !row.manual;
  }

  // Dòng mốc = dòng ĐẦU TIÊN có tên bắt đầu bằng M250.
  function findAnchorIndex() {
    const L = ladder();
    if (!L) return -1;
    return rows.findIndex((r) => L.isAnchorName(r.name));
  }

  // Tính lại giá mọi dòng suy ra được từ dòng mốc.
  // Trả về true nếu có dòng nào đổi giá (để cập nhật ô nhập tương ứng).
  function applyLadder() {
    const L = ladder();
    const anchorIdx = findAnchorIndex();
    if (!L || anchorIdx < 0) return false;
    const anchor = rows[anchorIdx];
    const base = L.deriveBase(Number(digitsOnly(anchor.price)), anchor.slump);
    if (base == null) return false;

    let changed = false;
    rows.forEach((row, idx) => {
      if (!isDerivable(row, idx)) return;
      const price = L.computePrice(base, row.name, row.slump);
      const next = price == null ? '' : formatVN(String(price));
      if (row.price !== next) { row.price = next; changed = true; }
    });
    return changed;
  }

  // Đẩy giá đã tính vào các ô nhập, trừ ô đang gõ (tránh nhảy con trỏ).
  function syncPriceInputs(skipIdx) {
    document.querySelectorAll('#mac-list .extra-row').forEach((div, idx) => {
      if (!rows[idx]) return;
      // Nút khoá luôn cập nhật, kể cả dòng đang gõ (vừa gõ là vừa bị khoá).
      syncLockButton(div, idx);
      if (idx === skipIdx) return;
      const input = div.querySelector('input[data-field="price"]');
      if (input && input.value !== rows[idx].price) input.value = rows[idx].price;
    });
  }

  // Nút 🔒 chỉ hiện ở dòng hệ M (không phải mốc) đã bị gõ tay.
  function syncLockButton(div, idx) {
    const btn = div.querySelector('.btn-lock');
    if (!btn) return;
    const L = ladder();
    const row = rows[idx];
    const show = !!row && !!row.manual && L && L.parseMacGrade(row.name) != null
      && idx !== findAnchorIndex();
    btn.hidden = !show;
  }

  let chipGroup = null;
  const sysOf = (n) => { const m = /^\s*([MBC])\s*\d/i.exec(String(n || '')); return m ? m[1].toUpperCase() : null; };
  const macSame = (a, b) => String(a || '').replace(/R28$/i, '').replace(/\s+/g, '').toUpperCase() === String(b || '').replace(/R28$/i, '').replace(/\s+/g, '').toUpperCase();
  function renderChips() {
    const root = document.getElementById('mac-chips');
    if (!chipGroup) {
      // mặc định: hệ đang dùng nhiều nhất trong báo giá, không có thì hệ chọn lần trước
      const cnt = { M: 0, B: 0, C: 0 };
      rows.forEach((r) => { const k = sysOf(r.name); if (k) cnt[k]++; });
      const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
      let saved = null; try { saved = localStorage.getItem(CHIP_GROUP_LS); } catch (_) {}
      chipGroup = cnt[top] ? top : (SUGGESTION_GROUPS[saved] ? saved : 'M');
    }
    root.innerHTML = '';
    const tabs = document.createElement('div');
    tabs.className = 'chip-tabs';
    [['M', 'Mác M'], ['B', 'Cấp B'], ['C', 'Cấp C']].forEach(([k, label]) => {
      const lb = document.createElement('label');
      lb.className = 'chip-tab' + (k === chipGroup ? ' on' : '');
      lb.innerHTML = `<input type="radio" name="chip-group" value="${k}"${k === chipGroup ? ' checked' : ''}> ${label}`;
      lb.querySelector('input').addEventListener('change', () => {
        chipGroup = k;
        try { localStorage.setItem(CHIP_GROUP_LS, k); } catch (_) {}
        renderChips();
      });
      tabs.appendChild(lb);
    });
    root.appendChild(tabs);
    const list = document.createElement('div');
    list.className = 'chip-list';
    root.appendChild(list);
    SUGGESTION_GROUPS[chipGroup].forEach((name) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const has = rows.some((r) => macSame(r.name, name));
      btn.className = 'chip' + (has ? ' added' : '');
      btn.textContent = (has ? '✓ ' : '') + name;
      btn.title = has ? 'Đã có trong báo giá' : 'Bấm để thêm';
      list.appendChild(btn);
      btn.addEventListener('click', () => {
        if (rows.some((r) => macSame(r.name, name))) {
          const i = rows.findIndex((r) => macSame(r.name, name));
          const inp = document.querySelectorAll('#mac-list .extra-row input[data-field="price"]')[i];
          if (inp) { inp.focus(); inp.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
          return;
        }
        if (rows.length >= MAX_ROWS) return;
        rows.push({ name, price: '', slump: DEFAULT_SLUMP, manual: false });
        applyLadder();
        renderRowList();
        onAnyChange();
        // focus the new price input for fast entry
        const last = document.querySelector('#mac-list .extra-row:last-child input[data-field="price"]');
        if (last) last.focus();
      });
    });
  }

  // Bảng quy đổi mác (TCVN) — ẩn/hiện khi bấm nút. "Để sẵn nếu anh cần".
  function setupQuyDoi() {
    const btn = document.getElementById('btn-quydoi');
    const box = document.getElementById('quydoi-box');
    if (!btn || !box) return;
    let built = false;
    function build() {
      let html = '<div class="quydoi-wrap"><table class="quydoi-table"><thead><tr>'
        + '<th>Mác (M)</th><th>Cấp bền (B)</th><th>Cấp C (EC2)</th><th>MPa</th></tr></thead><tbody>';
      MAC_TABLE.forEach((r) => {
        html += `<tr><td>${r.M}</td><td>${r.B}</td><td>${r.C}</td><td>${r.mpa}</td></tr>`;
      });
      html += '</tbody></table>'
        + '<div class="quydoi-note">Quy đổi gần đúng: M↔B theo TCVN 5574; cột C theo <b>EC2 (châu Âu)</b> — VD C12 ≈ M150, C30 ≈ M400. '
        + '⚠️ Nếu bản vẽ do <b>nhà thầu Trung Quốc</b> (tiêu chuẩn GB) thì C = MPa mẫu lập phương: C30 ≈ M300, C25 ≈ M250. Nên hỏi lại khách khi thấy ký hiệu C.</div></div>';
      box.innerHTML = html;
      built = true;
    }
    btn.addEventListener('click', () => {
      const show = box.hidden;
      if (show && !built) build();
      box.hidden = !show;
      btn.textContent = show ? '📋 Ẩn bảng quy đổi mác' : '📋 Bảng quy đổi mác (TCVN)';
    });
  }

  function renderRowList() {
    const root = document.getElementById('mac-list');
    root.innerHTML = '';
    rows.forEach((row, idx) => {
      const div = document.createElement('div');
      div.className = 'extra-row';
      const slump = normalizeSlump(row.slump);
      const options = SLUMP_OPTIONS.map((s) =>
        `<option value="${s}"${s === slump ? ' selected' : ''}>${s}</option>`
      ).join('');
      div.dataset.idx = idx;
      div.innerHTML = `
        <span class="drag-h" title="Giữ và kéo để đổi vị trí" aria-label="Kéo đổi vị trí">⠿</span>
        <input type="text" placeholder="Tên mác" data-field="name" value="${escapeHtml(row.name)}">
        <input type="text" placeholder="Đơn giá" inputmode="decimal" data-field="price" value="${escapeHtml(row.price)}">
        <select data-field="slump" aria-label="Độ sụt">${options}</select>
        <button type="button" class="btn-lock" aria-label="Mở khoá — tính lại theo mác 250" title="Giá tự sửa tay. Bấm để tính lại theo mác 250." hidden>&#128274;</button>
        <button type="button" class="btn-del" aria-label="Xóa">×</button>
      `;
      const nameInput = div.querySelector('input[data-field="name"]');
      const priceInput = div.querySelector('input[data-field="price"]');
      const slumpSelect = div.querySelector('select[data-field="slump"]');
      const lockBtn = div.querySelector('.btn-lock');
      const delBtn = div.querySelector('.btn-del');
      nameInput.addEventListener('input', () => {
        rows[idx].name = nameInput.value;
        // Đổi tên dòng → dòng có thể thành/hết là mốc, tính lại cả bảng.
        applyLadder();
        syncPriceInputs(-1);
        onAnyChange();
      });
      priceInput.addEventListener('input', () => {
        priceInput.value = formatVN(priceInput.value);
        rows[idx].price = priceInput.value;
        // Gõ tay vào dòng không phải mốc → khoá dòng đó lại.
        if (idx !== findAnchorIndex()) rows[idx].manual = true;
        applyLadder();
        syncPriceInputs(idx);
        onAnyChange();
      });
      slumpSelect.addEventListener('change', () => {
        rows[idx].slump = slumpSelect.value;
        applyLadder();
        syncPriceInputs(-1);
        onAnyChange();
      });
      lockBtn.addEventListener('click', () => {
        rows[idx].manual = false;
        applyLadder();
        syncPriceInputs(-1);
        onAnyChange();
      });
      delBtn.addEventListener('click', () => {
        rows.splice(idx, 1);
        // Xoá dòng mốc: các dòng còn lại giữ nguyên giá cuối cùng.
        renderRowList();
        onAnyChange();
      });
      div.querySelector('.drag-h').addEventListener('pointerdown', (e) => startRowDrag(e, div, idx));
      syncLockButton(div, idx);
      root.appendChild(div);
    });
    document.getElementById('btn-add-mac').disabled = rows.length >= MAX_ROWS;
    const sortBtn = document.getElementById('btn-sort-mac');
    if (sortBtn) sortBtn.hidden = rows.length < 2;
    if (chipGroup) renderChips();
  }

  // ---------- đổi vị trí dòng: giữ ⠿ kéo lên/xuống (chạy cả cảm ứng điện thoại) — 14/12/2026 ----------
  function moveRow(from, to) {
    if (from === to || from < 0 || to < 0 || from >= rows.length || to >= rows.length) return;
    const [r] = rows.splice(from, 1);
    rows.splice(to, 0, r);
    renderRowList();
    onAnyChange();
  }
  let endActiveDrag = null;
  function startRowDrag(e, div, from) {
    e.preventDefault();
    if (endActiveDrag) endActiveDrag(); // lần kéo trước chưa nhả (mất sự kiện) → chốt lại trước
    try { e.target.setPointerCapture(e.pointerId); } catch (_) {}
    const root = document.getElementById('mac-list');
    const items = [...root.querySelectorAll('.extra-row')];
    const rects = items.map((el) => el.getBoundingClientRect());
    const y0 = e.clientY;
    let to = from;
    div.classList.add('dragging');
    const h = rects[from].height + 6;
    const onMove = (ev) => {
      const dy = ev.clientY - y0;
      div.style.transform = `translateY(${dy}px)`;
      const cy = rects[from].top + rects[from].height / 2 + dy;
      to = from;
      rects.forEach((r, i) => { if (i < from && cy < r.top + r.height / 2) to = Math.min(to, i); if (i > from && cy > r.top + r.height / 2) to = Math.max(to, i); });
      items.forEach((el, i) => {
        if (i === from) return;
        let sh = 0;
        if (from < to && i > from && i <= to) sh = -h;
        if (from > to && i < from && i >= to) sh = h;
        el.style.transform = sh ? `translateY(${sh}px)` : '';
      });
      // gần mép màn hình thì tự cuộn
      if (ev.clientY < 60) window.scrollBy(0, -8); else if (ev.clientY > window.innerHeight - 60) window.scrollBy(0, 8);
    };
    const onUp = () => {
      endActiveDrag = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      items.forEach((el) => { el.style.transform = ''; });
      div.classList.remove('dragging');
      if (to !== from) moveRow(from, to);
    };
    endActiveDrag = onUp;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }
  // Xếp theo mác: hệ M → B → C → tên khác, trong mỗi hệ số nhỏ lên lớn
  function sortRowsByMac() {
    const key = (n) => {
      const m = /^\s*([MBC])\s*(\d+(?:[.,]\d+)?)/i.exec(String(n || ''));
      if (!m) return [3, 0, String(n || '')];
      return ['MBC'.indexOf(m[1].toUpperCase()), parseFloat(m[2].replace(',', '.')), ''];
    };
    rows.sort((a, b) => { const x = key(a.name), y = key(b.name); return x[0] - y[0] || x[1] - y[1] || x[2].localeCompare(y[2]); });
    renderRowList();
    onAnyChange();
  }

  function syncMacPreview() {
    const body = document.getElementById('q-mac-body');
    body.innerHTML = '';
    // chỉ hiện những dòng có tên HOẶC có giá
    const visible = rows.filter((r) => (r.name || '').trim() || (r.price || '').trim());
    visible.forEach((row, i) => {
      const tr = document.createElement('tr');
      const stt = String(i + 1).padStart(2, '0');
      tr.innerHTML = `
        <td>${stt}</td>
        <td><span class="r">${escapeHtml(row.name) || '________'}</span></td>
        <td>M³</td>
        <td>${escapeHtml(normalizeSlump(row.slump))}</td>
        <td class="num"><span class="r">${escapeHtml(row.price) || '________'}</span></td>
        <td></td>
      `;
      body.appendChild(tr);
    });
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
  }

  // ---------- state <-> form (tái dùng cho draft, template, lịch sử) ----------
  // Gom toàn bộ giá trị form thành 1 object.
  function collectState() {
    return {
      date: val('f-date'),
      customer: val('f-customer'), project: val('f-project'),
      contact: val('f-contact'), contactDefault: isChecked('f-contact-default'),
      pumpOn: isChecked('f-pump-on'),
      pumps: collectPumps(),
      vat: document.getElementById('f-vat').checked,
      extra: val('f-extra'),
      rows: rows.map((r) => ({ name: r.name, price: r.price, slump: r.slump, manual: !!r.manual })),
    };
  }

  // Chỉ phần giá (cho template mặc định).
  function pricesFromState(s) {
    return {
      rows: (s.rows || []).map((r) => ({ name: r.name, price: r.price, slump: r.slump, manual: !!r.manual })),
      pumpOn: s.pumpOn,
      pumps: normalizePumps(s.pumps),
      vat: s.vat,
    };
  }

  // Đổ 1 object vào form + rows, rồi render + sync preview.
  function applyState(state) {
    state = state || {};
    setVal('f-date', state.date || formatToday());
    setVal('f-customer', state.customer); setVal('f-project', state.project);
    // Bản nháp cũ (chưa có contactDefault): coi như dùng mặc định nếu chưa từng tự điền.
    setVal('f-contact', state.contact === DEFAULT_CONTACT ? '' : state.contact);
    setChecked('f-contact-default',
      state.contactDefault != null ? state.contactDefault : !String(state.contact || '').trim());
    // Mặc định LUÔN có phần bơm; chỉ ẩn khi người dùng chủ động bỏ tick.
    setChecked('f-pump-on', state.pumpOn !== false);
    applyPumps(state.pumps);
    document.getElementById('f-vat').checked = !!state.vat;
    setVal('f-extra', state.extra);
    rows = Array.isArray(state.rows)
      ? state.rows.slice(0, MAX_ROWS).map((r) => ({
          name: r.name || '', price: r.price || '', slump: normalizeSlump(r.slump),
          manual: !!r.manual,
        }))
      : [];
    applyLadder();
    renderRowList();
    syncAll();
  }

  // ---------- API cho OCR: nạp danh sách mác ----------
  window.__baogiaSetMacs = function (arr) {
    if (!Array.isArray(arr) || !arr.length) return;
    rows = arr.slice(0, MAX_ROWS).map((r) => ({
      name: String(r.name || ''),
      price: formatVN(String(r.price || '')),
      slump: normalizeSlump(r.slump),
      manual: true, // AI đưa giá cụ thể → coi như tự điền, không auto-tính theo mác 250
    }));
    applyLadder(); renderRowList(); syncAll(); saveState();
  };

  // ---------- persistence (bản nháp đang gõ) ----------
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(collectState())); } catch (_) {}
  }

  function loadState() {
    let state = null;
    try { state = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch (_) {}
    if (!state) { applyState({ date: formatToday() }); return; }
    // Ngày báo giá luôn gợi ý = hôm nay (vẫn sửa được); các field khác giữ từ bản nháp.
    applyState(Object.assign({}, state, { date: formatToday() }));
  }

  const val = (id) => (document.getElementById(id)?.value || '');
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
  const isChecked = (id) => !!document.getElementById(id)?.checked;
  const setChecked = (id, v) => { const el = document.getElementById(id); if (el) el.checked = !!v; };

  // ---------- wiring ----------
  let saveTimer = null;
  function onAnyChange() {
    syncAll();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveState, 250);
  }

  function init() {
    document.querySelectorAll('#form input.num').forEach(attachNumberFormatter);
    attachDateFormatter(document.getElementById('f-date'));
    document.querySelectorAll('#form input[type="text"], #form input[type="number"]').forEach((el) => {
      if (el.classList.contains('num') || el.id === 'f-date') return;
      el.addEventListener('input', onAnyChange);
    });
    document.getElementById('f-vat').addEventListener('change', onAnyChange);
    document.getElementById('f-contact-default').addEventListener('change', (e) => {
      onAnyChange();
      if (!e.target.checked) document.getElementById('f-contact').focus();
    });
    document.getElementById('f-pump-on').addEventListener('change', () => {
      onAnyChange();
    });
    const pumpReset = document.getElementById('btn-pump-reset');
    if (pumpReset) pumpReset.addEventListener('click', () => {
      if (!confirm('Đưa toàn bộ đơn giá bơm về giá gốc?')) return;
      applyPumps(null);
      onAnyChange();
    });
    document.getElementById('f-extra').addEventListener('input', onAnyChange);

    const sortBtn = document.getElementById('btn-sort-mac');
    if (sortBtn) sortBtn.addEventListener('click', sortRowsByMac);
    document.getElementById('btn-add-mac').addEventListener('click', () => {
      if (rows.length >= MAX_ROWS) return;
      rows.push({ name: '', price: '', slump: DEFAULT_SLUMP, manual: false });
      renderRowList();
      onAnyChange();
      const last = document.querySelector('#mac-list .extra-row:last-child input[data-field="name"]');
      if (last) last.focus();
    });

    // ---------- Tải PDF sạch (html2pdf — KHÔNG qua máy in trình duyệt, hết dòng URL) ----------
    const slug = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'BaoGia';

    async function exportPDF() {
      const q = document.getElementById('quote');
      if (!q || typeof html2pdf === 'undefined') {
        alert('Chưa tải được bộ tạo PDF. Kiểm tra mạng rồi thử lại.');
        return;
      }
      saveState();
      try { window.QuotesStore.addQuote(collectState()); } catch (_) {}
      try { window.QuoteActions.refresh(); } catch (_) {}

      const btn = document.getElementById('btn-pdf');
      const oldTxt = btn ? btn.textContent : '';
      if (btn) { btn.disabled = true; btn.textContent = '⏳ Đang tạo PDF...'; }

      // Chuẩn hoá #quote về khổ A4 thật để chụp (bỏ shadow/margin/max-width màn hình).
      const prev = { transform: q.style.transform, margin: q.style.margin, boxShadow: q.style.boxShadow,
        padding: q.style.padding, width: q.style.width, maxWidth: q.style.maxWidth };
      q.style.transform = 'none'; q.style.margin = '0'; q.style.boxShadow = 'none';
      q.style.padding = '10mm 12mm 12mm'; q.style.width = '210mm'; q.style.maxWidth = 'none';
      fitToTwoPages(); // tính lại cỡ chữ ngay trước khi chụp → mỗi lần xuất đều như nhau
      q.classList.add('pdf-mode'); // ép giá đỏ→đen + giữ page-break (html2pdf bỏ qua @media print)

      // Đợi ảnh (logo/dấu/chữ ký) tải xong, nếu không html2canvas ra trang trắng.
      try { window.scrollTo(0, 0); } catch (_) {}
      try {
        await Promise.all([...q.querySelectorAll('img')].map((img) => {
          if (img.complete && img.naturalWidth > 0) return Promise.resolve();
          if (img.decode) return img.decode().catch(() => {});
          return new Promise((res) => { img.onload = img.onerror = res; });
        }));
      } catch (_) {}
      await new Promise((r) => setTimeout(r, 120));

      const cust = val('f-customer');
      const date = (val('f-date') || formatToday()).replace(/\//g, '-');
      // Tên file giống PTTKH: BG_ + tên KH viết liền, không dấu, IN HOA (22/12/2026)
      const filename = `BG_${String(cust || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'D').replace(/[^a-zA-Z0-9]+/g, '').toUpperCase() || 'KHACHHANG'}.pdf`;

      // iOS Safari giới hạn canvas (~4096px/chiều) → tự hạ scale để không ra trang trắng.
      const SAFE_MAX = 3800;
      const hpx = q.offsetHeight || 1123, wpx = q.offsetWidth || 794;
      let scale = Math.min(2, SAFE_MAX / hpx, SAFE_MAX / wpx);
      if (!(scale > 0.5)) scale = 0.9;

      const opt = {
        margin: 0, filename,
        image: { type: 'jpeg', quality: 0.95 },
        html2canvas: { scale, useCORS: true, backgroundColor: '#ffffff', scrollX: 0, scrollY: 0,
          windowWidth: window.innerWidth, windowHeight: q.scrollHeight },
        // windowWidth PHẢI = bề rộng cửa sổ thật: html2pdf canh giữa bản chụp theo cửa sổ,
        // lệch giá trị này là PDF bị cắt mất một bên (lỗi 'mỗi lần xuất một kiểu').
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait', compress: true },
        pagebreak: { mode: ['css', 'legacy'] },
      };
      try {
        await html2pdf().set(opt).from(q).save();
      } catch (err) {
        alert('Lỗi tạo PDF: ' + (err && err.message ? err.message : err) + '\nThử lại sau vài giây.');
      } finally {
        q.classList.remove('pdf-mode');
        q.style.transform = prev.transform; q.style.margin = prev.margin; q.style.boxShadow = prev.boxShadow;
        q.style.padding = prev.padding; q.style.width = prev.width; q.style.maxWidth = prev.maxWidth;
        if (btn) { btn.disabled = false; btn.textContent = oldTxt; }
      }
    }
    if (document.getElementById('btn-pdf')) document.getElementById('btn-pdf').addEventListener('click', exportPDF);

    document.getElementById('btn-print').addEventListener('click', () => {
      saveState();
      // Tự lưu snapshot vào lịch sử mỗi lần tạo báo giá.
      try { window.QuotesStore.addQuote(collectState()); } catch (_) {}
      try { window.QuoteActions.refresh(); } catch (_) {}
      // Một số iOS PWA standalone không hỗ trợ window.print() → báo cho user
      if (typeof window.print !== 'function') {
        alert('Trình duyệt này không hỗ trợ in. Hãy mở Báo Giá trong Safari/Chrome và dùng menu Chia sẻ → In.');
        return;
      }
      try {
        window.print();
      } catch (err) {
        alert('Không mở được hộp thoại in. Vui lòng dùng menu Chia sẻ → In của trình duyệt.');
      }
    });

    // Nút chỉnh cỡ chữ PDF (A- / A+ / ↺)
    const fdec = document.getElementById('btn-font-dec');
    const finc = document.getElementById('btn-font-inc');
    const frst = document.getElementById('btn-font-reset');
    if (fdec) fdec.addEventListener('click', () => setUscale(getUscale() - USCALE_STEP));
    if (finc) finc.addEventListener('click', () => setUscale(getUscale() + USCALE_STEP));
    if (frst) frst.addEventListener('click', () => setUscale(USCALE_DEFAULT));
    applyUscale(getUscale());

    loadState();
    renderChips();
    setupQuyDoi();
    renderRowList();
    syncAll();

    // Nối các tính năng mới (template / lịch sử / gợi ý) — module riêng.
    try {
      window.QuoteActions.init({ collectState, applyState, pricesFromState, persist: saveState });
    } catch (_) {}

  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
