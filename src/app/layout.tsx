import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "vietnamese"],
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
      className={`${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-slate-100 font-sans text-slate-900">
        {children}
      </body>
    </html>
  );
}
