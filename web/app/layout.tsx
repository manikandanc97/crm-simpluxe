import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const inter = Inter({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "crm.simpluxe",
  description:
    "crm.simpluxe dashboard for sales, customers, pipeline, quotations, tasks, and reports.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html 
      lang="en" 
      className={`h-full antialiased ${inter.variable}`}
      suppressHydrationWarning 
      data-scroll-behavior="smooth"
    >
      <body className="flex flex-col min-h-full font-sans">
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}












