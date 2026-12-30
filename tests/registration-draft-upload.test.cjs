const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const express = require("express");
const multer = require("multer");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { isRegistrationDraftPhotoKey, registrationDraftPhotoKey } = require("../backend/registration-draft-files.cjs");
const {
  registrationDraftUploadLimits,
  validateRegistrationDraftFile
} = require("../backend/registration-draft-upload.cjs");
const { registrationReRegistrationRevisionError } = require("../backend/registration-review.cjs");

const serverSource = require("node:fs").readFileSync(path.join(__dirname, "../backend/server.cjs"), "utf8").replace(/\r\n/g, "\n");

function extractRoute(routePath) {
  const start = serverSource.indexOf(`app.${routePath}`);
  assert.notEqual(start, -1, `route ${routePath} exists`);
  const end = serverSource.indexOf("\n}));", start) + 5;
  assert.ok(end > start, `route ${routePath} body is readable`);
  return serverSource.slice(start, end);
}

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function registerDraftUploadRoute(app, { prisma, directory }) {
  const declaration = extractRoute('post("/api/participant/registrations/:registrationId/draft-file"');
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: registrationDraftUploadLimits,
    fileFilter: (_req, file, callback) => callback(
      ["image/jpeg", "image/png", "image/webp", "application/octet-stream"].includes(file.mimetype) ? null : new Error("Unsupported type"),
      ["image/jpeg", "image/png", "image/webp", "application/octet-stream"].includes(file.mimetype)
    )
  });
  const registrationRosterFilePath = (key) => {
    if (!/^(?:[a-f0-9-]+|draft-[a-f0-9-]+-[a-f0-9-]+)\.(jpg|png|webp|pdf)$/.test(key)) return null;
    return path.join(directory, key);
  };
  new Function(
    "app", "requireAuth", "asyncRoute", "registrationDraftUpload", "apiError",
    "prisma", "crypto", "registrationDraftPhotoKey",
    "registrationRosterFilePath", "registrationReRegistrationRevisionError",
    "fs", "path", "rosterPhotoDirectory", "console",
    "validateRegistrationDraftFile",
    declaration
  )(
    app,
    (req, _res, next) => { req.user = { id: "participant-1", role: "PARTICIPANT" }; next(); },
    asyncRoute,
    upload,
    (status, message) => Object.assign(new Error(message), { status }),
    prisma,
    crypto,
    registrationDraftPhotoKey,
    registrationRosterFilePath,
    registrationReRegistrationRevisionError,
    fs,
    path,
    directory,
    console,
    validateRegistrationDraftFile
  );
}

function registerDraftPhotoLookupRoute(app, { prisma, directory }) {
  const declaration = extractRoute('get("/api/participant/registrations/:registrationId/draft-photo/:rowId"');
  const registrationRosterFilePath = (key) => {
    if (!/^(?:[a-f0-9-]+|draft-[a-f0-9-]+-[a-f0-9-]+)\.(jpg|png|webp|pdf)$/.test(key)) return null;
    return path.join(directory, key);
  };
  new Function(
    "app", "requireAuth", "asyncRoute", "apiError", "prisma",
    "registrationDraftPhotoKey", "fs", "registrationRosterFilePath", declaration
  )(
    app,
    (req, _res, next) => { req.user = { id: "participant-1", role: "PARTICIPANT" }; next(); },
    asyncRoute,
    (status, message) => Object.assign(new Error(message), { status }),
    prisma,
    registrationDraftPhotoKey,
    fs,
    registrationRosterFilePath
  );
}

test("member photo draft upload accepts two fields and an octet-stream camera blob", async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "registration-draft-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const databaseWrites = [];
  const fileBuffer = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);
  const prisma = {
    eventRegistration: {
      findFirst: async () => ({ id: "registration-1", status: "APPROVED" }),
      update: async (args) => databaseWrites.push(args)
    }
  };
  const app = express();
  registerDraftUploadRoute(app, { prisma, directory });
  registerDraftPhotoLookupRoute(app, { prisma, directory });
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/participant/registrations/registration-1`;

  const formData = new FormData();
  formData.set("kind", "member-photo");
  formData.set("rowId", "row-1");
  formData.set("file", new Blob([fileBuffer], { type: "application/octet-stream" }), "camera-blob");
  const uploadResponse = await fetch(`${baseUrl}/draft-file`, { method: "POST", body: formData });
  const uploadBody = await uploadResponse.json();
  assert.equal(uploadResponse.status, 200, JSON.stringify(uploadBody));
  const { assetKey } = uploadBody;
  assert.equal(isRegistrationDraftPhotoKey("registration-1", assetKey), true);
  assert.deepEqual(await fs.readFile(path.join(directory, assetKey)), fileBuffer);
  assert.deepEqual(databaseWrites, []);

  const recoveryResponse = await fetch(`${baseUrl}/draft-photo/row-1`);
  assert.equal(recoveryResponse.status, 200);
  assert.deepEqual(await recoveryResponse.json(), { assetKey });
});

test("compressed JPEG, PNG, and WebP photo payloads are validated by content signature", () => {
  assert.deepEqual(registrationDraftUploadLimits, {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 2,
    parts: 3
  });
  assert.deepEqual(
    validateRegistrationDraftFile(Buffer.from([0xff, 0xd8, 0xff, 1]), "image/jpeg", "compressed.jpg"),
    { contentType: "image/jpeg", extension: "jpg" }
  );
  assert.deepEqual(
    validateRegistrationDraftFile(Buffer.from([0xff, 0xd8, 0xff, 1]), "application/octet-stream", "blob"),
    { contentType: "image/jpeg", extension: "jpg" }
  );
  assert.deepEqual(
    validateRegistrationDraftFile(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), "image/png", "camera.png"),
    { contentType: "image/png", extension: "png" }
  );
  assert.deepEqual(
    validateRegistrationDraftFile(Buffer.from("RIFF0000WEBP"), "image/webp", "camera.webp"),
    { contentType: "image/webp", extension: "webp" }
  );
  assert.equal(
    validateRegistrationDraftFile(Buffer.from([0xff, 0xd8, 0xff, 1]), "image/png", "person.png"),
    null
  );
});
