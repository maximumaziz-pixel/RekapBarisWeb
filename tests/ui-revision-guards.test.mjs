import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import test from "node:test";
import postcss from "postcss";

const require = createRequire(import.meta.url);
const { parse: parseJsx } = require("next/dist/compiled/babel/parser");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(path.join(root, file), "utf8");
const cssFiles = ["app/globals.css", "src/styles.css", "hud-theme.css"];
const hud = postcss.parse(read("hud-theme.css"));

function rules(rootNode) {
  const result = [];
  rootNode.walkRules((rule) => result.push(rule));
  return result;
}

function declarations(rule) {
  return Object.fromEntries(
    rule.nodes
      .filter((node) => node.type === "decl")
      .map(({ prop, value }) => [prop, value])
  );
}

function bindPattern(pattern, bindings) {
  if (!pattern) return;
  if (pattern.type === "Identifier") {
    bindings.add(pattern.name);
  } else if (pattern.type === "RestElement") {
    bindPattern(pattern.argument, bindings);
  } else if (pattern.type === "AssignmentPattern") {
    bindPattern(pattern.left, bindings);
  } else if (pattern.type === "ObjectPattern") {
    pattern.properties.forEach((property) =>
      bindPattern(property.type === "RestElement" ? property.argument : property.value, bindings)
    );
  } else if (pattern.type === "ArrayPattern") {
    pattern.elements.forEach((element) => bindPattern(element, bindings));
  }
}

const revisedJsxFiles = [
  "app/dashboard/AdminDashboardClient.jsx",
  "app/dashboard/AdminDashboardShell.jsx",
  "app/dashboard/AdminEventSummaryPanel.jsx",
  "app/dashboard/MemberDashboardClient.jsx",
  "app/juri/JuriAssessmentPages.jsx",
  "app/peserta/dashboard/page.jsx",
  "app/peserta/events/page.jsx",
  "app/peserta/registrations/page.jsx",
  "components/PWAInstallBanner.tsx",
  "src/AppShared.jsx",
  "src/components/ActionButton.jsx",
  "src/components/AssignJudgeModal.jsx",
  "src/components/CatalogManagementSection.jsx",
  "src/components/EventDirectoryCard.jsx",
  "src/components/EventManagementSection.jsx",
  "src/components/EventStaffManagement.jsx",
  "src/components/EventSummaryDashboard.jsx",
  "src/components/IconButton.jsx",
  "src/components/MerchandiseAdminSection.jsx",
  "src/components/ParticipantConfigurationSection.jsx",
  "src/components/ParticipantHistoryContent.jsx",
  "src/components/ParticipantRosterEditor.jsx",
  "src/components/QRScanner.jsx",
  "src/components/RankingConfiguration.jsx",
  "src/components/RegistrationManagement.jsx",
  "src/components/ScoringConfigSection.jsx",
  "src/components/ScoringFormatConfiguration.jsx",
  "src/components/ScoringModule.jsx",
  "src/components/ScoringPhaseSelector.jsx",
  "src/components/TicketingConfigCard.jsx",
  "src/components/ToggleSwitch.jsx",
  "src/components/UserManagementDashboard.jsx",
  "src/views/EVotingPage.jsx",
  "src/views/EventsPage.jsx",
  "src/views/TicketingPage.jsx",
];

test("PWA install prompt is global, install-aware, and dismissed only for the current session", () => {
  const component = read("components/PWAInstallBanner.tsx");
  const hook = read("hooks/usePWAInstall.ts");
  const layout = read("app/layout.tsx");
  assert.match(component, /sessionStorage\.getItem/);
  assert.match(component, /sessionStorage\.setItem/);
  assert.doesNotMatch(component, /localStorage/);
  assert.match(component, /Pasang Aplikasi RekapBaris/);
  assert.match(component, /Install app \/ Tambahkan ke layar utama/);
  assert.match(component, /Tambahkan ke Layar Utama \(Add to Home Screen\)/);
  assert.match(hook, /matchMedia\('\(display-mode: standalone\)'\)/);
  assert.match(hook, /standalone === true/);
  assert.match(hook, /addEventListener\('appinstalled'/);
  assert.equal((layout.match(/<PWAInstallBanner\s*\/>/g) || []).length, 1);
  assert.doesNotMatch(read("src/AppShared.jsx"), /PWAInstallBanner/);
});

test("homepage poster stays constrained in normal flow above the hero actions", () => {
  const featureColumn = rules(hud).filter((rule) => rule.selector === ".public-site-shell .home-hero-feature-column").at(-1);
  const posterFrame = rules(hud).filter((rule) => (
    rule.selector === ".public-site-shell .home-hero-poster-frame" && declarations(rule).display
  )).at(-1);
  const posterImage = rules(hud).filter((rule) => rule.selector === ".public-site-shell .home-hero-poster-frame > .home-hero-poster-link > img").at(-1);
  const actions = rules(hud).filter((rule) => (
    rule.selector === ".public-site-shell .home-hero-actions" && declarations(rule).position
  )).at(-1);

  assert.deepEqual(
    (({ display, "flex-direction": direction, gap, "min-height": minHeight }) => ({ display, direction, gap, minHeight }))(declarations(featureColumn)),
    { display: "flex", direction: "column", gap: "14px", minHeight: "0" }
  );
  assert.equal(declarations(posterFrame).display, "flex");
  assert.equal(declarations(posterFrame).height, "clamp(240px, 44vh, 360px)");
  assert.equal(declarations(posterFrame).overflow, "hidden");
  assert.equal(declarations(posterFrame).flex, "0 0 auto");
  assert.equal(declarations(posterImage).width, "auto");
  assert.equal(declarations(posterImage).height, "100%");
  assert.equal(declarations(posterImage)["max-width"], "100%");
  assert.equal(declarations(posterImage)["max-height"], "100%");
  assert.equal(declarations(posterImage)["object-fit"], "contain");
  assert.equal(declarations(actions).position, "static");
  assert.equal(declarations(actions)["flex-wrap"], "nowrap");
  assert.match(read("hud-theme.css"), /@media \(min-width: 1024px\)\s*\{\s*\.public-site-shell \.home-hero-poster-frame\s*\{\s*height: clamp\(300px, 48vh, 410px\)/);
});

test("IconButton exposes its link, label, and boolean disclosure contracts", () => {
  const source = read("src/components/IconButton.jsx");
  assert.match(source, /if\s*\(href\)/);
  assert.match(source, /aria-label=\{label\}/);
  assert.match(source, /title=\{label\}/);
  assert.match(source, /"aria-expanded":\s*ariaExpanded/);
  assert.match(source, /aria-expanded=\{typeof ariaExpanded === "boolean" \? ariaExpanded : undefined\}/);
});

test("ToggleSwitch keeps the accessible switch state", () => {
  const source = read("src/components/ToggleSwitch.jsx");
  assert.match(source, /role="switch"/);
  assert.match(source, /aria-checked=\{isChecked\}/);
});

test("dashboard registration actions use the supplied refresh callback", () => {
  const source = read("src/AppShared.jsx");
  const dashboardPage = source.slice(source.indexOf("export function DashboardPage("));

  assert.notEqual(dashboardPage, source);
  assert.doesNotMatch(dashboardPage, /\brefreshDashboard\b/);
  assert.equal((dashboardPage.match(/await onRefresh\?\.\(\)/g) || []).length, 5);
  assert.doesNotMatch(read("src/components/RegistrationManagement.jsx"), /\brefreshDashboard\b/);
});

test("scoring formula checklist escapes modal clipping and keeps its footer visible", () => {
  const source = read("src/components/ScoringFormatConfiguration.jsx");
  assert.match(source, /createPortal\(/);
  assert.match(source, /availableAbove/);
  assert.match(source, /window\.addEventListener\("scroll", updatePosition, true\)/);
  assert.match(source, /scoring-formula-popover-footer/);

  const stylesheet = postcss.parse(read("src/styles.css"));
  assert.ok(rules(stylesheet).some((rule) =>
    rule.selector === ".scoring-formula-popover" &&
    declarations(rule).position === "fixed" &&
    declarations(rule)["z-index"] === "300"
  ));
  assert.ok(rules(stylesheet).some((rule) =>
    rule.selector === ".scoring-formula-options" &&
    declarations(rule)["overflow-y"] === "auto"
  ));
  assert.ok(rules(stylesheet).some((rule) =>
    rule.selector === ".scoring-config-tie-row:focus-within" &&
    declarations(rule).position === "relative"
  ));
});

test("announcement PDF prints every configured table in flow and protects number headers", () => {
  const scoring = read("src/components/ScoringModule.jsx");
  assert.match(scoring, /querySelectorAll\("\.leaderboard-print-sheet \.announcement-all-table-section"\)/);
  assert.match(scoring, /announcementSections\.forEach/);
  assert.match(scoring, /clonedTable\.querySelectorAll\("\.leaderboard-print-heading"\)/);
  assert.match(scoring, /announcement-display-number-heading/);

  const sharedAnnouncement = read("src/components/AnnouncementResultsTables.jsx");
  assert.match(sharedAnnouncement, /<th className="announcement-display-number-heading">No\. Tampil<\/th>/);
  assert.match(sharedAnnouncement, /<th>NAMA SEKOLAH\/TIM<\/th>/);
  assert.match(sharedAnnouncement, /<th>Waktu tampil<\/th><th>Pinalti<\/th>/);
  assert.match(read("src/components/ResultsPage.jsx"), /<AnnouncementResultsTables/);

  const stylesheet = postcss.parse(read("src/styles.css"));
  assert.ok(rules(stylesheet).some((rule) =>
    rule.selector.includes(".announcement-no-heading") &&
    declarations(rule)["white-space"] === "nowrap"
  ));
  assert.ok(rules(stylesheet).some((rule) =>
    rule.selector.includes(".announcement-display-number-heading") &&
    declarations(rule)["min-width"] === "70px"
  ));
});

test("juri scoring keeps compact KET columns and separated square tablet score controls", () => {
  const globalStyles = read("app/globals.css");
  assert.match(globalStyles, /\.juri-score-table-shell \.juri-score-table \.juri-score-note-column\s*\{\s*width:\s*50px\s*!important;/);
  assert.match(globalStyles, /\.juri-score-reason-cell\s*\{[^}]*max-width:\s*52px;[^}]*text-align:\s*center;[^}]*white-space:\s*nowrap;/);

  const compactRules = [];
  hud.walkAtRules("media", (media) => {
    if (media.params !== "(max-width: 1100px)") return;
    media.walkRules((rule) => compactRules.push(rule));
  });
  const choice = compactRules.find((rule) => rule.selector.includes(".juri-score-page .juri-score-card-choice"));
  const options = compactRules.find((rule) => rule.selector === ".juri-score-page .juri-score-aspect-options");
  assert.ok(choice);
  assert.equal(declarations(choice)["min-height"], "44px");
  assert.equal(declarations(choice)["border-radius"], "7px");
  assert.equal(choice.nodes.find((node) => node.prop === "border-radius").important, true);
  assert.equal(declarations(choice)["clip-path"], "none");
  assert.equal(choice.nodes.find((node) => node.prop === "clip-path").important, true);
  assert.equal(declarations(options).gap, "5px");
});

test("mobile judge score cards use configured score colors and keep selected outlines", () => {
  const component = read("src/components/JuriScoreTable.jsx");
  assert.match(component, /backgroundColor:\s*option\.color\s*\|\|\s*"#fff"/);
  assert.equal((component.match(/style=\{scoreChoiceStyle\(option\)\}/g) || []).length, 4);
  assert.equal((component.match(/style=\{zeroChoiceStyle\}/g) || []).length, 4);
  assert.match(component, /className=\{`juri-score-card-choice font-mono tabular-nums\$\{selected \? " is-selected" : ""\}`\} style=\{scoreChoiceStyle\(option\)\}/);

  const selectedStyles = rules(hud).filter((rule) => rule.selector === ".juri-score-card-choice.is-selected").at(-1);
  assert.ok(selectedStyles);
  assert.ok(declarations(selectedStyles)["box-shadow"]);
});

test("organizer payment verification only queries tickets and hides vote filters", () => {
  const verification = read("src/components/ManualPaymentVerificationCard.jsx");
  assert.match(verification, /organizerMode \? "TICKET" : type/);
  assert.match(verification, /const endpoint = organizerMode \? "ticketing" : "voting"/);
  assert.match(verification, /\{!organizerMode && <label>Jenis transaksi/);
  assert.match(verification, /organizerMode \? "Verifikasi Tiket" : "Verifikasi Vote & Tiket"/);
  assert.match(read("src/AppShared.jsx"), /<ManualPaymentVerificationCard onRequest=\{api\} organizerMode events=\{data\.events\} \/>/);
});

test("R4 juri-spin animation has a keyframe definition", () => {
  const keyframes = new Set();
  for (const file of cssFiles) {
    postcss.parse(read(file)).walkAtRules("keyframes", (rule) => keyframes.add(rule.params));
  }
  assert.ok(keyframes.has("juri-spin"));

  const juriAnimations = rules(hud).filter((rule) => /\.juri-[\w-]+/.test(rule.selector));
  for (const rule of juriAnimations) {
    rule.walkDecls(/^animation(?:-name)?$/, (decl) => {
      if (decl.value === "none") return;
      assert.ok(
        [...keyframes].some((name) => decl.value.includes(name)),
        `Missing keyframe for ${rule.selector}: ${decl.value}`
      );
    });
  }
});

test("participant remove IconButtons retain 40px and coarse-pointer 44px targets", () => {
  for (const className of [".participant-team-remove", ".participant-roster-remove"]) {
    assert.ok(rules(hud).some((rule) =>
      rule.selector.includes(className) &&
      declarations(rule).width === "40px" &&
      declarations(rule).height === "40px"
    ), `Missing 40px base size for ${className}`);
    let hasCoarseSize = false;
    hud.walkAtRules("media", (media) => {
      if (!media.params.includes("pointer: coarse")) return;
      hasCoarseSize ||= rules(media).some((rule) =>
        rule.selector.includes(className) &&
        declarations(rule).width === "44px" &&
        declarations(rule).height === "44px"
      );
    });
    assert.ok(hasCoarseSize, `Missing 44px coarse-pointer size for ${className}`);
  }
});

test("participant mobile registration and history grid guards remain intact", () => {
  let mobileTeamColumns;
  let narrowEyeAlignment;
  hud.walkAtRules("media", (media) => {
    if (media.params.includes("max-width: 767px")) {
      rules(media).forEach((rule) => {
        if (rule.selector.includes(".participant-registration-team")) {
          mobileTeamColumns = declarations(rule)["grid-template-columns"] || mobileTeamColumns;
        }
      });
    }
    if (media.params.includes("max-width: 430px")) {
      rules(media).forEach((rule) => {
        if (rule.selector.includes(".participant-joined-score-button")) {
          narrowEyeAlignment = declarations(rule)["margin-left"] || narrowEyeAlignment;
        }
      });
    }
  });
  assert.equal(mobileTeamColumns, "minmax(0, 1fr) minmax(40px, auto)");
  assert.equal(narrowEyeAlignment, "auto");

  assert.ok(rules(hud).some((rule) =>
    rule.selector.includes(".participant-history-tier") &&
    declarations(rule)["grid-column"] === "2"
  ));
  for (const rule of rules(hud).filter((item) => item.selector.includes(".participant-history-open-event"))) {
    const decls = declarations(rule);
    assert.equal(decls["border-left"], undefined);
    assert.ok(!/^(?:0|none)(?:\s|$)/.test(decls.border || ""));
  }
});

test("generic participant status border sizing does not override semantic border colors", () => {
  const genericStatus = rules(hud).find((rule) =>
    rule.selector.includes(".participant-score-state") &&
    declarations(rule)["border-width"] === "1px" &&
    declarations(rule)["border-style"] === "solid"
  );
  assert.ok(genericStatus);
  assert.equal(declarations(genericStatus)["border-color"], undefined);
});

test("R2-R5 icon-button selectors do not reset width or height to auto", () => {
  const iconClasses = [
    "ui-icon-button",
    "participant-joined-score-button",
    "participant-event-detail-button",
    "participant-event-detail-copy",
    "participant-registration-expand-button",
    "participant-registration-receipt-button",
    "participant-history-view-score-button",
    "participant-history-open-event",
    "participant-team-remove",
    "participant-roster-remove",
  ];
  for (const file of cssFiles) {
    for (const rule of rules(postcss.parse(read(file)))) {
      const selectors = rule.selectors.map((selector) => selector.replace(/:not\([^)]*\)/g, ""));
      if (!selectors.some((selector) => iconClasses.some((name) => selector.includes(name)))) continue;
      rule.walkDecls(/^(?:width|height)$/, (decl) => {
        assert.notEqual(decl.value, "auto", `${file}: ${rule.selector} sets ${decl.prop}: auto`);
      });
    }
  }
});

test("registration management displays configured numbers only and keeps controls responsive", () => {
  const source = read("src/components/RegistrationManagement.jsx");
  assert.match(source, /configuredScoringNumber\s*=\s*\(value\)\s*=>/);
  assert.match(source, /registration\.scoringNumber\)\s*\?\?\s*"—"/);
  assert.doesNotMatch(source, /scoringNumber\s*\|\|\s*tierRegistrations\.indexOf/);
  assert.doesNotMatch(source, /registration\.scoringNumber\s*\|\|\s*index\s*\+\s*1/);
  assert.match(source, /className="registration-list-filter"/);
  assert.match(source, /className="registration-card-icon-action"/);
  const theme = read("hud-theme.css");
  assert.match(theme, /registration-management \.registration-card-actions > \.registration-card-icon-action/);
  assert.match(theme, /@media \(max-width: 767px\)[\s\S]*registration-list-controls/);
});

test("R2-R5 revised JSX parses with valid component and relative import bindings", () => {
  for (const file of revisedJsxFiles) {
    const ast = parseJsx(read(file), { sourceType: "unambiguous", plugins: ["jsx", "typescript"] });
    const bindings = new Set();
    const jsxNames = new Set();
    const visit = (node) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        node.forEach(visit);
        return;
      }
      if (node.type === "ImportDeclaration") {
        for (const specifier of node.specifiers) bindings.add(specifier.local.name);
        if (node.source.value.startsWith(".")) {
          const resolved = path.resolve(path.dirname(path.join(root, file)), node.source.value);
          const candidates = [
            resolved,
            ...[".js", ".jsx", ".ts", ".tsx", ".json"].map((extension) => `${resolved}${extension}`),
            ...["index.js", "index.jsx", "index.ts", "index.tsx"].map((name) => path.join(resolved, name)),
          ];
          assert.ok(candidates.some((candidate) => {
            try {
              readFileSync(candidate);
              return true;
            } catch {
              return false;
            }
          }), `Unresolved relative import "${node.source.value}" in ${file}`);
        }
      }
      if (["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"].includes(node.type)) {
        bindPattern(node.id, bindings);
        node.params.forEach((param) => bindPattern(param, bindings));
      }
      if (["ClassDeclaration", "ClassExpression"].includes(node.type) && node.id) bindings.add(node.id.name);
      if (node.type === "VariableDeclarator") bindPattern(node.id, bindings);
      if (node.type === "CatchClause") bindPattern(node.param, bindings);
      if (node.type === "JSXOpeningElement") {
        let name = node.name;
        while (name.type === "JSXMemberExpression") name = name.object;
        if (name.type === "JSXIdentifier" && /^[A-Z]/.test(name.name)) jsxNames.add(name.name);
      }
      for (const [key, value] of Object.entries(node)) {
        if (key !== "loc" && key !== "start" && key !== "end") visit(value);
      }
    };
    visit(ast);
    for (const name of jsxNames) {
      assert.ok(bindings.has(name), `Unbound JSX component "${name}" in ${file}`);
    }
  }
});
