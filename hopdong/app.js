// MKTT App — Hợp Đồng Nguyên Tắc (bê tông trộn sẵn). Mẫu: HĐNT 1412.2026/HDNT/MKTT-TPT.
// Bản in sống: không chữ ký, không mộc.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const DRAFT_KEY = 'mktt-hopdong-draft';
  const HIST_KEY = 'mktt-hopdong-history';

  const FIELDS = ['f-date', 'f-abbr', 'f-no', 'f-b-name', 'f-b-title', 'f-b-role', 'f-b-rep', 'f-b-addr',
    'f-b-tax', 'f-b-acc', 'f-b-bank', 'f-project', 'f-site', 'f-area', 'f-pay', 'f-term',
    'f-a-rep', 'f-a-role', 'f-a-auth'];
  const DEFAULTS = {
    'f-b-title': 'Ông', 'f-b-role': 'Giám đốc', 'f-area': 'khu vực Long An cũ',
    'f-pay': 'Chuyển khoản', 'f-term': 'Thỏa thuận trong báo giá đi kèm.',
    'f-a-rep': 'Lê Thanh Tâm', 'f-a-role': 'Phó Tổng giám đốc',
    'f-a-auth': 'Theo giấy Uỷ quyền số: 1505/GUQ-MKTT/2025, ký ngày 15/05/2025',
  };
  let noTouched = false; // anh tự sửa số HĐ thì không ghi đè
  let abbrTouched = false;

  // ---------- tiện ích ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const noAccent = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  const pad = (n) => String(n).padStart(2, '0');
  function today() { const d = new Date(); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; }
  function parseDate(s) {
    const m = String(s || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m ? { d: pad(m[1]), m: pad(m[2]), y: m[3] } : null;
  }
  const STOP = new Set(('CONG TY TNHH CO PHAN CP MTV SX XD TM DV SAN XUAT XAY DUNG THUONG MAI DICH VU ' +
    'DAU TU DT KY THUAT KT VA TAP DOAN TONG CTY CT XNK XUAT NHAP KHAU VLXD VAT LIEU PT PHAT TRIEN BDS BAT DONG SAN').split(' '));
  function autoAbbr(name) {
    const words = noAccent(name).toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').replace(/\b(MOT THANH VIEN|TRACH NHIEM HUU HAN)\b/g, ' ').split(/\s+/).filter(Boolean);
    const core = words.filter((w) => !STOP.has(w));
    const use = (core.length ? core : words).slice(-4);
    return use.map((w) => w[0]).join('');
  }
  function autoNo() {
    const p = parseDate($('f-date').value);
    const ab = ($('f-abbr').value || '').trim().toUpperCase();
    if (!p) return '';
    return `${p.d}${p.m}.${p.y}/HDNT/MKTT${ab ? '-' + ab : ''}`;
  }
  function fileBase() {
    let n = noAccent($('f-b-name').value).toUpperCase();
    n = n.replace(/CONG TY/g, 'CTY').replace(/\b(TNHH|CO PHAN|MTV)\b/g, ' ').replace(/[^A-Z0-9]+/g, '');
    return 'HDNT_' + (n.slice(0, 40) || 'KHACH');
  }

  // ---------- trạng thái ----------
  function collect() { const o = {}; FIELDS.forEach((id) => { o[id] = $(id).value; }); o.noTouched = noTouched; o.abbrTouched = abbrTouched; return o; }
  function apply(o) {
    FIELDS.forEach((id) => { $(id).value = o && o[id] != null ? o[id] : (DEFAULTS[id] || ''); });
    noTouched = !!(o && o.noTouched); abbrTouched = !!(o && o.abbrTouched);
    if (!$('f-date').value) $('f-date').value = today();
    if (!noTouched) $('f-no').value = autoNo();
  }
  function saveDraft() { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(collect())); } catch (_) {} }
  function history() { try { return JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); } catch (_) { return []; } }
  function addHistory() {
    const s = collect(); if (!s['f-b-name']) return;
    const list = history().filter((h) => !(h['f-no'] === s['f-no'] && h['f-b-name'] === s['f-b-name']));
    list.unshift(Object.assign({ savedAt: Date.now() }, s));
    try { localStorage.setItem(HIST_KEY, JSON.stringify(list.slice(0, 40))); } catch (_) {}
  }

  // ---------- văn bản hợp đồng ----------
  const v = (id, ph) => { const t = ($(id).value || '').trim(); return t ? esc(t) : `<span class="empty">${esc(ph || '……………')}</span>`; };
  const vu = (id, ph) => { const t = ($(id).value || '').trim(); return t ? esc(t.toUpperCase()) : `<span class="empty">${esc(ph || '……………')}</span>`; };
  const opt = (id) => esc(($(id).value || '').trim());

  function buildDoc() {
    const p = parseDate($('f-date').value) || { d: '…', m: '…', y: '……' };
    const bRole = ($('f-b-role').value || 'Giám đốc').trim();
    const aRole = ($('f-a-role').value || 'Phó Tổng giám đốc').trim();
    const row = (k, val) => `<tr><td class="k">${k}</td><td>: ${val}</td></tr>`;
    return `
<p class="nation">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
<p class="motto"><span>Độc lập - Tự do - Hạnh phúc</span></p>
<p class="title">HỢP ĐỒNG NGUYÊN TẮC</p>
<p class="no">Số: ${v('f-no')}</p>
<div class="base">
<p>- Căn cứ Luật Xây dựng số 50/2014/QH13 ngày 18/6/2014 của Quốc Hội khóa XIII nước Cộng Hòa Xã Hội Chủ Nghĩa Việt Nam, kỳ họp thứ 7 Luật số 62/2020/QH14 ngày 17/6/2020 của Quốc hội sửa đổi, bổ sung một số điều của Luật Xây dựng;</p>
<p>- Căn cứ Luật Thương mại số 36/2005/QH11 ngày 14/6/2005 của Quốc hội nước Cộng hòa xã hội chủ nghĩa Việt Nam, có hiệu lực thi hành từ ngày 01/01/2006;</p>
<p>- Căn cứ Luật Dân Sự số: 91/2015/QH13 ngày 24/11/2015 của Quốc Hội nước Cộng Hòa Xã Hội Chủ Nghĩa Việt Nam;</p>
<p>- Căn cứ Nghị định số 37/2015/NĐ-CP ngày 22/4/2015 của Chính phủ quy định chi tiết về hợp đồng xây dựng;</p>
<p>- Căn cứ Nghị định số 06/2021/NĐ-CP ngày 26/01/2021 và Thông tư số 10/2021/TT-BXD có hiệu lực từ ngày 15/10/2021 về quản lý chất lượng và bảo trì công trình xây dựng;</p>
<p>- Căn cứ nhu cầu, khả năng của 2 bên;</p>
</div>
<p>Hôm nay, ngày ${p.d} tháng ${p.m} năm ${p.y}, chúng tôi gồm:</p>
<p class="b">Đại diện Bên Bán (BÊN A): CÔNG TY TNHH BÊ TÔNG MÊ KÔNG THƯƠNG TÍN</p>
<table class="party">
${row('Đại diện', `Ông ${v('f-a-rep')}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Chức vụ: ${esc(aRole)}`)}
${opt('f-a-auth') ? `<tr><td class="k"></td><td>&nbsp;&nbsp;(${opt('f-a-auth')})</td></tr>` : ''}
${row('Địa chỉ', '26/7A Chánh Hưng, Xã Nhà Bè, TP.HCM')}
${row('Tài khoản số', '260832679')}
${row('Mở tại', 'Ngân Hàng TMCP Á Châu – CN Đông Sài Gòn')}
${row('Mã số thuế', '0314833098')}
</table>
<p class="b">Đại diện Bên Mua (BÊN B): ${vu('f-b-name', 'TÊN CÔNG TY BÊN B')}</p>
<table class="party">
${row('Đại diện', `${esc($('f-b-title').value)} ${v('f-b-rep')}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Chức vụ: ${esc(bRole)}`)}
${row('Địa chỉ', v('f-b-addr'))}
${row('Tài khoản số', opt('f-b-acc') + (opt('f-b-bank') ? ` &nbsp;– Mở tại: ${opt('f-b-bank')}` : ''))}
${row('Mã số thuế', v('f-b-tax'))}
${row('Dự án', vu('f-project'))}
${row('Địa điểm', v('f-site'))}
</table>
<p>Hai bên đã thoả thuận và đi đến ký kết hợp đồng nguyên tắc về việc mua bán vật tư như sau:</p>
<h3>ĐIỀU 1. HÀNG HÓA – GIÁ CẢ – PHƯƠNG THỨC GIAO NHẬN</h3>
<p class="b">1.1. Hàng hóa:</p>
<p>- Bên A nhận cung cấp bê tông trộn sẵn theo yêu cầu của Bên B (TCVN) với quy cách như sau:</p>
<p class="ind">• Bê tông: M150, M200, M250, M300, M350…</p>
<p class="ind">• Phụ gia: Chống thấm B4, B6, B8, B10, B12; Đông kết nhanh R7, R14, R28,…</p>
<p class="b">1.2. Giá cả - Khối lượng:</p>
<p>- Đơn giá vật tư căn cứ tại thời điểm đặt hàng của Bên B và được hai bên thỏa thuận theo từng đơn đặt hàng hoặc báo giá.</p>
<p>- Khối lượng cụ thể được thể hiện theo đơn đặt hàng của từng Dự án.</p>
<p class="b">1.3. Phương thức giao nhận:</p>
<p>- Bê tông trộn sẵn sẽ được phục vụ cho các công trình của Bên B tại địa điểm do Bên B chỉ định trong ${v('f-area')}.</p>
<p>- Bê tông cung cấp được vận chuyển bằng xe chuyên dùng và được niêm chì cửa xả ngay khi xuất xưởng. Bên B sẽ kiểm tra trước khi đồng ý ký tiếp nhận trên phiếu giao hàng và có quyền từ chối tiếp nhận nếu cửa xả bê tông không có hoặc bị bẻ gãy niêm chì.</p>
<div class="keep">
<h3>ĐIỀU 2. GIÁ TRỊ HỢP ĐỒNG VÀ HÌNH THỨC THANH TOÁN</h3>
<p>- Hình thức thanh toán: ${v('f-pay')}</p>
<p>- Thời hạn thanh toán: ${v('f-term')}</p>
</div>
<div class="keep">
<h3>ĐIỀU 3. THỜI GIAN - ĐỊA ĐIỂM VÀ TIẾN ĐỘ GIAO HÀNG</h3>
<p>1. Địa điểm giao hàng: Tại chân công trình do Bên B yêu cầu.</p>
<p>2. Tiến độ thực hiện: Thời gian cụ thể sẽ căn cứ vào yêu cầu của Bên B theo từng đơn hàng sau khi hai bên thỏa thuận và thống nhất.</p>
</div>
<h3>ĐIỀU 4. TRÁCH NHIỆM CỦA CÁC BÊN</h3>
<div class="keep">
<p class="b">4.1. Trách nhiệm của Bên B</p>
<p>- Bên B chịu trách nhiệm thanh toán theo Điều 2 của hợp đồng.</p>
<p>- Chuẩn bị mọi điều kiện cho phương tiện của Bên A ra vào công trường thuận lợi, nhanh chóng. Thông báo nhu cầu cấp hàng cho Bên A trước 02 ngày.</p>
<p>- Cử cán bộ hướng dẫn, theo dõi và xác nhận khối lượng từng loại hàng. Đồng thời kết hợp với Bên A giải quyết những vướng mắc phát sinh tại hiện trường thi công.</p>
</div>
<div class="keep">
<p class="b">4.2. Trách nhiệm của Bên A</p>
<p>- Cung cấp vật tư phải đảm bảo chất lượng, chủng loại theo tiêu chuẩn Hồ sơ thiết kế, yêu cầu của Bên B trong quá trình thi công xây dựng công trình trên.</p>
<p>- Bên A cung cấp đầy đủ hồ sơ theo yêu cầu của Bên B:</p>
<p class="ind">+ Giấy phép đăng ký kinh doanh;</p>
<p class="ind">+ Hồ sơ năng lực của doanh nghiệp;</p>
<p>- Bên A phải cử người cùng với Bên B tiến hành giao nhận vật tư tại công trường của Bên B.</p>
<p>- Cung cấp hàng hoá đúng chủng loại, kịp thời đảm bảo không ảnh hưởng đến tiến độ của Bên B.</p>
</div>
<div class="keep">
<h3>ĐIỀU 5. ĐIỀU KHOẢN CHUNG</h3>
<p>- Hai bên cam kết thực hiện đúng những điều khoản đã ký trong hợp đồng. Bên nào vi phạm sẽ hoàn toàn chịu trách nhiệm và bồi thường các tổn thất do bên đó gây ra.</p>
<p>- Trong quá trình thực hiện nếu có vướng mắc hai bên sẽ thông báo cho nhau và cùng bàn bạc giải quyết trên tinh thần hợp tác đôi bên cùng có lợi. Mọi sửa đổi bổ sung phải được hai bên thống nhất bằng văn bản mới có hiệu lực thi hành. Trường hợp hai bên không thống nhất được sẽ đưa ra Tòa án có thẩm quyền giải quyết. Phán quyết của Tòa án là quyết định cuối cùng buộc hai bên có trách nhiệm thi hành. Bên nào thua kiện sẽ phải chịu toàn bộ án phí.</p>
<p>- Hợp đồng được lập thành 02 bản có giá trị pháp lý như nhau, mỗi bên giữ 01 bản./.</p>
</div>
<div class="sign">
  <div>ĐẠI DIỆN BÊN B<br>${esc(bRole.toUpperCase())}<div class="gap"></div>${v('f-b-rep')}</div>
  <div>ĐẠI DIỆN BÊN A<br>${esc(aRole.toUpperCase())}<div class="gap"></div>${v('f-a-rep')}</div>
</div>`;
  }

  function render() {
    $('quote').innerHTML = buildDoc();
    fitPreview();
  }
  function fitPreview() {
    const wrap = $('preview-wrap'), q = $('quote');
    const avail = wrap.clientWidth - 8;
    const full = q.offsetWidth || 794;
    const s = Math.min(1, avail / full);
    wrap.style.setProperty('--pv-scale', String(s));
    wrap.style.height = (q.offsetHeight * s + 14) + 'px';
  }

  // ---------- kiểm thiếu ----------
  function missing() {
    const need = [['f-b-name', 'Tên công ty Bên B'], ['f-b-rep', 'Người đại diện Bên B'], ['f-b-addr', 'Địa chỉ Bên B'],
      ['f-b-tax', 'Mã số thuế Bên B'], ['f-no', 'Số hợp đồng'], ['f-date', 'Ngày ký']];
    return need.filter(([id]) => !($(id).value || '').trim()).map(([, l]) => l);
  }
  function confirmMissing() {
    const m = missing();
    return !m.length || confirm('Còn thiếu: ' + m.join(', ') + '.\nVẫn xuất file?');
  }

  // ---------- PDF ----------
  async function exportPDF(mode) {
    if (!confirmMissing()) return;
    if (typeof html2pdf === 'undefined') { alert('Chưa tải được bộ tạo PDF. Kiểm tra mạng rồi thử lại.'); return; }
    const sharing = mode === 'share';
    const btn = sharing ? $('btn-share') : $('btn-pdf');
    const old = btn.textContent; btn.classList.add('busy'); btn.textContent = '⏳ Đang tạo...';
    addHistory();
    // Dựng một bản riêng cho PDF (không nằm trong khung xem trước bị thu nhỏ/căn giữa)
    const src = document.createElement('div');
    src.className = 'doc pdf-src';
    src.style.cssText = 'width:175mm;background:#fff;padding:0;margin:0;';
    src.innerHTML = buildDoc().replace(/<span class="empty">([^<]*)<\/span>/g, '$1');
    const filename = fileBase() + '.pdf';
    const optn = {
      margin: [15, 20, 15, 15], // trên, trái, dưới, phải (mm)
      filename,
      image: { type: 'jpeg', quality: 0.95 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', scrollX: 0, scrollY: 0, windowWidth: 661 } /* = 175mm; lớn hơn thì html2pdf căn giữa làm lệch phải */,
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait', compress: true },
      pagebreak: { mode: ['css', 'legacy'], avoid: ['.keep', '.sign', 'p', 'tr', 'h3'] },
    };
    let blob = null;
    try {
      try { window.scrollTo(0, 0); } catch (_) {}
      if (sharing) blob = await html2pdf().set(optn).from(src).outputPdf('blob');
      else await html2pdf().set(optn).from(src).save();
    } catch (err) {
      alert('Lỗi tạo PDF: ' + (err && err.message ? err.message : err));
    } finally {
      btn.classList.remove('busy'); btn.textContent = old;
    }
    if (sharing && blob) await shareFile(blob, filename, 'application/pdf');
  }

  // ---------- Word (.doc) để sửa tiếp ----------
  function exportWord() {
    if (!confirmMissing()) return;
    addHistory();
    const css = `body{font-family:"Times New Roman",serif;font-size:12.5pt;line-height:1.38;text-align:justify}
p{margin:0 0 3pt}.nation,.motto,.title,.no{text-align:center;font-weight:bold;margin:0}.title{font-size:15pt;margin-top:14pt}
.no{font-weight:normal;font-style:italic;margin-bottom:10pt}.base p{font-style:italic}.b{font-weight:bold}h3{font-size:12.5pt;margin:8pt 0 3pt}
.ind{margin-left:28pt}table.party{border-collapse:collapse;width:100%}table.party td{vertical-align:top;padding:0 0 2pt}td.k{width:85pt}
table.sign td{text-align:center;font-weight:bold;width:50%;vertical-align:top}`;
    const body = buildDoc()
      .replace(/<span class="empty">[^<]*<\/span>/g, '……………')
      .replace(/<div class="sign">[\s\S]*$/, '');
    const bRole = esc(($('f-b-role').value || 'Giám đốc').trim().toUpperCase());
    const aRole = esc(($('f-a-role').value || 'Phó Tổng giám đốc').trim().toUpperCase());
    const sign = `<br><table class="sign" width="100%"><tr><td>ĐẠI DIỆN BÊN B<br>${bRole}<br><br><br><br><br><br>${opt('f-b-rep')}</td>
<td>ĐẠI DIỆN BÊN A<br>${aRole}<br><br><br><br><br><br>${opt('f-a-rep')}</td></tr></table>`;
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8">
<style>@page{size:21cm 29.7cm;margin:1.5cm 1.5cm 1.5cm 2cm}${css}</style></head><body>${body}${sign}</body></html>`;
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    const filename = fileBase() + '.doc';
    if (isMobile() && navigator.canShare) shareFile(blob, filename, 'application/msword');
    else downloadBlob(blob, filename);
  }

  // ---------- chia sẻ / tải ----------
  const isMobile = () => /iPhone|iPad|Android/i.test(navigator.userAgent);
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  async function shareFile(blob, filename, type) {
    const file = new File([blob], filename, { type });
    const data = { files: [file], title: filename };
    if (!navigator.canShare || !navigator.canShare(data)) { downloadBlob(blob, filename); return; }
    try { await navigator.share(data); }
    catch (e) {
      if (e && e.name === 'AbortError') return;
      // iOS đòi thao tác mới của người dùng: hiện nút bấm lại
      if (confirm('File đã tạo xong: ' + filename + '\nBấm OK để gửi.')) {
        try { await navigator.share(data); } catch (_) { downloadBlob(blob, filename); }
      } else downloadBlob(blob, filename);
    }
  }

  // ---------- lịch sử ----------
  function showHistory() {
    const panel = $('history-panel');
    if (!panel.hidden) { panel.hidden = true; return; }
    const list = history();
    panel.innerHTML = list.length ? list.map((h, i) => `<div class="h-item"><div class="h-main" data-i="${i}">
      <div><b>${esc(h['f-b-name'] || '(chưa tên)')}</b></div>
      <div class="h-sub">${esc(h['f-no'] || '')} · ${esc(h['f-project'] || '')}</div></div>
      <button type="button" data-del="${i}">✕</button></div>`).join('') : '<div class="h-sub" style="padding:8px">Chưa có hợp đồng nào.</div>';
    panel.hidden = false;
  }
  $('history-panel').addEventListener('click', (e) => {
    const list = history();
    const del = e.target.closest('[data-del]');
    if (del) { list.splice(+del.dataset.del, 1); localStorage.setItem(HIST_KEY, JSON.stringify(list)); $('history-panel').hidden = true; showHistory(); return; }
    const it = e.target.closest('[data-i]');
    if (it) { apply(list[+it.dataset.i]); $('history-panel').hidden = true; saveDraft(); render(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  });

  // ---------- sự kiện ----------
  $('form').addEventListener('input', (e) => {
    const id = e.target.id;
    if (id === 'f-no') noTouched = !!e.target.value.trim() && e.target.value !== autoNo();
    if (id === 'f-abbr') abbrTouched = !!e.target.value.trim();
    if (id === 'f-b-name' && !abbrTouched) $('f-abbr').value = autoAbbr(e.target.value);
    if (id === 'f-date') {
      let d = e.target.value.replace(/\D/g, '').slice(0, 8);
      if (d.length > 4) d = d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4);
      else if (d.length > 2) d = d.slice(0, 2) + '/' + d.slice(2);
      e.target.value = d;
    }
    if (!noTouched && id !== 'f-no') $('f-no').value = autoNo();
    saveDraft(); render();
  });
  $('form').addEventListener('change', () => { saveDraft(); render(); });
  $('btn-no-auto').addEventListener('click', () => { noTouched = false; $('f-no').value = autoNo(); saveDraft(); render(); });
  $('btn-new').addEventListener('click', () => {
    if (!confirm('Xoá form để tạo hợp đồng mới?')) return;
    apply(null); saveDraft(); render();
  });
  $('btn-history').addEventListener('click', showHistory);
  $('btn-pdf').addEventListener('click', () => exportPDF('save'));
  $('btn-share').addEventListener('click', () => exportPDF('share'));
  $('btn-word').addEventListener('click', exportWord);
  window.addEventListener('resize', fitPreview);

  let draft = null; try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (_) {}
  apply(draft); render();
  window.__hd = { autoAbbr, autoNo, buildDoc, exportWord, exportPDF };
})();
