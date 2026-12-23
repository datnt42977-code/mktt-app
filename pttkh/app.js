// Phiếu Thông Tin Khách Hàng — MKTT App. Client-side, offline.
(function () {
  'use strict';

  const DRAFT_KEY = 'pttkh-mktt-draft-v1';
  const HISTORY_KEY = 'pttkh-mktt-history-v1';
  const CUSTOMERS_KEY = 'pttkh-mktt-customers-v1';
  const COMPANY = 'CÔNG TY TNHH BÊ TÔNG MÊ KÔNG THƯƠNG TÍN';
  const MAX_HISTORY = 60;

  const ADDONS = [
    'Phụ gia 03 ngày đạt 70% mác thiết kế|140.000',
    'Phụ gia 04 ngày đạt 70% mác thiết kế|140.000',
    'Phụ gia 07 ngày đạt 90% mác thiết kế|70.000',
    'Phụ gia 14 ngày đạt 90% mác thiết kế|50.000',
    'Phụ gia chống thấm B4|10.000',
    'Phụ gia chống thấm B6|70.000',
    'Phụ gia chống thấm B8|80.000',
    'Phụ gia chống thấm B10|100.000',
    'Xe Nước|1.000.000',
    'Đá Xanh|200.000',
    'Đá Mi|50.000',
    'Tăng/giảm một cấp độ mác|50.000',
    'Tăng cấp độ sụt lên thêm mỗi 02cm|20.000',
    'KL cung cấp 3m³ ≤ 01 chuyến < 4,5m³|350.000',
    'KL cung cấp 2m³ < 01 chuyến < 3m³|450.000',
    'KL cung cấp 01 chuyến ≤ 2m³|550.000',
  ].map(s => { const [n, g] = s.split('|'); return { n, g }; });

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const digits = (s) => String(s || '').replace(/\D/g, '');
  const money = (s) => { const n = parseInt(digits(s)); return n ? n.toLocaleString('vi-VN') : ''; };
  // Ghi chú = Giá công nợ − Giá xuất HĐ (chênh lệch). Rỗng nếu thiếu 1 trong 2 giá.
  const diffCN = (cn, hd) => { if (!digits(cn) || !digits(hd)) return ''; const d = (parseInt(digits(hd)) || 0) - (parseInt(digits(cn)) || 0);  /* xuất HĐ − công nợ */ return d.toLocaleString('vi-VN'); };
  // Đơn giá chiết khấu dòng 1 = giá trị ô Ghi chú (Giá xuất HĐ − Giá công nợ) của dòng mác đầu tiên có đủ giá
  const ckAuto = (p) => { const m = ((p || STATE).mac || []).find(x => digits(x.cn) && digits(x.hd)); return m ? diffCN(m.cn, m.hd) : ''; };
  const TEXT_IDS = ['ma_kh', 'cong_trinh', 'kh', 'dia_chi', 'mst', 'nguoi_dd', 'nguoi_lh', 'culy_di', 'culy_ve', 'kl_dk', 'tt_ht', 'tt_th', 'tt_hm', 'hd_ten', 'hd_mst', 'hd_email', 'hd_diachi', 'ykien', 'sign_nvkd', 'ngay_ky'];

  let STATE = blank();
  function blank() {
    return {
      ma_kh: '', cong_trinh: '', kh: '', dia_chi: '', mst: '', nguoi_dd: '', nguoi_lh: '',
      culy_di: '', culy_ve: '', kl_dk: '',
      mac: [{ m: '', s: '10±2', cn: '', hd: '', gc: '' }, { m: 'M250 R28 S10', s: '10±2', cn: '', hd: '', gc: '' }, { m: '', s: '10±2', cn: '', hd: '', gc: '' }],
      addon: ADDONS.map(a => ({ n: a.n, g: a.g })),
      tt_ht: 'Thanh Toán Trước', tt_th: '', tt_hm: '',
      hd_ten: '', hd_mst: '', hd_email: '', hd_diachi: '',
      ck: [{ ng: 'NGUYỄN TẤN ĐẠT', cv: 'KD', sdt: '', dg: '', gc: 'Thuế 25%' }, { ng: '', cv: '', sdt: '', dg: '', gc: '' }, { ng: '', cv: '', sdt: '', dg: '', gc: '' }],
      ykien: '', sign_nvkd: '', ngay_ky: '', kysong: true, signV2: true, ckGcInit: true, ttInit: true,
    };
  }

  // ---------- render dynamic tables ----------
  function renderMac() {
    $('mac-body').innerHTML = STATE.mac.map((m, i) => `<tr>
      <td>${i + 1}</td>
      <td><input class="l" data-t="mac" data-i="${i}" data-f="m" value="${esc(m.m)}" placeholder="Mác bê tông"></td>
      <td><input data-t="mac" data-i="${i}" data-f="s" value="${esc(m.s)}" style="width:54px"></td>
      <td><input data-t="mac" data-i="${i}" data-f="cn" value="${esc(m.cn)}" inputmode="numeric" placeholder="0"></td>
      <td><input data-t="mac" data-i="${i}" data-f="hd" value="${esc(m.hd)}" inputmode="numeric" placeholder="0"></td>
      <td><input class="l" data-t="mac" data-i="${i}" data-f="gc" data-gci="${i}" value="${esc(m.gc)}" placeholder="${diffCN(m.cn, m.hd) || 'Ghi chú'}" title="Để trống = tự tính chênh lệch (xuất HĐ − công nợ)"></td>
      <td>${STATE.mac.length > 1 ? `<span class="del" data-del="mac" data-i="${i}">✕</span>` : ''}</td>
    </tr>`).join('');
  }
  function renderAddon() {
    $('add-body').innerHTML = STATE.addon.map((a, i) => `<tr>
      <td>${('0' + (i + 4)).slice(-2)}</td>
      <td class="fix">${esc(a.n)}</td>
      <td><input data-t="addon" data-i="${i}" data-f="g" value="${esc(a.g)}" inputmode="numeric"></td>
    </tr>`).join('');
  }
  function renderCk() {
    $('ck-body').innerHTML = STATE.ck.map((c, i) => `<tr>
      <td>${i + 1}</td>
      <td><input class="l" data-t="ck" data-i="${i}" data-f="ng" value="${esc(c.ng)}"></td>
      <td><input class="l" data-t="ck" data-i="${i}" data-f="cv" value="${esc(c.cv)}"></td>
      <td><input data-t="ck" data-i="${i}" data-f="sdt" value="${esc(c.sdt)}" inputmode="tel"></td>
      ${i === 0 ? `<td class="gc-calc ck-auto" title="Tự lấy = ô Ghi chú bảng đơn giá">${ckAuto()}</td>` : `<td><input data-t="ck" data-i="${i}" data-f="dg" value="${esc(c.dg)}" inputmode="numeric"></td>`}
      <td><input class="l" data-t="ck" data-i="${i}" data-f="gc" value="${esc(c.gc)}"></td>
      <td>${STATE.ck.length > 1 ? `<span class="del" data-del="ck" data-i="${i}">✕</span>` : ''}</td>
    </tr>`).join('');
  }
  function renderTables() { renderMac(); renderAddon(); renderCk(); }

  // ---------- sync inputs <-> STATE ----------
  function collect() {
    TEXT_IDS.forEach(k => { const e = $('f-' + k); if (e) STATE[k] = e.value; });
    STATE.kysong = !$('f-kyten').checked;
    // dynamic tables đọc từ DOM
    document.querySelectorAll('#form input[data-t]').forEach(inp => {
      const t = inp.dataset.t, i = +inp.dataset.i, f = inp.dataset.f;
      if (STATE[t] && STATE[t][i]) STATE[t][i][f] = inp.value;
    });
  }
  function apply() {
    TEXT_IDS.forEach(k => { const e = $('f-' + k); if (e) e.value = STATE[k] || ''; });
    $('f-kyten').checked = !STATE.kysong; syncTtPick();
    renderTables();
    renderDoc();
    saveDraft();
  }
  function syncTtPick() { const v = String(STATE.tt_ht || '').trim(); const rs = document.querySelectorAll('input[name=tt_pick]'); let hit = false; rs.forEach(r => { if (r.value && r.value === v) { r.checked = true; hit = true; } }); if (!hit) rs.forEach(r => { r.checked = !r.value; }); }
  function sync() { collect(); syncTtPick(); renderDoc(); saveDraft(); if (typeof schedPreview === 'function') schedPreview(); }
  window.__pttkhSync = () => { collect(); renderTables(); renderDoc(); saveDraft(); };

  // ---------- customers autocomplete ----------
  function loadCustomers() {
    let list = [];
    [CUSTOMERS_KEY, 'dntt-mktt-customers-v1'].forEach(k => {
      try { const a = JSON.parse(localStorage.getItem(k) || '[]'); if (Array.isArray(a)) list = list.concat(a); } catch (_) {}
    });
    const uniq = [...new Set(list.filter(Boolean).map(s => String(s)))];
    $('dl-customers').innerHTML = uniq.slice(0, 3000).map(c => `<option value="${esc(c)}">`).join('');
  }
  function rememberCustomer(name) {
    name = String(name || '').trim(); if (!name) return;
    let list = [];
    try { list = JSON.parse(localStorage.getItem(CUSTOMERS_KEY) || '[]'); } catch (_) {}
    if (!list.includes(name)) { list.unshift(name); list = list.slice(0, 500); try { localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(list)); } catch (_) {} }
  }

  // ---------- draft ----------
  function saveDraft() { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(STATE)); } catch (_) {} }
  function loadDraft() { try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); if (d && typeof d === 'object') { STATE = Object.assign(blank(), d); if (!d.ckGcInit) STATE.ckGcInit = false; if (!d.ttInit) STATE.ttInit = false; migrateAddon(STATE); if (!d.signV2) { STATE.kysong = true; STATE.sign_nvkd = ''; STATE.signV2 = true; } } } catch (_) {} fillCk0(); }
  // 11/12/2026: Xe Nước 700.000 -> 1.000.000 (nháp cũ trên máy còn giá cũ)
  function migrateAddon(S) { (S.addon || []).forEach(a => { if (/^xe n[uư][oớ]c$/i.test(String(a.n || '').trim()) && digits(a.g) === '700000') a.g = '1.000.000'; }); }
  function fillCk0() { const c = STATE.ck && STATE.ck[0]; if (c && !c.ng && !c.cv) { c.ng = 'NGUYỄN TẤN ĐẠT'; c.cv = 'KD'; } if (c && !STATE.ckGcInit) { if (!c.gc) c.gc = 'Thuế 25%'; STATE.ckGcInit = true; } if (!STATE.ttInit) { if (!STATE.tt_ht) STATE.tt_ht = 'Thanh Toán Trước'; STATE.ttInit = true; } }

  // ---------- history ----------
  function getHistory() { try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch (_) { return []; } }
  function setHistory(l) { try { localStorage.setItem(HISTORY_KEY, JSON.stringify(l.slice(0, MAX_HISTORY))); } catch (_) {} }
  function saveToHistory(noCollect) {
    if (!noCollect) collect();
    rememberCustomer(STATE.kh);
    const l = getHistory();
    const snap = { id: STATE._id || ('P' + Date.now()), at: Date.now(), state: JSON.parse(JSON.stringify(STATE)) };
    snap.state._id = snap.id;
    const idx = l.findIndex(x => x.id === snap.id);
    if (idx >= 0) l[idx] = snap; else l.unshift(snap);
    setHistory(l);
    STATE._id = snap.id;
  }
  function toggleHistory() {
    const p = $('history-panel');
    if (!p.hidden) { p.hidden = true; return; }
    const l = getHistory();
    p.innerHTML = l.length ? l.map((h, i) => `<div class="hist-item">
      <div class="hi"><b>${esc(h.state.kh) || '(chưa tên KH)'}</b><div class="s">${esc(h.state.cong_trinh) || '—'} · ${new Date(h.at).toLocaleString('vi-VN')}</div></div>
      <button data-open="${i}">Mở</button><button class="del" data-hdel="${i}">Xoá</button>
    </div>`).join('') : '<div style="padding:12px;color:#789;font-size:13px">Chưa có phiếu nào đã lưu.</div>';
    p.hidden = false;
    p.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { const h = getHistory()[+b.dataset.open]; if (h) { STATE = Object.assign(blank(), JSON.parse(JSON.stringify(h.state))); apply(); p.hidden = true; window.scrollTo(0, 0); } });
    p.querySelectorAll('[data-hdel]').forEach(b => b.onclick = () => { const l2 = getHistory(); l2.splice(+b.dataset.hdel, 1); setHistory(l2); toggleHistory(); toggleHistory(); });
  }

  // ---------- render A4 doc (dựng theo đúng file Word "Phiếu thông tin khách hàng") ----------
  const S3 = '<sup class="s3">3</sup>';
  const pad2 = (n) => ('0' + n).slice(-2);
  const nb = (v) => esc(v) || '&nbsp;';
  // Chiều cao dòng bảng đơn giá như Word: 3 dòng mác 19.6 / 22.6 / 19.9pt, các dòng phụ gia 19.85pt
  const MAC_H = [19.6, 22.6, 19.9];
  // Ngày ký: "05/11" / "05/11/2026" / "5.11.26" -> {d,m,y}. Không ghi năm = năm nay; rơi vào tương lai thì lùi 1 năm (23/12/2026)
  function parseNgay(x) {
    const m = String(x || '').trim().replace(/^t[uừ]\s*/i, '').match(/^(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?$/);
    if (!m) return null;
    const d = +m[1], mo = +m[2]; if (!(d >= 1 && d <= 31 && mo >= 1 && mo <= 12)) return null;
    const now = new Date(); let y = m[3] ? +m[3] : now.getFullYear(); if (y < 100) y += 2000;
    if (!m[3] && new Date(y, mo - 1, d) > now) y -= 1;
    return { d, m: mo, y };
  }
  const p2 = (n) => ('0' + n).slice(-2);
  const fmtNgay = (x) => { const t = parseNgay(x); return t ? `${p2(t.d)}/${p2(t.m)}/${t.y}` : ''; };
  // trống = để dấu chấm điền tay như mẫu Word
  function dateLine(x) { const t = parseNgay(x); return t ? `TP HCM, Ngày ${p2(t.d)} tháng ${p2(t.m)} năm ${t.y}` : 'TP HCM, Ngày ....... tháng ....... năm ...........'; }
  function pageHTML(p, which) {
    const foot = '<img class="foot" src="assets/footer-banner.png" alt="">';
    if (which === 1) {
      const macRows = p.mac.map((m, i) => `<tr style="height:${MAC_H[i] || 19.9}pt"><td>${pad2(i + 1)}</td><td class="mac">${esc(m.m)}</td><td>${esc(m.s)}</td><td>${money(m.cn)}</td><td>${money(m.hd)}</td><td>${m.gc ? esc(m.gc) : diffCN(m.cn, m.hd)}</td></tr>`).join('');
      const addRows = p.addon.map((a, i) => `<tr style="height:19.85pt"><td>${pad2(p.mac.length + i + 1)}</td><td>${esc(a.n).replace(/m³/g, 'm3')}</td><td colspan="2">${money(a.g)}</td><td></td><td></td></tr>`).join('');
      return `<div class="pg doc">
        <div class="hd"><img class="logo" src="assets/logo-phieu.jpg" alt=""><div class="ttl">PHIẾU THÔNG TIN KHÁCH HÀNG</div><div class="makh">Mã KH: <span>${esc(p.ma_kh)}</span></div></div>
        <div class="ln ct" style="margin-bottom:.3pt">Công trình: ${esc(p.cong_trinh)}</div>
        <div class="ln h" style="margin-bottom:8.1pt">I/ THÔNG TIN KHÁCH HÀNG</div>
        <div class="ln" style="margin-bottom:8pt">Khách hàng: ${esc(p.kh)}</div>
        <div class="ln" style="margin-bottom:8.1pt">Địa chỉ: ${esc(p.dia_chi)}</div>
        <div class="ln" style="margin-bottom:8pt">Mã số thuế: ${esc(p.mst)}</div>
        <div class="ln flex" style="margin-bottom:8pt"><span>Người đại diện:&nbsp;&nbsp;</span><span class="ld fill">${nb(p.nguoi_dd)}</span></div>
        <div class="ln flex" style="margin-bottom:8.1pt"><span>Người liên hệ trực tiếp:&nbsp;&nbsp;</span><span class="ld fill">${nb(p.nguoi_lh)}</span></div>
        <div class="ln" style="margin-bottom:8pt">Cự ly vận chuyển: lượt đi: <span class="ld c" style="min-width:76pt">${nb(p.culy_di)}</span> km; lượt về: <span class="ld c" style="min-width:59.5pt">${nb(p.culy_ve)}</span> km</div>
        <div class="ln" style="margin-bottom:8.1pt">Khối lượng dự kiến:&nbsp;&nbsp; <span class="ld c" style="min-width:28.3pt">${nb(p.kl_dk)}</span> m${S3}</div>
        <div class="ln h" style="margin-bottom:4.2pt">II/ ĐƠN GIÁ</div>
        <div class="ln h dg-head" style="margin-bottom:6.75pt"><span>1.&nbsp;&nbsp;&nbsp;<u>Đơn giá bê tông</u></span><span class="unit">(Đơn vị tính: m${S3})</span></div>
        <table class="t1"><colgroup><col style="width:35.5pt"><col style="width:202.8pt"><col style="width:56.6pt"><col style="width:78pt"><col style="width:78pt"><col style="width:78pt"></colgroup>
          <thead><tr style="height:78pt"><th><span>STT</span></th><th><span>MAC BÊ TÔNG<br>Đạt cường độ sau 28 ngày</span></th><th><span>ĐỘ SỤT<br>(CM)</span></th><th><span>ĐƠN GIÁ<br>CÔNG NỢ<br>(VNĐ/M${S3})</span></th><th><span>ĐƠN GIÁ<br>XUẤT HOÁ<br>ĐƠN<br>(VNĐ/M${S3})</span></th><th><span>GHI CHÚ<br>(Chênh lệch<br>giá, gửi giá)</span></th></tr></thead>
          <tbody>${macRows}${addRows}</tbody></table>
        ${foot}</div>`;
    }
    const ck = p.ck.map((c, i) => i === 0 ? Object.assign({}, c, { dg: ckAuto(p) }) : c);
    while (ck.length < 3) ck.push({});
    const ckRows = ck.map((c, i) => `<tr style="height:23.2pt"><td>${pad2(i + 1)}</td><td class="l">${esc(c.ng || '')}</td><td>${esc(c.cv || '')}</td><td>${esc(c.sdt || '')}</td><td>${money(c.dg) || (digits(c.dg) && !parseInt(digits(c.dg)) ? '0' : '')}</td><td>${esc(c.gc || '')}</td></tr>`).join('');
    const yk = String(p.ykien || '').split(/\n/).filter(Boolean);
    const ykGap = [12.9, 13, 6.9, 12.8, 12.9];
    const ykLines = ykGap.map((g, i) => `<div class="yk" style="margin-top:${g}pt">${esc(yk[i] || '')}</div>`).join('');
    const sig = p.kysong ? '' : '<img src="assets/sign-dat.png" alt="">';
    return `<div class="pg doc">
      <div class="ln h" style="margin-top:.35pt;margin-bottom:5.4pt">III/&nbsp;&nbsp;HÌNH THỨC THANH TOÁN</div>
      <div class="ln bl flex" style="margin-bottom:11.4pt"><span class="bu">•</span><span>Hình thức thanh toán:</span><span class="ld dot fill" style="margin-right:9.6pt">${nb(p.tt_ht)}</span></div>
      <div class="ln bl flex" style="margin-bottom:12.6pt"><span class="bu">•</span><span>Thời hạn thanh toán:&nbsp;</span><span class="ld fill">${nb(p.tt_th)}</span></div>
      <div class="ln bl" style="margin-bottom:9.9pt"><span class="bu">•</span>Hạn mức công nợ:</div>
      <div class="ln bl" style="margin-bottom:13.5pt"><span class="ld dot" style="width:384pt">${nb(p.tt_hm)}</span></div>
      <div class="ln bl h" style="margin-bottom:13.3pt"><span class="bu">•</span>IV/ THÔNG TIN XUẤT HÓA ĐƠN (nếu có):</div>
      <div class="ln bl flex" style="margin-bottom:7.1pt"><span class="bu">-</span><span>Tên Công ty:&nbsp;</span><span class="ld fill">${nb(p.hd_ten)}</span></div>
      <div class="ln bl flex" style="margin-bottom:7.1pt"><span class="bu">-</span><span class="lb70">Mã số thuế:</span><span class="ld" style="width:127.8pt">${nb(p.hd_mst)}</span><span>&nbsp;&nbsp;Email:&nbsp;</span><span class="ld fill">${nb(p.hd_email)}</span></div>
      <div class="ln bl flex" style="margin-bottom:6.8pt"><span class="bu">-</span><span class="lb70">Địa chỉ:</span><span class="ld fill">${nb(p.hd_diachi)}</span></div>
      <div class="ln h" style="margin-bottom:6.75pt">V/ CHIẾT KHẤU (nếu có):</div>
      <table class="t2"><colgroup><col style="width:33.6pt"><col style="width:119.8pt"><col style="width:77.3pt"><col style="width:77.5pt"><col style="width:105.6pt"><col style="width:98.9pt"></colgroup>
        <thead><tr style="height:41.5pt"><th><span>STT</span></th><th><span>Người nhận</span></th><th><span>Chức vụ</span></th><th><span>Số điện<br>thoại</span></th><th><span>Đơn giá<br>(VNĐ/M${S3})</span></th><th><span>Ghi chú</span></th></tr></thead>
        <tbody>${ckRows}</tbody></table>
      <div class="ln h" style="margin-top:5.2pt">VI/ Ý KIẾN</div>
      ${ykLines}
      <div class="ln date" style="margin-top:12.9pt;margin-bottom:6.6pt">${dateLine(p.ngay_ky)}</div>
      <div class="sign">
        <div style="width:170.25pt"><div>TỔNG GIÁM ĐỐC</div><div class="gap"></div><div>LÊ THANH TÂM</div></div>
        <div style="width:170.65pt"><div>PHÒNG KINH DOANH</div><div class="gap"></div><div>NGUYỄN THỊ BÉ</div></div>
        <div style="width:172.2pt"><div>NV. KINH DOANH</div><div class="gap">${sig}</div><div>${esc(String(p.sign_nvkd || '').toUpperCase())}</div></div>
      </div>
      ${foot}</div>`;
  }
  function docHTML(p) { return pageHTML(p, 1) + pageHTML(p, 2); }
  function renderDoc() { $('quote').innerHTML = docHTML(STATE); if (typeof fitPreview === 'function') fitPreview(); }

  // ---------- PDF ----------
  // Tên file: PTTKH_ + tên KH viết liền, không dấu, IN HOA (vd PTTKH_CONGTYTNHHDONGTHUTHIEM.pdf)
  function nameKey(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'D').replace(/[^a-zA-Z0-9]+/g, '').toUpperCase() || 'KHACHHANG'; }
  function slug(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'PTTKH'; }
  async function waitImgs(q) {
    try { await Promise.all([...q.querySelectorAll('img')].map(img => { if (img.complete && img.naturalWidth > 0) return Promise.resolve(); if (img.decode) return img.decode().catch(() => {}); return new Promise(r => { img.onload = img.onerror = r; }); })); } catch (_) {}
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (_) {}
  }
  // Mỗi .pg chụp thành 1 ảnh -> đúng 1 trang A4 (trang dài hơn A4 thì thu nhỏ cho vừa)
  async function capturePages(q, ctx) {
    const jsPDFopt = { unit: 'mm', format: 'a4', orientation: 'portrait', compress: true };
    const pages = [...q.querySelectorAll('.pg')];
    for (let i = 0; i < pages.length; i++) {
      const pw = pages[i].offsetWidth || 794, ph = pages[i].scrollHeight || 1123;
      let sc = Math.min(2, Math.sqrt(15000000 / (pw * ph))); if (!(sc > 0.5)) sc = 0.9;
      const c = await html2pdf().set({ html2canvas: { scale: sc, useCORS: true, backgroundColor: '#ffffff' } }).from(pages[i]).toCanvas().get('canvas');
      const A = document.createElement('canvas'); A.width = c.width; A.height = Math.round(c.width * 297 / 210);
      const g = A.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, A.width, A.height);
      const k = Math.min(1, A.height / c.height), dw = c.width * k; g.drawImage(c, (A.width - dw) / 2, 0, dw, c.height * k);
      if (!ctx.pdf) {
        // lấy 1 đối tượng PDF trắng từ html2pdf (không đưa ảnh qua html2pdf vì nó tự cắt ảnh thành nhiều mảnh)
        const tiny = document.createElement('div'); tiny.style.cssText = 'width:10px;height:10px;background:#fff';
        ctx.pdf = await html2pdf().set({ margin: 0, jsPDF: jsPDFopt, html2canvas: { scale: 1 } }).from(tiny).toPdf().get('pdf');
        while (ctx.pdf.getNumberOfPages() > 1) ctx.pdf.deletePage(ctx.pdf.getNumberOfPages());
        ctx.pdf.setPage(1);
      } else ctx.pdf.addPage();
      ctx.pdf.addImage(A.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      c.width = c.height = A.width = A.height = 0;   // nhả bộ nhớ (iPhone)
    }
  }
  // Đưa khung xem trước về đúng cỡ thật trong lúc chụp, xong trả lại như cũ
  async function exportMode(btn, busyText, fn) {
    const q = $('quote'), wrap = $('preview-wrap');
    if (!q || typeof html2pdf === 'undefined') { alert('Chưa tải được bộ tạo PDF. Kiểm tra mạng rồi thử lại.'); return; }
    const old = btn.textContent; btn.classList.add('pdf-busy'); btn.textContent = busyText; btn.disabled = true;
    const prev = { t: q.style.transform, m: q.style.margin, pv: wrap.style.getPropertyValue('--pv-scale'), h: wrap.style.height, ov: wrap.style.overflow, mw: wrap.style.maxWidth };
    q.style.transform = 'none'; q.style.margin = '0'; q.style.zoom = ''; q.classList.add('pdf-exporting');
    const wasHidden = wrap.hidden; wrap.hidden = false; wrap.style.setProperty('--pv-scale', '1'); wrap.style.height = 'auto'; wrap.style.overflow = 'visible'; wrap.style.maxWidth = 'none';
    try { window.scrollTo(0, 0); } catch (_) {}
    try { await fn(q, (t) => { btn.textContent = t; }); }
    catch (err) { alert('Lỗi tạo PDF: ' + (err && err.message ? err.message : err)); }
    finally {
      q.style.transform = prev.t; q.style.margin = prev.m; q.classList.remove('pdf-exporting');
      wrap.style.setProperty('--pv-scale', prev.pv || ''); wrap.style.height = prev.h; wrap.style.overflow = prev.ov; wrap.style.maxWidth = prev.mw; fitPreview(); wrap.hidden = wasHidden;
      btn.classList.remove('pdf-busy'); btn.textContent = old; btn.disabled = false;
    }
  }
  async function exportPDF() {
    collect(); renderDoc(); saveToHistory(); loadCustomers();
    const filename = `PTTKH_${nameKey(STATE.kh)}.pdf`;
    await exportMode($('btn-pdf'), '⏳ Đang tạo PDF...', async (q) => {
      await waitImgs(q); await new Promise(r => setTimeout(r, 120));
      const ctx = {}; await capturePages(q, ctx); ctx.pdf.save(filename);
    });
  }

  // ---------- Nhập nhiều khách -> mỗi khách 1 phiếu ----------
  const BULK_KEY = 'pttkh-mktt-bulk-v1';
  // 23/12/2026 anh Đạt: cùng khách nhiều mốc giá → MỖI MỐC 1 PHIẾU, ký đúng ngày mốc (mặc định). Bỏ tick = gộp 1 phiếu nhiều dòng giá như 21/12.
  const SPLIT_KEY = 'pttkh-mktt-split-moc';
  const splitMoc = () => { try { return localStorage.getItem(SPLIT_KEY) !== '0'; } catch (_) { return true; } };
  const mocKey = (r) => fmtNgay(r.moc) || String(r.moc || '').trim();
  let BULK = [];
  const VAT = () => (window.PttkhBulk && window.PttkhBulk.VAT_DEFAULT) || 'Thu VAT 25%';
  function loadBulk() { try { const a = JSON.parse(localStorage.getItem(BULK_KEY) || '[]'); BULK = Array.isArray(a) ? a : []; } catch (_) { BULK = []; } fixRows(); }
  // Danh sách đọc trước 21/12/2026: địa chỉ bị đưa vào cột Công trình → chuyển sang cột Địa chỉ; bỏ dòng trùng (cùng tên + địa chỉ + mác)
  const ADDR_RE = /(ph[uư][oờ]ng|qu[aậ]n|đ[uư][oờ]ng|huy[eệ]n|th[aà]nh ph[oố]|\btp\b|t[iỉ]nh|t[aầ]ng\s|\d+\/\d+|^s[oố]\s*\d)/i;
  function fixRows() {
    let changed = false;
    BULK.forEach(r => { if (!r.dc && r.ct && ADDR_RE.test(r.ct)) { r.dc = r.ct; r.ct = ''; changed = true; } if (/^TTT$/i.test(String(r.tt || '').trim())) { r.tt = 'Thanh Toán Trước'; changed = true; } if (/^TTS$/i.test(String(r.tt || '').trim())) { r.tt = 'Thanh Toán Sau'; changed = true; } });
    // trùng = giống hệt tên khách + MST + mác + mốc giá + 2 giá → giữ bản sau. (Cùng khách khác mốc giá/khác giá = dòng giá riêng, KHÔNG phải trùng)
    const key = (r) => [r.kh, r.mst, r.mac, r.moc, digits(r.cn), digits(r.hd)].map(x => String(x || '').replace(/\s+/g, ' ').trim().toUpperCase()).join('|');
    const seen = new Map(), outRows = [];
    BULK.forEach(r => { if (!String(r.kh || '').trim()) { outRows.push(r); return; } const k = key(r); if (seen.has(k)) { outRows[seen.get(k)] = r; changed = true; } else { seen.set(k, outRows.length); outRows.push(r); } });
    BULK = outRows;
    if (changed) saveBulk();
  }
  function saveBulk() { try { localStorage.setItem(BULK_KEY, JSON.stringify(BULK)); } catch (_) {} }
  const toRow = (r) => ({ nghi: Array.isArray(r.nghi) ? r.nghi : [], kh: r.kh || '', ct: r.ct || '', mac: r.mac || '', cn: r.cn ? money(r.cn) : '', hd: r.hd ? money(r.hd) : '', gc: (r.gc && r.gc !== VAT()) ? r.gc : '', mst: r.mst || '', tt: r.tt || '', dc: r.dc || '', moc: r.moc || '' });
  // khách liền nhau cùng tên + cùng công trình = 1 phiếu (nhiều mác)
  function bulkGroups() {
    const g = [];
    BULK.filter(r => String(r.kh || '').trim()).forEach(r => {
      // khác MST = khác khách, dù tên giống nhau (21/12/2026: 6 khách bị gộp 1 phiếu vì tên đọc ra giống nhau)
      const key = String(r.kh).trim().toUpperCase() + '|' + String(r.ct || '').trim().toUpperCase() + '|' + String(r.mst || '').replace(/\s/g, '') + (splitMoc() ? '|' + mocKey(r) : '');
      const last = g[g.length - 1];
      if (last && last.key === key) last.rows.push(r); else g.push({ key, rows: [r] });
    });
    // khách không có giá ở dòng nào → không làm phiếu (anh Đạt: dòng nào có giá trị thì ra 1 phiếu)
    return g.map(x => x.rows).filter(rows => rows.some(hasPrice));
  }
  function renderBulk() {
    const body = $('bulk-body'); if (!body) return;
    body.innerHTML = BULK.map((r, i) => `<tr>
      <td class="stt" data-n="${i + 1}">${i + 1}</td>
      <td data-l="Khách hàng"><input class="l" data-b="kh" data-i="${i}" value="${esc(r.kh)}" placeholder="Tên khách" style="min-width:210px"></td>
      <td data-l="MST"><input data-b="mst" data-i="${i}" value="${esc(r.mst || '')}" style="min-width:96px"></td>
      <td data-l="Địa chỉ"><input class="l" data-b="dc" data-i="${i}" value="${esc(r.dc || '')}" placeholder="Địa chỉ" style="min-width:180px"></td>
      <td data-l="Công trình"><input class="l" data-b="ct" data-i="${i}" value="${esc(r.ct)}" style="min-width:110px"></td>
      <td data-l="Mác"><input data-b="mac" data-i="${i}" value="${esc(r.mac)}" placeholder="M250 R28 S10" style="min-width:112px"></td>
      <td data-l="Mốc giá / ngày ký"><input data-b="moc" data-i="${i}" value="${esc(r.moc || '')}" placeholder="01/09" title="Ngày áp dụng giá. Một khách nhiều mốc giá: mỗi mốc 1 dòng, cùng tên + MST → gộp 1 phiếu" style="min-width:70px"></td>
      <td data-l="Giá công nợ"><input data-b="cn" data-i="${i}" value="${esc(r.cn)}" inputmode="numeric" placeholder="0" style="min-width:92px"></td>
      <td data-l="Giá xuất HĐ"><input data-b="hd" data-i="${i}" value="${esc(r.hd)}" inputmode="numeric" placeholder="0" style="min-width:92px"></td>
      <td data-l="Ghi chú"><input class="l" data-b="gc" data-i="${i}" value="${esc(r.gc)}" placeholder="Tự tính" style="min-width:90px"></td>
      <td data-l="Thanh toán"><input class="l" data-b="tt" data-i="${i}" value="${esc(r.tt || '')}" placeholder="Thanh Toán Trước" style="min-width:140px"></td>
      <td class="x"><span class="del" data-bdel="${i}" title="Xoá dòng">✕</span></td>
    </tr>`).join('') || '<tr><td colspan="12" style="padding:12px;color:#789">Chưa có khách nào. Dán danh sách vào ô trên rồi bấm “Tách danh sách”.</td></tr>';
    BULK.forEach((r, i) => (r.nghi || []).forEach((f) => { const inp = body.querySelector(`input[data-b="${f}"][data-i="${i}"]`); if (inp) { inp.classList.add('nghi'); inp.title = 'Các lần AI đọc ra khác nhau ở ô này, anh nhìn ảnh kiểm lại giúp em'; } }));
    updBulkBtn(); schedPreview();
  }
  // nút trong mục + thanh dính dưới màn hình "Xuất PDF tổng N khách" (14/12/2026: anh không thấy nút xuất tổng vì mục bị thu gọn)
  function updBulkBtn() {
    const n = bulkGroups().length;
    $('btn-bulk-pdf').textContent = n > 1 ? `⬇️ Xuất cả ${n} file PDF cùng lúc` : n ? '⬇️ Xuất 1 file PDF' : '⬇️ Xuất PDF hàng loạt';
    $('btn-bulk-pdf').disabled = !n;
    if ($('btn-bulk-see')) { $('btn-bulk-see').textContent = n ? `👀 Xem trước ${n} phiếu` : '👀 Xem trước từng phiếu'; $('btn-bulk-see').disabled = !n; }
    const warn = $('pdf-bulk-warn'); if (warn) { warn.hidden = n < 2; warn.innerHTML = n > 1 ? `⚠ Đang có <b>${n} phiếu</b> trong bảng nhiều khách. Nút xanh dưới đây chỉ tải <b>1 phiếu đang mở</b>. Muốn cả ${n} phiếu thì bấm <b>⬇️ Xuất cả ${n} file</b> ở thanh dưới cùng.` : ''; }
    const bar = $('bulk-bar'); if (!bar) return;
    bar.hidden = !n;
    $('btn-bulk-bar').textContent = n > 1 ? `⬇️ Xuất cả ${n} file` : '⬇️ Xuất 1 file';
    $('bulk-bar-n').textContent = n ? `${n} phiếu → ${n} file PDF` : '';
    document.body.classList.toggle('has-bulk-bar', !!n);
  }
  function showBulk() { const d = $('bulk'); if (d) { d.open = true; setTimeout(() => d.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); } }
  function bulkMsg(t, err) { const m = $('bulk-msg'); m.textContent = t || ''; m.className = 'bulk-msg' + (err ? ' err' : ''); m.hidden = !t; }
  // 21/12/2026: mỗi lần đọc ảnh / tách danh sách = THAY danh sách mới (không cộng dồn với lần đọc trước → hết bị 19 phiếu cho 9 dòng)
  // Ô tên trong ảnh Excel hay bị cắt ("ĐINH NGUYỄN THIÊN KIM -") → cùng MST đã có phiếu/khách tên ĐỦ hơn trong máy thì lấy tên đủ
  const normName = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'D').replace(/[^A-Za-z0-9]+/g, '').toUpperCase();
  const mstKey = (x) => String(x || '').replace(/\D/g, '').replace(/^0+/, '');
  function fullNames(rows) {
    const known = [];
    getHistory().forEach(h => { const st = h && h.state; if (st && st.kh) known.push({ kh: st.kh, mst: st.mst }); });
    BULK.forEach(r => known.push({ kh: r.kh, mst: r.mst }));
    let fixed = 0;
    rows.forEach(r => {
      const m = mstKey(r.mst), me = normName(r.kh); if (!m || !me) return;
      const hit = known.filter(k => mstKey(k.mst) === m && normName(k.kh).includes(me) && normName(k.kh).length > me.length).sort((a, b) => String(b.kh).length - String(a.kh).length)[0];
      if (hit) { r.kh = String(hit.kh).trim().toUpperCase(); fixed++; }
    });
    return fixed;
  }
  function addBulkRows(rows, how) {
    const nFull = rows.length ? fullNames(rows) : 0;
    if (!rows.length) { bulkMsg('Không tách được khách nào. Mỗi dòng 1 khách: tên, giá công nợ, giá xuất HĐ.', true); return; }
    BULK = rows.map(toRow); fixRows();
    // dòng không có giá: bỏ hẳn khỏi bảng (anh Đạt 21/12/2026: "không có giá thì đừng làm")
    let skip = noPriceNames();
    // 22/12/2026: ảnh hợp đồng / thông tin công ty KHÔNG có giá ở dòng nào → giữ khách lại để anh gõ giá vào bảng (không bỏ trắng)
    const allNoPrice = !BULK.some(hasPrice);
    if (allNoPrice) skip = [];
    if (skip.length) { const bad = new Set(skip.map(x => x.toUpperCase())); BULK = BULK.filter(r => !bad.has(String(r.kh || '').trim().toUpperCase())); }
    saveBulk(); renderBulk();
    const n = bulkGroups().length;
    showBulk(); const pv = $('bulk-pv'); if (pv) { pv.hidden = false; pv.open = true; renderBulkPreview(); }
    if (allNoPrice) { bulkMsg(`✅ ${how} ${BULK.length} khách nhưng ảnh không có giá. Anh gõ giá công nợ / giá xuất HĐ vào bảng bên dưới là ra phiếu.`); return; }
    const nNghi = BULK.reduce((a, r) => a + ((r.nghi || []).length ? 1 : 0), 0);
    const reads = rows._reads ? ` (đọc kỹ ${rows._reads} lần, đối chiếu từng ô)` : '';
    bulkMsg(`✅ ${how} ${rows.length} dòng → ${n} phiếu${reads}.` + (nFull ? ` Tên bị cắt trong ảnh đã lấy đủ theo MST từ phiếu cũ (${nFull} dòng).` : '') + (skip.length ? ` Đã bỏ ${skip.length} dòng không có giá: ${skip.join(', ')}.` : '') + (nNghi ? ` ⚠ ${nNghi} dòng có ô tô vàng: các lần đọc ra khác nhau, anh nhìn ảnh kiểm lại.` : ' Các lần đọc khớp nhau.') + ' Phiếu từng khách ở mục 👀 Xem trước bên dưới.');
  }
  const hasPrice = (r) => !!(digits(r.cn) || digits(r.hd));
  function noPriceNames() { const ok = new Set(BULK.filter(hasPrice).map(r => String(r.kh).trim().toUpperCase())); return [...new Set(BULK.filter(r => String(r.kh || '').trim() && !ok.has(String(r.kh).trim().toUpperCase())).map(r => String(r.kh).trim()))]; }
  function makeState(base, rows) {
    const S = JSON.parse(JSON.stringify(base)); delete S._id; migrateAddon(S);
    Object.assign(S, { ngay_ky: '', ma_kh: '', cong_trinh: rows[0].ct || '', kh: String(rows[0].kh).trim(), dia_chi: '', mst: '', nguoi_dd: '', nguoi_lh: '',
      culy_di: '', culy_ve: '', kl_dk: '', hd_ten: '', hd_mst: '', hd_email: '', hd_diachi: '', ykien: '' });
    S.mac = blank().mac;
    if (rows[0].mst) S.mst = String(rows[0].mst).trim();
    if (rows[0].tt) { const t = String(rows[0].tt).trim(); S.tt_ht = /^TTT$/i.test(t) ? 'Thanh Toán Trước' : /^TTS$/i.test(t) ? 'Thanh Toán Sau' : t; }
    if (rows[0].dc) S.dia_chi = String(rows[0].dc).trim();
    const slot = [1, 2, 0];   // như mẫu Word: mác đầu tiên ở dòng 02
    rows.forEach((r, j) => {
      const m = { m: r.mac || (j === 0 ? 'M250 R28 S10' : ''), s: '10±2', cn: r.cn || '', hd: r.hd || '', gc: (r.gc && r.gc !== VAT()) ? r.gc : '' };   // trống = tự ghi chênh lệch (xuất HĐ − công nợ)
      if (j < 3) S.mac[slot[j]] = m; else S.mac.push(m);
    });
    if (!S.ck || !S.ck.length) S.ck = blank().ck;
    S.ck = S.ck.map(c => Object.assign({}, c));
    // Khách có MỐC GIÁ (ngày áp dụng): các dòng giá xếp đúng thứ tự từ trên xuống, mác ghi kèm "(từ dd/mm)";
    // chiết khấu mỗi mốc 1 dòng = chênh lệch của mốc đó (21/12/2026, CTY LŨNG LÔ 4 mốc giá)
    const mocs = [...new Set(rows.map(mocKey).filter(Boolean))];
    if (mocs.length === 1 && splitMoc()) S.ngay_ky = fmtNgay(rows[0].moc);
    if (mocs.length > 1 || (mocs.length === 1 && !splitMoc())) {
      const mocOf = (r) => String(r.moc || '').trim();
      const gcOf = (r) => (r.gc && r.gc !== VAT()) ? String(r.gc).trim() : '';
      S.mac = rows.map(r => ({ m: (r.mac || 'M250 R28 S10') + (mocOf(r) ? ` (từ ${mocOf(r)})` : ''), s: '10±2', cn: r.cn || '', hd: r.hd || '', gc: gcOf(r) }));
      const c0 = S.ck[0] || blank().ck[0];
      S.ck = rows.map(r => ({ ng: c0.ng, cv: c0.cv, sdt: c0.sdt, dg: gcOf(r) || diffCN(r.cn, r.hd), gc: [c0.gc, mocOf(r) ? `(từ ${mocOf(r)})` : ''].filter(Boolean).join(' ') }));
    }
    return S;
  }
  // Xuất mỗi khách 1 file PDF riêng: PTTKH_TENKHACHHANG.pdf (21/12/2026, anh Đạt chọn "mỗi khách 1 file")
  const isMobile = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  let BULK_FILES = [], EXPORTING = false;
  function fileNames(groups) {
    const seen = {};
    return groups.map(g => {
      const t = splitMoc() ? parseNgay(g[0].moc) : null;
      const k = nameKey(String(g[0].kh).trim()) + (t ? `_${p2(t.d)}-${p2(t.m)}` : '');
      seen[k] = (seen[k] || 0) + 1; return `PTTKH_${k}${seen[k] > 1 ? '_' + seen[k] : ''}.pdf`;
    });
  }
  function downloadBlob(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }
  function renderFiles(note, saved) {
    const box = $('bulk-files'); if (!box) return;
    BULK_FILES.forEach(f => { if (!f.url) f.url = URL.createObjectURL(f.blob); });
    const canShare = isMobile() && navigator.canShare && (() => { try { return navigator.canShare({ files: BULK_FILES.map(f => new File([f.blob], f.name, { type: 'application/pdf' })) }); } catch (_) { return false; } })();
    const canDir = !saved && !isMobile() && typeof window.showDirectoryPicker === 'function' && BULK_FILES.length > 1;
    panel((canShare ? `<button type="button" class="bf-share" id="btn-bf-share">📤 Lưu / gửi ${BULK_FILES.length} file một lần</button>` : '')
      + (canDir ? `<button type="button" class="bf-share" id="btn-bf-dir">📁 Lưu cả ${BULK_FILES.length} file vào 1 thư mục</button>` : '')
      + `<div>${note || ''}</div><ol>` + BULK_FILES.map((f, i) => `<li><a href="${f.url}" download="${esc(f.name)}" target="_blank" rel="noopener">${esc(f.name)}</a></li>`).join('') + '</ol>');
    const db = $('btn-bf-dir');
    if (db) db.onclick = async () => {
      try {
        const dir = await window.showDirectoryPicker({ mode: 'readwrite', startIn: 'downloads' });
        for (const f of BULK_FILES) { const h = await dir.getFileHandle(f.name, { create: true }); const w = await h.createWritable(); await w.write(f.blob); await w.close(); }
        bulkMsg(`✅ Đã lưu ${BULK_FILES.length} file vào thư mục “${dir.name}”.`);
      } catch (e) { if (e && e.name !== 'AbortError') alert('Không lưu được vào thư mục, anh bấm từng file trong danh sách nha. (' + (e.message || e) + ')'); }
    };
    const sb = $('btn-bf-share');
    if (sb) sb.onclick = async () => {
      try { await navigator.share({ files: BULK_FILES.map(f => new File([f.blob], f.name, { type: 'application/pdf' })), title: `${BULK_FILES.length} phiếu thông tin KH` }); }
      catch (e) { if (e && e.name !== 'AbortError') alert('Không lưu được 1 lần, anh bấm từng file trong danh sách nha. (' + (e.message || e) + ')'); }
    };
  }
  function panel(html) {
    const box = $('bulk-files'); if (!box) return;
    box.innerHTML = '<button type="button" class="bf-x" id="btn-bf-x" title="Đóng">✕</button>' + html; box.hidden = false;
    $('btn-bf-x').onclick = () => { box.hidden = true; };
  }
  async function exportBulk(only) {
    collect(); saveDraft();
    let groups = bulkGroups();
    if (!groups.length) { bulkMsg('Chưa có khách nào trong bảng.', true); return; }
    const names = fileNames(groups);
    let idx = groups.map((_, i) => i);
    if (only != null) idx = [only];
    // Máy tính (Chrome/Edge) + nhiều file: chọn thư mục NGAY lúc bấm (Chrome chặn tự tải nhiều file) → tạo xong file nào ghi luôn file đó
    let dir = null;
    if (idx.length > 1 && !isMobile() && typeof window.showDirectoryPicker === 'function') {
      try { dir = await window.showDirectoryPicker({ id: 'pttkh-out', mode: 'readwrite', startIn: 'downloads' }); }
      catch (e) { if (e && e.name === 'AbortError') return; dir = null; }
    }
    const base = JSON.parse(JSON.stringify(STATE)), keep = STATE;
    const out = []; EXPORTING = true;
    const barBtn = $('btn-bulk-bar'), barOld = barBtn ? barBtn.textContent : '';
    if (barBtn) barBtn.disabled = true;
    await exportMode($('btn-bulk-pdf'), '⏳ Đang tạo...', async (q, say) => {
      try {
        for (let n = 0; n < idx.length; n++) {
          const i = idx[n];
          const t = `⏳ Đang tạo file ${n + 1}/${idx.length}...`;
          say(t); if (barBtn) barBtn.textContent = t;
          panel(`<b>${t}</b><div class="bf-sub">${esc(names[i])}</div>`);
          STATE = makeState(base, groups[i]);
          renderDoc(); await waitImgs(q); await new Promise(r => setTimeout(r, 60));
          const ctx = {}; await capturePages(q, ctx);
          const f = { name: names[i], blob: ctx.pdf.output('blob') };
          if (dir) { const h = await dir.getFileHandle(f.name, { create: true }); const w = await h.createWritable(); await w.write(f.blob); await w.close(); }
          out.push(f);
          saveToHistory(true); rememberCustomer(STATE.kh);
        }
      } finally { STATE = keep; renderDoc(); loadCustomers(); EXPORTING = false; if (barBtn) { barBtn.disabled = false; barBtn.textContent = barOld; } }
    });
    if (!out.length) { const b = $('bulk-files'); if (b) b.hidden = true; return; }
    BULK_FILES.forEach(f => { if (f.url) URL.revokeObjectURL(f.url); });
    BULK_FILES = out;
    if (dir) {
      renderFiles(`✅ Đã lưu <b>${out.length} file</b> vào thư mục <b>“${esc(dir.name)}”</b>. Mở lại file nào thì bấm tên:`, true);
    } else if (isMobile()) {
      renderFiles(out.length > 1 ? '✅ Xong! Bấm nút xanh để lưu hết vào Tệp / gửi Zalo, hoặc bấm từng file:' : 'Bấm tên file để mở / lưu:');
      if (out.length === 1) downloadBlob(out[0].blob, out[0].name);
    } else {
      for (const f of out) { downloadBlob(f.blob, f.name); await new Promise(r => setTimeout(r, 450)); }
      renderFiles(out.length > 1 ? '✅ Đã tải về máy. Nếu trình duyệt hỏi “cho phép tải nhiều file” thì anh bấm Cho phép. Thiếu file nào thì bấm tên:' : '✅ Đã tải về. Tải lại thì bấm tên:');
    }
    bulkMsg(`✅ Đã tạo ${out.length} file PDF (mỗi khách 1 file). Từng phiếu cũng đã lưu trong 🕘 Lịch sử.`);
  }

  // ---------- Xem trước từng phiếu (21/12/2026) ----------
  let pvTimer = null;
  const PV_P2 = new Set();   // phiếu nào đang mở trang 2 (23/12/2026: mặc định chỉ hiện trang 1 cho đỡ rối)
  function renderBulkPreview() {
    const box = $('bulk-pv'), list = $('bulk-pv-list'); if (!box || !list) return;
    if (EXPORTING) { schedPreview(); return; }
    const groups = bulkGroups(); box.hidden = !groups.length;
    const mw = $('preview-wrap'); if (mw) mw.hidden = !!groups.length;   // 23/12/2026: đang làm nhiều khách thì chỉ hiện phiếu của danh sách
    $('bulk-pv-sum').textContent = `📑 Xem trước ${groups.length} phiếu`;
    if (!groups.length || !box.open) { if (!groups.length) list.innerHTML = ''; return; }
    collect();
    const names = fileNames(groups);
    list.innerHTML = groups.map((g, i) => {
      const S = makeState(STATE, g);
      const miss = g.some(r => !digits(r.cn) || !digits(r.hd));
      return `<section class="bpv-item" id="bpv-${i}"><div class="bpv-bar"><span class="n">${i + 1}/${groups.length}</span><span class="k">${esc(S.kh)}${S.ngay_ky ? `<small>ký ngày ${esc(S.ngay_ky)}</small>` : ''}</span>${miss ? '<span class="w">⚠ thiếu giá</span>' : ''}${S.dia_chi ? '' : '<span class="w">⚠ chưa có địa chỉ</span>'}<button type="button" data-bpv-edit="${BULK.indexOf(g[0])}">✏️ Sửa</button><button type="button" data-bpv-dl="${i}" title="${esc(names[i])}">⬇️ Tải riêng</button></div><div class="bpv-wrap"><div class="doc">${pageHTML(S, 1)}${PV_P2.has(i) ? pageHTML(S, 2) : ''}</div></div><button type="button" class="bpv-p2" data-bpv-p2="${i}">${PV_P2.has(i) ? '▴ Ẩn trang 2' : '▾ Xem trang 2 (thanh toán, chiết khấu, chữ ký)'}</button></section>`;
    }).join('');
    fitPreview();
  }
  // phiếu A4 (595pt ≈ 794px) thu nhỏ vừa khung xem trước — máy tính lẫn điện thoại không bị cắt mép
  function fitPreview() {
    const q = $('quote'), pw = $('preview-wrap');
    if (q && pw && !q.classList.contains('pdf-exporting')) { q.style.zoom = ''; const k = Math.min(1, (pw.clientWidth - 2) / (q.offsetWidth || 794)); q.style.zoom = k > 0 ? k.toFixed(3) : ''; }
    document.querySelectorAll('.bpv-wrap').forEach(w => { const d = w.firstElementChild; if (!d) return; d.style.zoom = ''; const k = Math.min(1, (w.clientWidth - 2) / (d.offsetWidth || 794)); d.style.zoom = k > 0 ? k.toFixed(3) : ''; });
  }
  window.addEventListener('resize', () => { clearTimeout(window.__pvFitT); window.__pvFitT = setTimeout(fitPreview, 150); });
  function schedPreview() { clearTimeout(pvTimer); pvTimer = setTimeout(renderBulkPreview, 350); }
  function openPreview() { const b = $('bulk-pv'); if (!b) return; b.hidden = false; b.open = true; renderBulkPreview(); setTimeout(() => b.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }
  function editRow(i) {
    showBulk();
    const tr = $('bulk-body').children[i]; if (!tr) return;
    setTimeout(() => { tr.scrollIntoView({ behavior: 'smooth', block: 'center' }); tr.classList.add('hl'); const inp = tr.querySelector('input[data-b="kh"]'); if (inp) inp.focus({ preventScroll: true }); setTimeout(() => tr.classList.remove('hl'), 2500); }, 80);
  }
  function initBulk() {
    loadBulk(); if (bulkGroups().length && $('bulk-pv')) $('bulk-pv').open = true;
    const sp = $('bulk-split'); if (sp) { sp.checked = splitMoc(); sp.onchange = () => { try { localStorage.setItem(SPLIT_KEY, sp.checked ? '1' : '0'); } catch (_) {} renderBulk(); const n = bulkGroups().length; bulkMsg(sp.checked ? `Mỗi mốc giá 1 phiếu, ký đúng ngày mốc → ${n} phiếu.` : `Gộp các mốc giá của cùng khách vào 1 phiếu → ${n} phiếu.`); }; }
    renderBulk();
    $('btn-bulk-parse').onclick = () => {
      const t = $('bulk-text').value;
      if (!t.trim()) { bulkMsg('Anh dán danh sách khách vào ô trên trước nha.', true); return; }
      addBulkRows(window.PttkhBulk ? window.PttkhBulk.parseText(t) : [], 'Đã tách');
    };
    $('btn-bulk-ocr').onclick = () => {
      if (!window.MkttOCR || !window.MkttOCR.open) { bulkMsg('Chưa tải được phần đọc ảnh. Kiểm tra mạng rồi thử lại.', true); return; }
      window.MkttOCR.open('pttkh_list', (d) => { const rows = window.PttkhBulk.fromOCR(d); rows._reads = d && d._reads; addBulkRows(rows, 'AI đọc được'); });
    };
    $('btn-bulk-add').onclick = () => { BULK.push(toRow({})); saveBulk(); renderBulk(); };
    $('btn-bulk-clear').onclick = () => { if (!BULK.length || confirm('Xoá hết danh sách khách trong bảng?')) { BULK = []; saveBulk(); renderBulk(); bulkMsg(''); } };
    $('btn-bulk-pdf').onclick = () => exportBulk();
    if ($('btn-bulk-see')) $('btn-bulk-see').onclick = openPreview;
    if ($('btn-bulk-bar')) $('btn-bulk-bar').onclick = () => exportBulk();
    if ($('btn-bulk-bar-see')) $('btn-bulk-bar-see').onclick = openPreview;
    $('bulk-pv').addEventListener('toggle', () => { if ($('bulk-pv').open) renderBulkPreview(); });
    $('bulk-pv-list').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.bpvEdit != null) editRow(+b.dataset.bpvEdit);
      if (b.dataset.bpvDl != null) exportBulk(+b.dataset.bpvDl);
      if (b.dataset.bpvP2 != null) { const k = +b.dataset.bpvP2; if (PV_P2.has(k)) PV_P2.delete(k); else PV_P2.add(k); renderBulkPreview(); }
    });
    $('bulk-body').addEventListener('input', (e) => {
      const d = e.target.dataset; if (!d.b) return;
      const r = BULK[+d.i]; if (!r) return;
      r[d.b] = e.target.value; if (r.nghi && r.nghi.includes(d.b)) { r.nghi = r.nghi.filter(x => x !== d.b); e.target.classList.remove('nghi'); } saveBulk();
      updBulkBtn();
      schedPreview();
    });
    $('bulk-body').addEventListener('change', (e) => {
      const d = e.target.dataset; if (d.b !== 'cn' && d.b !== 'hd') return;
      const r = BULK[+d.i]; if (!r) return;
      const v = window.PttkhBulk ? window.PttkhBulk.normMoney(e.target.value) : 0;
      if (v) { r[d.b] = money(v); e.target.value = r[d.b]; saveBulk(); }
    });
    $('bulk-body').addEventListener('click', (e) => {
      const i = e.target.dataset.bdel; if (i == null) return;
      BULK.splice(+i, 1); saveBulk(); renderBulk();
    });
  }
  // nút lớn "Đọc ảnh tự động" thấy ảnh có ≥2 khách → đọc lại cả danh sách vào bảng Nhập nhiều khách
  let bulkReading = false;
  window.__pttkhBulkRead = async (input, n) => {
    showBulk();
    if (bulkReading) return; bulkReading = true;
    bulkMsg(`⏳ Ảnh có ${n || 'nhiều'} khách — AI đang đọc cả danh sách vào bảng...`);
    try {
      const d = await window.MkttOCR.read('pttkh_list', input, (t) => bulkMsg(t));
      const rows = window.PttkhBulk.fromOCR(d); rows._reads = d && d._reads;
      addBulkRows(rows, 'AI đọc được');
      // phiếu đang mở ở trên đổi thành phiếu 1 của danh sách → không còn hiện / tải nhầm phiếu khách cũ
      const g = bulkGroups(); if (g.length) { STATE = makeState(STATE, g[0]); apply(); saveDraft(); }
    } catch (e) { bulkMsg('❌ Đọc danh sách lỗi: ' + (e.message || e) + '. Anh bấm “📷 Chụp / chọn ảnh” trong mục này để thử lại.', true); }
    finally { bulkReading = false; }
  };
  // Đọc ảnh 1 khách: khách khác khách đang mở thì bỏ giá cũ (tránh in nhầm giá khách trước)
  window.__pttkhNewCustomer = (kh) => {
    collect();
    const cur = String(STATE.kh || '').trim().toUpperCase();
    if (cur && cur !== String(kh).trim().toUpperCase()) { STATE.mac = blank().mac; STATE.nguoi_lh = ''; STATE.nguoi_dd = ''; STATE.ma_kh = ''; STATE.cong_trinh = ''; apply(); }
  };
  window.__pttkhTest = { bulkGroups, makeState: (rows) => makeState(STATE, rows), docHTML };

  // ---------- init ----------
  function init() {
    loadDraft(); loadCustomers(); apply();
    // input events
    $('form').addEventListener('input', (e) => {
      if (e.target.matches('input[data-t]')) { const t = e.target.dataset.t, i = +e.target.dataset.i, f = e.target.dataset.f; if (STATE[t] && STATE[t][i]) STATE[t][i][f] = e.target.value; if (t === 'mac' && (f === 'cn' || f === 'hd')) { const cell = document.querySelector(`input[data-gci="${i}"]`); if (cell) cell.placeholder = diffCN(STATE.mac[i].cn, STATE.mac[i].hd) || 'Ghi chú'; const ca = document.querySelector('.ck-auto'); if (ca) ca.textContent = ckAuto(); } renderDoc(); saveDraft(); return; }
      if (e.target.id && e.target.id.startsWith('f-')) sync();
    });
    $('form').addEventListener('change', (e) => { if (e.target.id === 'f-kyten') sync(); if (e.target.name === 'tt_pick') { if (e.target.value) $('f-tt_ht').value = e.target.value; else { $('f-tt_ht').value = ''; $('f-tt_ht').focus(); } sync(); } });
    // delete row (delegate)
    $('form').addEventListener('click', (e) => {
      const d = e.target.dataset;
      if (d.del === 'mac') { collect(); STATE.mac.splice(+d.i, 1); renderMac(); renderCk(); renderDoc(); saveDraft(); }
      if (d.del === 'ck') { collect(); STATE.ck.splice(+d.i, 1); renderCk(); renderDoc(); saveDraft(); }
    });
    $('btn-add-mac').onclick = () => { collect(); STATE.mac.push({ m: '', s: '10±2', cn: '', hd: '', gc: '' }); renderMac(); renderDoc(); saveDraft(); };
    $('btn-add-ck').onclick = () => { collect(); STATE.ck.push({ ng: '', cv: '', sdt: '', dg: '', gc: '' }); renderCk(); renderDoc(); saveDraft(); };
    $('btn-new').onclick = () => { if (confirm('Tạo phiếu mới? (phiếu hiện tại nên Lưu trước)')) { STATE = blank(); apply(); window.scrollTo(0, 0); } };
    $('btn-save').onclick = () => { saveToHistory(); loadCustomers(); alert('Đã lưu phiếu 🦐'); };
    $('btn-history').onclick = toggleHistory;
    $('btn-pdf').onclick = exportPDF;
    initBulk();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
