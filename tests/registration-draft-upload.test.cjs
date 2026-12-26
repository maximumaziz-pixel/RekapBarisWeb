const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const express = require("express");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { isRegistrationDraftPhotoKey, registrationDraftPhotoKey } = require("../backend/registration-draft-files.cjs");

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

function registerDraftUploadRoute(app, { prisma, directory, fileBuffer }) {
  const declaration = extractRoute('post("/api/participant/registrations/:registrationId/draft-file"');
  const upload = {
    single: () => (req, _res, next) => {
      req.body = { kind: "member-photo", rowId: "row-1" };
      req.file = { buffer: fileBuffer, mimetype: "image/jpeg", size: fileBuffer.length, originalname: "person.jpg" };
      next();
    }
  };
  const registrationRosterFilePath = (key) => {
    if (!/^(?:[a-f0-9-]+|draft-[a-f0-9-]+-[a-f0-9-]+)\.(jpg|png|webp|pdf)$/.test(key)) return null;
    return path.join(directory, key);
  };
  new Function(
    "app", "requireAuth", "asyncRoute", "registrationDraftUpload", "apiError",
    "prisma", "validRegistrationFile", "crypto", "registrationDraftPhotoKey",
    "registrationRosterFilePath", "fs", "path", "rosterPhotoDirectory", "console",
    declaration
  )(
    app,
    (req, _res, next) => { req.user = { id: "participant-1", role: "PARTICIPANT" }; next(); },
    asyncRoute,
    upload,
    (status, message) => Object.assign(new Error(message), { status }),
    prisma,
    (buffer, mime) => mime === "image/jpeg" && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
    crypto,
    registrationDraftPhotoKey,
    registrationRosterFilePath,
    fs,
    path,
    directory,
    console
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

test("member photo draft upload persists atomically and is recoverable without changing review status", async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "registration-draft-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const databaseWrites = [];
  const prisma = {
    eventRegistration: {
      findFirst: async () => ({ id: "registration-1", status: "APPROVED" }),
      update: async (args) => databaseWrites.push(args)
    }
  };
  const app = express();
  registerDraftUploadRoute(app, { prisma, directory, fileBuffer: Buffer.from([0xff, 0xd8, 0xff, 1]) });
  registerDraftPhotoLookupRoute(app, { prisma, directory });
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/participant/registrations/registration-1`;

  const uploadResponse = await fetch(`${baseUrl}/draft-file`, { method: "POST" });
  const uploadBody = await uploadResponse.json();
  assert.equal(uploadResponse.status, 200, JSON.stringify(uploadBody));
  const { assetKey } = uploadBody;
  assert.equal(isRegistrationDraftPhotoKey("registration-1", assetKey), true);
  assert.deepEqual(await fs.readFile(path.join(directory, assetKey)), Buffer.from([0xff, 0xd8, 0xff, 1]));
  assert.deepEqual(databaseWrites, []);

  const recoveryResponse = await fetch(`${baseUrl}/draft-photo/row-1`);
  assert.equal(recoveryResponse.status, 200);
  assert.deepEqual(await recoveryResponse.json(), { assetKey });
});
