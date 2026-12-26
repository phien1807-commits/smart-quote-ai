import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin", "vietnamese"],
});

export const metadata: Metadata = {
  title: "SmartQuote AI — Tính giá thành (Landed Cost) & Xuất Báo giá thông minh",
  description:
    "Ứng dụng web tĩnh hỗ trợ bóc tách chi phí bằng Gemini AI, tính giá thành sản phẩm (Landed Cost), mô phỏng lợi nhuận và xuất báo giá Word (.docx) đúng mẫu công ty, Excel (.xlsx) giữ công thức và PDF A4.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F8FAFC] font-sans text-[#020617] selection:bg-[#0369A1]/15 selection:text-[#0F172A]">
        {children}
      </body>
    </html>
  );
}
