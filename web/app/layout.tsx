import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { Providers } from "./providers";
import { VercelTelemetry } from "./vercel-telemetry";

const geist = Geist({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-geist",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Simpluxe CRM",
  description:
    "Simpluxe CRM dashboard for sales, customers, pipeline, quotations, tasks, and reports.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`h-full antialiased ${geist.variable}`}
      data-scroll-behavior="smooth"
    >
      <body className="flex flex-col min-h-full font-sans">
        <Providers>
          {children}
        </Providers>
        {process.env.VERCEL === "1" && (
          <Suspense fallback={null}>
            <VercelTelemetry />
          </Suspense>
        )}
      </body>
    </html>
  );
}












