const DEFAULT_FONNTE_SEND_URL = "https://api.fonnte.com/send";
const { whatsappRecipient } = require("./phone.cjs");

function getFonnteConfig(env = process.env) {
  const token = env.FONNTE_TOKEN?.trim();
  return token ? { token, apiUrl: env.FONNTE_API_URL?.trim() || DEFAULT_FONNTE_SEND_URL } : null;
}

function buildResetMessage(name, resetUrl) {
  const safeName = name.replace(/[\r\n\u0000-\u001f\u007f]/g, " ").trim();
  return `Halo ${safeName}, gunakan tautan ini untuk mengatur ulang password Rekap Baris:\n${resetUrl}\n\nTautan berlaku selama 60 menit. Jika Anda tidak meminta reset password, abaikan pesan ini.`;
}

function buildAccountRejectionMessage(name, reason) {
  const safeName = String(name || "Pengguna").replace(/[\r\n\u0000-\u001f\u007f]/g, " ").trim();
  const safeReason = String(reason || "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  return `Halo ${safeName}, pengajuan akun Rekap Baris Anda belum dapat disetujui.\n\nAlasan: ${safeReason}\n\nSilakan perbaiki data sesuai keterangan di atas lalu hubungi Admin jika memerlukan bantuan.`;
}

function safeMessageText(value, fallback = "") {
  return String(value || fallback).replace(/[\r\n\u0000-\u001f\u007f]/g, " ").trim();
}

function buildTicketConfirmationMessage({ buyerName, eventName, eventDate, quantity, tickets }) {
  const ticketLines = tickets.map(({ ticketCode, qrCodeUrl }, index) =>
    `${index + 1}. ${ticketCode}\n   QR E-Tiket: ${qrCodeUrl}`
  );
  return [
    `Halo ${safeMessageText(buyerName, "Pembeli")}, terima kasih. Pembayaran E-Tiket Rekap Baris Anda telah berhasil.`,
    "",
    `Event: ${safeMessageText(eventName, "Event")}`,
    `Tanggal: ${safeMessageText(eventDate, "Jadwal menyusul")}`,
    `Jumlah tiket: ${quantity}`,
    "",
    "Kode tiket dan QR untuk dipindai saat masuk:",
    ...ticketLines,
    "",
    "Simpan pesan ini dan tunjukkan QR tiket masing-masing saat memasuki lokasi event."
  ].join("\n");
}

function buildVoteConfirmationMessage({ buyerName, eventName, participantName, quantity }) {
  return [
    `Halo ${safeMessageText(buyerName, "Pembeli")}, pembayaran vote Rekap Baris Anda berhasil.`,
    "",
    `Event: ${safeMessageText(eventName, "Event")}`,
    `Pasukan pilihan: ${safeMessageText(participantName, "Pasukan")}`,
    `Jumlah vote berhasil ditambahkan: ${quantity}`,
    "",
    "Terima kasih telah mendukung pasukan pilihan Anda."
  ].join("\n");
}

function buildManualVoteDecisionMessage({
  decision,
  buyerName,
  eventName,
  teamName,
  requestedQuantity,
  approvedQuantity,
  reason
}) {
  const isCustom = decision === "CUSTOM" || decision === "PARTIAL";
  const approved = Number(approvedQuantity) || 0;
  const requested = Number(requestedQuantity) || 0;
  const decisionLabel = approved > requested
    ? "Vote Disesuaikan (ACC Custom)"
    : approved < requested
      ? "Vote Disesuaikan Sebagian (ACC Custom, sesuai mutasi)"
      : "Vote Disetujui (ACC Custom)";
  return [
    `Halo ${safeMessageText(buyerName, "Pendukung")},`,
    "",
    isCustom ? decisionLabel : "Vote Ditolak",
    `Event: ${safeMessageText(eventName, "Event")}`,
    `Tim/Sekolah: ${safeMessageText(teamName, "Tim")}`,
    ...(isCustom ? [
      `Jumlah vote diminta: ${requested}`,
      `Jumlah vote disetujui: ${approved}`
    ] : [`Jumlah vote diminta: ${requested}`]),
    `Alasan: ${safeMessageText(reason)}`,
    "",
    "Terima kasih atas dukungan Anda."
  ].join("\n");
}

function buildManualPaymentNotificationMessage({
  type,
  eventName,
  teamName,
  categoryName,
  buyerName,
  buyerContact,
  quantity,
  amount,
  supportMessage
}) {
  const isVote = type === "VOTE";
  return [
    isVote ? "Vote Baru Masuk (Menunggu Verifikasi)" : "Pesanan Tiket Baru (Menunggu Verifikasi)",
    "",
    `Event: ${safeMessageText(eventName, "Event")}`,
    isVote
      ? `Tim/Sekolah: ${safeMessageText(teamName, "Tim")}`
      : `Kategori tiket: ${safeMessageText(categoryName, "Tiket")}`,
    `Nama: ${safeMessageText(buyerName, "Pembeli")}`,
    `WA/Email: ${safeMessageText(buyerContact, "Tidak tersedia")}`,
    `Jumlah ${isVote ? "vote" : "tiket"}: ${Number(quantity) || 0}`,
    `Nominal: Rp${Number(amount || 0).toLocaleString("id-ID")}`,
    ...(isVote && supportMessage ? [`Pesan dukungan: ${safeMessageText(supportMessage)}`] : []),
    "",
    "Silakan cek menu Voting & Tiket → Verifikasi untuk meninjau bukti pembayaran."
  ].join("\n");
}

function buildOrderStatusMessage({ name, item, orderId, status, amount }) {
  return [
    `Halo ${safeMessageText(name, "Pengguna")}, status transaksi Rekap Baris Anda diperbarui.`,
    "",
    `Transaksi: ${safeMessageText(item, "Pesanan")}`,
    `Status: ${safeMessageText(status)}`,
    `Nomor resi: ${safeMessageText(orderId)}`,
    `Total: Rp${Number(amount || 0).toLocaleString("id-ID")}`,
    "",
    "Simpan nomor resi ini sebagai bukti transaksi."
  ].join("\n");
}

function buildRegistrationStatusMessage({ name, eventName, teamName, status }) {
  return [
    `Halo ${safeMessageText(name, "Peserta")}, status pendaftaran Rekap Baris Anda diperbarui.`,
    "",
    `Event: ${safeMessageText(eventName, "Event")}`,
    `Tim: ${safeMessageText(teamName, "Peserta")}`,
    `Status: ${safeMessageText(status)}`,
    "",
    "Silakan periksa halaman Pendaftaran Saya untuk melihat detail dan bukti pendaftaran."
  ].join("\n");
}

async function sendFonnteMessage({ phone, message }) {
  const config = getFonnteConfig();
  if (!config) throw new Error("Fonnte API is not configured.");
  const target = whatsappRecipient(phone);
  if (!target) throw new Error("Buyer WhatsApp number is invalid.");

  const body = new FormData();
  body.set("target", target);
  body.set("message", message);
  body.set("countryCode", "0");
  body.set("preview", "false");

  const response = await fetch(config.apiUrl, {
    method: "POST",
    headers: { Authorization: config.token },
    body,
    signal: AbortSignal.timeout(10_000)
  });
  if (!response.ok) throw new Error(`Fonnte API returned HTTP ${response.status}.`);
  const result = await response.json();
  if (result.status !== true) throw new Error("Fonnte did not accept the WhatsApp message.");
}

async function sendTicketConfirmationWhatsApp(details) {
  if (!Array.isArray(details.tickets) || details.tickets.length < 1) {
    throw new TypeError("At least one issued ticket is required for delivery.");
  }
  await sendFonnteMessage({
    phone: details.phone,
    message: buildTicketConfirmationMessage(details)
  });
}

async function sendVoteConfirmationWhatsApp(details) {
  await sendFonnteMessage({
    phone: details.phone,
    message: buildVoteConfirmationMessage(details)
  });
}

async function sendOrderStatusWhatsApp({ phone, ...details }) {
  await sendFonnteMessage({ phone, message: buildOrderStatusMessage(details) });
}

async function sendManualPaymentNotificationWhatsApp({ phone, ...details }) {
  await sendFonnteMessage({
    phone,
    message: buildManualPaymentNotificationMessage(details)
  });
}

async function sendManualVoteDecisionWhatsApp({ phone, ...details }) {
  await sendFonnteMessage({
    phone,
    message: buildManualVoteDecisionMessage(details)
  });
}

async function sendRegistrationStatusWhatsApp({ phone, ...details }) {
  await sendFonnteMessage({ phone, message: buildRegistrationStatusMessage(details) });
}

async function sendPasswordResetWhatsApp({ phone, name, resetUrl }) {
  const config = getFonnteConfig();
  if (!config) throw new Error("Fonnte API is not configured.");

  const body = new FormData();
  body.set("target", phone);
  body.set("message", buildResetMessage(name, resetUrl));
  body.set("countryCode", "0");
  body.set("preview", "false");

  const response = await fetch(config.apiUrl, {
    method: "POST",
    headers: { Authorization: config.token },
    body,
    signal: AbortSignal.timeout(10_000)
  });
  if (!response.ok) throw new Error(`Fonnte API returned HTTP ${response.status}.`);

  const result = await response.json();
  if (result.status !== true) throw new Error("Fonnte did not accept the password reset message.");
}

async function sendAccountRejectionWhatsApp({ phone, name, reason }) {
  const config = getFonnteConfig();
  if (!config) throw new Error("Fonnte belum dikonfigurasi. Isi FONNTE_TOKEN di environment server.");

  const body = new FormData();
  body.set("target", phone);
  body.set("message", buildAccountRejectionMessage(name, reason));
  body.set("countryCode", "0");

  const response = await fetch(config.apiUrl, {
    method: "POST",
    headers: { Authorization: config.token },
    body,
    signal: AbortSignal.timeout(10_000)
  });
  if (!response.ok) throw new Error(`Fonnte mengembalikan HTTP ${response.status}.`);

  const result = await response.json();
  if (result.status !== true) throw new Error("Fonnte menolak pengiriman pesan WhatsApp.");
}

module.exports = {
  buildAccountRejectionMessage,
  buildOrderStatusMessage,
  buildManualPaymentNotificationMessage,
  buildManualVoteDecisionMessage,
  buildRegistrationStatusMessage,
  buildResetMessage,
  buildTicketConfirmationMessage,
  buildVoteConfirmationMessage,
  getFonnteConfig,
  sendAccountRejectionWhatsApp,
  sendOrderStatusWhatsApp,
  sendManualPaymentNotificationWhatsApp,
  sendManualVoteDecisionWhatsApp,
  sendPasswordResetWhatsApp,
  sendRegistrationStatusWhatsApp,
  sendTicketConfirmationWhatsApp,
  sendVoteConfirmationWhatsApp
};
