import QRCode from "qrcode";

/**
 * Generates an inline SVG data URL for a verification QR code locally
 * (zero third-party API calls). Crisp at any print/PDF resolution.
 */
export async function generateVerificationQrDataUrl(
  verifyUrl: string
): Promise<string | null> {
  if (!verifyUrl) return null;
  try {
    return await QRCode.toDataURL(verifyUrl, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 160,
      color: {
        dark: "#111827",
        light: "#ffffff",
      },
    });
  } catch {
    return null;
  }
}
