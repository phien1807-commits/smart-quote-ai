# SmartQuote AI

Ứng dụng Web App tĩnh (**100% Client-side**) hỗ trợ bộ phận Kinh doanh & Hành chính bóc tách chi phí đầu vào bằng AI, tính giá thành sản phẩm (**Landed Cost**), mô phỏng biên lợi nhuận và tự động xuất Báo giá đúng theo file mẫu Word (`.docx`) riêng của công ty.

## Link trải nghiệm (GitHub Pages)
- https://phien1807-commits.github.io/smart-quote-ai/

## Tính năng chính
- **AI Cost Extractor (`@google/genai`):** Kéo thả đồng thời ảnh (`.jpg`, `.png`), `.pdf`, `.xlsx`/`.csv` hoặc dán tin nhắn Zalo/WeChat. Tự động Retry 3 lần (`2s / 4s / 8s`) và Auto-Fallback qua `gemini-2.5-flash` → `gemini-2.0-flash` → `gemini-flash-latest`.
- **Costing Engine & Real-time Simulator:** 4 nhóm chi phí (Nguyên vật liệu thô có hao hụt, Gia công, Vận chuyển theo SP / cả lô chia MOQ, Lưu kho theo ngày hoặc `%` cố định), quy đổi `USD`/`CNY` sang tiền tệ báo giá, công tắc **Markup / Margin**, thanh trượt lợi nhuận, VAT và chiết khấu.
- **Kho dữ liệu giá & Lịch sử cục bộ:** Lưu `Master Costing`, lịch sử báo giá (mở lại / nhân bản), xuất nhập sao lưu `.json` và lưu mẫu `.docx` trong `IndexedDB`.
- **Xuất tài liệu 100% trên trình duyệt:**
  - **Word (`.docx`):** Hỗ trợ cả mẫu có thẻ `{{...}}` lẫn tự động thích ứng bảng báo giá cũ không có thẻ (bảo toàn khung viền, màu nền, phông Việt–Trung). Cách ly tuyệt đối giá vốn nội bộ.
  - **Excel (`.xlsx`):** 2 sheet gồm chiết tính giá vốn nội bộ (giữ công thức) và báo giá khách hàng.
  - **PDF / In A4:** Hỗ trợ `@media print` chuẩn khổ A4.

## Chạy local
```bash
npm install
npm run dev
# Mở http://localhost:3000/smart-quote-ai
```
