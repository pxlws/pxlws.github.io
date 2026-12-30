(function () {
  var match = window.location.pathname.match(/\/projects\/([^/]+)/);
  var slug = match && match[1];
  if (!slug) return;

  var STORAGE_KEY = "project-gate-unlock-" + slug;
  var KEY_STORAGE_KEY = "project-gate-key-" + slug;

  function getStoredKey() {
    try {
      var stored = sessionStorage.getItem(KEY_STORAGE_KEY);
      return stored ? fromBase64(stored) : null;
    } catch (e) {
      return null;
    }
  }

  function storeKey(keyBytes) {
    try {
      sessionStorage.setItem(KEY_STORAGE_KEY, toBase64(keyBytes));
      sessionStorage.setItem(STORAGE_KEY, "1");
    } catch (e) {}
  }

  function clearStoredKey() {
    try {
      sessionStorage.removeItem(KEY_STORAGE_KEY);
      sessionStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
  }

  function showProject(html, keyBytes) {
    var container = document.getElementById("project-container");
    container.innerHTML = html;
    container.querySelectorAll("img[data-locked-src]").forEach(function (img) {
      loadLockedImage(img, keyBytes);
    });
  }

  function lockPage() {
    document.documentElement.classList.add("project-gate-locked");
    document.body.classList.add("project-gate-locked");
  }

  function unlockPage() {
    document.documentElement.classList.remove("project-gate-locked");
    document.body.classList.remove("project-gate-locked");
  }

  function fromBase64(value) {
    return Uint8Array.from(atob(value), function (char) {
      return char.charCodeAt(0);
    });
  }

  function toBase64(bytes) {
    return btoa(String.fromCharCode.apply(null, bytes));
  }

  function fromHex(value) {
    return Uint8Array.from(value.match(/../g), function (byte) {
      return parseInt(byte, 16);
    });
  }

  function deriveKey(password, payload) {
    if (!window.crypto || !window.crypto.subtle) {
      return Promise.reject(new Error("Decryption is not available in this browser."));
    }

    return window.crypto.subtle
      .importKey("raw", new TextEncoder().encode(password.trim()), "PBKDF2", false, ["deriveBits"])
      .then(function (material) {
        return window.crypto.subtle.deriveBits(
          {
            name: "PBKDF2",
            hash: "SHA-256",
            salt: fromHex(payload.salt),
            iterations: payload.iterations,
          },
          material,
          256
        );
      })
      .then(function (bits) {
        return new Uint8Array(bits);
      });
  }

  // Rejects with an OperationError when the key is wrong.
  function decryptBytes(keyBytes, iv, data) {
    return window.crypto.subtle
      .importKey("raw", keyBytes, "AES-GCM", false, ["decrypt"])
      .then(function (key) {
        return window.crypto.subtle.decrypt({ name: "AES-GCM", iv: iv }, key, data);
      });
  }

  function decrypt(keyBytes, payload) {
    return decryptBytes(keyBytes, fromBase64(payload.iv), fromBase64(payload.data)).then(
      function (html) {
        return new TextDecoder().decode(html);
      }
    );
  }

  // Each locked image file is a 12-byte IV followed by the encrypted image.
  function loadLockedImage(img, keyBytes) {
    fetch(img.getAttribute("data-locked-src"))
      .then(function (response) {
        if (!response.ok) throw new Error("Failed to load image");
        return response.arrayBuffer();
      })
      .then(function (file) {
        return decryptBytes(keyBytes, new Uint8Array(file, 0, 12), new Uint8Array(file, 12));
      })
      .then(function (data) {
        img.src = URL.createObjectURL(
          new Blob([data], { type: img.getAttribute("data-locked-type") })
        );
      })
      .catch(function (error) {
        console.error(error);
      });
  }

  function goBack() {
    if (window.history.length > 1) {
      window.history.back();
      return;
    }

    window.location.href = "/work/";
  }

  function createGate(payload) {
    var overlay = document.createElement("div");
    overlay.id = "project-gate";
    overlay.className = "project-gate";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "project-gate-title");

    overlay.innerHTML =
      '<button type="button" class="project-gate-nav-back" aria-label="Go back">' +
      '<i class="fal fa-arrow-left" aria-hidden="true"></i> Back' +
      "</button>" +
      '<div class="project-gate-panel">' +
      '<h2 id="project-gate-title">Password required</h2>' +
      "<p>This project is password protected.</p>" +
      '<form class="project-gate-form">' +
      '<label class="project-gate-label" for="project-gate-password">Password</label>' +
      '<input type="password" id="project-gate-password" class="project-gate-input" autocomplete="current-password" required>' +
      '<button type="submit" class="project-gate-submit ghost-button">Enter</button>' +
      '<p class="project-gate-error" id="project-gate-error" hidden>Incorrect password. Try again.</p>' +
      "</form>" +
      "</div>";

    var form = overlay.querySelector(".project-gate-form");
    var input = overlay.querySelector("#project-gate-password");
    var error = overlay.querySelector("#project-gate-error");
    var submit = overlay.querySelector(".project-gate-submit");
    var backButton = overlay.querySelector(".project-gate-nav-back");

    backButton.addEventListener("click", goBack);

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      error.hidden = true;
      submit.disabled = true;

      var keyBytes;

      deriveKey(input.value, payload)
        .then(function (derived) {
          keyBytes = derived;
          return decrypt(keyBytes, payload);
        })
        .then(function (html) {
          storeKey(keyBytes);
          showProject(html, keyBytes);
          unlockPage();
          overlay.remove();
        })
        .catch(function (reason) {
          if (reason && reason.name === "OperationError") {
            error.textContent = "Incorrect password. Try again.";
            input.value = "";
            input.focus();
          } else {
            error.textContent = "Unable to verify password in this browser.";
          }
          error.hidden = false;
        })
        .then(function () {
          submit.disabled = false;
        });
    });

    document.body.appendChild(overlay);
    input.focus();
  }

  function askForPassword(payload) {
    lockPage();
    createGate(payload);
  }

  document.addEventListener("DOMContentLoaded", function () {
    // Protected pages are published with their content encrypted in this element.
    var encrypted = document.getElementById("project-encrypted");
    if (!encrypted) return;

    var payload = JSON.parse(encrypted.textContent);
    var storedKey = getStoredKey();

    if (!storedKey) {
      askForPassword(payload);
      return;
    }

    decrypt(storedKey, payload)
      .then(function (html) {
        showProject(html, storedKey);
      })
      .catch(function () {
        clearStoredKey();
        askForPassword(payload);
      });
  });
})();
