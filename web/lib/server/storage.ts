import { createClient } from "@supabase/supabase-js";
import { ApiError } from "./http";

const BUCKET_NAME = "workspace-logos";
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

export function getSupabaseAdminClient() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new ApiError(500, "Supabase storage configuration is missing.");
  }

  return createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function validateImageBuffer(buffer: Buffer): { mimeType: string; ext: string } {
  if (!buffer || buffer.length === 0) {
    throw new ApiError(400, "Image file buffer is empty.");
  }
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new ApiError(400, "File size exceeds the 5MB maximum limit.");
  }

  // PNG: 89 50 4E 47
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { mimeType: "image/png", ext: "png" };
  }

  // JPEG: FF D8 FF
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { mimeType: "image/jpeg", ext: "jpg" };
  }

  // WebP: RIFF ... WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mimeType: "image/webp", ext: "webp" };
  }

  // SVG
  const head = buffer.subarray(0, Math.min(buffer.length, 512)).toString("utf8").trim();
  if (head.includes("<svg") || (head.includes("<?xml") && head.includes("<svg"))) {
    return { mimeType: "image/svg+xml", ext: "svg" };
  }

  throw new ApiError(
    400,
    "Invalid file format. Only PNG, JPG/JPEG, WebP, and SVG images are allowed."
  );
}

export async function parseImageUploadFromRequest(request: Request): Promise<{
  buffer: Buffer;
  filename: string;
}> {
  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const fileEntry = formData.get("file") || formData.get("logo") || formData.get("avatar");
    if (!fileEntry || typeof fileEntry === "string") {
      throw new ApiError(400, "No image file was provided.");
    }
    const arrayBuffer = await fileEntry.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      filename: fileEntry.name || "upload.png",
    };
  }

  const body = (await request.json().catch(() => ({}))) as {
    fileData?: string;
    fileName?: string;
  };

  if (!body?.fileData || typeof body.fileData !== "string") {
    throw new ApiError(400, "No image file was provided.");
  }

  const base64Data = body.fileData.includes(";base64,")
    ? body.fileData.split(";base64,")[1]
    : body.fileData;

  const buffer = Buffer.from(base64Data, "base64");
  return {
    buffer,
    filename: body.fileName || "upload.png",
  };
}

export async function uploadPublicImage(storagePathPrefix: string, buffer: Buffer): Promise<string> {
  const { mimeType, ext } = validateImageBuffer(buffer);
  const supabase = getSupabaseAdminClient();
  const storagePath = `${storagePathPrefix}.${ext}`;

  const { error } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(storagePath, buffer, {
      contentType: mimeType,
      upsert: true,
      cacheControl: "3600",
    });

  if (error) {
    throw new ApiError(400, `Failed to upload image to storage: ${error.message}`);
  }

  const { data: publicUrlData } = supabase.storage
    .from(BUCKET_NAME)
    .getPublicUrl(storagePath);

  return `${publicUrlData.publicUrl}?v=${Date.now()}`;
}

const ATTACHMENTS_BUCKET_NAME = "crm-attachments";
const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

function sanitizeFilename(filename: string): string {
  const trimmed = filename.trim() || "attachment";
  return trimmed.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 180);
}

export async function uploadAttachmentFile(
  tenantId: string,
  folderPath: string,
  buffer: Buffer,
  originalFilename: string,
  mimeType = "application/octet-stream"
): Promise<{
  fileName: string;
  storageUrl: string;
  fileSize: number;
  fileType: string;
}> {
  if (!buffer || buffer.length === 0) {
    throw new ApiError(400, "Attachment file buffer is empty.");
  }
  if (buffer.length > MAX_ATTACHMENT_SIZE_BYTES) {
    throw new ApiError(400, "File size exceeds the 10MB maximum limit.");
  }

  const safeName = sanitizeFilename(originalFilename);
  const storagePath = `${tenantId}/${folderPath}/${Date.now()}-${safeName}`;
  const supabase = getSupabaseAdminClient();

  const { error } = await supabase.storage
    .from(ATTACHMENTS_BUCKET_NAME)
    .upload(storagePath, buffer, {
      contentType: mimeType || "application/octet-stream",
      upsert: false,
      cacheControl: "3600",
    });

  if (error) {
    throw new ApiError(400, `Failed to upload attachment to storage: ${error.message}`);
  }

  const { data: publicUrlData } = supabase.storage
    .from(ATTACHMENTS_BUCKET_NAME)
    .getPublicUrl(storagePath);

  return {
    fileName: originalFilename || safeName,
    storageUrl: publicUrlData.publicUrl,
    fileSize: buffer.length,
    fileType: mimeType || "application/octet-stream",
  };
}
