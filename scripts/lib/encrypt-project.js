const crypto = require("crypto");

// Kept in the page alongside the ciphertext, so it can be raised later.
const ITERATIONS = 600000;

const keys = new Map();

function deriveKey(password, salt) {
  const cacheKey = salt + ":" + password;

  if (!keys.has(cacheKey)) {
    keys.set(
      cacheKey,
      crypto.pbkdf2Sync(password, Buffer.from(salt, "hex"), ITERATIONS, 32, "sha256")
    );
  }

  return keys.get(cacheKey);
}

// Encrypts a project's HTML for scripts/project-gate.js to decrypt in the browser.
function encryptProject(html, password, salt) {
  let key;

  if (password && salt) {
    key = deriveKey(password, salt);
  } else {
    // Protected without a password: lock the content for everyone rather than publish it.
    key = crypto.randomBytes(32);
    salt = crypto.randomBytes(16).toString("hex");
  }

  // Derived from the content so unchanged projects build to identical files,
  // while any edit gets a new IV.
  const iv = crypto.createHmac("sha256", key).update(html).digest().subarray(0, 12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(html, "utf8"), cipher.final(), cipher.getAuthTag()]);

  return JSON.stringify({
    salt: salt,
    iterations: ITERATIONS,
    iv: iv.toString("base64"),
    data: data.toString("base64"),
  });
}

module.exports = encryptProject;
