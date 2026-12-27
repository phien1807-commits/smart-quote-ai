"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Keyboard,
  Lightbulb,
  Printer,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";

type GuideTab = "quickstart" | "modules" | "glossary" | "tips";

const TABS: { id: GuideTab; label: string; icon: React.ReactNode }[] = [
  {
    id: "quickstart",
    label: "Bắt đầu nhanh",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  {
    id: "modules",
    label: "Hướng dẫn chi tiết",
    icon: <BookOpen className="h-3.5 w-3.5" />,
  },
  {
    id: "glossary",
    label: "Giải thích thuật ngữ",
    icon: <HelpCircle className="h-3.5 w-3.5" />,
  },
  {
    id: "tips",
    label: "Mẹo & Xử lý lỗi",
    icon: <Lightbulb className="h-3.5 w-3.5" />,
  },
];

const GLOSSARY_ITEMS: { term: string; simple: string; example: string }[] = [
  {
    term: "Landed Cost (Tổng giá vốn về tay)",
    simple:
      "Là TOÀN BỘ chi phí thực tế để có được 1 sản phẩm hoàn chỉnh sẵn sàng giao cho khách — không chỉ là tiền mua nguyên liệu mà còn cộng thêm gia công, vận chuyển, lưu kho, đóng gói và hao hụt.",
    example:
      "Ví dụ: Tiền nhựa 10.000₫ + gia công 5.000₫ + tiền xe chia đều 2.500₫ + lưu kho 900₫ = Landed Cost 18.400₫/sp.",
  },
  {
    term: "MOQ (Số lượng đặt hàng tối thiểu)",
    simple:
      "Viết tắt của Minimum Order Quantity — tổng số lượng sản phẩm trong một đơn hàng/lô hàng. Khi MOQ càng lớn, các chi phí cố định cả lô (như tiền thuê nguyên chuyến xe) chia ra cho mỗi sản phẩm sẽ càng rẻ.",
    example:
      "Ví dụ: Tiền xe 2.500.000₫. Nếu MOQ = 100 cái thì mỗi cái gánh 25.000₫ tiền xe. Nếu MOQ = 1.000 cái thì mỗi cái chỉ gánh 2.500₫.",
  },
  {
    term: "Hao hụt (% Wastage)",
    simple:
      "Phần nguyên liệu bị mất đi hoặc hỏng trong quá trình sản xuất, cắt gọt, ép khuôn hoặc vận chuyển. Tính thêm % hao hụt giúp bạn không bị lỗ do tính thiếu nguyên liệu.",
    example:
      "Ví dụ: Định mức 1 kg nhựa giá 30.000₫, hao hụt 5% → Thực tế tính là 30.000 × (1 + 5%) = 31.500₫.",
  },
  {
    term: "Markup vs Margin (2 cách tính % lợi nhuận)",
    simple:
      "Markup (Lãi cộng thêm trên giá vốn) = Giá vốn × (1 + % lãi). Margin (Biên lợi nhuận tính trên giá bán) = Giá vốn ÷ (1 − % lãi). Với cùng 1 con số %, Margin luôn cho giá bán cao hơn Markup.",
    example:
      "Ví dụ giá vốn 100.000₫, mục tiêu 25%: Markup bán 125.000₫ (lãi 25.000₫). Margin bán 133.333₫ (lãi 33.333₫, đúng 25% doanh thu).",
  },
  {
    term: "VAT (Thuế giá trị gia tăng)",
    simple:
      "Khoản thuế cộng thêm vào giá bán trước khi khách thanh toán (thường là 0%, 8% hoặc 10% tại Việt Nam). Tiền VAT là tiền thuế, không phải tiền lãi của công ty.",
    example:
      "Ví dụ: Đơn hàng chưa VAT là 10.000.000₫, VAT 8% là 800.000₫ → Tổng thanh toán = 10.800.000₫.",
  },
  {
    term: "Chiết khấu khách hàng (%)",
    simple:
      "Phần trăm giảm giá trực tiếp trên giá bán đề xuất (trước thuế VAT) để ưu đãi cho khách hàng thân thiết hoặc đơn hàng số lượng lớn.",
    example:
      "Ví dụ: Giá bán gốc 50.000₫/sp, chiết khấu 5% → Khách trả 47.500₫/sp (chưa VAT).",
  },
  {
    term: "Master Costing (Kho dữ liệu giá đầu vào)",
    simple:
      "Danh sách các đơn giá nguyên liệu, công gia công, cước vận chuyển hay dùng mà bạn đã lưu sẵn. Lần sau chỉ cần bấm chọn là tự nhảy vào bảng tính, không phải gõ lại.",
    example:
      "Ví dụ: Lưu sẵn \"Hạt nhựa PP - 34.500₫/kg\", lần báo giá sau bấm chọn từ danh sách thả xuống.",
  },
  {
    term: "Gemini API Key",
    simple:
      "Mã khóa cá nhân để ứng dụng gọi trí tuệ nhân tạo Google Gemini đọc ảnh, PDF, Excel và tin nhắn báo giá. Mã này được lưu trên trình duyệt của riêng bạn, không gửi đi máy chủ trung gian nào.",
    example:
      "Có dạng chuỗi ký tự bắt đầu bằng \"AIzaSy...\". Bạn nhập 1 lần ở nút bánh răng trên thanh Header.",
  },
  {
    term: "Tự động tải Model (Dynamic Model Discovery)",
    simple:
      "Thay vì cố định tên model, app gọi thẳng API của Provider bạn chọn (Google Gemini v1beta, Groq, OpenAI, OpenRouter) để lấy toàn bộ danh sách model thực tế mà API Key của bạn được quyền sử dụng.",
    example:
      "Bấm \"API Key\" trên Header để nhập khóa → bấm \"Làm mới Model\" → chọn đúng model bạn muốn dùng trên dropdown.",
  },
  {
    term: "localStorage & IndexedDB (Lưu cục bộ trên trình duyệt)",
    simple:
      "Hai \"ngăn tủ\" lưu dữ liệu ngay trên máy tính/trình duyệt của bạn: localStorage lưu cài đặt, tỷ giá, lịch sử; IndexedDB lưu file mẫu Word (.docx) dung lượng lớn hơn. Dữ liệu vẫn còn khi bạn tắt/mở lại trình duyệt.",
    example:
      "Lưu ý: Nếu đổi máy tính hoặc xóa lịch sử trình duyệt, hãy bấm \"Xuất sao lưu .json\" trước để giữ dữ liệu.",
  },
  {
    term: "Thẻ {{...}} (Placeholder) & Tự động thích ứng (Auto-Adapt)",
    simple:
      "Là 2 cách app điền dữ liệu vào file Word mẫu của công ty. Nếu file Word có sẵn thẻ đánh dấu như {{customer_name}}, app điền đúng chỗ thẻ đó. Nếu là file báo giá cũ không có thẻ, app tự quét tiêu đề cột (STT, Tên hàng, SL, Đơn giá...) để điền tự động.",
    example:
      "Bạn chỉ cần tải file mẫu .docx lên 1 lần duy nhất, app tự nhận diện chế độ phù hợp.",
  },
  {
    term: "Cách ly giá vốn nội bộ",
    simple:
      "Cơ chế bảo mật đảm bảo file báo giá Word (.docx) và sheet báo giá gửi khách CHỈ chứa tên hàng, số lượng, đơn giá bán và tổng tiền — tuyệt đối không bao giờ lộ giá vốn nguyên liệu, % hao hụt hay % lãi.",
    example:
      "Chỉ file Excel (.xlsx) sheet 1 (Chiet_Tinh_Gia_Von) mới có bảng chi tiết nội bộ để gửi sếp/kế toán duyệt.",
  },
];

export function UserGuideModal() {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<GuideTab>("quickstart");
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => setOpen(false);
    dialog.addEventListener("close", handleClose);

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (!("closedBy" in HTMLDialogElement.prototype)) {
        pressedOutside = isOutside(e);
      }
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (
        !("closedBy" in HTMLDialogElement.prototype) &&
        pressedOutside &&
        isOutside(e)
      ) {
        dialog.close();
      }
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, []);

  return (
    <>
      {/* Footer with Question Mark Guide Trigger */}
      <footer className="mx-auto mt-4 flex max-w-[1400px] flex-wrap items-center justify-between gap-3 border-t border-[#DDD8CE] px-4 py-6 text-xs text-[#5C5852] sm:px-6 print:hidden">
        <p>
          <strong className="font-semibold text-[#171614]">SmartQuote AI</strong> — Tính giá thành sản phẩm (Landed Cost), mô phỏng lợi nhuận &amp; xuất Báo giá trực tiếp trên trình duyệt.
        </p>

        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Mở tài liệu hướng dẫn sử dụng chi tiết"
          title="Hướng dẫn sử dụng chi tiết cho người mới"
          className="inline-flex items-center gap-2 rounded-lg border border-[#DDD8CE] bg-white px-3.5 py-2 text-xs font-medium text-[#171614] transition-colors duration-150 hover:border-[#14534B] hover:text-[#14534B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14534B]"
        >
          <HelpCircle aria-hidden="true" className="h-4 w-4 text-[#14534B]" />
          <span>Hướng dẫn sử dụng (?)</span>
        </button>
      </footer>

      {/* Native accessible modal dialog */}
      <dialog
        ref={dialogRef}
        aria-labelledby="user-guide-title"
        {...({ closedby: "any" } as Record<string, string>)}
        className="m-auto w-[95vw] max-w-4xl rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 backdrop:backdrop-blur-[2px]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div>
              <h1
                id="user-guide-title"
                className="text-base font-bold text-slate-900"
              >
                Hướng dẫn sử dụng SmartQuote AI (Dành cho người mới)
              </h1>
              <p className="text-xs text-slate-500">
                Giải thích đơn giản từng bước thao tác và các thuật ngữ chuyên ngành dễ hiểu nhất.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Đóng hướng dẫn sử dụng"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div
          role="tablist"
          aria-label="Các mục hướng dẫn"
          className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-5 pt-2 sm:px-6"
        >
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? "border-blue-700 text-blue-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="max-h-[68vh] overflow-y-auto px-5 py-5 text-sm leading-relaxed text-slate-700 sm:px-6">
          {activeTab === "quickstart" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-900">
                <strong>SmartQuote AI dùng để làm gì?</strong> App giúp bạn biến các báo giá đầu vào lộn xộn (ảnh chụp hóa đơn, file PDF, bảng Excel, tin nhắn Zalo/WeChat) thành một <strong>bảng tính giá thành rõ ràng</strong>, tự động mô phỏng <strong>giá bán &amp; tiền lãi</strong>, rồi xuất ra file <strong>Word (.docx) đúng mẫu công ty</strong>, <strong>Excel (.xlsx) có sẵn công thức</strong> hoặc <strong>PDF khổ A4</strong> chỉ trong vài phút.
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="mb-1.5 flex items-center gap-2 text-sm font-bold text-slate-900">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-700 text-xs text-white">
                      1
                    </span>
                    Cài đặt API Key &amp; Tiền tệ
                  </div>
                  <p className="text-xs text-slate-600">
                    Bấm nút bánh răng trên thanh Header phía trên → nhập <strong>Gemini API Key</strong> (nếu muốn dùng AI tự bóc tách) → chọn đơn vị tiền tệ báo giá (<strong>VND</strong>, <strong>USD</strong> hoặc <strong>CNY</strong>) → bấm <strong>Lưu cấu hình</strong>.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="mb-1.5 flex items-center gap-2 text-sm font-bold text-slate-900">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-700 text-xs text-white">
                      2
                    </span>
                    Cập nhật tỷ giá USD &amp; CNY
                  </div>
                  <p className="text-xs text-slate-600">
                    Ngay dưới thanh Header có nút <strong>&quot;Cập nhật tỷ giá&quot;</strong>. Bấm 1 lần để app tự lấy tỷ giá thực tế mới nhất, hoặc mở Cài đặt để nhập tay tỷ giá ngân hàng/nội bộ của công ty bạn.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="mb-1.5 flex items-center gap-2 text-sm font-bold text-slate-900">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-700 text-xs text-white">
                      3
                    </span>
                    Nhập chi phí (bằng AI hoặc gõ tay)
                  </div>
                  <p className="text-xs text-slate-600">
                    Ở <strong>Mục 1</strong>, kéo thả ảnh/PDF/Excel hoặc dán tin nhắn báo giá rồi bấm <strong>&quot;AI Bóc tách chi phí&quot;</strong>. Rà soát lại bảng nháp rồi bấm <strong>&quot;Đưa vào bảng tính giá thành&quot;</strong>. Hoặc nhập trực tiếp ở <strong>Mục 2</strong>.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="mb-1.5 flex items-center gap-2 text-sm font-bold text-slate-900">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-700 text-xs text-white">
                      4
                    </span>
                    Mô phỏng lãi &amp; Xuất báo giá
                  </div>
                  <p className="text-xs text-slate-600">
                    Chỉnh <strong>MOQ</strong>, kéo thanh trượt <strong>% lợi nhuận</strong>, chọn <strong>VAT</strong> ở bên phải Mục 2. Sau đó xuống <strong>Mục 4</strong> điền tên khách hàng và bấm xuất file <strong>Word (.docx)</strong>, <strong>Excel (.xlsx)</strong> hoặc <strong>PDF A4</strong>.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === "modules" && (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-slate-200 p-4">
                <h2 className="mb-1.5 text-sm font-bold text-slate-900">
                  A. Thanh điều hướng trên cùng (Glacier Header)
                </h2>
                <ul className="list-disc space-y-1 pl-5 text-slate-600">
                  <li>Khi bạn cuộn trang xuống hơn 30px, thanh điều hướng sẽ tự thu gọn lại cho đỡ vướng tầm mắt.</li>
                  <li>Nút <strong>Next / Top</strong> giúp nhảy nhanh qua 3 khu vực chính: <em>Bóc tách AI → Tính giá → Xuất BG → Về đầu trang</em>.</li>
                  <li>Nút quả địa cầu (<strong>VI / VI–ZH</strong>) đổi ngôn ngữ báo giá giữa <em>Tiếng Việt</em> và <em>Song ngữ Việt – Trung</em>.</li>
                  <li>Nút bánh răng mở cửa sổ <strong>Cài đặt API &amp; Tỷ giá</strong>.</li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <h2 className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Sparkles className="h-4 w-4 text-blue-700" />
                  B. Mục 1 — Bóc tách chi phí tự động bằng AI
                </h2>
                <ul className="list-disc space-y-1 pl-5 text-slate-600">
                  <li>Kéo &amp; thả cùng lúc nhiều file: ảnh chụp hóa đơn (<code>.jpg</code>, <code>.png</code>, <code>.webp</code>), <code>.pdf</code>, hoặc bảng tính <code>.xlsx</code>/<code>.csv</code>.</li>
                  <li>Hoặc dán tin nhắn báo giá từ Zalo / WeChat vào ô văn bản (có sẵn nút <strong>&quot;Dán tin nhắn mẫu&quot;</strong> để bạn test thử).</li>
                  <li>Bấm <strong>&quot;AI Bóc tách chi phí&quot;</strong> → AI tự phân loại vào đúng 4 nhóm chi phí và tách riêng tiền tệ <code>VND / USD / CNY</code>.</li>
                  <li>Bảng nháp cho phép bạn sửa lại tên, số lượng, đơn giá trước khi bấm đưa vào bảng tính.</li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <h2 className="mb-1.5 text-sm font-bold text-slate-900">
                  C. Mục 2 — Bảng tính Giá thành &amp; Mô phỏng Lợi nhuận
                </h2>
                <ul className="list-disc space-y-1 pl-5 text-slate-600">
                  <li><strong>1. Nguyên vật liệu thô:</strong> Tự tính <code>Định mức × Đơn giá × (1 + % Hao hụt)</code>.</li>
                  <li><strong>2. Gia công &amp; Thành phẩm:</strong> Tiền nhân công, in ấn, ép khuôn, lắp ráp cho mỗi sản phẩm.</li>
                  <li><strong>3. Vận chuyển &amp; Logistics:</strong> Có thể chọn tính <em>theo từng sản phẩm</em> hoặc <em>cả lô ÷ MOQ</em> (ví dụ tiền thuê 1 chuyến xe chia đều cho cả lô).</li>
                  <li><strong>4. Lưu kho &amp; Quản lý chung:</strong> Có thể chọn <em>Phí × Số ngày/tháng</em> hoặc <em>% chi phí cố định</em>.</li>
                  <li>Cột bên phải là <strong>Bảng Mô phỏng</strong>: đổi <strong>MOQ</strong>, chuyển công thức <strong>Markup / Margin</strong>, kéo thanh trượt lãi <strong>5% – 60%</strong>, chọn <strong>VAT</strong> và nhập <strong>Chiết khấu %</strong> — 5 thẻ KPI và biểu đồ tỷ trọng phía trên sẽ cập nhật ngay lập tức.</li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <h2 className="mb-1.5 text-sm font-bold text-slate-900">
                  D. Mục 3 — Kho dữ liệu giá &amp; Lịch sử cục bộ
                </h2>
                <ul className="list-disc space-y-1 pl-5 text-slate-600">
                  <li><strong>Lịch sử Báo giá:</strong> Bấm <em>&quot;Lưu bảng tính hiện tại&quot;</em> để lưu lại. Khi có khách mới đặt hàng tương tự, chỉ cần bấm <strong>&quot;Nhân bản báo giá&quot;</strong> để sửa nhanh tên khách và số lượng.</li>
                  <li><strong>Danh mục giá đầu vào (Master Costing):</strong> Bấm biểu tượng đánh dấu ở mỗi dòng chi phí trong Mục 2 để lưu vào kho giá dùng lại cho những lần sau.</li>
                  <li><strong>Xuất / Nhập sao lưu .json:</strong> Tải toàn bộ kho giá và lịch sử về máy để lưu trữ hoặc chuyển sang máy tính khác.</li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <h2 className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  E. Mục 4 — Tải mẫu Word (.docx) Công ty &amp; 3 nút Xuất file
                </h2>
                <ul className="list-disc space-y-1 pl-5 text-slate-600">
                  <li>Kéo &amp; thả file mẫu báo giá <code>.docx</code> thực tế của công ty bạn vào khung. App sẽ tự lưu vào bộ nhớ trình duyệt (chỉ cần tải 1 lần).</li>
                  <li>Sau khi tải, bấm <strong>&quot;Xem trước ánh xạ cột&quot;</strong> để kiểm tra và chỉnh lại nếu cần (ví dụ cột nào điền Tên hàng, cột nào điền Đơn giá...).</li>
                  <li>
                    <FileText className="mr-1 inline h-3.5 w-3.5 text-blue-700" />
                    <strong>Xuất Word (.docx):</strong> Điền đúng dữ liệu bán hàng vào mẫu công ty (hoặc mẫu mặc định sạch đẹp nếu chưa tải mẫu).
                  </li>
                  <li>
                    <FileSpreadsheet className="mr-1 inline h-3.5 w-3.5 text-emerald-600" />
                    <strong>Xuất Excel (.xlsx):</strong> Gồm 2 sheet — Sheet 1 giữ nguyên công thức <code>SUM</code>/nhân/tỷ giá để gửi sếp duyệt; Sheet 2 là bảng báo giá sạch gửi khách.
                  </li>
                  <li>
                    <Printer className="mr-1 inline h-3.5 w-3.5 text-slate-700" />
                    <strong>Xuất PDF / In Báo giá (A4):</strong> Mở hộp thoại in chuẩn khổ A4 (tự ẩn toàn bộ công cụ tính toán, chỉ in đúng bản báo giá).
                  </li>
                </ul>
              </div>
            </div>
          )}

          {activeTab === "glossary" && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500">
                Bảng giải thích các thuật ngữ kinh doanh và kỹ thuật xuất hiện trong công cụ:
              </p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {GLOSSARY_ITEMS.map((item) => (
                  <div
                    key={item.term}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5"
                  >
                    <h3 className="text-xs font-bold text-blue-900">
                      {item.term}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">
                      {item.simple}
                    </p>
                    <p className="mt-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[11px] text-slate-600 border border-slate-100">
                      {item.example}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "tips" && (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-slate-200 p-4">
                <h3 className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Keyboard className="h-4 w-4 text-blue-700" />
                  Mẹo nhập liệu nhanh như Excel
                </h3>
                <p className="text-slate-600">
                  Trong bảng tính giá thành (Mục 2), bạn có thể nhấn phím{" "}
                  <kbd className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px]">
                    Tab
                  </kbd>{" "}
                  hoặc{" "}
                  <kbd className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px]">
                    Enter
                  </kbd>{" "}
                  để nhảy sang ô tiếp theo liên tục (và{" "}
                  <kbd className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-mono text-[11px]">
                    Shift + Enter
                  </kbd>{" "}
                  để quay lại ô trước) mà không cần dùng chuột.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <h3 className="mb-1.5 text-sm font-bold text-slate-900">
                  Hỏi: Không có Gemini API Key thì có dùng app được không?
                </h3>
                <p className="text-slate-600">
                  <strong>Có!</strong> API Key chỉ cần cho chức năng <em>&quot;AI Bóc tách chi phí&quot;</em> ở Mục 1. Toàn bộ bảng tính giá thành, quy đổi tỷ giá, mô phỏng lợi nhuận, lưu lịch sử, và xuất Word/Excel/PDF đều hoạt động 100% bình thường mà không cần API Key.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <h3 className="mb-1.5 text-sm font-bold text-slate-900">
                  Hỏi: Nếu bấm &quot;Cập nhật tỷ giá&quot; báo lỗi thì sao?
                </h3>
                <p className="text-slate-600">
                  Có thể do mạng chặn kết nối hoặc API tỷ giá tạm bảo trì. Bạn cứ mở nút bánh răng <strong>Cài đặt API &amp; Tỷ giá</strong> và gõ tay con số tỷ giá hiện tại của ngân hàng bạn dùng rồi bấm <strong>Lưu cấu hình</strong>.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <h3 className="mb-1.5 text-sm font-bold text-slate-900">
                  Hỏi: File Word mẫu của công ty xuất ra bị lệch cột thì xử lý thế nào?
                </h3>
                <p className="text-slate-600">
                  Ở Mục 4, sau khi tải file <code>.docx</code> lên, hãy bấm nút{" "}
                  <strong>&quot;Xem trước ánh xạ cột&quot;</strong>. Tại đó bạn sẽ thấy danh sách từng cột app đọc được và có thể chọn lại dữ liệu tương ứng cho từng cột (STT, Tên sản phẩm, ĐVT, Số lượng, Đơn giá, Thành tiền...) rồi bấm <strong>Xác nhận ánh xạ</strong>.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3 sm:px-6">
          <span className="text-[11px] text-slate-500">
            Mẹo: Nhấn <kbd className="rounded border border-slate-300 bg-white px-1 font-mono">Esc</kbd> hoặc bấm ra ngoài để đóng hướng dẫn.
          </span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-800"
          >
            Đã hiểu, đóng lại
          </button>
        </div>
      </dialog>
    </>
  );
}
