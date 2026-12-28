import test from "node:test";
import assert from "node:assert/strict";
import {
  ORGANIZER_MENU_ALIASES,
  ORGANIZER_MENU_ITEMS,
  ORGANIZER_MOBILE_PRIMARY_IDS,
  ORGANIZER_MOBILE_SECONDARY_IDS,
  resolveOrganizerMenuSelection,
} from "../src/config/organizerMenu.js";

test("Organizer navigation has five canonical menu entries", () => {
  assert.deepEqual(ORGANIZER_MENU_ITEMS.map((menu) => menu.id), [
    "event",
    "peserta",
    "hasil",
    "voting-tiket",
    "qr-scanner",
  ]);
});

test("all legacy organizer links resolve to a configured menu tab", () => {
  assert.deepEqual(Object.keys(ORGANIZER_MENU_ALIASES).sort(), [
    "attendance",
    "create",
    "dashboard",
    "events",
    "leaderboard",
    "manual-payment-verification",
    "participant-config",
    "registrations",
    "scanner",
    "staff",
    "ticketing-config",
    "voting-config",
  ]);
  for (const [legacyId, target] of Object.entries(ORGANIZER_MENU_ALIASES)) {
    assert.ok(ORGANIZER_MENU_ITEMS.some((menu) => (
      menu.id === target.menu && menu.tabs.some((tab) => tab.id === target.tab)
    )), `legacy alias "${legacyId}" points to a configured menu tab`);
    assert.deepEqual(resolveOrganizerMenuSelection(legacyId, ""), {
      menuId: target.menu,
      tabId: target.tab,
      section: ORGANIZER_MENU_ITEMS.find((menu) => menu.id === target.menu).tabs.find((tab) => tab.id === target.tab).section,
    });
  }
});

test("organizer ticket menu excludes voting and redirects legacy voting tabs to tickets", () => {
  const serviceMenu = ORGANIZER_MENU_ITEMS.find((menu) => menu.id === "voting-tiket");
  assert.equal(serviceMenu.label, "Tiket");
  assert.equal(serviceMenu.mobileLabel, "Tiket");
  assert.deepEqual(serviceMenu.tabs.map((tab) => tab.id), [
    "ticketing-config",
    "manual-payment-verification",
  ]);
  assert.deepEqual(ORGANIZER_MENU_ITEMS.find((menu) => menu.id === "peserta").tabs.map((tab) => tab.label), [
    "Pendaftaran",
    "Konfigurasi Peserta",
    "Absensi",
  ]);
  assert.deepEqual(resolveOrganizerMenuSelection("attendance", ""), {
    menuId: "peserta",
    tabId: "attendance",
    section: "attendance",
  });
  assert.deepEqual(resolveOrganizerMenuSelection("voting-tiket", "voting-config"), {
    menuId: "voting-tiket",
    tabId: "ticketing-config",
    section: "ticketing-config",
  });
  assert.deepEqual(resolveOrganizerMenuSelection("voting-config", ""), {
    menuId: "voting-tiket",
    tabId: "ticketing-config",
    section: "ticketing-config",
  });
  assert.deepEqual(resolveOrganizerMenuSelection("manual-payment-verification", ""), {
    menuId: "voting-tiket",
    tabId: "manual-payment-verification",
    section: "manual-payment-verification",
  });
});

test("Organizer mobile navigation includes all five menus exactly once", () => {
  assert.deepEqual(ORGANIZER_MOBILE_PRIMARY_IDS, ["event", "peserta", "hasil", "voting-tiket", "qr-scanner"]);
  assert.deepEqual(ORGANIZER_MOBILE_SECONDARY_IDS, []);
  const allIds = [...ORGANIZER_MOBILE_PRIMARY_IDS, ...ORGANIZER_MOBILE_SECONDARY_IDS];
  assert.equal(new Set(allIds).size, 5);
  assert.deepEqual([...allIds].sort(), ORGANIZER_MENU_ITEMS.map((menu) => menu.id).sort());
});
