const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

// Kept in the page alongside the ciphertext, so it can be raised later.
const ITERATIONS = 600000;

const IMAGE_TYPES = {
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

const root = path.join(__dirname, "..", "..");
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

function encrypt(content, key) {
  // Derived from the content so unchanged projects build to identical files,
  // while any edit gets a new IV.
  const iv = crypto.createHmac("sha256", key).update(content).digest().subarray(0, 12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  return {
    iv: iv,
    data: Buffer.concat([cipher.update(content), cipher.final(), cipher.getAuthTag()]),
  };
}

// Writes an encrypted copy of each of the project's own images to _site and points
// the HTML at it. The originals are left off the site by _config.yml.
function lockImages(html, slug, key) {
  const imagesDir = path.join(root, "projects", slug, "images");
  const lockedDir = path.join(root, "_site", "projects", slug, "locked");

  return html.replace(/(<img\b[^>]*?\s)src=(["'])([^"']+)\2/gi, function (match, before, quote, src) {
    const publicDir = "/projects/" + slug + "/images/";
    let name = decodeURI(src).replace(/&amp;/g, "&");

    if (name.startsWith("images/")) {
      name = name.slice("images/".length);
    } else if (name.startsWith(publicDir)) {
      name = name.slice(publicDir.length);
    } else {
      return match;
    }

    const file = path.join(imagesDir, name);
    const type = IMAGE_TYPES[path.extname(name).toLowerCase()];

    if (!type || !file.startsWith(imagesDir + path.sep) || !fs.existsSync(file)) {
      console.warn("Warning: " + slug + " won't show " + src + ", which is missing or not an image.");
      return match;
    }

    const locked = encrypt(fs.readFileSync(file), key);
    const lockedName =
      crypto.createHash("sha256").update(locked.data).digest("hex").slice(0, 24) + ".bin";

    fs.mkdirSync(lockedDir, { recursive: true });
    fs.writeFileSync(path.join(lockedDir, lockedName), Buffer.concat([locked.iv, locked.data]));

    return (
      before +
      'data-locked-src="/projects/' + slug + "/locked/" + lockedName + '" data-locked-type="' + type + '"'
    );
  });
}

// Encrypts a project's HTML and images for scripts/project-gate.js to decrypt in the browser.
function encryptProject(html, slug, password, salt) {
  let key;

  if (password && salt) {
    key = deriveKey(password, salt);
    html = lockImages(html, slug, key);
  } else {
    // Protected without a password: lock the content for everyone rather than publish it.
    key = crypto.randomBytes(32);
    salt = crypto.randomBytes(16).toString("hex");
  }

  const encrypted = encrypt(Buffer.from(html, "utf8"), key);

  return JSON.stringify({
    salt: salt,
    iterations: ITERATIONS,
    iv: encrypted.iv.toString("base64"),
    data: encrypted.data.toString("base64"),
  });
}

module.exports = encryptProject;
