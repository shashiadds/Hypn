import { translations } from "./i18n.js";

// Feature-detect native Popover API and load polyfill only when missing
if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
  import("https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js").catch(() => {});
}

/* ==========================================================================
   1. Bilingual i18n (English & Marathi)
   ========================================================================== */
const STORAGE_KEY = "manasvi_clinic_lang";

function getInitialLanguage() {
  const urlLang = new URLSearchParams(window.location.search).get("lang");
  if (urlLang === "en" || urlLang === "mr") return urlLang;
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved === "mr" ? "mr" : "en";
}

let currentLang = getInitialLanguage();

function applyLanguage(lang, { persist = true } = {}) {
  const dict = translations[lang] || translations.en;
  currentLang = lang;

  document.documentElement.lang = lang;
  document.title = dict.page_title;

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key] !== undefined) {
      el.textContent = dict[key];
    }
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (dict[key] !== undefined) {
      el.setAttribute("placeholder", dict[key]);
    }
  });

  document.querySelectorAll(".lang-btn").forEach((btn) => {
    const active = btn.getAttribute("data-lang") === lang;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });

  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }

  // Re-evaluate header fit whenever text length changes between EN and MR
  scheduleNavbarMeasure(true);
}

document.querySelectorAll(".lang-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const targetLang = btn.getAttribute("data-lang");
    if (targetLang && targetLang !== currentLang) {
      applyLanguage(targetLang);
    }
  });
});

/* ==========================================================================
   2. Responsive Navbar (Modern Web Guidance: single nav + popover="auto")
   ========================================================================== */
const header = document.getElementById("site-header");
const headerInner = header?.querySelector(".header-inner");
const siteMenu = document.getElementById("site-menu");
let lastHeaderWidth = 0;

function measureNavbar(force = false) {
  if (!header || !headerInner || !siteMenu) return;

  const currentWidth = header.clientWidth;
  const isWideNow = header.classList.contains("is-wide");

  // While collapsed, only re-measure if header grew or language changed
  if (!force && !isWideNow && currentWidth <= lastHeaderWidth) {
    return;
  }
  lastHeaderWidth = currentWidth;

  const wasPopoverOpen = siteMenu.matches(":popover-open");
  header.classList.add("is-measuring");

  // Temporarily test inline layout
  header.classList.add("is-wide");
  siteMenu.removeAttribute("popover");

  const fitsInline = headerInner.scrollWidth <= headerInner.clientWidth + 1;

  if (fitsInline) {
    header.classList.add("is-wide");
    siteMenu.removeAttribute("popover");
  } else {
    header.classList.remove("is-wide");
    siteMenu.setAttribute("popover", "auto");
    if (wasPopoverOpen && typeof siteMenu.showPopover === "function") {
      try {
        siteMenu.showPopover();
      } catch {
        // Ignore if already open
      }
    }
  }

  requestAnimationFrame(() => {
    header.classList.remove("is-measuring");
  });
}

let measureRaf = 0;
function scheduleNavbarMeasure(force = false) {
  cancelAnimationFrame(measureRaf);
  measureRaf = requestAnimationFrame(() => measureNavbar(force));
}

if (header && siteMenu) {
  const ro = new ResizeObserver(() => scheduleNavbarMeasure(false));
  ro.observe(header);
  ro.observe(siteMenu);

  // Close mobile popover when clicking any navigation link
  siteMenu.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      if (!header.classList.contains("is-wide") && siteMenu.matches(":popover-open")) {
        siteMenu.hidePopover?.();
      }
    });
  });

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => scheduleNavbarMeasure(true));
  }
}

/* ==========================================================================
   3. Accessible Form Validation (:user-invalid + ARIA live region)
   ========================================================================== */
const bookingForm = document.getElementById("booking-form");
const formSuccess = document.getElementById("form-success");
const formSuccessSummary = document.getElementById("form-success-summary");
const resetFormBtn = document.getElementById("reset-form-btn");

if (bookingForm) {
  const supportsUserInvalid = CSS.supports("selector(:user-invalid)");
  const dirtyState = new WeakMap();

  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
    else el.removeAttribute("aria-describedby");
  };

  const announcer = document.createElement("div");
  announcer.setAttribute("aria-live", "polite");
  announcer.classList.add("visually-hidden");
  document.body.append(announcer);

  let announceTimer;
  let announcedField;

  const spokenText = (node) => {
    const copy = node.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
    copy
      .querySelectorAll('[role="img"][aria-label]')
      .forEach((n) => n.replaceWith(`${n.getAttribute("aria-label")}: `));
    return copy.textContent.replace(/\s+/g, " ").trim();
  };

  const announceError = (el) => {
    const error = document.getElementById(el.dataset.error);
    if (!error) return;
    const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : "";
    clearTimeout(announceTimer);
    announcer.textContent = "";
    announcedField = el;
    announceTimer = setTimeout(() => {
      announcer.textContent = label + spokenText(error);
    }, 450);
  };

  const flagged = new WeakSet();
  const announced = new WeakSet();

  const isFieldInvalid = (el) => {
    if (supportsUserInvalid) return el.matches(":user-invalid");
    return el.classList.contains("user-invalid-fallback");
  };

  const syncAria = (el, announce = false) => {
    if (!el.matches?.("input, select, textarea")) return;
    const invalid = isFieldInvalid(el);
    if (invalid) {
      if (announce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute("aria-invalid", "true");
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute("aria-invalid") !== "true") {
      el.setAttribute("aria-invalid", "false");
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el) {
        clearTimeout(announceTimer);
        announcer.textContent = "";
      }
    }
  };

  if (!supportsUserInvalid) {
    const updateFallback = (input) => {
      const valid = input.validity.valid;
      input.classList.toggle("user-invalid-fallback", !valid);
      input.classList.toggle("user-valid-fallback", valid);
      syncAria(input, !valid);
    };

    bookingForm.addEventListener(
      "blur",
      (e) => {
        const input = e.target;
        if (!input.checkValidity) return;
        const state = dirtyState.get(input) || { hasInteracted: false, hasBlurred: false };
        state.hasBlurred = true;
        dirtyState.set(input, state);
        if (state.hasInteracted) updateFallback(input);
      },
      true
    );

    bookingForm.addEventListener("input", (e) => {
      const input = e.target;
      if (!input.checkValidity) return;
      const state = dirtyState.get(input) || { hasInteracted: false, hasBlurred: false };
      state.hasInteracted = true;
      dirtyState.set(input, state);
      if (state.hasBlurred) updateFallback(input);
    });
  }

  bookingForm.querySelectorAll("input, select, textarea").forEach((el) => syncAria(el));

  bookingForm.addEventListener("blur", (e) => syncAria(e.target, true), true);
  bookingForm.addEventListener("input", (e) => {
    if (e.target.hasAttribute("aria-invalid")) syncAria(e.target);
  });
  bookingForm.addEventListener("change", (e) => syncAria(e.target, true), true);

  bookingForm.addEventListener("submit", (e) => {
    e.preventDefault();

    if (!bookingForm.checkValidity()) {
      const controls = [...bookingForm.querySelectorAll("input, select, textarea")];
      let firstInvalid = null;
      for (const control of controls) {
        if (!control.validity.valid) {
          if (!supportsUserInvalid) {
            control.classList.add("user-invalid-fallback");
          }
          announced.add(control);
          syncAria(control);
          if (!firstInvalid) firstInvalid = control;
        }
      }
      bookingForm.reportValidity();
      firstInvalid?.focus();
      return;
    }

    const data = new FormData(bookingForm);
    const name = String(data.get("fullName") || "").trim();
    const phone = String(data.get("phone") || "").trim();

    if (formSuccessSummary) {
      formSuccessSummary.textContent =
        currentLang === "mr"
          ? `धन्यवाद, ${name}! आम्ही तुमची विनंती (${phone}) नोंदवली आहे. लवकरच WhatsApp किंवा फोनद्वारे सत्राची वेळ निश्चित केली जाईल.`
          : `Thank you, ${name}! We have noted your request (${phone}) and will reach out shortly via WhatsApp or phone to confirm your session.`;
    }

    bookingForm.hidden = true;
    if (formSuccess) formSuccess.hidden = false;
  });

  resetFormBtn?.addEventListener("click", () => {
    bookingForm.reset();
    bookingForm.querySelectorAll("input, select, textarea").forEach((el) => {
      el.classList.remove("user-invalid-fallback", "user-valid-fallback");
      dirtyState.delete(el);
      syncAria(el);
    });
    if (formSuccess) formSuccess.hidden = true;
    bookingForm.hidden = false;
    bookingForm.querySelector("input")?.focus();
  });
}

// Initialize language on load
applyLanguage(currentLang, { persist: false });
