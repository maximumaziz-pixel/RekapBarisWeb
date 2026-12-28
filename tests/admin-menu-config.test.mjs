import test from "node:test";
import assert from "node:assert/strict";
import {
  ADMIN_MENU_ALIASES,
  ADMIN_MENU_ITEMS,
  ADMIN_MOBILE_PRIMARY_IDS,
  ADMIN_MOBILE_SECONDARY_IDS,
  getAdminMenus,
  resolveAdminMenuSelection,
} from "../src/config/adminMenu.js";

test("Admin menu has nine canonical entries and preserves all legacy section aliases", () => {
  assert.equal(ADMIN_MENU_ITEMS.length, 9);
  assert.deepEqual(Object.keys(ADMIN_MENU_ALIASES).sort(), [
    "announcement",
    "attendance",
    "event-summary",
    "events",
    "leaderboard",
    "manual-payment-verification",
    "merch",
    "overview",
    "participant-config",
    "payments",
    "ranking-config",
    "registrations",
    "scanner",
    "score-edit",
    "scoring-config",
    "ticketing-config",
    "users",
    "voting-config",
  ]);
  for (const [legacyId, target] of Object.entries(ADMIN_MENU_ALIASES)) {
    assert.ok(ADMIN_MENU_ITEMS.some((menu) => (
      menu.id === target.menu && menu.tabs.some((tab) => tab.id === target.tab)
    )), `legacy alias "${legacyId}" points to a configured menu tab`);
  }
});

test("Admin mobile navigation has four primary and five secondary menu entries", () => {
  assert.deepEqual(ADMIN_MOBILE_PRIMARY_IDS, ["dashboard", "event", "peserta", "hasil-lomba"]);
  assert.deepEqual(ADMIN_MOBILE_SECONDARY_IDS, ["aturan-penilaian", "voting-tiket", "qr-scanner", "katalog", "akun"]);
  assert.equal(ADMIN_MOBILE_PRIMARY_IDS.length + ADMIN_MOBILE_SECONDARY_IDS.length, 9);
});

test("payments tab is available only to ADMIN, including legacy direct links", () => {
  const adminPaymentTabs = getAdminMenus("ADMIN").find((menu) => menu.id === "voting-tiket").tabs;
  const staffPaymentTabs = getAdminMenus("TIM_REKAP").find((menu) => menu.id === "voting-tiket").tabs;

  assert.ok(adminPaymentTabs.some((tab) => tab.id === "payments"));
  assert.ok(adminPaymentTabs.some((tab) => tab.id === "manual-payment-verification"));
  assert.ok(adminPaymentTabs.some((tab) => tab.id === "voting-config"));
  assert.ok(adminPaymentTabs.some((tab) => tab.id === "ticketing-config"));
  assert.ok(staffPaymentTabs.some((tab) => tab.id === "manual-payment-verification"));
  assert.ok(!staffPaymentTabs.some((tab) => tab.id === "payments"));
  assert.deepEqual(resolveAdminMenuSelection("voting-tiket", "payments", "TIM_REKAP"), {
    menuId: "voting-tiket",
    tabId: "voting-config",
    section: "voting-config",
  });

  assert.deepEqual(resolveAdminMenuSelection("payments", "", "TIM_REKAP"), {
    menuId: "voting-tiket",
    tabId: "voting-config",
    section: "voting-config",
  });
});

test("ADMIN Peserta menu includes Absensi while TIM_REKAP does not", () => {
  const participantTabs = getAdminMenus("ADMIN").find((menu) => menu.id === "peserta").tabs;
  const staffParticipantTabs = getAdminMenus("TIM_REKAP").find((menu) => menu.id === "peserta").tabs;

  assert.ok(participantTabs.some((tab) => tab.id === "attendance" && tab.section === "attendance"));
  assert.ok(!staffParticipantTabs.some((tab) => tab.id === "attendance"));
  assert.deepEqual(resolveAdminMenuSelection("attendance", "", "ADMIN"), {
    menuId: "peserta",
    tabId: "attendance",
    section: "attendance",
  });
});
