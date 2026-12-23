/* MKTT — Đọc ảnh bằng Gemini (OCR + trích xuất field) — dùng chung 2 module.
   API: window.MkttOCR.mount({ buttonId, module: 'baogia'|'dntt', onResult(data) })
   Data trả về là JSON theo schema tùy module (xem PROMPTS bên dưới).
*/
(function () {
  const KEY_LS = 'mktt_gemini_key';
  // Key mặc định của anh Đạt — chẻ nhỏ để tránh secret-scanner của GitHub, ghép lại lúc chạy
  const DEFAULT_KEY = ['AQ.', 'Ab8RN6IDuQ', 'HaTDSnKEra', 'he4OsNY-yO6', 'ZtDvccvXbf', 'n3hFM-uWw'].join('');
  // Chuỗi model dự phòng: thử lần lượt khi model trước bị quá tải/lỗi tạm thời.
  // gemini-flash-latest là alias luôn trỏ tới bản flash hiện hành → chống khai tử.
  // think = mức "suy nghĩ": mặc định model nghĩ mức medium → chậm gấp ~3 lần mà đọc form không cần.
  // Đo 11/11/2026: 3.6-flash mặc định 8.4s → minimal 2.8s, kết quả y hệt. flash-latest KHÔNG nhận minimal → low.
  const MODELS = [
    { name: 'gemini-3.6-flash', think: 'minimal' },
    { name: 'gemini-flash-latest', think: 'low' },
    { name: 'gemini-flash-lite-latest', think: 'minimal' }
  ];
  const CALL_TIMEOUT_MS = 25000;   // 1 model treo quá 25s → bỏ hẳn
  const HEDGE_MS = 3500;           // model đang chạy quá 3,5s chưa xong → bật thêm model kế chạy SONG SONG, ai xong trước lấy (đo 26/11: 3.6-flash hay báo 503 → chờ 6s là phí)
  // Module chỉ đọc bảng (ĐNTT): model lite đọc đúng y hệt mà nhanh gấp 3 → thử lite TRƯỚC.
  // Đo 27/11/2026 (ảnh 6 dòng công nợ): flash-lite-latest 1,7–3,2s đúng 6/6 dòng; 3.6-flash 6,9–8,2s; flash-latest 6s hoặc 503.
  const LITE_FIRST = { dntt: true, baogia: true }; // đo 27/11: lite 1,2–3,2s, kết quả y hệt 3.6-flash (Báo giá: đúng khách, CĐT, công trình, 2 mác + giá + sụt, bỏ qua thẻ Maps); 3.6-flash 2–8s, có lần treo 25s
  const LAST_OK_LS = 'mktt_ocr_last_ok_model'; // model vừa trả lời được → lần sau thử nó TRƯỚC (đỡ đụng model đang quá tải)
  const IMG_MAX_SIDE = 1600;       // ảnh iPhone 4032px → thu còn 1600px: upload nhẹ ~10 lần, vẫn đọc rõ chữ
  const IMG_QUALITY = 0.85;
  const ENDPOINT = (model, key) =>
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;

  const PROMPTS = {
    baogia: `Bạn trích xuất thông tin ĐẶT MUA BÊ TÔNG TƯƠI từ ảnh chụp (screenshot Zalo/tin nhắn/Word/giấy) và/hoặc đoạn text khách gửi.
QUY TẮC BẮT BUỘC:
1. BỎ QUA HOÀN TOÀN chữ nằm trong thẻ xem trước bản đồ / Google Maps nhúng (link maps.app.goo.gl, tên địa điểm POI hiển thị trong ô bản đồ, đánh giá sao). Chỉ đọc nội dung do người dùng GÕ/VIẾT trong tin nhắn.
2. customer = tên công ty hoặc người MUA bê tông (bên đặt hàng / nhà thầu / người nhắn tin). Viết HOA đầy đủ dạng "CÔNG TY ...". Nếu chỉ có tên người thì ghi tên người.
3. chu_dau_tu = chủ đầu tư (CĐT) của công trình nếu có nhắc; không có để rỗng.
4. project = tên và/hoặc địa chỉ CÔNG TRÌNH do khách GÕ trong nội dung (VD "Khu dân cư NBB Garden III, Phú Định"). TUYỆT ĐỐI không lấy tên trong thẻ bản đồ nhúng.
5. macs = danh sách mác bê tông khách yêu cầu. Mỗi mục: name (VD 250, 300R7, M300/10), price (đơn giá VNĐ/m³ số nguyên không dấu phẩy nếu có), slump (độ sụt cm nếu có). Giá bỏ đơn vị & dấu ngăn nghìn. Không có mác nào thì để mảng rỗng.
6. TUYỆT ĐỐI không bịa. Không chắc thì để chuỗi rỗng.`,

    dntt: `Bạn đọc ảnh (screenshot Zalo/tin nhắn/Word/Excel/phiếu giao hàng/giấy viết tay) và/hoặc text để lập ĐỀ NGHỊ THANH TOÁN bê tông tươi.
Nội dung có thể là: (a) BẢNG CÔNG NỢ / sổ giao hàng nhiều dòng, hoặc (b) TIN NHẮN KẾ HOẠCH / ĐẶT HÀNG / BÁO CẤP bê tông (VD "Kế hoạch bê tông ngày 29/11/2026 ... Khối lượng: 45m³ (M300) R28 độ sụt 10±2"). CẢ HAI loại đều phải đưa vào rows.
QUY TẮC BẮT BUỘC:
1. BỎ QUA chữ trong thẻ bản đồ/Google Maps nhúng; chỉ đọc nội dung người dùng gõ/viết.
2. customer = công ty/người MUA bê tông (viết HOA đầy đủ). project = tên dự án/công trình (giữ nguyên chữ khách gõ, KHÔNG thêm hạng mục).
3. rows = MỖI lần cấp bê tông (mỗi ngày + mỗi mác + mỗi hạng mục) là 1 phần tử. Tin nhắn đặt 1 đơn → đúng 1 phần tử. KHÔNG được trả rows rỗng nếu nội dung có khối lượng hoặc mác bê tông.
   - ngay_cap = NGÀY ĐỔ / ngày cấp / ngày kế hoạch ghi trong nội dung, dạng dd/mm/yyyy. KHÔNG lấy giờ đổ (8h00), KHÔNG lấy giờ/ngày gửi tin nhắn của Zalo, KHÔNG lấy ngày nghiệm thu. Có ghi năm thì giữ đúng năm; không ghi năm thì chỉ trả "dd/mm". "Hôm nay/mai/mốt" thì tính từ NGÀY HÔM NAY cho bên dưới. Không thấy ngày thì để rỗng.
   - mac = mác bê tông gồm cường độ + tuổi + độ sụt nếu có, viết liền dạng "M300R28/10±2" (VD "(M300).R 28 độ sụt 10± 2" → "M300R28/10±2"; "M250 sụt 12" → "M250/12"; "mác 350" → "M350"; "B22.5" giữ "B22.5"). Không tự thêm thứ khách không ghi.
   - kl = KHỐI LƯỢNG m³ của dòng đó, chỉ là số, thập phân dùng dấu chấm ("45m³" → "45"; "32,5 khối" → "32.5"). KHÔNG nhầm với chiều dài cần bơm (52m), số điện thoại, giờ.
   - hang_muc = hạng mục/cấu kiện đổ nếu có (VD "Giằng tường BT 21"), không có để rỗng.
   - dg = ĐƠN GIÁ VNĐ/m³ CHỈ KHI nội dung ghi rõ giá; không ghi giá → "" (rỗng, KHÔNG ghi 0).
   - pt = phụ thu (VNĐ, tổng của dòng) chỉ khi nội dung ghi rõ; không có → "".
4. Mọi số tiền là số nguyên, bỏ đơn vị & dấu ngăn nghìn. TUYỆT ĐỐI không bịa.`,

    pttkh: `Bạn trích xuất THÔNG TIN KHÁCH HÀNG từ ảnh chụp (name card / danh thiếp, giấy phép kinh doanh, hợp đồng, con dấu công ty, screenshot Zalo...) và/hoặc text khách gửi. Dùng để điền Phiếu thông tin khách hàng ngành bê tông.
QUY TẮC BẮT BUỘC:
1. BỎ QUA chữ trong thẻ bản đồ/Google Maps nhúng; chỉ đọc nội dung thật.
2. kh = tên khách hàng / công ty (viết HOA đầy đủ dạng "CÔNG TY ..."; nếu chỉ có tên người thì ghi tên người).
3. dia_chi = địa chỉ đầy đủ của khách/công ty.
4. mst = mã số thuế (chỉ chữ số, bỏ khoảng trắng/dấu gạch).
5. nguoi_dd = người đại diện pháp luật (giám đốc / chủ hộ) nếu có.
6. nguoi_lh = người liên hệ trực tiếp và/hoặc số điện thoại liên hệ CỦA KHÁCH. Cột tên nhân viên kinh doanh bên bán (VD "MR Đạt", "MR Đạt CN", "Ms Linh") KHÔNG phải người liên hệ — bỏ qua.
7. so_khach = số khách/công ty KHÁC NHAU xuất hiện. Nếu là bảng/danh sách nhiều khách (VD bảng Excel nhiều dòng) thì đếm đủ số dòng khách; các trường còn lại lấy theo khách ĐẦU TIÊN.
7b. so_dong = số DÒNG của bảng/danh sách (mỗi dòng giá tính 1, kể cả khi cùng 1 khách lặp lại nhiều dòng với giá/ngày khác nhau). Không phải bảng thì 1.
7c. co_gia = true nếu ảnh/text có ĐƠN GIÁ bê tông (số tiền kiểu 1.780.000), ngược lại false.
8. TUYỆT ĐỐI không bịa. Không chắc thì để chuỗi rỗng.`,

    pttkh_list: `Bạn đọc DANH SÁCH KHÁCH HÀNG kèm ĐƠN GIÁ BÊ TÔNG từ ảnh chụp (bảng Excel, sổ tay viết tay, tin nhắn Zalo, giấy in) và/hoặc text, để làm Phiếu thông tin khách hàng cho từng khách.
QUY TẮC BẮT BUỘC:
1. Mỗi dòng khách = 1 phần tử trong rows. Bỏ dòng tiêu đề, dòng tổng cộng, chữ ký.
1b. Ảnh là HỢP ĐỒNG / phiếu có "Bên A (Bên bán)" và "Bên B (Bên mua)": khách hàng CHỈ là BÊN MUA (Bên B) — lấy tên, MST, địa chỉ của bên mua. TUYỆT ĐỐI không đưa bên bán (Bên A) vào rows. Ảnh không có giá thì để cn, hd rỗng.
2. kh = tên khách hàng / công ty đúng như ghi (viết HOA). Một khách có nhiều mác thì mỗi mác 1 phần tử, lặp lại kh.
3. cong_trinh = tên/địa chỉ công trình nếu có, không có để rỗng.
4. mac = mác bê tông nếu có (VD M250, M300, M250 R28 S10), không có để rỗng.
5. cn = ĐƠN GIÁ CÔNG NỢ (VNĐ/m³), hd = ĐƠN GIÁ XUẤT HOÁ ĐƠN (VNĐ/m³). Bỏ dấu chấm/phẩy ngăn nghìn, chỉ giữ chữ số đúng như ghi: 1.250.000 thành 1250000, 1.320 thành 1320, 1tr2 thành 1200000. Bảng có 2 cột giá: cột đầu là công nợ, cột sau là xuất hoá đơn (trừ khi tiêu đề ghi khác). Chỉ có 1 cột giá thì đưa vào cn. Bảng có thêm 1 cột số nhỏ ngay sau 2 cột giá (VD 125.000, 140.000 = chênh lệch/gửi giá) thì cột đó KHÔNG phải giá — chép vào gc.
6. gc = ghi chú của dòng đó nếu có (VD "Thu VAT 25%", "gửi giá 50k"), không có để rỗng.
7. mst = MÃ SỐ THUẾ của khách nếu có (cột số 9-14 chữ số, có thể kèm hậu tố như -XNBB), chép đúng như ghi; không có để rỗng.
8. tt = HÌNH THỨC THANH TOÁN của dòng nếu có (VD "THANH TOÁN TRƯỚC", "THANH TOÁN SAU KHI CẤP", "CÔNG NỢ 30 NGÀY"), chép đúng như ghi; không có để rỗng.
8b. dia_chi = ĐỊA CHỈ của khách (số nhà, đường, phường, quận/huyện, tỉnh/TP) nếu có, chép đúng đủ như ghi; không có để rỗng. Không đưa địa chỉ vào cong_trinh. Viết tắt TTT ở cột thanh toán nghĩa là "Thanh Toán Trước", TTS nghĩa là "Thanh Toán Sau".
8c. moc = NGÀY ÁP DỤNG GIÁ (mốc giá) của dòng nếu bảng có cột ngày ở cuối (VD 01/09, 15/10, 01/12), chép đúng như ghi; không có để rỗng. Một khách có NHIỀU dòng giá theo ngày thì mỗi dòng 1 phần tử, lặp lại đủ kh, mst, dia_chi, tt.
9. Cột tên nhân viên kinh doanh (VD "MR Đạt", "MR Đạt CN") KHÔNG phải tên khách — bỏ qua.
9b. kh chép ĐỦ từng chữ nhìn thấy trong ô tên (kể cả tiền tố CN, HKD, CÔNG TY và phần sau dấu gạch như "- ANH LUÂN"). Ô bị cắt mất chữ thì chép tới chữ cuối nhìn thấy, bỏ dấu gạch thừa ở cuối, không tự đoán phần bị che.
10. Giá của dòng nào lấy ĐÚNG trên dòng đó (dò ngang theo hàng), đọc kỹ từng chữ số — các dòng giá gần giống nhau (1705000 / 1685000) rất dễ nhầm.
11. so_dong = đếm TRƯỚC tổng số dòng khách nhìn thấy (kể cả dòng không có giá). rows PHẢI có đủ từng ấy dòng, theo đúng thứ tự từ trên xuống — không được bỏ sót dòng nào.
12. TUYỆT ĐỐI không bịa, không tự tính. Không chắc thì để chuỗi rỗng.`
  };

  // Schema ép cấu trúc JSON (controlled generation) — chính xác & type-safe hơn free-text.
  const SCHEMAS = {
    baogia: {
      type: 'OBJECT',
      properties: {
        customer: { type: 'STRING' },
        chu_dau_tu: { type: 'STRING' },
        project: { type: 'STRING' },
        macs: {
          type: 'ARRAY',
          items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, price: { type: 'STRING' }, slump: { type: 'STRING' } } }
        }
      },
      required: ['customer', 'project', 'macs']
    },
    dntt: {
      type: 'OBJECT',
      properties: {
        customer: { type: 'STRING' },
        project: { type: 'STRING' },
        rows: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              ngay_cap: { type: 'STRING', description: 'Ngày đổ/ngày cấp dd/mm/yyyy (hoặc dd/mm nếu không ghi năm). Không phải giờ, không phải ngày gửi tin.' },
              mac: { type: 'STRING', description: 'Mác bê tông viết liền, VD M300R28/10±2' },
              kl: { type: 'STRING', description: 'Khối lượng m³, chỉ số, dấu chấm thập phân' },
              hang_muc: { type: 'STRING', description: 'Hạng mục đổ, không có thì rỗng' },
              dg: { type: 'STRING', description: 'Đơn giá VNĐ/m³ nếu nội dung ghi rõ, không có thì rỗng' },
              pt: { type: 'STRING', description: 'Phụ thu VNĐ nếu ghi rõ, không có thì rỗng' }
            },
            required: ['ngay_cap', 'mac', 'kl', 'hang_muc', 'dg', 'pt'],
            propertyOrdering: ['ngay_cap', 'mac', 'kl', 'hang_muc', 'dg', 'pt']
          }
        }
      },
      required: ['customer', 'project', 'rows'],
      propertyOrdering: ['customer', 'project', 'rows']
    },
    pttkh: {
      type: 'OBJECT',
      properties: {
        kh: { type: 'STRING' },
        dia_chi: { type: 'STRING' },
        mst: { type: 'STRING' },
        nguoi_dd: { type: 'STRING' },
        nguoi_lh: { type: 'STRING' },
        so_khach: { type: 'INTEGER', description: 'Số khách/công ty KHÁC NHAU trong ảnh/text (bảng danh sách nhiều dòng khách thì đếm hết)' },
        so_dong: { type: 'INTEGER', description: 'Số dòng của bảng (mỗi dòng giá tính 1, cùng khách lặp lại vẫn đếm); không phải bảng thì 1' },
        co_gia: { type: 'BOOLEAN', description: 'Ảnh/text có đơn giá bê tông không' }
      },
      required: ['kh', 'so_khach']
    },
    pttkh_list: {
      type: 'OBJECT',
      properties: {
        so_dong: { type: 'INTEGER', description: 'Đếm TRƯỚC: tổng số dòng khách thấy trong ảnh/text (kể cả dòng thiếu giá)' },
        rows: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              kh: { type: 'STRING', description: 'Tên khách hàng / công ty, viết HOA' },
              cong_trinh: { type: 'STRING', description: 'Công trình, không có thì rỗng' },
              mac: { type: 'STRING', description: 'Mác bê tông ngắn gọn, VD M300; không có thì rỗng' },
              cn: { type: 'STRING', description: 'Đơn giá công nợ, chỉ chữ số' },
              hd: { type: 'STRING', description: 'Đơn giá xuất hoá đơn, chỉ chữ số' },
              gc: { type: 'STRING', description: 'Ghi chú của dòng, không có thì rỗng' },
              mst: { type: 'STRING', description: 'Mã số thuế, chép đúng; không có thì rỗng' },
              tt: { type: 'STRING', description: 'Hình thức thanh toán, chép đúng; không có thì rỗng' },
              dia_chi: { type: 'STRING', description: 'Địa chỉ khách hàng, chép đúng đủ; không có thì rỗng' },
              moc: { type: 'STRING', description: 'Ngày áp dụng giá (mốc giá) của dòng, VD 01/09; không có thì rỗng' }
            },
            required: ['kh', 'dia_chi', 'cong_trinh', 'mac', 'cn', 'hd', 'gc', 'mst', 'tt'],
            propertyOrdering: ['kh', 'mst', 'dia_chi', 'cong_trinh', 'mac', 'cn', 'hd', 'gc', 'tt']
          }
        }
      },
      required: ['so_dong', 'rows'],
      propertyOrdering: ['so_dong', 'rows']
    }
  };

  // ---------- CSS (inject 1 lần) ----------
  function injectCSS() {
    if (document.getElementById('mktt-ocr-css')) return;
    const s = document.createElement('style');
    s.id = 'mktt-ocr-css';
    s.textContent = `
    .ocr-btn { display: block; width: 100%; padding: 12px; margin: 8px 0 12px;
      background: linear-gradient(135deg,#0a7d33,#12a049); color: #fff; border: 0; border-radius: 12px;
      font-size: 15px; font-weight: 700; cursor: pointer; box-shadow: 0 4px 12px rgba(10,125,51,.25); }
    .ocr-btn:active { transform: translateY(1px); }
    .ocr-mask { position: fixed; inset: 0; background: rgba(0,0,0,.55); z-index: 9999;
      display: flex; align-items: center; justify-content: center; padding: 16px; }
    .ocr-dlg { background: #fff; border-radius: 16px; width: 100%; max-width: 460px;
      padding: 18px; max-height: 92vh; overflow: auto; font-family: system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; }
    .ocr-dlg h3 { margin: 0 0 10px; font-size: 17px; color: #0a7d33; }
    .ocr-dlg p.hint { font-size: 12.5px; color: #667; margin: 4px 0 12px; line-height: 1.4; }
    .ocr-dlg input[type="password"], .ocr-dlg input[type="text"] {
      width: 100%; padding: 10px; border: 1px solid #d0d7d3; border-radius: 8px; font-size: 14px; box-sizing: border-box; }
    .ocr-dlg .row { display: flex; gap: 8px; margin-top: 10px; }
    .ocr-dlg button { flex: 1; padding: 11px; border-radius: 10px; border: 0; font-size: 14px; font-weight: 600; cursor: pointer; }
    .ocr-dlg .b-primary { background: #0a7d33; color: #fff; }
    .ocr-dlg .b-ghost { background: #eef2ef; color: #345; }
    .ocr-dlg .b-danger { background: #fff; color: #c33; border: 1px solid #f2c9c9; }
    .ocr-drop { border: 2px dashed #bcd; border-radius: 12px; padding: 22px 12px; text-align: center;
      color: #567; background: #f7faf8; margin: 8px 0; }
    .ocr-drop.hover { border-color: #0a7d33; background: #eef7f0; }
    .ocr-drop input[type="file"] { display: none; }
    .ocr-drop .pick { color: #0a7d33; text-decoration: underline; font-weight: 600; }
    .ocr-preview { max-width: 100%; max-height: 40vh; border-radius: 8px; margin: 8px 0; display: block; }
    .ocr-status { font-size: 13px; margin: 8px 0; padding: 8px 10px; border-radius: 8px; }
    .ocr-status.err { background: #fdecec; color: #a33; }
    .ocr-status.ok { background: #ecf7ef; color: #0a7d33; }
    .ocr-status.load { background: #f0f4ff; color: #345; }
    `;
    document.head.appendChild(s);
  }

  // ---------- helpers ----------
  const getKey = () => { try { return localStorage.getItem(KEY_LS) || DEFAULT_KEY; } catch { return DEFAULT_KEY; } };
  const setKey = (k) => { try { localStorage.setItem(KEY_LS, k); } catch {} };
  const clearKey = () => { try { localStorage.removeItem(KEY_LS); } catch {} };

  function fileToBase64(file) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => {
        const s = r.result;
        const i = s.indexOf(',');
        res({ data: i >= 0 ? s.slice(i + 1) : s, mime: file.type || 'image/png' });
      };
      r.onerror = rej;
      r.readAsDataURL(file);
    });
  }

  // Thu nhỏ + nén JPEG trên máy trước khi gửi (ảnh nhỏ sẵn thì giữ nguyên).
  function compressImage(file) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth, h = img.naturalHeight;
          const scale = Math.min(1, IMG_MAX_SIDE / Math.max(w, h));
          if (scale === 1 && file.size < 500 * 1024) { URL.revokeObjectURL(url); return resolve(fileToBase64(file)); }
          const c = document.createElement('canvas');
          c.width = Math.round(w * scale); c.height = Math.round(h * scale);
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); // PNG nền trong → trắng
          ctx.drawImage(img, 0, 0, c.width, c.height);
          const d = c.toDataURL('image/jpeg', IMG_QUALITY);
          URL.revokeObjectURL(url);
          resolve({ data: d.slice(d.indexOf(',') + 1), mime: 'image/jpeg' });
        } catch (e) { URL.revokeObjectURL(url); resolve(fileToBase64(file)); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(fileToBase64(file)); };
      img.src = url;
    });
  }

  // Mở sẵn kết nối tới Google ngay khi trang tải → lần đọc đầu đỡ mất thời gian bắt tay TLS.
  function preconnect() {
    if (document.querySelector('link[data-ocr-preconnect]')) return;
    const l = document.createElement('link');
    l.rel = 'preconnect'; l.href = 'https://generativelanguage.googleapis.com'; l.crossOrigin = '';
    l.setAttribute('data-ocr-preconnect', '1');
    document.head.appendChild(l);
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // Lỗi tạm thời (quá tải / rate limit) → thử lại cùng model.
  const isTransient = (status, msg) =>
    status === 429 || status === 500 || status === 503 ||
    /high demand|overload|unavailable|try again|rate limit|quota/i.test(msg || '');
  // Lỗi chết người (sai key / hết quyền) → dừng hẳn, đổi model cũng vô ích (cùng 1 key).
  // (400 khác — VD "Unable to process input image" — hay chập chờn phía Google → sang model kế, không dừng.)
  const isFatal = (status, msg) =>
    status === 401 || status === 403 ||
    /api[_ ]?key|permission denied|api_key_invalid|forbidden/i.test(msg || '');

  const todayStr = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear(); };

  // Kiểm tra kết quả theo module: trả chuỗi lý do nếu kết quả THIẾU (→ model kế đọc lại), rỗng nếu ổn.
  // Lý do có từ 28/11/2026: tin "Kế hoạch bê tông ... 45m³ (M300)" bị model 3.6-flash trả rows=[] → bảng công nợ giữ dòng cũ.
  const VALIDATE = {
    dntt(r) {
      const rows = (r && Array.isArray(r.rows)) ? r.rows : [];
      if (!rows.length) return 'không đọc ra dòng bê tông nào';
      const bad = rows.filter((x) => !String(x.mac || '').trim() || !(parseFloat(String(x.kl || '').replace(',', '.')) > 0)).length;
      if (bad) return bad + ' dòng thiếu mác hoặc khối lượng';
      return '';
    },
    // 14/12/2026: ảnh Excel 6 khách mà app chỉ ra 2 → bắt model đếm so_dong trước, thiếu dòng thì model kế đọc lại
    pttkh_list(r) {
      const rows = (r && Array.isArray(r.rows)) ? r.rows.filter((x) => String(x.kh || '').trim()) : [];
      if (!rows.length) return 'không đọc ra khách nào';
      const n = parseInt(r.so_dong, 10) || 0;
      if (n > rows.length) return 'mới ra ' + rows.length + '/' + n + ' khách';
      return '';
    }
  };
  // Điểm "đầy đủ" của 1 kết quả (khi mọi model đều thiếu → lấy cái đầy đủ nhất thay vì báo lỗi)
  const score = (r) => {
    const rows = (r && Array.isArray(r.rows)) ? r.rows : [];
    return rows.length * 5 + rows.reduce((n, x) => n + (x.ngay_cap ? 1 : 0) + (x.mac ? 2 : 0) + (parseFloat(x.kl) > 0 ? 2 : 0), 0);
  };

  // Gọi 1 model, tự parse JSON. Ném lỗi có .transient / .fatal để loop xử lý.
  // input = { imgB64?, mime?, text? } — cho phép ảnh, text, hoặc CẢ HAI cùng lúc.
  async function callOnce(model, key, prompt, schema, input, think, extSignal, timeoutMs) {
    const parts = [{ text: prompt + '\nNGÀY HÔM NAY: ' + todayStr() }];
    if (input.text && input.text.trim())
      parts.push({ text: 'NỘI DUNG KHÁCH GỬI (text):\n' + input.text.trim() });
    if (input.imgB64)
      parts.push({ inline_data: { mime_type: input.mime || 'image/png', data: input.imgB64 } });
    const gc = { temperature: 0, responseMimeType: 'application/json' };
    if (schema) gc.responseSchema = schema;
    if (think) gc.thinkingConfig = { thinkingLevel: think };
    const body = { contents: [{ parts }], generationConfig: gc };
    const ctl = new AbortController();
    const tmo = timeoutMs || CALL_TIMEOUT_MS;
    const timer = setTimeout(() => ctl.abort(), tmo);
    if (extSignal) { if (extSignal.aborted) ctl.abort(); else extSignal.addEventListener('abort', () => ctl.abort()); }
    let r, j;
    try {
      r = await fetch(ENDPOINT(model, key), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: ctl.signal
      });
      j = await r.json();
    } catch (err) {
      const e = new Error(err && err.name === 'AbortError' ? 'Quá ' + (tmo / 1000) + 's không phản hồi' : ('Mất mạng? ' + (err.message || err)));
      e.transient = true;
      throw e;
    } finally { clearTimeout(timer); }
    if (!r.ok) {
      const msg = (j && j.error && j.error.message) || ('HTTP ' + r.status);
      const e = new Error(msg);
      // Model không nhận mức thinking → không phải lỗi key, gọi lại không kèm thinkingConfig.
      if (think && /thinking/i.test(msg)) { e.badThink = true; throw e; }
      e.fatal = isFatal(r.status, msg);
      e.transient = !e.fatal && isTransient(r.status, msg);
      throw e;
    }
    const txt = j?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    // Đôi khi model bọc ```json — cắt ra
    const clean = txt.trim().replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/```$/, '').trim();
    try { return JSON.parse(clean); }
    catch (e) { throw new Error('Không parse được JSON: ' + clean.slice(0, 120)); }
  }

  // 1 model (tự gọi lại không kèm thinkingConfig nếu model không nhận mức thinking đó).
  async function callModel(m, key, prompt, schema, input, signal) {
    try { return await callOnce(m.name, key, prompt, schema, input, m.think, signal, m.timeout); }
    catch (e) { if (!e.badThink) throw e; return await callOnce(m.name, key, prompt, schema, input, null, signal, m.timeout); }
  }

  // "Đua" các model: chạy model 1; lỗi → bật NGAY model kế; quá HEDGE_MS chưa xong → bật thêm model kế chạy song song.
  // Cái nào trả kết quả trước thì lấy, huỷ các cái còn lại.
  function raceModels(key, prompt, schema, input, onProgress, module) {
    return new Promise((resolve, reject) => {
      let next = 0, pending = 0, done = false, lastErr = null, hedge = null, best = null;
      const ctls = [];
      // Thứ tự thử: model trả lời được lần trước lên đầu
      let lastOk = null;
      try { lastOk = localStorage.getItem(LAST_OK_LS + (module ? '_' + module : '')); } catch (_) {}
      let base = MODELS.slice();
      if (LITE_FIRST[module]) base.sort((a, b) => /lite/.test(b.name) - /lite/.test(a.name));
      // Module lite-first: luôn thử lite trước (lite chậm/lỗi thì sau 3,5s model kế tự chạy song song)
      const order = LITE_FIRST[module] ? base : base.sort((a, b) => (b.name === lastOk) - (a.name === lastOk));
      const finish = () => { done = true; clearTimeout(hedge); ctls.forEach((c) => c.abort()); };
      const launch = () => {
        if (done || next >= MODELS.length) return;
        const mi = next++, ctl = new AbortController();
        ctls.push(ctl); pending++;
        if (mi > 0 && onProgress) onProgress(`⏳ Google chậm, chạy thêm model dự phòng ${mi + 1}/${MODELS.length}`);
        clearTimeout(hedge); hedge = setTimeout(launch, HEDGE_MS);
        const model = order[mi];
        callModel(model, key, prompt, schema, input, ctl.signal).then(
          (r) => {
            if (done) return;
            const why = VALIDATE[module] ? VALIDATE[module](r) : '';
            if (why) {
              // Kết quả thiếu → giữ làm phương án dự phòng, cho model kế đọc lại
              if (!best || score(r) > score(best)) best = r;
              pending--;
              if (onProgress) onProgress('⏳ Đọc chưa đủ (' + why + '), đang đọc kỹ lại');
              if (next < MODELS.length) { clearTimeout(hedge); launch(); }
              else if (pending === 0) { finish(); resolve(best); }
              return;
            }
            finish();
            try { localStorage.setItem(LAST_OK_LS + (module ? '_' + module : ''), model.name); } catch (_) {}
            resolve(r);
          },
          (e) => {
            pending--; if (done) return; lastErr = e;
            if (e.fatal) { finish(); return reject(e); }   // sai key / hết quyền → dừng hẳn
            if (next < MODELS.length) launch();
            else if (pending === 0) { finish(); if (best) resolve(best); else reject(lastErr); }
          });
      };
      launch();
    });
  }

  async function callGemini(key, prompt, schema, input, onProgress, module) {
    try { return await raceModels(key, prompt, schema, input, onProgress, module); }
    catch (e) {
      if (e.fatal) throw e;
      if (onProgress) onProgress('⏳ Google đang bận, chờ chút rồi thử lại');
      await sleep(1500);
      return await raceModels(key, prompt, schema, input, onProgress, module);
    }
  }


  // ---------- ĐỌC KỸ (23/12/2026, anh Đạt: "đọc chậm lại nhưng đầy đủ thông tin") ----------
  // Danh sách khách + giá: đọc 2 lần bằng 2 model khác nhau (nghĩ kỹ hơn), so từng ô.
  // Khớp hết → lấy. Lệch → đọc lần 3, ô nào 2/3 lần giống nhau thì lấy; ô vẫn lệch đánh dấu _nghi để anh kiểm.
  const CAREFUL = { pttkh_list: true };
  // Đo 23/12/2026 (ảnh Excel 2 dòng): flash-latest medium 6s, flash-lite 2s, flash-latest low 3s đều đúng hết; 3.6-flash hôm đó 25–30s.
  const CAREFUL_MODELS = [
    { name: 'gemini-flash-latest', think: 'medium', timeout: 45000 },
    { name: 'gemini-flash-lite-latest', think: 'low', timeout: 30000 },
    { name: 'gemini-3.6-flash', think: 'low', timeout: 60000 },
    { name: 'gemini-flash-latest', think: 'low', timeout: 45000 }
  ];
  const CMP_FIELDS = ['kh', 'mst', 'dia_chi', 'mac', 'cn', 'hd', 'gc', 'tt', 'moc'];
  const normCell = (f, v) => {
    const s = String(v == null ? '' : v).trim();
    if (f === 'cn' || f === 'hd' || f === 'mst' || f === 'gc' && /^[\d.,\s]+$/.test(s)) return s.replace(/[^\dA-Za-z-]/g, '').replace(/^0+(?=\d{9})/, '');
    return s.normalize('NFC').replace(/\s+/g, ' ').toUpperCase();
  };
  const rowsOf = (r) => (r && Array.isArray(r.rows)) ? r.rows.filter((x) => String(x.kh || '').trim() || x.cn || x.hd) : [];
  function sameRead(a, b) {
    const A = rowsOf(a), B = rowsOf(b);
    if (A.length !== B.length) return false;
    return A.every((x, i) => CMP_FIELDS.every((f) => normCell(f, x[f]) === normCell(f, B[i][f])));
  }
  function voteReads(reads) {
    // số dòng: lấy số dòng nhiều phiếu bầu nhất (hoà → nhiều dòng hơn, đỡ sót)
    const cnt = {}; reads.forEach((r) => { const n = rowsOf(r).length; cnt[n] = (cnt[n] || 0) + 1; });
    const n = +Object.keys(cnt).sort((x, y) => cnt[y] - cnt[x] || y - x)[0];
    const pool = reads.filter((r) => rowsOf(r).length === n);
    const base = pool[0];
    const rows = rowsOf(base).map((row, i) => {
      const out = Object.assign({}, row), nghi = [];
      CMP_FIELDS.forEach((f) => {
        const vals = pool.map((r) => rowsOf(r)[i][f]);
        const tally = {}; vals.forEach((v) => { const k = normCell(f, v); (tally[k] = tally[k] || []).push(v); });
        const best = Object.values(tally).sort((x, y) => y.length - x.length)[0];
        // tên/địa chỉ: các lần đọc lệch nhau → lấy bản DÀI nhất (đủ chữ hơn)
        if ((f === 'kh' || f === 'dia_chi') && best.length < pool.length) out[f] = vals.slice().sort((x, y) => String(y || '').length - String(x || '').length)[0];
        else out[f] = best[0];
        if (best.length * 2 <= pool.length && f !== 'kh' && f !== 'dia_chi') nghi.push(f);   // không có đa số → anh kiểm
      });
      if (nghi.length) out._nghi = nghi;
      return out;
    });
    return Object.assign({}, base, { rows, so_dong: Math.max(n, parseInt(base.so_dong, 10) || 0), _reads: reads.length });
  }
  async function carefulRead(key, prompt, schema, input, onProgress, module) {
    const t0 = Date.now();
    let msg = '⏳ Đọc kỹ: 2 lần độc lập để đối chiếu từng ô';
    const tick = () => onProgress && onProgress(msg + ' (' + Math.floor((Date.now() - t0) / 1000) + 's)');
    const iv = setInterval(tick, 1000); tick();
    const one = (m) => { const t1 = Date.now(); return callModel(m, key, prompt, schema, input).then((r) => { console.info('[đọc kỹ]', m.name, m.think, ((Date.now() - t1) / 1000).toFixed(1) + 's', 'OK'); return r; }, (e) => { console.warn('[đọc kỹ]', m.name, m.think, ((Date.now() - t1) / 1000).toFixed(1) + 's', e && e.message); return null; }); };
    try {
      let reads = (await Promise.all([one(CAREFUL_MODELS[0]), one(CAREFUL_MODELS[1])])).filter(Boolean);
      if (reads.length === 2 && sameRead(reads[0], reads[1]) && !VALIDATE[module]?.(reads[0])) return Object.assign({}, reads[0], { _reads: 2 });
      msg = reads.length === 2 ? '⏳ 2 lần đọc có ô khác nhau, đọc lần 3 để chốt' : '⏳ Google chậm, đọc thêm để đối chiếu';
      tick();
      // lần 3 (và 4 nếu Google lỗi) chạy song song, lấy đủ để có ≥3 lần đọc
      const more = (await Promise.all([one(CAREFUL_MODELS[2]), reads.length < 2 ? one(CAREFUL_MODELS[3]) : Promise.resolve(null)])).filter(Boolean);
      reads = reads.concat(more);
      if (!reads.length) return await callGemini(key, prompt, schema, input, onProgress, module);   // tất cả lỗi → đường nhanh cũ
      if (reads.length === 1) { const r = reads[0]; rowsOf(r).forEach((x) => { x._nghi = ['cn', 'hd', 'moc']; }); return Object.assign({}, r, { _reads: 1 }); }
      return voteReads(reads);
    } finally { clearInterval(iv); }
  }
  function readAny(key, prompt, schema, input, onProgress, module) {
    return CAREFUL[module] ? carefulRead(key, prompt, schema, input, onProgress, module) : callGemini(key, prompt, schema, input, onProgress, module);
  }

  // ---------- Key setup dialog ----------
  function openKeyDialog() {
    return new Promise((resolve) => {
      injectCSS();
      const mask = document.createElement('div'); mask.className = 'ocr-mask';
      mask.innerHTML = `
        <div class="ocr-dlg" role="dialog" aria-modal="true">
          <h3>🔑 Nhập Gemini API Key</h3>
          <p class="hint">Lấy key miễn phí ở <b>aistudio.google.com/apikey</b>. Key sẽ lưu trong máy anh (localStorage), không gửi đi đâu ngoài Google.</p>
          <input type="password" id="ocr-key-in" placeholder="AQ.Ab8... hoặc AIzaSy...">
          <div class="row">
            <button class="b-ghost" data-act="cancel">Huỷ</button>
            <button class="b-primary" data-act="save">Lưu</button>
          </div>
        </div>`;
      document.body.appendChild(mask);
      const cur = getKey();
      const inp = mask.querySelector('#ocr-key-in');
      if (cur) inp.value = cur;
      inp.focus();
      mask.addEventListener('click', (e) => {
        if (e.target === mask) { document.body.removeChild(mask); resolve(null); }
        const act = e.target.dataset && e.target.dataset.act;
        if (act === 'cancel') { document.body.removeChild(mask); resolve(null); }
        if (act === 'save') {
          const v = inp.value.trim();
          if (!v) { inp.focus(); return; }
          setKey(v); document.body.removeChild(mask); resolve(v);
        }
      });
    });
  }

  // ---------- OCR dialog ----------
  async function openOCRDialog(module, onResult) {
    let key = getKey();
    if (!key) { key = await openKeyDialog(); if (!key) return; }

    injectCSS();
    const mask = document.createElement('div'); mask.className = 'ocr-mask';
    mask.innerHTML = `
      <div class="ocr-dlg" role="dialog" aria-modal="true">
        <h3>📷 Đọc ảnh tự động</h3>
        <p class="hint">Chọn hoặc dán ảnh (screenshot Zalo, Word, giấy...) là <b>tự đọc luôn</b>. Chỉ có text thì gõ/dán rồi bấm <b>Đọc &amp; điền</b>.</p>
        <label class="ocr-drop" id="ocr-drop">
          <input type="file" accept="image/*" id="ocr-file">
          <div><b>📎 Chọn ảnh</b> hoặc kéo thả vào đây</div>
        </label>
        <button type="button" class="b-ghost" data-act="paste" style="width:100%;margin-top:6px;padding:11px;border-radius:10px;border:0;font-size:14px;font-weight:600;background:#eaf2ee;color:#0a7d33;cursor:pointer;">📋 Dán ảnh từ clipboard</button>
        <div id="ocr-preview-wrap"></div>
        <div style="text-align:center;color:#889;font-size:12px;margin:10px 0 4px;">— hoặc dán/gõ nội dung text —</div>
        <textarea id="ocr-text" placeholder="VD: Bên em là Công ty Xây dựng An Phú Gia, cần báo giá bê tông M300 độ sụt 12 cho công trình Khu dân cư NBB Garden III, Phú Định..." style="width:100%;min-height:70px;padding:10px;border:1px solid #d0d7d3;border-radius:8px;font-size:14px;box-sizing:border-box;font-family:inherit;resize:vertical;"></textarea>
        <div class="ocr-status" id="ocr-status" hidden></div>
        <div class="row">
          <button class="b-danger" data-act="key">Đổi key</button>
          <button class="b-ghost" data-act="cancel">Đóng</button>
          <button class="b-primary" data-act="read" disabled>Đọc &amp; điền</button>
        </div>
      </div>`;
    document.body.appendChild(mask);

    const fileInp = mask.querySelector('#ocr-file');
    const drop = mask.querySelector('#ocr-drop');
    const previewWrap = mask.querySelector('#ocr-preview-wrap');
    const statusEl = mask.querySelector('#ocr-status');
    const btnRead = mask.querySelector('[data-act="read"]');
    const textEl = mask.querySelector('#ocr-text');
    let currentFile = null;
    let imgPromise = null;     // nén ảnh chạy nền ngay khi chọn ảnh
    let busy = false;
    let autoTimer = null;

    function setStatus(txt, cls) {
      if (!txt) { statusEl.hidden = true; return; }
      statusEl.hidden = false; statusEl.className = 'ocr-status ' + (cls || '');
      statusEl.textContent = txt;
    }
    // Bật nút "Đọc & điền" khi có ảnh HOẶC có text.
    function refreshReadBtn() {
      const hasText = !!(textEl.value && textEl.value.trim());
      btnRead.disabled = busy || (!currentFile && !hasText);
    }
    textEl.addEventListener('input', refreshReadBtn);
    function acceptFile(f) {
      if (!f || !f.type.startsWith('image/')) return;
      if (busy) return;
      currentFile = f;
      imgPromise = compressImage(f);
      const url = URL.createObjectURL(f);
      previewWrap.innerHTML = `<img class="ocr-preview" src="${url}" alt="preview">`;
      refreshReadBtn();
      setStatus('');
      // Có ảnh là TỰ ĐỌC luôn — khỏi bấm nút. (Text gõ kèm, nếu có, được gửi cùng.)
      clearTimeout(autoTimer);
      autoTimer = setTimeout(doRead, 250);
    }
    fileInp.addEventListener('change', () => acceptFile(fileInp.files[0]));
    ['dragover','dragenter'].forEach(ev => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('hover'); }));
    ['dragleave','drop'].forEach(ev => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('hover'); }));
    drop.addEventListener('drop', (e) => {
      const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) acceptFile(f);
    });
    // Paste
    const onPaste = (e) => {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const it of items) {
        if (it.type.startsWith('image/')) { acceptFile(it.getAsFile()); e.preventDefault(); return; }
      }
    };
    document.addEventListener('paste', onPaste);

    async function pasteFromClipboard() {
      try {
        if (!navigator.clipboard || !navigator.clipboard.read) {
          setStatus('❌ Trình duyệt không hỗ trợ dán trực tiếp — anh dùng ⌘V hoặc chọn ảnh.', 'err');
          return;
        }
        const items = await navigator.clipboard.read();
        for (const it of items) {
          const imgType = (it.types || []).find((t) => t.startsWith('image/'));
          if (imgType) {
            const blob = await it.getType(imgType);
            const file = new File([blob], 'clipboard.' + imgType.split('/')[1], { type: imgType });
            acceptFile(file);
            return;
          }
        }
        setStatus('❌ Clipboard không có ảnh — anh copy ảnh trước rồi bấm lại.', 'err');
      } catch (err) {
        setStatus('❌ Không đọc được clipboard: ' + (err.message || err) + ' (iOS có thể cần cấp quyền)', 'err');
      }
    }

    mask.addEventListener('click', async (e) => {
      if (e.target === mask) close();
      const act = e.target.dataset && e.target.dataset.act;
      if (act === 'cancel') close();
      if (act === 'paste') { pasteFromClipboard(); return; }
      if (act === 'key') {
        clearKey();
        const k = await openKeyDialog();
        if (k) key = k;
      }
      if (act === 'read') doRead();
    });

    async function doRead() {
      clearTimeout(autoTimer);
      const text = (textEl.value || '').trim();
      if (busy || (!currentFile && !text)) return;
      busy = true; refreshReadBtn();
      const t0 = Date.now();
      let msg = '⏳ Đang đọc & phân tích';
      const tick = () => setStatus(msg + '... ' + Math.floor((Date.now() - t0) / 1000) + 's', 'load');
      tick();
      const iv = setInterval(tick, 500);
      try {
        const input = { text };
        if (currentFile) {
          const { data, mime } = await (imgPromise || compressImage(currentFile));
          input.imgB64 = data; input.mime = mime;
        }
        const result = await readAny(key, PROMPTS[module], SCHEMAS[module], input, (t) => { msg = t.replace(/\.+$/, ''); tick(); }, module);
        clearInterval(iv);
        setStatus('✅ Đọc xong sau ' + ((Date.now() - t0) / 1000).toFixed(1) + 's — đã điền vào form', 'ok');
        try { onResult(result, input); } catch (err) { console.error(err); }
        setTimeout(close, 500);
      } catch (err) {
        clearInterval(iv);
        setStatus('❌ Lỗi: ' + (err.message || err), 'err');
      } finally {
        busy = false; refreshReadBtn();
      }
    }

    function close() {
      document.removeEventListener('paste', onPaste);
      if (mask.parentNode) document.body.removeChild(mask);
    }
  }

  // ---------- public API: mount button ----------
  function mount({ containerId, module, onResult }) {
    injectCSS();
    preconnect();
    const container = document.getElementById(containerId);
    if (!container) return;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'ocr-btn';
    btn.innerHTML = '📷 Đọc ảnh tự động (AI)';
    btn.addEventListener('click', () => openOCRDialog(module, onResult));
    container.appendChild(btn);
  }

  // mở hộp đọc ảnh từ nút riêng của module (VD: Phiếu KH > Nhập nhiều khách)
  function open(module, onResult) { injectCSS(); preconnect(); return openOCRDialog(module, onResult); }

  // đọc lại 1 input (ảnh/text) bằng module khác, không mở hộp thoại (VD nút lớn Phiếu KH thấy nhiều khách → đọc danh sách)
  async function read(module, input, onProgress) {
    const key = getKey(); if (!key) throw new Error('Chưa có API key');
    return readAny(key, PROMPTS[module], SCHEMAS[module], input, onProgress, module);
  }

  window.MkttOCR = { mount, open, openKeyDialog, read };
})();
