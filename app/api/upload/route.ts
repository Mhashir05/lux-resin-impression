import { uploadProductImage } from "@/lib/cloudinary";
import { rateLimit } from "@/lib/rate-limit";
import { requireAdmin } from "@/lib/require-admin";
import { NextRequest, NextResponse } from "next/server";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5MB per image

// file.type is whatever the browser (or attacker) claims, so sniff the bytes.
function isJpegPngOrWebp(bytes: Buffer): boolean {
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp =
    bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
    bytes.subarray(8, 12).toString("latin1") === "WEBP";
  return isJpeg || isPng || isWebp;
}

export async function POST(request: NextRequest) {
  const adminAuth = await requireAdmin();
  if (!adminAuth.ok) return adminAuth.response;

  const limited = rateLimit(`upload:${adminAuth.session.user.id}`, {
    limit: 30,
    windowMs: 10 * 60 * 1000,
  });
  if (limited) return limited;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Request body must be multipart/form-data" },
      { status: 400 }
    );
  }

  const files = formData.getAll("images").filter((f): f is File => f instanceof File);

  if (files.length === 0) {
    return NextResponse.json(
      { error: "At least one image file is required (field name: images)" },
      { status: 400 }
    );
  }

  const buffers: Buffer[] = [];
  for (const file of files) {
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: `"${file.name}" is larger than 5MB` },
        { status: 400 }
      );
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    if (!isJpegPngOrWebp(buffer)) {
      return NextResponse.json(
        { error: `"${file.name}" is not a JPG, PNG or WEBP image` },
        { status: 400 }
      );
    }
    buffers.push(buffer);
  }

  try {
    const urls = await Promise.all(buffers.map((buffer) => uploadProductImage(buffer)));

    return NextResponse.json({ success: true, urls });
  } catch (error) {
    console.error("Image upload failed:", error);
    return NextResponse.json(
      { success: false, error: "Failed to upload one or more images" },
      { status: 500 }
    );
  }
}
