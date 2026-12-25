const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizePhone, normalizeIndonesianCheckoutPhone, phoneLookupCandidates, whatsappRecipient } = require("../backend/phone.cjs");
const {
  buildAccountRejectionMessage,
  buildManualPaymentNotificationMessage,
  buildResetMessage,
  buildTicketConfirmationMessage,
  buildVoteConfirmationMessage,
  getFonnteConfig
} = require("../backend/whatsapp.cjs");

test("phone normalization preserves registered format and maps local Indonesian numbers for WhatsApp", () => {
  assert.equal(normalizePhone("+62 812-3456-7890"), "+6281234567890");
  assert.ok(phoneLookupCandidates("+62 812-3456-7890").includes("081234567890"));
  assert.ok(phoneLookupCandidates("0812 3456 7890").includes("+6281234567890"));
  assert.equal(whatsappRecipient("0812 3456 7890"), "6281234567890");
  assert.equal(whatsappRecipient("+62 812-3456-7890"), "6281234567890");
  assert.equal(whatsappRecipient("invalid"), null);
});

test("public checkout normalizes accepted Indonesian phone formats", () => {
  assert.equal(normalizeIndonesianCheckoutPhone("0812 3456 7890"), "6281234567890");
  assert.equal(normalizeIndonesianCheckoutPhone("81234567890"), "6281234567890");
  assert.equal(normalizeIndonesianCheckoutPhone("+62 812-3456-7890"), "6281234567890");
  assert.equal(normalizeIndonesianCheckoutPhone("6281234567890"), "6281234567890");
  assert.equal(normalizeIndonesianCheckoutPhone("0812abc"), null);
  assert.equal(normalizeIndonesianCheckoutPhone("14155552671"), null);
});

test("reset message contains expiry, reset link, and safe single-line display name", () => {
  const message = buildResetMessage("Nama\nPalsu", "https://rekapbaris.com/?resetToken=test-token");
  assert.match(message, /^Halo Nama Palsu,/);
  assert.match(message, /https:\/\/rekapbaris\.com\/\?resetToken=test-token/);
  assert.match(message, /60 menit/);
});

test("account rejection message includes the reason and removes control characters from the name", () => {
  const message = buildAccountRejectionMessage("Nama\nPalsu", "Berkas belum lengkap.");
  assert.match(message, /^Halo Nama Palsu,/);
  assert.match(message, /Alasan: Berkas belum lengkap\./);
});

test("ticket confirmation includes event details, each unique code, and its scannable QR link", () => {
  const message = buildTicketConfirmationMessage({
    buyerName: "Nama\nPembeli",
    eventName: "Kejuaraan Baris Berbaris",
    eventDate: "Sabtu, 21 November 2026 09.00",
    quantity: 2,
    tickets: [
      { ticketCode: "RKB-20261121-000001", qrCodeUrl: "https://rekapbaris.com/api/tickets/RKB-20261121-000001/qr" },
      { ticketCode: "RKB-20261121-000002", qrCodeUrl: "https://rekapbaris.com/api/tickets/RKB-20261121-000002/qr" }
    ]
  });
  assert.match(message, /Kejuaraan Baris Berbaris/);
  assert.match(message, /Jumlah tiket: 2/);
  assert.match(message, /RKB-20261121-000001/);
  assert.match(message, /RKB-20261121-000002/);
  assert.match(message, /\/api\/tickets\/RKB-20261121-000002\/qr/);
  assert.doesNotMatch(message, /Halo Nama\nPembeli/);
});

test("vote confirmation includes event, selected team, and vote quantity", () => {
  const message = buildVoteConfirmationMessage({
    buyerName: "Nama",
    eventName: "Event Nasional",
    participantName: "Pasukan Garuda",
    quantity: 5
  });
  assert.match(message, /Event Nasional/);
  assert.match(message, /Pasukan Garuda/);
  assert.match(message, /5/);
  assert.match(message, /berhasil/i);
});

test("manual payment notification covers pending vote and ticket details", () => {
  const voteMessage = buildManualPaymentNotificationMessage({
    type: "VOTE",
    eventName: "Event Nasional",
    teamName: "Pasukan Garuda",
    buyerName: "Pendukung",
    buyerContact: "6281234567890",
    quantity: 4,
    amount: 20000,
    supportMessage: "Semangat!"
  });
  assert.match(voteMessage, /Vote Baru Masuk \(Menunggu Verifikasi\)/);
  assert.match(voteMessage, /Pasukan Garuda/);
  assert.match(voteMessage, /4/);
  assert.match(voteMessage, /Rp20\.000/);
  assert.match(voteMessage, /Semangat!/);
  assert.match(voteMessage, /Voting & Tiket → Verifikasi/);

  const ticketMessage = buildManualPaymentNotificationMessage({
    type: "TICKET",
    eventName: "Event Nasional",
    categoryName: "Tribun",
    buyerName: "Pembeli",
    buyerContact: "pembeli@example.test",
    quantity: 2,
    amount: 50000
  });
  assert.match(ticketMessage, /Pesanan Tiket Baru \(Menunggu Verifikasi\)/);
  assert.match(ticketMessage, /Kategori tiket: Tribun/);
  assert.match(ticketMessage, /pembeli@example\.test/);
  assert.match(ticketMessage, /Rp50\.000/);
});

test("Fonnte is disabled until a server-side API token is configured", () => {
  assert.equal(getFonnteConfig({}), null);
  assert.deepEqual(getFonnteConfig({ FONNTE_TOKEN: " token " }), {
    token: "token",
    apiUrl: "https://api.fonnte.com/send"
  });
  assert.equal(getFonnteConfig({ FONNTE_TOKEN: "token", FONNTE_API_URL: "https://wa.example.test/send" }).apiUrl, "https://wa.example.test/send");
});

test("order and registration status notifications include transaction references and clear statuses", () => {
  const { buildOrderStatusMessage, buildRegistrationStatusMessage } = require("../backend/whatsapp.cjs");
  assert.match(buildOrderStatusMessage({
    name: "Nama",
    item: "Tiket Event",
    orderId: "rb-order-1",
    status: "Lunas",
    amount: 25000
  }), /rb-order-1/);
  assert.match(buildRegistrationStatusMessage({
    name: "Nama",
    eventName: "Event",
    teamName: "Garuda",
    status: "Terverifikasi"
  }), /Terverifikasi/);
});

test("reset message is submitted to Fonnte with token authorization and international target", async (t) => {
  const originalToken = process.env.FONNTE_TOKEN;
  const originalApiUrl = process.env.FONNTE_API_URL;
  process.env.FONNTE_TOKEN = "test-fonnte-token";
  process.env.FONNTE_API_URL = "https://fonnte.example.test/message";
  const fetchMock = t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    status: 200,
    json: async () => ({ status: true, id: ["message-id"] })
  }));
  try {
    const { sendPasswordResetWhatsApp } = require("../backend/whatsapp.cjs");
    await sendPasswordResetWhatsApp({
      phone: "6281234567890",
      name: "Nama",
      resetUrl: "https://rekapbaris.com/?resetToken=random-token"
    });
    assert.equal(fetchMock.mock.calls.length, 1);
    assert.equal(fetchMock.mock.calls[0].arguments[0], "https://fonnte.example.test/message");
    const options = fetchMock.mock.calls[0].arguments[1];
    assert.equal(options.headers.Authorization, "test-fonnte-token");
    assert.ok(options.body instanceof FormData);
    assert.equal(options.body.get("target"), "6281234567890");
    assert.equal(options.body.get("countryCode"), "0");
    assert.match(options.body.get("message"), /random-token/);
  } finally {
    if (originalToken === undefined) delete process.env.FONNTE_TOKEN;
    else process.env.FONNTE_TOKEN = originalToken;
    if (originalApiUrl === undefined) delete process.env.FONNTE_API_URL;
    else process.env.FONNTE_API_URL = originalApiUrl;
  }
});

test("account rejection notification sends the admin reason to the registered WhatsApp", async (t) => {
  const originalToken = process.env.FONNTE_TOKEN;
  process.env.FONNTE_TOKEN = "test-fonnte-token";
  const fetchMock = t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    status: 200,
    json: async () => ({ status: true, id: ["message-id"] })
  }));
  try {
    const { sendAccountRejectionWhatsApp } = require("../backend/whatsapp.cjs");
    await sendAccountRejectionWhatsApp({
      phone: "6281234567890",
      name: "Nama",
      reason: "Dokumen pendaftaran belum lengkap."
    });
    const options = fetchMock.mock.calls[0].arguments[1];
    assert.equal(options.headers.Authorization, "test-fonnte-token");
    assert.equal(options.body.get("target"), "6281234567890");
    assert.match(options.body.get("message"), /Dokumen pendaftaran belum lengkap\./);
  } finally {
    if (originalToken === undefined) delete process.env.FONNTE_TOKEN;
    else process.env.FONNTE_TOKEN = originalToken;
  }
});

test("Fonnte application-level failures are not treated as successful delivery", async (t) => {
  const originalToken = process.env.FONNTE_TOKEN;
  process.env.FONNTE_TOKEN = "test-fonnte-token";
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    status: 200,
    json: async () => ({ status: false, reason: "device disconnected" })
  }));
  try {
    const { sendPasswordResetWhatsApp } = require("../backend/whatsapp.cjs");
    await assert.rejects(
      sendPasswordResetWhatsApp({ phone: "6281234567890", name: "Nama", resetUrl: "https://example.com/reset" }),
      /Fonnte did not accept/
    );
  } finally {
    if (originalToken === undefined) delete process.env.FONNTE_TOKEN;
    else process.env.FONNTE_TOKEN = originalToken;
  }
});

test("ticket WhatsApp message is sent to Fonnte as an Indonesian recipient", async (t) => {
  const originalToken = process.env.FONNTE_TOKEN;
  process.env.FONNTE_TOKEN = "test-fonnte-token";
  const fetchMock = t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    status: 200,
    json: async () => ({ status: true })
  }));
  try {
    const { sendTicketConfirmationWhatsApp } = require("../backend/whatsapp.cjs");
    await sendTicketConfirmationWhatsApp({
      phone: "0812 3456 7890",
      buyerName: "Nama",
      eventName: "Event",
      eventDate: "Tanggal",
      quantity: 1,
      tickets: [{ ticketCode: "RKB-20261121-000001", qrCodeUrl: "https://rekapbaris.com/qr" }]
    });
    const [url, options] = fetchMock.mock.calls[0].arguments;
    assert.equal(url, "https://api.fonnte.com/send");
    assert.equal(options.headers.Authorization, "test-fonnte-token");
    assert.equal(options.body.get("target"), "6281234567890");
    assert.match(options.body.get("message"), /RKB-20261121-000001/);
  } finally {
    if (originalToken === undefined) delete process.env.FONNTE_TOKEN;
    else process.env.FONNTE_TOKEN = originalToken;
  }
});
