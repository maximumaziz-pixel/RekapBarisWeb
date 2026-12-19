"use strict";

const ROOT_KEYS = [
  "mode",
  "environment",
  "database",
  "backend",
  "apiTargets",
  "proxyTargets",
  "applicationTargets",
  "upload",
  "secrets",
  "providers",
  "egress"
];

const TRUST_KEYS = [
  "environmentIds",
  "attestationIssuers",
  "databaseTargets",
  "databaseConnections",
  "backendTarget",
  "proxyTargets",
  "applicationTargets",
  "uploadAllocations",
  "egressPolicies"
];

const PROVIDER_KEYS = [
  "oauth",
  "payment",
  "email",
  "smtp",
  "whatsapp",
  "fonnte",
  "external"
];

const API_TARGET_NAMES = ["VITE_API_TARGET", "NEXT_API_TARGET", "BACKEND_INTERNAL_URL"];
const APPLICATION_CATEGORIES = ["socket", "callback", "redirect", "app"];
const CONNECTION_NAMES = ["DATABASE_URL", "DIRECT_URL"];

function isRecord(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;

  try {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) return false;

    return Reflect.ownKeys(value).every((key) => {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      return descriptor !== undefined && Object.hasOwn(descriptor, "value");
    });
  } catch {
    return false;
  }
}

function isDataArray(value) {
  if (!Array.isArray(value)) return false;

  try {
    if (Object.getPrototypeOf(value) !== Array.prototype) return false;
    const keys = Reflect.ownKeys(value);
    if (keys.length !== value.length + 1 || !keys.includes("length")) return false;

    for (let index = 0; index < value.length; index += 1) {
      const key = String(index);
      if (!keys.includes(key)) return false;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (descriptor === undefined || !Object.hasOwn(descriptor, "value")) return false;
    }

    return true;
  } catch {
    return false;
  }
}

function hasExactKeys(value, keys) {
  if (!isRecord(value)) return false;
  try {
    const actual = Reflect.ownKeys(value);
    return actual.length === keys.length
      && actual.every((key) => typeof key === "string" && keys.includes(key));
  } catch {
    return false;
  }
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function addError(errors, code, field) {
  errors.push({ code, field });
}

function checkShape(value, keys, field, errors) {
  if (hasExactKeys(value, keys)) return true;
  addError(errors, "INPUT_SHAPE_INVALID", field);
  return false;
}

function checkNonEmptyString(value, field, errors) {
  if (isNonEmptyString(value)) return true;
  addError(errors, "INPUT_VALUE_INVALID", field);
  return false;
}

function parseOrigin(value) {
  if (!isNonEmptyString(value)) return null;

  try {
    const url = new URL(value);
    if (
      !["http:", "https:"].includes(url.protocol)
      || url.username
      || url.password
      || url.pathname !== "/"
      || url.search
      || url.hash
      || url.origin === "null"
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

function canonicalAbsolutePath(value) {
  if (!isNonEmptyString(value)) return null;

  const hasWindowsDrive = /^[A-Za-z]:[\\/]/.test(value);
  const isPosixAbsolute = value.startsWith("/") && !value.startsWith("//");
  if (!hasWindowsDrive && !isPosixAbsolute) return null;

  const normalized = value.replace(/\\/g, "/");
  const root = hasWindowsDrive ? `${normalized.slice(0, 2).toLowerCase()}/` : "/";
  const remainder = hasWindowsDrive ? normalized.slice(3) : normalized.slice(1);
  const segments = remainder.split("/");

  if (
    segments.length === 0
    || segments.some((segment) => segment === "" || segment === "." || segment === "..")
  ) {
    return null;
  }

  return `${root}${segments.join("/")}`;
}

function validateAttestation(value, subjectId, field, now, trustedIssuers, errors) {
  const keys = ["status", "issuer", "evidenceId", "subjectId", "expiresAt"];
  if (!checkShape(value, keys, field, errors)) return false;

  let valid = true;
  for (const key of ["issuer", "evidenceId", "subjectId", "expiresAt"]) {
    if (!checkNonEmptyString(value[key], `${field}.${key}`, errors)) valid = false;
  }

  if (value.status !== "verified") {
    addError(errors, "ATTESTATION_UNVERIFIED", field);
    valid = false;
  }
  if (!trustedIssuers?.has(value.issuer)) {
    addError(errors, "ATTESTATION_ISSUER_UNTRUSTED", field);
    valid = false;
  }
  if (isNonEmptyString(value.subjectId) && value.subjectId !== subjectId) {
    addError(errors, "ATTESTATION_SUBJECT_MISMATCH", field);
    valid = false;
  }

  if (isNonEmptyString(value.expiresAt)) {
    const expiry = Date.parse(value.expiresAt);
    const canonicalExpiry = Number.isFinite(expiry)
      && new Date(expiry).toISOString() === value.expiresAt;
    if (!canonicalExpiry) {
      addError(errors, "ATTESTATION_EXPIRY_INVALID", field);
      valid = false;
    } else if (expiry <= now) {
      addError(errors, "ATTESTATION_EXPIRED", field);
      valid = false;
    }
  }

  return valid;
}

function validateTrust(trust, errors) {
  if (!checkShape(trust, TRUST_KEYS, "trust", errors)) return null;

  let valid = true;
  const output = {
    environmentIds: new Set(),
    attestationIssuers: new Set(),
    databaseTargets: new Map(),
    databaseConnections: new Map(),
    backendTarget: null,
    proxyTargets: new Map(),
    applicationTargets: new Map(),
    uploadAllocations: new Map(),
    egressPolicies: new Map()
  };

  for (const [field, values] of [
    ["trust.environmentIds", trust.environmentIds],
    ["trust.attestationIssuers", trust.attestationIssuers]
  ]) {
    if (!isDataArray(values) || values.length === 0) {
      addError(errors, "TRUST_ALLOWLIST_INVALID", field);
      valid = false;
      continue;
    }
    const target = field === "trust.environmentIds"
      ? output.environmentIds
      : output.attestationIssuers;
    for (let index = 0; index < values.length; index += 1) {
      const value = values[index];
      if (!isNonEmptyString(value) || target.has(value)) {
        addError(errors, "TRUST_ALLOWLIST_INVALID", field);
        valid = false;
      } else {
        target.add(value);
      }
    }
  }

  if (!isDataArray(trust.egressPolicies) || trust.egressPolicies.length === 0) {
    addError(errors, "TRUST_ALLOWLIST_INVALID", "trust.egressPolicies");
    valid = false;
  } else {
    for (let index = 0; index < trust.egressPolicies.length; index += 1) {
      const policy = trust.egressPolicies[index];
      if (!checkShape(policy, ["id", "environmentId"], "trust.egressPolicies", errors)) {
        valid = false;
        continue;
      }
      if (
        !isNonEmptyString(policy.id)
        || !output.environmentIds.has(policy.environmentId)
        || output.egressPolicies.has(policy.id)
      ) {
        addError(errors, "TRUST_ALLOWLIST_INVALID", "trust.egressPolicies");
        valid = false;
      } else {
        output.egressPolicies.set(policy.id, policy);
      }
    }
  }

  if (!isDataArray(trust.databaseTargets) || trust.databaseTargets.length === 0) {
    addError(errors, "TRUST_ALLOWLIST_INVALID", "trust.databaseTargets");
    valid = false;
  } else {
    const keys = [
      "id", "environmentId", "projectId", "instanceId", "databaseName", "roleId", "tier"
    ];
    for (let index = 0; index < trust.databaseTargets.length; index += 1) {
      const target = trust.databaseTargets[index];
      if (!checkShape(target, keys, "trust.databaseTargets", errors)) {
        valid = false;
        continue;
      }
      if (keys.some((key) => !isNonEmptyString(target[key])) || target.tier !== "test") {
        addError(errors, "TRUST_ALLOWLIST_INVALID", "trust.databaseTargets");
        valid = false;
        continue;
      }
      if (output.databaseTargets.has(target.id)) {
        addError(errors, "TRUST_ALLOWLIST_INVALID", "trust.databaseTargets");
        valid = false;
      } else {
        output.databaseTargets.set(target.id, target);
      }
    }
  }

  if (!isDataArray(trust.databaseConnections) || trust.databaseConnections.length === 0) {
    addError(errors, "TRUST_ALLOWLIST_INVALID", "trust.databaseConnections");
    valid = false;
  } else {
    for (let index = 0; index < trust.databaseConnections.length; index += 1) {
      const connection = trust.databaseConnections[index];
      if (!checkShape(
        connection,
        ["name", "referenceId", "targetId"],
        "trust.databaseConnections",
        errors
      )) {
        valid = false;
        continue;
      }
      if (
        !CONNECTION_NAMES.includes(connection.name)
        || !isNonEmptyString(connection.referenceId)
        || !isNonEmptyString(connection.targetId)
        || !output.databaseTargets.has(connection.targetId)
      ) {
        addError(errors, "TRUST_ALLOWLIST_INVALID", "trust.databaseConnections");
        valid = false;
        continue;
      }
      const key = `${connection.name}:${connection.referenceId}`;
      if (output.databaseConnections.has(key)) {
        addError(errors, "TRUST_ALLOWLIST_INVALID", "trust.databaseConnections");
        valid = false;
      } else {
        output.databaseConnections.set(key, connection);
      }
    }
    let hasDatabaseUrl = false;
    for (let index = 0; index < trust.databaseConnections.length; index += 1) {
      const connection = trust.databaseConnections[index];
      if (isRecord(connection) && connection.name === "DATABASE_URL") hasDatabaseUrl = true;
    }
    if (!hasDatabaseUrl) {
      addError(errors, "TRUST_ALLOWLIST_INVALID", "trust.databaseConnections");
      valid = false;
    }
  }

  const backend = trust.backendTarget;
  if (!checkShape(
    backend,
    ["id", "environmentId", "origin"],
    "trust.backendTarget",
    errors
  )) {
    valid = false;
  } else {
    const origin = parseOrigin(backend.origin);
    if (
      !isNonEmptyString(backend.id)
      || !output.environmentIds.has(backend.environmentId)
      || !origin
    ) {
      addError(errors, "TRUST_ALLOWLIST_INVALID", "trust.backendTarget");
      valid = false;
    } else {
      output.backendTarget = { ...backend, canonicalOrigin: origin };
    }
  }

  for (const [field, values, expectedKeys, targetMap] of [
    [
      "trust.proxyTargets",
      trust.proxyTargets,
      ["name", "targetId", "environmentId", "origin"],
      output.proxyTargets
    ],
    [
      "trust.applicationTargets",
      trust.applicationTargets,
      ["id", "category", "environmentId", "origin"],
      output.applicationTargets
    ],
    [
      "trust.uploadAllocations",
      trust.uploadAllocations,
      ["id", "environmentId", "path"],
      output.uploadAllocations
    ]
  ]) {
    if (!isDataArray(values)) {
      addError(errors, "TRUST_ALLOWLIST_INVALID", field);
      valid = false;
      continue;
    }

    for (let index = 0; index < values.length; index += 1) {
      const entry = values[index];
      if (!checkShape(entry, expectedKeys, field, errors)) {
        valid = false;
        continue;
      }

      const id = expectedKeys.includes("id") ? entry.id : entry.name;
      if (
        !isNonEmptyString(id)
        || !isNonEmptyString(entry.environmentId)
        || !output.environmentIds.has(entry.environmentId)
      ) {
        addError(errors, "TRUST_ALLOWLIST_INVALID", field);
        valid = false;
        continue;
      }

      let normalized;
      if (field === "trust.uploadAllocations") {
        normalized = canonicalAbsolutePath(entry.path);
      } else {
        normalized = parseOrigin(entry.origin);
      }
      if (
        field === "trust.applicationTargets"
        && !APPLICATION_CATEGORIES.includes(entry.category)
      ) {
        addError(errors, "TRUST_ALLOWLIST_INVALID", field);
        valid = false;
        continue;
      }
      if (!normalized) {
        addError(errors, "TRUST_ALLOWLIST_INVALID", field);
        valid = false;
        continue;
      }

      if (field === "trust.proxyTargets") {
        if (
          !isNonEmptyString(entry.targetId)
          || !output.environmentIds.has(entry.environmentId)
          || !output.backendTarget
          || entry.environmentId !== output.backendTarget.environmentId
          || entry.targetId !== output.backendTarget.id
          || targetMap.has(entry.name)
        ) {
          addError(errors, "TRUST_ALLOWLIST_INVALID", field);
          valid = false;
        } else {
          targetMap.set(entry.name, { ...entry, canonicalOrigin: normalized });
        }
      } else if (targetMap.has(id)) {
        addError(errors, "TRUST_ALLOWLIST_INVALID", field);
        valid = false;
      } else {
        targetMap.set(id, {
          ...entry,
          canonicalValue: normalized
        });
      }
    }
  }

  return valid ? output : null;
}

function compareDatabaseIdentity(identity, target, errors) {
  const keys = [
    "id", "environmentId", "projectId", "instanceId", "databaseName", "roleId", "tier"
  ];
  if (!checkShape(identity, [...keys, "attestation"], "database.identity", errors)) {
    return false;
  }

  if (keys.some((key) => !isNonEmptyString(identity[key])) || identity.tier !== "test") {
    addError(errors, "DATABASE_IDENTITY_INVALID", "database.identity");
    return false;
  }

  if (!target || keys.some((key) => identity[key] !== target[key])) {
    addError(errors, "DATABASE_IDENTITY_UNTRUSTED", "database.identity");
    return false;
  }
  return true;
}

function validateConnectionList(database, trusted, identity, now, errors) {
  if (!checkShape(database, ["identity", "connections"], "database", errors)) return;
  if (!isDataArray(database.connections) || database.connections.length === 0) {
    addError(errors, "DATABASE_CONNECTIONS_INVALID", "database.connections");
    return;
  }

  const target = trusted?.databaseTargets.get(identity?.id);
  const seen = new Set();
  for (let index = 0; index < database.connections.length; index += 1) {
    const connection = database.connections[index];
    const field = "database.connections";
    if (!checkShape(
      connection,
      ["name", "referenceId", "targetId", "attestation"],
      field,
      errors
    )) {
      continue;
    }
    const { name, referenceId, targetId } = connection;
    if (
      !CONNECTION_NAMES.includes(name)
      || !isNonEmptyString(referenceId)
      || !isNonEmptyString(targetId)
      || targetId !== identity?.id
    ) {
      addError(errors, "DATABASE_CONNECTION_UNTRUSTED", field);
      continue;
    }
    if (seen.has(name)) {
      addError(errors, "DATABASE_CONNECTION_AMBIGUOUS", field);
      continue;
    }
    seen.add(name);

    const allowlistEntry = trusted?.databaseConnections.get(`${name}:${referenceId}`);
    if (!allowlistEntry || allowlistEntry.targetId !== targetId || !target) {
      addError(errors, "DATABASE_CONNECTION_UNTRUSTED", field);
    }
    validateAttestation(
      connection.attestation,
      referenceId,
      field,
      now,
      trusted?.attestationIssuers,
      errors
    );
  }

  if (!seen.has("DATABASE_URL")) {
    addError(errors, "DATABASE_CONNECTION_MISSING", "database.connections");
  }
}

function validateApiTargets(config, trusted, now, errors) {
  if (!isDataArray(config.apiTargets)) {
    addError(errors, "API_TARGETS_INVALID", "apiTargets");
    return;
  }
  const names = new Set();
  const backend = trusted?.backendTarget;

  for (let index = 0; index < config.apiTargets.length; index += 1) {
    const target = config.apiTargets[index];
    const field = "apiTargets";
    if (!checkShape(
      target,
      ["name", "targetId", "origin", "fallbackUsed", "attestation"],
      field,
      errors
    )) {
      continue;
    }
    if (!API_TARGET_NAMES.includes(target.name) || names.has(target.name)) {
      addError(errors, "API_TARGET_UNTRUSTED", field);
      continue;
    }
    names.add(target.name);

    if (
      !backend
      || target.targetId !== backend.id
      || parseOrigin(target.origin) !== backend.canonicalOrigin
      || target.fallbackUsed !== false
    ) {
      addError(errors, "API_TARGET_UNTRUSTED", field);
    }
    validateAttestation(
      target.attestation,
      target.targetId,
      field,
      now,
      trusted?.attestationIssuers,
      errors
    );
  }

  for (const name of API_TARGET_NAMES) {
    if (!names.has(name)) addError(errors, "API_TARGET_MISSING", "apiTargets");
  }
}

function validateProxyTargets(config, trusted, now, errors) {
  if (!isDataArray(config.proxyTargets) || config.proxyTargets.length === 0) {
    addError(errors, "PROXY_TARGETS_INVALID", "proxyTargets");
    return;
  }
  const names = new Set();
  const backend = trusted?.backendTarget;

  for (let index = 0; index < config.proxyTargets.length; index += 1) {
    const target = config.proxyTargets[index];
    const field = "proxyTargets";
    if (!checkShape(
      target,
      ["name", "targetId", "origin", "attestation"],
      field,
      errors
    )) {
      continue;
    }
    if (!isNonEmptyString(target.name) || names.has(target.name)) {
      addError(errors, "PROXY_TARGET_AMBIGUOUS", field);
      continue;
    }
    names.add(target.name);

    const allowlistEntry = trusted?.proxyTargets.get(target.name);
    if (
      !allowlistEntry
      || !backend
      || target.targetId !== backend.id
      || target.targetId !== allowlistEntry.targetId
      || parseOrigin(target.origin) !== backend.canonicalOrigin
      || parseOrigin(target.origin) !== allowlistEntry.canonicalOrigin
    ) {
      addError(errors, "PROXY_TARGET_UNTRUSTED", field);
    }
    validateAttestation(
      target.attestation,
      target.targetId,
      field,
      now,
      trusted?.attestationIssuers,
      errors
    );
  }

  if (trusted?.proxyTargets.size !== names.size) {
    addError(errors, "PROXY_TARGET_COVERAGE_INCOMPLETE", "proxyTargets");
  }
}

function validateApplicationTargets(config, trusted, environmentId, now, errors) {
  if (!checkShape(
    config.applicationTargets,
    APPLICATION_CATEGORIES,
    "applicationTargets",
    errors
  )) {
    return;
  }

  for (const category of APPLICATION_CATEGORIES) {
    const targets = config.applicationTargets[category];
    const field = `applicationTargets.${category}`;
    if (!isDataArray(targets)) {
      addError(errors, "APPLICATION_TARGETS_INVALID", field);
      continue;
    }

    const seen = new Set();
    for (let index = 0; index < targets.length; index += 1) {
      const target = targets[index];
      if (!checkShape(
        target,
        ["targetId", "environmentId", "origin", "attestation"],
        field,
        errors
      )) {
        continue;
      }

      if (!isNonEmptyString(target.targetId) || seen.has(target.targetId)) {
        addError(errors, "APPLICATION_TARGET_AMBIGUOUS", field);
        continue;
      }
      seen.add(target.targetId);

      const allowlistEntry = trusted?.applicationTargets.get(target.targetId);
      if (
        !allowlistEntry
        || allowlistEntry.category !== category
        || allowlistEntry.environmentId !== environmentId
        || target.environmentId !== environmentId
        || target.environmentId !== allowlistEntry.environmentId
        || parseOrigin(target.origin) !== allowlistEntry.canonicalValue
      ) {
        addError(errors, "APPLICATION_TARGET_UNTRUSTED", field);
      }
      validateAttestation(
        target.attestation,
        target.targetId,
        field,
        now,
        trusted?.attestationIssuers,
        errors
      );
    }

    if (trusted) {
      for (const [targetId, allowlistEntry] of trusted.applicationTargets) {
        if (
          allowlistEntry.category === category
          && allowlistEntry.environmentId === environmentId
          && !seen.has(targetId)
        ) {
          addError(errors, "APPLICATION_TARGET_COVERAGE_INCOMPLETE", field);
        }
      }
    }
  }
}

function validateUpload(config, trusted, environmentId, now, errors) {
  const field = "upload";
  if (!checkShape(
    config.upload,
    ["allocationId", "path", "environmentId", "attestation"],
    field,
    errors
  )) {
    return;
  }

  const allocation = trusted?.uploadAllocations.get(config.upload.allocationId);
  const canonicalPath = canonicalAbsolutePath(config.upload.path);
  if (
    !allocation
    || !canonicalPath
    || canonicalPath !== allocation.canonicalValue
    || config.upload.environmentId !== environmentId
    || config.upload.environmentId !== allocation.environmentId
  ) {
    addError(errors, "UPLOAD_ALLOCATION_UNTRUSTED", field);
  }
  validateAttestation(
    config.upload.attestation,
    config.upload.allocationId,
    field,
    now,
    trusted?.attestationIssuers,
    errors
  );
}

function validateSecrets(config, trusted, environmentId, now, errors) {
  if (!checkShape(config.secrets, ["session", "jwt"], "secrets", errors)) return;

  for (const name of ["session", "jwt"]) {
    const field = `secrets.${name}`;
    const secret = config.secrets[name];
    if (!checkShape(
      secret,
      ["present", "referenceId", "productionReferenceId", "environmentId", "attestation"],
      field,
      errors
    )) {
      continue;
    }

    if (
      secret.present !== true
      || !isNonEmptyString(secret.referenceId)
      || !isNonEmptyString(secret.productionReferenceId)
      || secret.referenceId === secret.productionReferenceId
      || secret.environmentId !== environmentId
    ) {
      addError(errors, "TEST_SECRET_INVALID", field);
    }
    validateAttestation(
      secret.attestation,
      secret.referenceId,
      field,
      now,
      trusted?.attestationIssuers,
      errors
    );
  }

  if (!isNonEmptyString(environmentId)) {
    addError(errors, "TEST_SECRET_ENVIRONMENT_INVALID", "secrets");
  }
}

function validateProviders(config, errors) {
  if (!checkShape(config.providers, PROVIDER_KEYS, "providers", errors)) return;
  for (let index = 0; index < PROVIDER_KEYS.length; index += 1) {
    const provider = PROVIDER_KEYS[index];
    if (config.providers[provider] !== false) {
      addError(errors, "EXTERNAL_PROVIDER_ENABLED", "providers");
      return;
    }
  }
}

function validateEgress(config, trusted, environmentId, now, errors) {
  const field = "egress";
  if (!checkShape(
    config.egress,
    ["status", "policyId", "environmentId", "denyByDefault", "attestation"],
    field,
    errors
  )) {
    return;
  }

  if (
    config.egress.status !== "isolated"
    || config.egress.denyByDefault !== true
    || !isNonEmptyString(config.egress.policyId)
    || config.egress.environmentId !== environmentId
    || trusted?.egressPolicies.get(config.egress.policyId)?.environmentId !== environmentId
  ) {
    addError(errors, "EGRESS_ISOLATION_UNVERIFIED", field);
  }
  validateAttestation(
    config.egress.attestation,
    config.egress.policyId,
    field,
    now,
    trusted?.attestationIssuers,
    errors
  );
}

function validateTestRuntimeConfig(config, trust, now) {
  const errors = [];
  if (!Number.isFinite(now) || now < 0) {
    addError(errors, "VALIDATION_TIME_INVALID", "now");
  }
  const validationTime = Number.isFinite(now) && now >= 0 ? now : 0;
  const trusted = validateTrust(trust, errors);

  if (!checkShape(config, ROOT_KEYS, "config", errors)) {
    return { ok: false, errors };
  }

  if (config.mode !== "test") addError(errors, "TEST_MODE_REQUIRED", "mode");

  if (!checkShape(
    config.environment,
    ["id", "tier", "attestation"],
    "environment",
    errors
  )) {
    return { ok: false, errors };
  }

  const environmentId = config.environment.id;
  if (
    !isNonEmptyString(environmentId)
    || config.environment.tier !== "test"
    || !trusted?.environmentIds.has(environmentId)
  ) {
    addError(errors, "TEST_ENVIRONMENT_UNTRUSTED", "environment");
  }
  validateAttestation(
    config.environment.attestation,
    environmentId,
    "environment.attestation",
    validationTime,
    trusted?.attestationIssuers,
    errors
  );

  if (!checkShape(config.database, ["identity", "connections"], "database", errors)) {
    return { ok: false, errors };
  }
  const databaseIdentity = config.database.identity;
  const databaseTarget = isRecord(databaseIdentity)
    ? trusted?.databaseTargets.get(databaseIdentity.id)
    : null;
  compareDatabaseIdentity(databaseIdentity, databaseTarget, errors);
  if (databaseIdentity?.environmentId !== environmentId) {
    addError(errors, "DATABASE_IDENTITY_UNTRUSTED", "database.identity");
  }
  validateAttestation(
    databaseIdentity?.attestation,
    databaseIdentity?.id,
    "database.identity.attestation",
    validationTime,
    trusted?.attestationIssuers,
    errors
  );
  validateConnectionList(config.database, trusted, databaseIdentity, validationTime, errors);

  if (!checkShape(
    config.backend,
    ["id", "environmentId", "origin", "attestation"],
    "backend",
    errors
  )) {
    return { ok: false, errors };
  }
  const backend = trusted?.backendTarget;
  if (
    !backend
    || config.backend.id !== backend.id
    || config.backend.environmentId !== environmentId
    || config.backend.environmentId !== backend.environmentId
    || parseOrigin(config.backend.origin) !== backend.canonicalOrigin
  ) {
    addError(errors, "BACKEND_TARGET_UNTRUSTED", "backend");
  }
  validateAttestation(
    config.backend.attestation,
    config.backend.id,
    "backend.attestation",
    validationTime,
    trusted?.attestationIssuers,
    errors
  );

  validateApiTargets(config, trusted, validationTime, errors);
  validateProxyTargets(config, trusted, validationTime, errors);
  validateApplicationTargets(config, trusted, environmentId, validationTime, errors);
  validateUpload(config, trusted, environmentId, validationTime, errors);
  validateSecrets(config, trusted, environmentId, validationTime, errors);
  validateProviders(config, errors);
  validateEgress(config, trusted, environmentId, validationTime, errors);

  return errors.length === 0
    ? { ok: true, errors: [] }
    : { ok: false, errors };
}

module.exports = { validateTestRuntimeConfig };
