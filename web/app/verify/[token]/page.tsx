import type { Metadata } from "next";
import { VerifyDocumentClient } from "./verify-client";

export const metadata: Metadata = {
  title: "Document Verification | Simpluxe",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
  referrer: "no-referrer",
};

export default async function VerifyDocumentPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <VerifyDocumentClient token={token} />;
}
