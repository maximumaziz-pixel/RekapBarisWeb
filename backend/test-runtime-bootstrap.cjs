"use strict";

const testRuntimeConfigValidator = require("./test-runtime-config-validator.cjs");

const INPUT_KEYS = ["config", "trust", "evidence", "now", "verifyEvidence", "loadApplication"];
const SAFE_VALIDATION_CODES = new Set([
  "INPUT_SHAPE_INVALID",
  "INPUT_VALUE_INVALID",
  "ATTESTATION_UNVERIFIED",
  "ATTESTATION_ISSUER_UNTRUSTED",
  "ATTESTATION_SUBJECT_MISMATCH",
  "ATTESTATION_EXPIRY_INVALID",
  "ATTESTATION_EXPIRED",
  "TRUST_ALLOWLIST_INVALID",
  "DATABASE_IDENTITY_INVALID",
  "DATABASE_IDENTITY_UNTRUSTED",
  "DATABASE_CONNECTIONS_INVALID",
  "DATABASE_CONNECTION_UNTRUSTED",
  "DATABASE_CONNECTION_AMBIGUOUS",
  "DATABASE_CONNECTION_MISSING",
  "API_TARGETS_INVALID",
  "API_TARGET_UNTRUSTED",
  "API_TARGET_MISSING",
  "PROXY_TARGETS_INVALID",
  "PROXY_TARGET_AMBIGUOUS",
  "PROXY_TARGET_UNTRUSTED",
  "PROXY_TARGET_COVERAGE_INCOMPLETE",
  "APPLICATION_TARGETS_INVALID",
  "APPLICATION_TARGET_AMBIGUOUS",
  "APPLICATION_TARGET_UNTRUSTED",
  "APPLICATION_TARGET_COVERAGE_INCOMPLETE",
  "UPLOAD_ALLOCATION_UNTRUSTED",
  "TEST_SECRET_INVALID",
  "TEST_SECRET_ENVIRONMENT_INVALID",
  "EXTERNAL_PROVIDER_ENABLED",
  "EGRESS_ISOLATION_UNVERIFIED",
  "VALIDATION_TIME_INVALID",
  "TEST_MODE_REQUIRED",
  "TEST_ENVIRONMENT_UNTRUSTED",
  "BACKEND_TARGET_UNTRUSTED"
]);
const VALIDATION_CODE_PATTERN = /^[A-Z][A-Z0-9_]{2,63}$/;

function failure(stage, code, errors) {
  return {
    ok: false,
    stage,
    errors: errors || [{ code }]
  };
}

function sanitizeValidationErrors(errors) {
  if (!Array.isArray(errors)) return [{ code: "CONFIGURATION_REJECTED" }];

  try {
    const sanitized = [];
    for (let index = 0; index < errors.length; index += 1) {
      const itemDescriptor = Object.getOwnPropertyDescriptor(errors, String(index));
      if (!itemDescriptor || !Object.hasOwn(itemDescriptor, "value")) {
        return [{ code: "CONFIGURATION_REJECTED" }];
      }

      const item = itemDescriptor.value;
      if (item === null || typeof item !== "object" || Array.isArray(item)) {
        return [{ code: "CONFIGURATION_REJECTED" }];
      }
      const prototype = Object.getPrototypeOf(item);
      if (prototype !== Object.prototype && prototype !== null) {
        return [{ code: "CONFIGURATION_REJECTED" }];
      }

      const codeDescriptor = Object.getOwnPropertyDescriptor(item, "code");
      if (
        !codeDescriptor
        || !Object.hasOwn(codeDescriptor, "value")
        || typeof codeDescriptor.value !== "string"
        || !VALIDATION_CODE_PATTERN.test(codeDescriptor.value)
        || !SAFE_VALIDATION_CODES.has(codeDescriptor.value)
      ) {
        return [{ code: "CONFIGURATION_REJECTED" }];
      }

      sanitized.push({ code: codeDescriptor.value });
    }

    return sanitized.length ? sanitized : [{ code: "CONFIGURATION_REJECTED" }];
  } catch {
    return [{ code: "CONFIGURATION_REJECTED" }];
  }
}

function readInput(input) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) return null;

  try {
    const prototype = Object.getPrototypeOf(input);
    if (prototype !== Object.prototype && prototype !== null) return null;

    const keys = Reflect.ownKeys(input);
    if (
      keys.length !== INPUT_KEYS.length
      || keys.some((key) => typeof key !== "string" || !INPUT_KEYS.includes(key))
    ) {
      return null;
    }

    const values = {};
    for (const key of INPUT_KEYS) {
      const descriptor = Object.getOwnPropertyDescriptor(input, key);
      if (!descriptor || !Object.hasOwn(descriptor, "value")) return null;
      values[key] = descriptor.value;
    }

    if (
      typeof values.now !== "number"
      || !Number.isFinite(values.now)
      || values.now < 0
      || typeof values.verifyEvidence !== "function"
      || typeof values.loadApplication !== "function"
    ) {
      return null;
    }

    return values;
  } catch {
    return null;
  }
}

function isEvidenceVerified(result) {
  if (result === null || typeof result !== "object" || Array.isArray(result)) return null;

  try {
    const prototype = Object.getPrototypeOf(result);
    if (prototype !== Object.prototype && prototype !== null) return null;

    const okDescriptor = Object.getOwnPropertyDescriptor(result, "ok");
    if (
      !okDescriptor
      || !Object.hasOwn(okDescriptor, "value")
      || okDescriptor.value !== true
      || Reflect.ownKeys(result).length !== 1
    ) {
      return null;
    }

    return true;
  } catch {
    return null;
  }
}

async function bootstrapTestRuntime(input) {
  const values = readInput(input);
  if (!values) return failure("input", "BOOTSTRAP_INPUT_INVALID");

  let validation;
  try {
    validation = testRuntimeConfigValidator.validateTestRuntimeConfig(
      values.config,
      values.trust,
      values.now
    );
  } catch {
    return failure("validation", "CONFIG_VALIDATION_FAILED");
  }

  if (!validation || validation.ok !== true) {
    return failure(
      "validation",
      "CONFIGURATION_REJECTED",
      sanitizeValidationErrors(validation?.errors)
    );
  }

  let verification;
  try {
    verification = await values.verifyEvidence(values.evidence, values.trust);
  } catch {
    return failure("evidence", "EVIDENCE_VERIFICATION_FAILED");
  }

  if (!isEvidenceVerified(verification)) {
    return failure("evidence", "EVIDENCE_UNVERIFIED");
  }

  try {
    const application = await values.loadApplication({
      config: values.config,
      trust: values.trust
    });
    return { ok: true, stage: "application", application };
  } catch {
    return failure("application", "APPLICATION_IMPORT_FAILED");
  }
}

module.exports = { bootstrapTestRuntime };
