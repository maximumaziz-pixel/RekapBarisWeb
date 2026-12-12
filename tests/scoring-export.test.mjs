import assert from "node:assert/strict";
import test from "node:test";
import { buildParticipantScorePdf, buildZipArchive } from "../src/utils/scoring-export.js";

test("participant score PDF includes official heading, identity, score details, and totals", async () => {
  const pdf = await buildParticipantScorePdf({
    eventName: "Kejuaraan Contoh",
    tierName: "SMP",
    participant: {
      displayName: "Garuda SMPN 1",
      number: 7,
      total: 185,
      performanceTime: "09:42"
    },
    criteria: [{
      categoryId: "pbb",
      categoryName: "PBB",
      name: "Kerapian barisan",
      weight: 1,
      total: 185,
      judgeScores: [{ label: "Juri 1", value: 90 }, { label: "Juri 2", value: 95 }]
    }],
    judges: [
      { id: "judge-1", label: "Juri 1", categoryIds: ["pbb"] },
      { id: "judge-2", label: "Juri 2", categoryIds: ["pbb"] }
    ],
    penalties: [{ id: "p1", name: "Terlambat", quantity: 1, value: 5, total: 5 }],
    status: "SUDAH"
  });
  const content = new TextDecoder().decode(pdf);
  assert.match(content, /^%PDF-1\.4/);
  assert.match(content, /LEMBAR REKAPITULASI NILAI PESERTA/);
  assert.match(content, /Garuda SMPN 1/);
  assert.match(content, /Kerapian barisan/);
  assert.match(content, /TOTAL NILAI AKHIR: 185/);
});

test("score bundle is a readable ZIP archive with separate PDF files", () => {
  const firstPdf = new TextEncoder().encode("%PDF-1.4 first");
  const secondPdf = new TextEncoder().encode("%PDF-1.4 second");
  const zip = buildZipArchive([
    { name: "01_Garuda.pdf", data: firstPdf },
    { name: "02_Satria.pdf", data: secondPdf }
  ]);
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const bytes = new TextDecoder().decode(zip);
  assert.equal(view.getUint32(zip.length - 22, true), 0x06054b50);
  assert.equal(view.getUint16(zip.length - 12, true), 2);
  assert.match(bytes, /01_Garuda\.pdf/);
  assert.match(bytes, /02_Satria\.pdf/);
  assert.match(bytes, /%PDF-1\.4 first/);
  assert.match(bytes, /%PDF-1\.4 second/);
});
