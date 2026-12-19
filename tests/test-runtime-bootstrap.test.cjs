"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { bootstrapTestRuntime } = require("../backend/test-runtime-bootstrap.cjs");
const validator = require("../backend/test-runtime-config-validator.cjs");

const bootstrapSource = readFileSync(
  path.join(__dirname, "..", "backend", "test-runtime-bootstrap.cjs"),
  "utf8"
);
const NOW = Date.parse("2026-12-16T00:00:00.000Z");
const EXPIRES_AT = "2026-12-17T00:00:00.000Z";

function attestation(subjectId) {
  return {
    status: "verified",
    issuer: "synthetic-operator",
    evidenceId: "evidence-synthetic-001",
    subjectId,
    expiresAt: EXPIRES_AT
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
      { name: "DATABASE_URL", referenceId: "secret-ref-database-test", targetId: "db-test-synthetic" },
      { name: "DIRECT_URL", referenceId: "secret-ref-database-direct-test", targetId: "db-test-synthetic" }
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

  return { config, trust, evidence: { id: "synthetic-evidence-bundle" } };
}

function inputFor({ config, trust, evidence, verifyEvidence, loadApplication }) {
  return {
    config,
    trust,
    evidence,
    now: NOW,
    verifyEvidence: verifyEvidence || (async () => ({ ok: true })),
    loadApplication: loadApplication || (async () => ({ name: "mock-application" }))
  };
}

async function withValidatorSpy(createSpy, run) {
  const original = validator.validateTestRuntimeConfig;
  validator.validateTestRuntimeConfig = createSpy(original);
  try {
    return await run(original);
  } finally {
    validator.validateTestRuntimeConfig = original;
  }
}

test("bootstrap source imports only the Gate 2B validator and contains no runtime loaders or side-effect APIs", () => {
  const moduleSpecifiers = [...bootstrapSource.matchAll(
    /\brequire\s*\(\s*(["'])(.*?)\1\s*\)|\bfrom\s*(["'])(.*?)\3|\bimport\s*(["'])(.*?)\5/g
  )].map((match) => match[2] || match[4] || match[6]);
  const requireCallCount = [...bootstrapSource.matchAll(/\brequire\s*\(/g)].length;

  assert.deepEqual(moduleSpecifiers, ["./test-runtime-config-validator.cjs"]);
  assert.equal(requireCallCount, 1);
  assert.doesNotMatch(bootstrapSource, /\bimport\s*\(/);
  assert.doesNotMatch(bootstrapSource, /\bimport\s*\.\s*meta\b|Module\._load|createRequire|importModuleDynamically/);
  assert.doesNotMatch(bootstrapSource, /process\s*\.\s*env/);
  assert.doesNotMatch(bootstrapSource, /(?:node:)?(?:fs|filesystem|child_process|express|next|vite|socket\.io|dotenv|midtrans|nodemailer|whatsapp|fonnte)/i);
  assert.doesNotMatch(bootstrapSource, /\b(?:spawn|exec|fork|readFile|writeFile|mkdir|unlink|createReadStream|fetch)\s*\(/i);
});

test("runs validator, evidence verifier, then application loader exactly once", async () => {
  const { config, trust, evidence } = fixture();
  const application = { name: "mock-application" };
  const calls = [];
  let verifierCalls = 0;
  let loaderCalls = 0;

  const result = await withValidatorSpy((original) => (...args) => {
    calls.push("validator");
    assert.deepEqual(args, [config, trust, NOW]);
    return original(...args);
  }, async () => bootstrapTestRuntime(inputFor({
      config,
      trust,
      evidence,
      verifyEvidence: async (receivedEvidence, receivedTrust) => {
        calls.push("verifier");
        verifierCalls += 1;
        assert.equal(receivedEvidence, evidence);
        assert.equal(receivedTrust, trust);
        return { ok: true };
      },
      loadApplication: async (context) => {
        calls.push("loader");
        loaderCalls += 1;
        assert.equal(context.config, config);
        assert.equal(context.trust, trust);
        return application;
      }
    })));

  assert.deepEqual(result, { ok: true, stage: "application", application });
  assert.deepEqual(calls, ["validator", "verifier", "loader"]);
  assert.equal(verifierCalls, 1);
  assert.equal(loaderCalls, 1);
});

test("validator rejection stops before verifier and loader", async () => {
  const { config, trust, evidence } = fixture();
  config.mode = "development";
  let validatorCalls = 0;
  let verifierCalls = 0;
  let loaderCalls = 0;
  const result = await withValidatorSpy((original) => (...args) => {
    validatorCalls += 1;
    return original(...args);
  }, async () => bootstrapTestRuntime(inputFor({
      config,
      trust,
      evidence,
      verifyEvidence: async () => {
        verifierCalls += 1;
        return { ok: true };
      },
      loadApplication: async () => {
        loaderCalls += 1;
      }
    })));

  assert.equal(result.ok, false);
  assert.equal(result.stage, "validation");
  assert.ok(result.errors.some((error) => error.code === "TEST_MODE_REQUIRED"));
  assert.equal(validatorCalls, 1);
  assert.equal(verifierCalls, 0);
  assert.equal(loaderCalls, 0);
});

test("validation error output drops unknown codes and secret-bearing fields", async () => {
  const { config, trust, evidence } = fixture();
  const secretMarker = "synthetic-secret-marker";
  const allowedResult = await withValidatorSpy(() => () => ({
    ok: false,
    errors: [{ code: "DATABASE_IDENTITY_UNTRUSTED", field: secretMarker }]
  }), async () => bootstrapTestRuntime(inputFor({
    config,
    trust,
    evidence,
    verifyEvidence: async () => {
      assert.fail("verifier must not run when validation fails");
    },
    loadApplication: async () => {
      assert.fail("loader must not run when validation fails");
    }
  })));

  assert.deepEqual(allowedResult.errors, [{ code: "DATABASE_IDENTITY_UNTRUSTED" }]);
  assert.equal(JSON.stringify(allowedResult).includes(secretMarker), false);

  const unknownCodeResult = await withValidatorSpy(() => () => ({
    ok: false,
    errors: [{ code: secretMarker, field: "database.identity" }]
  }), async () => bootstrapTestRuntime(inputFor({
    config,
    trust,
    evidence,
    verifyEvidence: async () => {
      assert.fail("verifier must not run when validation fails");
    },
    loadApplication: async () => {
      assert.fail("loader must not run when validation fails");
    }
  })));

  assert.deepEqual(unknownCodeResult, {
    ok: false,
    stage: "validation",
    errors: [{ code: "CONFIGURATION_REJECTED" }]
  });
  assert.equal(JSON.stringify(unknownCodeResult).includes(secretMarker), false);
});

test("verifier failure stops without retry, fallback, or application loading", async () => {
  const { config, trust, evidence } = fixture();
  let verifierCalls = 0;
  let loaderCalls = 0;
  const result = await bootstrapTestRuntime(inputFor({
    config,
    trust,
    evidence,
    verifyEvidence: async () => {
      verifierCalls += 1;
      return verifierCalls === 1 ? { ok: false } : { ok: true };
    },
    loadApplication: async () => {
      loaderCalls += 1;
    }
  }));

  assert.deepEqual(result, {
    ok: false,
    stage: "evidence",
    errors: [{ code: "EVIDENCE_UNVERIFIED" }]
  });
  assert.equal(verifierCalls, 1);
  assert.equal(loaderCalls, 0);
});

test("invalid dependencies are rejected before invoking verifier or loader", async () => {
  const { config, trust, evidence } = fixture();
  let verifierCalls = 0;
  let loaderCalls = 0;
  const input = inputFor({
    config,
    trust,
    evidence,
    verifyEvidence: async () => {
      verifierCalls += 1;
      return { ok: true };
    },
    loadApplication: async () => {
      loaderCalls += 1;
    }
  });
  input.loadApplication = null;

  const result = await bootstrapTestRuntime(input);
  assert.equal(result.errors[0].code, "BOOTSTRAP_INPUT_INVALID");
  assert.equal(verifierCalls, 0);
  assert.equal(loaderCalls, 0);
});

test("loader is called once and a failure does not retry or fall back", async () => {
  const { config, trust, evidence } = fixture();
  let loaderCalls = 0;
  const result = await bootstrapTestRuntime(inputFor({
    config,
    trust,
    evidence,
    loadApplication: async () => {
      loaderCalls += 1;
      throw new Error("synthetic-secret-never-return-this");
    }
  }));

  assert.deepEqual(result, {
    ok: false,
    stage: "application",
    errors: [{ code: "APPLICATION_IMPORT_FAILED" }]
  });
  assert.equal(loaderCalls, 1);
  assert.equal(JSON.stringify(result).includes("synthetic-secret"), false);
});

test("verifier exception errors do not disclose secret values", async () => {
  const { config, trust, evidence } = fixture();
  const result = await bootstrapTestRuntime(inputFor({
    config,
    trust,
    evidence,
    verifyEvidence: async () => {
      throw new Error("synthetic-secret-never-return-this");
    }
  }));

  assert.deepEqual(result, {
    ok: false,
    stage: "evidence",
    errors: [{ code: "EVIDENCE_VERIFICATION_FAILED" }]
  });
  assert.equal(JSON.stringify(result).includes("synthetic-secret"), false);
});

test("rejects malformed or accessor-bearing orchestration input without invoking dependencies", async () => {
  const { config, trust, evidence } = fixture();
  let dependencyCalled = false;
  const dependencies = inputFor({
    config,
    trust,
    evidence,
    verifyEvidence: async () => {
      dependencyCalled = true;
      return { ok: true };
    },
    loadApplication: async () => {
      dependencyCalled = true;
    }
  });

  assert.equal((await bootstrapTestRuntime({ ...dependencies, now: NaN })).errors[0].code, "BOOTSTRAP_INPUT_INVALID");
  assert.equal((await bootstrapTestRuntime({ ...dependencies, unexpected: true })).errors[0].code, "BOOTSTRAP_INPUT_INVALID");

  const accessorInput = { ...dependencies };
  Object.defineProperty(accessorInput, "now", {
    enumerable: true,
    get() {
      dependencyCalled = true;
      return NOW;
    }
  });
  assert.equal((await bootstrapTestRuntime(accessorInput)).errors[0].code, "BOOTSTRAP_INPUT_INVALID");
  assert.equal(dependencyCalled, false);
});

test("does not mutate inputs and produces deterministic outcomes", async () => {
  const { config, trust, evidence } = fixture();
  const before = structuredClone({ config, trust, evidence });
  const application = { name: "mock-application" };
  const createInput = () => inputFor({
    config,
    trust,
    evidence,
    loadApplication: async () => application
  });

  const first = await bootstrapTestRuntime(createInput());
  const second = await bootstrapTestRuntime(createInput());

  assert.deepEqual(first, second);
  assert.deepEqual(first, { ok: true, stage: "application", application });
  assert.deepEqual({ config, trust, evidence }, before);
});
