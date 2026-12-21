const textEncoder = new TextEncoder();
const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const LEFT = 38;
const RIGHT = 557;
const CONTENT_WIDTH = RIGHT - LEFT;
const jpegCache = new Map();

function ascii(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[–—]/g, "-")
    .replace(/[·•]/g, "|")
    .replace(/[^\x20-\x7e]/g, "?");
}

function pdfString(value) {
  return ascii(value).replace(/[\\()]/g, "\\$&");
}

function pdfNumber(value) {
  return Number(value).toFixed(2).replace(/\.?0+$/, "");
}

function textCommand(text, x, top, size = 10, font = "F1", color = [0.09, 0.17, 0.27]) {
  const baseline = PAGE_HEIGHT - top;
  return `${color.map(pdfNumber).join(" ")} rg BT /${font} ${pdfNumber(size)} Tf ${pdfNumber(x)} ${pdfNumber(baseline)} Td (${pdfString(text)}) Tj ET\n`;
}

function lineCommand(x1, top1, x2, top2, color = [0.77, 0.82, 0.87], width = 0.7) {
  return `${color.map(pdfNumber).join(" ")} RG ${pdfNumber(width)} w ${pdfNumber(x1)} ${pdfNumber(PAGE_HEIGHT - top1)} m ${pdfNumber(x2)} ${pdfNumber(PAGE_HEIGHT - top2)} l S\n`;
}

function fillRectCommand(x, top, width, height, color) {
  return `${color.map(pdfNumber).join(" ")} rg ${pdfNumber(x)} ${pdfNumber(PAGE_HEIGHT - top - height)} ${pdfNumber(width)} ${pdfNumber(height)} re f\n`;
}

function imageCommand(name, x, top, width, height) {
  return `q ${pdfNumber(width)} 0 0 ${pdfNumber(height)} ${pdfNumber(x)} ${pdfNumber(PAGE_HEIGHT - top - height)} cm /${name} Do Q\n`;
}

function wrapText(value, maxLength) {
  const words = ascii(value).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length > maxLength && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

async function loadJpegUncached(url) {
  if (!url || typeof window === "undefined") return null;
  try {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = new URL(url, window.location.href).href;
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("Logo tidak dapat dimuat."));
    });
    const canvas = document.createElement("canvas");
    canvas.width = 360;
    canvas.height = 180;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    const scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    const encoded = canvas.toDataURL("image/jpeg", 0.82).split(",")[1];
    const binary = atob(encoded);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

function loadJpeg(url) {
  if (!url) return Promise.resolve(null);
  const key = url;
  if (!jpegCache.has(key)) jpegCache.set(key, loadJpegUncached(key));
  return jpegCache.get(key);
}

function scorePdfPages({ eventName, tierName, participant, criteria, judges, penalties, eventLogoUrl, status }, logos) {
  const pages = [];
  let commands = "";
  let y = 0;
  const addPage = (pageNumber) => {
    if (pages.length) pages[pages.length - 1] = commands;
    commands = "";
    commands += fillRectCommand(0, 0, PAGE_WIDTH, 8, [0.12, 0.34, 0.73]);
    if (logos.panitia) commands += imageCommand("LogoPanitia", LEFT, 23, 80, 40);
    else {
      commands += fillRectCommand(LEFT, 23, 80, 40, [0.91, 0.95, 1]);
      commands += textCommand("REKAP BARIS", LEFT + 6, 46, 10, "F2", [0.12, 0.34, 0.73]);
    }
    if (logos.event) commands += imageCommand("LogoEvent", RIGHT - 80, 23, 80, 40);
    else {
      commands += fillRectCommand(RIGHT - 80, 23, 80, 40, [0.91, 0.95, 1]);
      commands += textCommand(ascii(eventName).slice(0, 15), RIGHT - 76, 46, 8, "F2", [0.12, 0.34, 0.73]);
    }
    commands += textCommand("LEMBAR REKAPITULASI NILAI PESERTA", LEFT + 90, 38, 13, "F2");
    commands += textCommand(ascii(eventName).slice(0, 64), LEFT + 90, 56, 9, "F1", [0.32, 0.4, 0.49]);
    commands += textCommand(`TINGKAT ${tierName} | ${pageNumber}`, LEFT + 90, 70, 9, "F2", [0.12, 0.34, 0.73]);
    commands += lineCommand(LEFT, 78, RIGHT, 78, [0.12, 0.34, 0.73], 1.4);
    y = 98;
    if (pageNumber === 1) {
      const identityLines = [
        `Nama Tim / Peserta: ${participant.displayName}`,
        `Nomor tampil: ${participant.number || "-"}    |    Status penilaian: ${status}`
      ];
      for (const identity of identityLines) {
        commands += textCommand(identity, LEFT + 6, y, 10, "F2");
        y += 16;
      }
      y += 5;
      commands += fillRectCommand(LEFT, y - 11, CONTENT_WIDTH, 20, [0.88, 0.92, 0.97]);
      commands += textCommand("RINCIAN NILAI PER ASPEK DAN JURI", LEFT + 7, y + 3, 9, "F2", [0.12, 0.22, 0.36]);
      y += 24;
    } else {
      commands += textCommand(`${participant.displayName} | Nomor tampil ${participant.number || "-"}`, LEFT, y, 9, "F2");
      y += 19;
    }
    pages.push(null);
  };
  addPage(1);

  criteria.forEach((criterion, index) => {
    const criterionJudges = judges.filter((judge) => (judge.categoryIds || []).includes(criterion.categoryId));
    const details = criterionJudges.map((judge) => {
      const label = judge.label || judge.name;
      const score = (criterion.judgeScores || []).find((item) => item.label === label)?.value;
      return `${label}: ${score === null || score === undefined ? "-" : score}`;
    });
    const detailLines = wrapText(details.length ? details.join(" | ") : "Belum ada juri yang ditugaskan", 100);
    const nameLines = wrapText(`${criterion.categoryName || "Penilaian"} - ${criterion.name}`, 96);
    const rowHeight = Math.max(34, 13 * (nameLines.length + detailLines.length) + 10);
    if (y + rowHeight > PAGE_HEIGHT - 112) addPage(pages.length + 1);
    commands += fillRectCommand(LEFT, y, CONTENT_WIDTH, rowHeight, index % 2 ? [0.97, 0.98, 0.99] : [1, 1, 1]);
    let textY = y + 13;
    for (const line of nameLines) {
      commands += textCommand(line, LEFT + 7, textY, 9, "F2");
      textY += 12;
    }
    for (const line of detailLines) {
      commands += textCommand(line, LEFT + 17, textY, 8);
      textY += 11;
    }
    const weightedTotal = (Number(criterion.total) || 0) * (Number(criterion.weight) || 0);
    commands += textCommand(`Total aspek berbobot: ${weightedTotal}`, RIGHT - 150, y + rowHeight - 5, 8, "F2");
    commands += lineCommand(LEFT, y + rowHeight, RIGHT, y + rowHeight);
    y += rowHeight;
  });

  const penaltyTotal = (penalties || []).reduce((sum, penalty) => (
    sum + (Number(penalty.total) || Number(penalty.quantity) * Number(penalty.value) || 0)
  ), 0);
  const grossTotal = criteria.reduce((sum, criterion) => sum + (Number(criterion.total) || 0) * (Number(criterion.weight) || 0), 0);
  const resultTotal = typeof participant.total === "number" ? participant.total : null;
  const summaryLines = [
    `Total nilai kotor: ${grossTotal}`,
    `Waktu tampil: ${participant.performanceTime || "-"}`,
    `Status: ${status}`
  ];
  (penalties || []).forEach((penalty) => summaryLines.push(
    `Penalti ${penalty.name}: ${penalty.quantity} x ${penalty.value} = ${penalty.total ?? Number(penalty.quantity) * Number(penalty.value)} poin`
  ));
  summaryLines.push(`Total pengurangan penalti: ${penaltyTotal}`);
  summaryLines.push(`TOTAL NILAI AKHIR: ${resultTotal === null ? "Belum lengkap dinilai" : resultTotal}`);
  const summaryHeight = 29 + summaryLines.length * 15;
  if (y + summaryHeight > PAGE_HEIGHT - 52) addPage(pages.length + 1);
  commands += fillRectCommand(LEFT, y + 8, CONTENT_WIDTH, summaryHeight, [0.94, 0.96, 0.99]);
  commands += lineCommand(LEFT, y + 8, RIGHT, y + 8, [0.12, 0.34, 0.73], 1);
  let summaryY = y + 28;
  summaryLines.forEach((line, index) => {
    const isTotal = index === summaryLines.length - 1;
    commands += textCommand(line, LEFT + 9, summaryY, isTotal ? 12 : 9, isTotal ? "F2" : "F1", isTotal ? [0.12, 0.34, 0.73] : [0.09, 0.17, 0.27]);
    summaryY += isTotal ? 22 : 15;
  });
  commands += textCommand("Dokumen rekapitulasi penilaian peserta.", LEFT, PAGE_HEIGHT - 28, 8, "F1", [0.4, 0.45, 0.52]);
  pages[pages.length - 1] = commands;
  return pages;
}

function concatBytes(parts) {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function makePdf(objects) {
  const chunks = [textEncoder.encode("%PDF-1.4\n%RBPDF\n")];
  const offsets = [0];
  let offset = chunks[0].length;
  objects.forEach((object, index) => {
    offsets.push(offset);
    const chunk = concatBytes([
      textEncoder.encode(`${index + 1} 0 obj\n`),
      object,
      textEncoder.encode("\nendobj\n")
    ]);
    chunks.push(chunk);
    offset += chunk.length;
  });
  const xrefOffset = offset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const itemOffset of offsets.slice(1)) xref += `${String(itemOffset).padStart(10, "0")} 00000 n \n`;
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(textEncoder.encode(xref));
  return concatBytes(chunks);
}

function jpegObject(bytes) {
  return concatBytes([
    textEncoder.encode(`<< /Type /XObject /Subtype /Image /Width 360 /Height 180 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`),
    bytes,
    textEncoder.encode("\nendstream")
  ]);
}

export async function buildParticipantScorePdf({
  eventName,
  tierName,
  participant,
  criteria,
  judges,
  penalties,
  eventLogoUrl = "",
  status = "Belum dinilai"
}) {
  const [panitiaLogo, eventLogo] = await Promise.all([
    loadJpeg("/branding/rekap-baris-symbol.png"),
    loadJpeg(eventLogoUrl)
  ]);
  const logos = { panitia: panitiaLogo, event: eventLogo };
  const pageCommands = scorePdfPages({
    eventName,
    tierName,
    participant,
    criteria,
    judges,
    penalties,
    eventLogoUrl,
    status
  }, logos);
  const fontRegularId = 3;
  const fontBoldId = 4;
  const panitiaLogoId = panitiaLogo ? 5 : null;
  const eventLogoId = eventLogo ? (panitiaLogo ? 6 : 5) : null;
  let nextId = 5 + Number(Boolean(panitiaLogo)) + Number(Boolean(eventLogo));
  const pageIds = pageCommands.map(() => {
    const ids = { page: nextId, content: nextId + 1 };
    nextId += 2;
    return ids;
  });
  const objects = [];
  const setObject = (id, value) => { objects[id - 1] = typeof value === "string" ? textEncoder.encode(value) : value; };
  setObject(1, `<< /Type /Catalog /Pages 2 0 R >>`);
  setObject(2, `<< /Type /Pages /Kids [${pageIds.map((item) => `${item.page} 0 R`).join(" ")}] /Count ${pageIds.length} >>`);
  setObject(fontRegularId, `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`);
  setObject(fontBoldId, `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`);
  if (panitiaLogo) setObject(panitiaLogoId, jpegObject(panitiaLogo));
  if (eventLogo) setObject(eventLogoId, jpegObject(eventLogo));
  const xObjects = [
    ...(panitiaLogo ? [`/LogoPanitia ${panitiaLogoId} 0 R`] : []),
    ...(eventLogo ? [`/LogoEvent ${eventLogoId} 0 R`] : [])
  ].join(" ");
  pageCommands.forEach((content, index) => {
    const { page, content: contentId } = pageIds[index];
    setObject(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> /XObject << ${xObjects} >> >> /Contents ${contentId} 0 R >>`);
    const stream = textEncoder.encode(content);
    setObject(contentId, concatBytes([
      textEncoder.encode(`<< /Length ${stream.length} >>\nstream\n`),
      stream,
      textEncoder.encode("endstream")
    ]));
  });
  return makePdf(objects);
}

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zipDateTime(date) {
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    date: ((Math.max(1980, date.getFullYear()) - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  };
}

function littleEndian(values) {
  const result = new Uint8Array(values.reduce((sum, [, size]) => sum + size, 0));
  const view = new DataView(result.buffer);
  let offset = 0;
  for (const [value, size] of values) {
    if (size === 2) view.setUint16(offset, value, true);
    else if (size === 4) view.setUint32(offset, value, true);
    offset += size;
  }
  return result;
}

export function buildZipArchive(files) {
  if (files.length > 65535) throw new Error("ZIP tidak dapat memuat lebih dari 65.535 dokumen.");
  const localRecords = [];
  const centralRecords = [];
  let localOffset = 0;
  const dateTime = zipDateTime(new Date());
  for (const file of files) {
    const name = textEncoder.encode(file.name);
    const data = file.data instanceof Uint8Array ? file.data : new Uint8Array(file.data);
    const checksum = crc32(data);
    const header = littleEndian([
      [0x04034b50, 4], [20, 2], [0x0800, 2], [0, 2],
      [dateTime.time, 2], [dateTime.date, 2], [checksum, 4],
      [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]
    ]);
    localRecords.push(header, name, data);
    const centralHeader = littleEndian([
      [0x02014b50, 4], [20, 2], [20, 2], [0x0800, 2], [0, 2],
      [dateTime.time, 2], [dateTime.date, 2], [checksum, 4],
      [data.length, 4], [data.length, 4], [name.length, 2],
      [0, 2], [0, 2], [0, 2], [0, 4], [localOffset, 4]
    ]);
    centralRecords.push(centralHeader, name);
    localOffset += header.length + name.length + data.length;
  }
  const centralDirectory = concatBytes(centralRecords);
  const endRecord = littleEndian([
    [0x06054b50, 4], [0, 2], [0, 2], [files.length, 2],
    [files.length, 2], [centralDirectory.length, 4], [localOffset, 4], [0, 2]
  ]);
  return concatBytes([...localRecords, centralDirectory, endRecord]);
}
