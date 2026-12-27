import type { Metadata } from "next";
import { Figtree, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin", "vietnamese"],
});

export const metadata: Metadata = {
  title: "SmartQuote AI — Tính giá thành & Lập báo giá",
  description:
    "Ứng dụng web tĩnh hỗ trợ bóc tách chi phí bằng AI, tính giá thành sản phẩm (Landed Cost), mô phỏng lợi nhuận và xuất báo giá Word (.docx), Excel (.xlsx) và PDF A4.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      className={`${figtree.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F6F4EF] font-sans text-[#171614] selection:bg-[#14534B]/15 selection:text-[#171614]">
        {children}
      </body>
    </html>
  );
}
