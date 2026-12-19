"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { validateTestRuntimeConfig } = require("../backend/test-runtime-config-validator.cjs");

const NOW = Date.parse("2026-12-16T00:00:00.000Z");
const EXPIRES_AT = "2026-12-17T00:00:00.000Z";

function attestation(subjectId, expiresAt = EXPIRES_AT) {
  return {
    status: "verified",
    issuer: "synthetic-operator",
    evidenceId: "evidence-synthetic-001",
    subjectId,
    expiresAt
  };
}

function fixture() {
  const trust = {
    environmentIds: ["env-test-synthetic"],
    attestationIssuers: ["synthetic-operator"],
    databaseTargets: [{
      id: "db-test-synthetic",
      environmentId: "env-test-synthetic",
      projectId: "project-test-synthetic",
      instanceId: "instance-test-synthetic",
      databaseName: "database-test-synthetic",
      roleId: "role-test-synthetic",
      tier: "test"
    }],
    databaseConnections: [
      {
        name: "DATABASE_URL",
        referenceId: "secret-ref-database-test",
        targetId: "db-test-synthetic"
      },
      {
        name: "DIRECT_URL",
        referenceId: "secret-ref-database-direct-test",
        targetId: "db-test-synthetic"
      }
    ],
    backendTarget: {
      id: "backend-test-synthetic",
      environmentId: "env-test-synthetic",
      origin: "http://127.0.0.1:4317"
    },
    proxyTargets: [
      { name: "api", targetId: "backend-test-synthetic", environmentId: "env-test-synthetic", origin: "http://127.0.0.1:4317" },
      { name: "socket.io", targetId: "backend-test-synthetic", environmentId: "env-test-synthetic", origin: "http://127.0.0.1:4317" }
    ],
    applicationTargets: [
      { id: "app-socket-test", category: "socket", environmentId: "env-test-synthetic", origin: "http://127.0.0.1:4317" },
      { id: "app-callback-test", category: "callback", environmentId: "env-test-synthetic", origin: "http://127.0.0.1:4318" },
      { id: "app-redirect-test", category: "redirect", environmentId: "env-test-synthetic", origin: "http://127.0.0.1:4318" },
      { id: "app-url-test", category: "app", environmentId: "env-test-synthetic", origin: "http://127.0.0.1:4318" }
    ],
    uploadAllocations: [{
      id: "upload-test-synthetic",
      environmentId: "env-test-synthetic",
      path: "C:\\TestRuntime\\run-001\\uploads"
    }],
    egressPolicies: [{
      id: "egress-policy-test-synthetic",
      environmentId: "env-test-synthetic"
    }]
  };

  const config = {
    mode: "test",
    environment: {
      id: "env-test-synthetic",
      tier: "test",
      attestation: attestation("env-test-synthetic")
    },
    database: {
      identity: {
        ...trust.databaseTargets[0],
        attestation: attestation("db-test-synthetic")
      },
      connections: trust.databaseConnections.map((connection) => ({
        ...connection,
        attestation: attestation(connection.referenceId)
      }))
    },
    backend: {
      ...trust.backendTarget,
      attestation: attestation(trust.backendTarget.id)
    },
    apiTargets: ["VITE_API_TARGET", "NEXT_API_TARGET", "BACKEND_INTERNAL_URL"].map((name) => ({
      name,
      targetId: trust.backendTarget.id,
      origin: trust.backendTarget.origin,
      fallbackUsed: false,
      attestation: attestation(trust.backendTarget.id)
    })),
    proxyTargets: trust.proxyTargets.map((target) => ({
      name: target.name,
      targetId: target.targetId,
      origin: target.origin,
      attestation: attestation(target.targetId)
    })),
    applicationTargets: {
      socket: [{ targetId: "app-socket-test", environmentId: "env-test-synthetic", origin: "http://127.0.0.1:4317", attestation: attestation("app-socket-test") }],
      callback: [{ targetId: "app-callback-test", environmentId: "env-test-synthetic", origin: "http://127.0.0.1:4318", attestation: attestation("app-callback-test") }],
      redirect: [{ targetId: "app-redirect-test", environmentId: "env-test-synthetic", origin: "http://127.0.0.1:4318", attestation: attestation("app-redirect-test") }],
      app: [{ targetId: "app-url-test", environmentId: "env-test-synthetic", origin: "http://127.0.0.1:4318", attestation: attestation("app-url-test") }]
    },
    upload: {
      allocationId: "upload-test-synthetic",
      path: "C:\\TestRuntime\\run-001\\uploads",
      environmentId: "env-test-synthetic",
      attestation: attestation("upload-test-synthetic")
    },
    secrets: {
      session: {
        present: true,
        referenceId: "secret-ref-session-test",
        productionReferenceId: "secret-ref-session-production",
        environmentId: "env-test-synthetic",
        attestation: attestation("secret-ref-session-test")
      },
      jwt: {
        present: true,
        referenceId: "secret-ref-jwt-test",
        productionReferenceId: "secret-ref-jwt-production",
        environmentId: "env-test-synthetic",
        attestation: attestation("secret-ref-jwt-test")
      }
    },
    providers: {
      oauth: false,
      payment: false,
      email: false,
      smtp: false,
      whatsapp: false,
      fonnte: false,
      external: false
    },
    egress: {
      status: "isolated",
      policyId: "egress-policy-test-synthetic",
      environmentId: "env-test-synthetic",
      denyByDefault: true,
      attestation: attestation("egress-policy-test-synthetic")
    }
  };

  return { config, trust };
}

function rejectFor(config, trust, code) {
  const result = validateTestRuntimeConfig(config, trust, NOW);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.code === code), JSON.stringify(result.errors));
  return result;
}

test("accepts a complete synthetic test configuration against a separate allowlist", () => {
  const { config, trust } = fixture();
  assert.deepEqual(validateTestRuntimeConfig(config, trust, NOW), { ok: true, errors: [] });
});

test("rejects a mode that is missing or not explicitly test", () => {
  const { config, trust } = fixture();
  config.mode = "development";
  rejectFor(config, trust, "TEST_MODE_REQUIRED");

  const missing = fixture();
  delete missing.config.mode;
  rejectFor(missing.config, missing.trust, "INPUT_SHAPE_INVALID");
});

test("rejects missing and expired environment attestations", () => {
  const first = fixture();
  first.config.environment.attestation = null;
  rejectFor(first.config, first.trust, "INPUT_SHAPE_INVALID");

  const second = fixture();
  second.config.environment.attestation.expiresAt = "2026-12-15T23:59:59.000Z";
  rejectFor(second.config, second.trust, "ATTESTATION_EXPIRED");

  const untrustedIssuer = fixture();
  untrustedIssuer.config.environment.attestation.issuer = "unlisted-issuer";
  rejectFor(untrustedIssuer.config, untrustedIssuer.trust, "ATTESTATION_ISSUER_UNTRUSTED");
});

test("rejects a missing, production, staging, or unallowlisted database identity", () => {
  const missing = fixture();
  missing.config.database.identity = null;
  rejectFor(missing.config, missing.trust, "INPUT_SHAPE_INVALID");

  for (const tier of ["production", "staging"]) {
    const input = fixture();
    input.config.database.identity.tier = tier;
    rejectFor(input.config, input.trust, "DATABASE_IDENTITY_INVALID");
  }

  const unknown = fixture();
  unknown.config.database.identity.projectId = "unknown-project";
  rejectFor(unknown.config, unknown.trust, "DATABASE_IDENTITY_UNTRUSTED");

  const wrongEnvironment = fixture();
  wrongEnvironment.config.database.identity.environmentId = "other-test-environment";
  rejectFor(wrongEnvironment.config, wrongEnvironment.trust, "DATABASE_IDENTITY_UNTRUSTED");
});

test("rejects ambiguous database targets and unvalidated DIRECT_URL", () => {
  const ambiguous = fixture();
  ambiguous.config.database.connections.push({ ...ambiguous.config.database.connections[0] });
  rejectFor(ambiguous.config, ambiguous.trust, "DATABASE_CONNECTION_AMBIGUOUS");

  const unvalidated = fixture();
  unvalidated.trust.databaseConnections = unvalidated.trust.databaseConnections
    .filter((connection) => connection.name !== "DIRECT_URL");
  rejectFor(unvalidated.config, unvalidated.trust, "DATABASE_CONNECTION_UNTRUSTED");
});

test("rejects API targets that differ from the shared test backend or use fallback", () => {
  const wrongBackend = fixture();
  wrongBackend.config.apiTargets[0].targetId = "unknown-backend";
  rejectFor(wrongBackend.config, wrongBackend.trust, "API_TARGET_UNTRUSTED");

  const fallback = fixture();
  fallback.config.apiTargets[1].fallbackUsed = true;
  rejectFor(fallback.config, fallback.trust, "API_TARGET_UNTRUSTED");
});

test("rejects unknown proxy routes and proxy targets outside the test backend", () => {
  const unknown = fixture();
  unknown.config.proxyTargets[0].name = "unreviewed-route";
  rejectFor(unknown.config, unknown.trust, "PROXY_TARGET_UNTRUSTED");

  const wrongTarget = fixture();
  wrongTarget.config.proxyTargets[1].origin = "https://outside.invalid";
  rejectFor(wrongTarget.config, wrongTarget.trust, "PROXY_TARGET_UNTRUSTED");
});

test("rejects socket, callback, redirect, and application URLs outside their allowlists", () => {
  for (const category of ["socket", "callback", "redirect", "app"]) {
    const { config, trust } = fixture();
    config.applicationTargets[category][0].origin = "https://outside.invalid";
    rejectFor(config, trust, "APPLICATION_TARGET_UNTRUSTED");
  }
});

test("rejects an application target omitted from the configuration", () => {
  const { config, trust } = fixture();
  config.applicationTargets.socket.pop();
  rejectFor(config, trust, "APPLICATION_TARGET_COVERAGE_INCOMPLETE");
});

test("rejects an application target placed under the wrong category", () => {
  const { config, trust } = fixture();
  config.applicationTargets.callback[0].targetId = "app-socket-test";
  rejectFor(config, trust, "APPLICATION_TARGET_UNTRUSTED");
});

test("rejects non-plain input objects", () => {
  const { config, trust } = fixture();
  const nonPlain = Object.assign(Object.create({ inherited: true }), config);
  rejectFor(nonPlain, trust, "INPUT_SHAPE_INVALID");
});

test("rejects accessor properties without invoking the getter", () => {
  const { config, trust } = fixture();
  let getterCalled = false;
  Object.defineProperty(config, "mode", {
    configurable: true,
    enumerable: true,
    get() {
      getterCalled = true;
      return "test";
    }
  });

  rejectFor(config, trust, "INPUT_SHAPE_INVALID");
  assert.equal(getterCalled, false);
});

test("rejects relative, unallocated, and outside-test upload paths", () => {
  for (const path of [
    ".\\uploads",
    "C:\\TestRuntime\\run-001\\..\\production\\uploads",
    "C:\\OtherLocation\\uploads"
  ]) {
    const { config, trust } = fixture();
    config.upload.path = path;
    rejectFor(config, trust, "UPLOAD_ALLOCATION_UNTRUSTED");
  }
});

test("rejects absent or production-reused session and JWT secret references", () => {
  const missing = fixture();
  missing.config.secrets.session.present = false;
  rejectFor(missing.config, missing.trust, "TEST_SECRET_INVALID");

  const reused = fixture();
  reused.config.secrets.jwt.referenceId = reused.config.secrets.jwt.productionReferenceId;
  rejectFor(reused.config, reused.trust, "TEST_SECRET_INVALID");
});

test("rejects enabled or unknown external providers", () => {
  const enabled = fixture();
  enabled.config.providers.payment = true;
  rejectFor(enabled.config, enabled.trust, "EXTERNAL_PROVIDER_ENABLED");

  const unknown = fixture();
  unknown.config.providers.unreviewedProvider = false;
  rejectFor(unknown.config, unknown.trust, "INPUT_SHAPE_INVALID");
});

test("rejects egress claims without independently allowlisted attestation", () => {
  const missing = fixture();
  missing.config.egress.denyByDefault = false;
  rejectFor(missing.config, missing.trust, "EGRESS_ISOLATION_UNVERIFIED");

  const untrusted = fixture();
  untrusted.config.egress.policyId = "unknown-policy";
  rejectFor(untrusted.config, untrusted.trust, "EGRESS_ISOLATION_UNVERIFIED");

  const mismatchedEnvironment = fixture();
  mismatchedEnvironment.config.egress.environmentId = "other-test-environment";
  rejectFor(mismatchedEnvironment.config, mismatchedEnvironment.trust, "EGRESS_ISOLATION_UNVERIFIED");
});

test("rejects incomplete, wrong-typed, unknown, and malformed trust input", () => {
  const input = fixture();
  rejectFor(null, input.trust, "INPUT_SHAPE_INVALID");
  rejectFor(input.config, {}, "INPUT_SHAPE_INVALID");

  const wrongType = fixture();
  wrongType.config.apiTargets = "not-an-array";
  rejectFor(wrongType.config, wrongType.trust, "API_TARGETS_INVALID");
});

test("does not include secret, password, token, or connection string values in errors", () => {
  const { config, trust } = fixture();
  const secretMarker = "synthetic-secret-never-return-this";
  config.database.connections[0].referenceId = secretMarker;
  config.secrets.session.referenceId = secretMarker;
  config.apiTargets[0].origin = `postgresql://user:${secretMarker}@host.invalid/db`;

  const result = rejectFor(config, trust, "DATABASE_CONNECTION_UNTRUSTED");
  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes(secretMarker), false);
  assert.equal(serialized.includes("postgresql://"), false);
  assert.equal(serialized.includes("password"), false);
  assert.equal(serialized.includes("token"), false);
});

test("leaves input unchanged and returns the same result for identical inputs", () => {
  const { config, trust } = fixture();
  const before = structuredClone({ config, trust });
  const first = validateTestRuntimeConfig(config, trust, NOW);
  const second = validateTestRuntimeConfig(config, trust, NOW);

  assert.deepEqual({ config, trust }, before);
  assert.deepEqual(first, second);
  assert.deepEqual(first, { ok: true, errors: [] });
});

test("rejects a malformed validation timestamp", () => {
  const { config, trust } = fixture();
  const result = validateTestRuntimeConfig(config, trust, Number.NaN);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.code === "VALIDATION_TIME_INVALID"));
});
