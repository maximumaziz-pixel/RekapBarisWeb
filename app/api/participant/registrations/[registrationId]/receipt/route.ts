import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import QRCode from "qrcode";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireParticipant } from "@/lib/participant-api";
import { Prisma } from "@prisma/client";

export const runtime = "nodejs";

function isJsonObject(value: Prisma.JsonValue | null | undefined): value is Prisma.JsonObject {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function amountInWords(value: number) {
  const units = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];
  const spell = (amount: number): string => {
    if (amount < 12) return units[amount];
    if (amount < 20) return `${spell(amount - 10)} belas`;
    if (amount < 100) return `${spell(Math.floor(amount / 10))} puluh ${spell(amount % 10)}`.trim();
    if (amount < 200) return `seratus ${spell(amount - 100)}`.trim();
    if (amount < 1_000) return `${spell(Math.floor(amount / 100))} ratus ${spell(amount % 100)}`.trim();
    if (amount < 2_000) return `seribu ${spell(amount - 1_000)}`.trim();
    if (amount < 1_000_000) return `${spell(Math.floor(amount / 1_000))} ribu ${spell(amount % 1_000)}`.trim();
    if (amount < 1_000_000_000) return `${spell(Math.floor(amount / 1_000_000))} juta ${spell(amount % 1_000_000)}`.trim();
    return `${spell(Math.floor(amount / 1_000_000_000))} miliar ${spell(amount % 1_000_000_000)}`.trim();
  };
  return `${spell(Math.floor(Math.max(0, value))) || "nol"} rupiah`;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ registrationId: string }> },
) {
  const { user, response } = await requireParticipant();
  if (response) return response;
  const { registrationId } = await params;
  const registration = await prisma.eventRegistration.findFirst({
    where: {
      id: registrationId,
      userId: user!.id,
      status: "APPROVED",
      receiptNumber: { not: null },
      receiptVerificationCode: { not: null },
    },
    select: {
      participantName: true,
      teamName: true,
      scoringTierId: true,
      registrationFee: true,
      receiptNumber: true,
      receiptVerificationCode: true,
      receiptIssuedAt: true,
      event: {
        select: {
          name: true,
          institution: true,
          category: true,
          receiptStampKey: true,
          receiptSignatureKey: true,
          receiptSignatoryName: true,
          scoringConfiguration: true,
        },
      },
    },
  });
  if (!registration?.receiptNumber || !registration.receiptVerificationCode) {
    return NextResponse.json({ error: "Kwitansi resmi belum tersedia untuk pendaftaran ini." }, { status: 404 });
  }

  const document = await PDFDocument.create();
  const page = document.addPage([595.28, 841.89]);
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const blue = rgb(0.09, 0.22, 0.48);
  const gold = rgb(0.78, 0.61, 0.25);
  const green = rgb(0.12, 0.48, 0.31);
  const drawText = (value: string, x: number, y: number, size = 11, font = regular, color = rgb(0.12, 0.16, 0.23)) => {
    page.drawText(String(value || "-").replace(/[^\x20-\x7E]/g, " "), { x, y, size, font, color });
  };
  page.drawRectangle({ x: 0, y: 742, width: 595.28, height: 100, color: blue });
  page.drawRectangle({ x: 0, y: 737, width: 595.28, height: 5, color: gold });
  drawText("REKAP BARIS", 42, 798, 12, bold, rgb(1, 1, 1));
  drawText("KWITANSI RESMI", 42, 770, 24, bold, rgb(1, 1, 1));
  drawText("TERVERIFIKASI", 414, 780, 11, bold, rgb(0.72, 0.94, 0.79));
  drawText(`Nomor: ${registration.receiptNumber}`, 42, 704, 10);
  drawText(`Tanggal verifikasi: ${registration.receiptIssuedAt?.toLocaleDateString("id-ID", { dateStyle: "long" }) || "-"}`, 42, 682, 10);
  page.drawRectangle({ x: 42, y: 628, width: 511, height: 30, color: rgb(0.93, 0.96, 0.99) });
  drawText("IDENTITAS EVENT", 54, 639, 10, bold, blue);

  const configuration = isJsonObject(registration.event.scoringConfiguration) ? registration.event.scoringConfiguration : null;
  const details = configuration && isJsonObject(configuration.eventDetails) ? configuration.eventDetails : null;
  const configuredTiers = details?.registrationTiers;
  const tiers = Array.isArray(configuredTiers) ? configuredTiers : Array.isArray(configuration?.tiers) ? configuration.tiers : [];
  const tier = tiers.find((item) => isJsonObject(item) && item.id === registration.scoringTierId);
  const tierName = tier && isJsonObject(tier) && typeof tier.name === "string" ? tier.name : "Belum ditentukan";
  const rows = [
    ["Event", registration.event.name],
    ["Penyelenggara", registration.event.institution],
    ["Tim / satuan", registration.teamName || registration.participantName],
    ["Nama peserta", registration.participantName],
    ["Tingkatan", tierName],
    ["Kategori", registration.event.category || "Umum"],
  ];
  rows.forEach(([label, value], index) => {
    const y = 604 - index * 36;
    drawText(label, 54, y, 10, bold);
    drawText(String(value).slice(0, 78), 190, y, 10);
  });

  const currency = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
  page.drawRectangle({ x: 42, y: 342, width: 511, height: 90, color: rgb(0.96, 0.98, 0.96), borderColor: rgb(0.78, 0.87, 0.81), borderWidth: 1 });
  drawText("STATUS PEMBAYARAN: LUNAS / TERVERIFIKASI", 58, 405, 11, bold, green);
  drawText(`Biaya pendaftaran: Rp ${currency.format(registration.registrationFee)}`, 58, 378, 12, bold);
  drawText(`Terbilang: ${amountInWords(registration.registrationFee)}`, 58, 356, 10);
  drawText("Diterbitkan secara digital oleh panitia penyelenggara.", 42, 296, 10);
  drawText(`Panitia ${registration.event.receiptSignatoryName || registration.event.institution || "Panitia"}`, 350, 260, 10, bold);
  drawText("Tanda tangan / stempel digital", 350, 241, 9);

  const embedEventImage = async (key: string | null, x: number, y: number, width: number, height: number) => {
    if (!key || !/^[a-f0-9-]+\.(jpg|png)$/i.test(key)) return false;
    const directory = path.resolve(process.env.PRIVATE_UPLOAD_DIR || path.join(process.cwd(), "private-uploads"), "event-receipts");
    const imageBytes = await readFile(path.join(directory, key)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
      return null;
    });
    if (!imageBytes) return false;
    const image = path.extname(key).toLowerCase() === ".png"
      ? await document.embedPng(imageBytes)
      : await document.embedJpg(imageBytes);
    const scale = Math.min(width / image.width, height / image.height);
    page.drawImage(image, { x, y, width: image.width * scale, height: image.height * scale });
    return true;
  };
  if (!await embedEventImage(registration.event.receiptSignatureKey, 380, 267, 100, 46)) {
    page.drawLine({ start: { x: 352, y: 280 }, end: { x: 530, y: 280 }, thickness: 1, color: gold });
  }
  if (!await embedEventImage(registration.event.receiptStampKey, 440, 193, 72, 52)) {
    page.drawCircle({ x: 476, y: 218, size: 29, borderColor: gold, borderWidth: 2 });
    drawText("REKAP", 458, 220, 8, bold, gold);
    drawText("BARIS", 458, 209, 8, bold, gold);
  }

  const appUrl = process.env.APP_URL || new URL(_request.url).origin;
  const verificationUrl = new URL(`/verifikasi-kwitansi/${registration.receiptVerificationCode}`, appUrl).toString();
  const qrBytes = await QRCode.toBuffer(verificationUrl, { errorCorrectionLevel: "M", margin: 1, width: 280, type: "png" });
  const qr = await document.embedPng(qrBytes);
  page.drawImage(qr, { x: 58, y: 130, width: 96, height: 96 });
  drawText("Pindai untuk memeriksa keaslian kuitansi", 42, 112, 9);

  const pdf = await document.save();
  const filename = registration.receiptNumber.replace(/[^A-Z0-9-]/gi, "-");
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
