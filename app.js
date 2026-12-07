import { translations } from "./i18n.js";
import {
  generateDaySlots,
  getNowInIST,
  isClinicOpenDay
} from "./api/slotEngine.js";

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

  renderCalendar();
  renderSlots();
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

  if (!force && !isWideNow && currentWidth <= lastHeaderWidth) {
    return;
  }
  lastHeaderWidth = currentWidth;

  const wasPopoverOpen = siteMenu.matches(":popover-open");
  header.classList.add("is-measuring");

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
   3. Interactive Appointment Calendar & Overlap-Free Slot Engine
   ========================================================================== */
const LOCAL_FALLBACK_KEY = "manasvi_local_bookings_v1";

function findNextOpenDate(startDateStr) {
  const [y, m, d] = startDateStr.split("-").map(Number);
  for (let offset = 0; offset < 14; offset++) {
    const dt = new Date(Date.UTC(y, m - 1, d + offset));
    const candidate = dt.toISOString().slice(0, 10);
    if (isClinicOpenDay(candidate)) return candidate;
  }
  return startDateStr;
}

const istToday = getNowInIST();
let selectedDate = findNextOpenDate(istToday.dateStr);
let viewYear = Number(selectedDate.slice(0, 4));
let viewMonth = Number(selectedDate.slice(5, 7)) - 1; // 0-indexed
let selectedDuration = 30;
let selectedStartMin = null;
let currentBusyIntervals = [];
let slotsLoading = false;

const calMonthLabel = document.getElementById("cal-month-label");
const calWeekdays = document.getElementById("cal-weekdays");
const calGrid = document.getElementById("cal-grid");
const calPrevBtn = document.getElementById("cal-prev");
const calNextBtn = document.getElementById("cal-next");
const slotsGrid = document.getElementById("slots-grid");
const slotsStatus = document.getElementById("slots-status");
const slotErrorEl = document.getElementById("slot-error");
const submitErrorEl = document.getElementById("submit-error");

function formatTime12h(totalMin) {
  const h24 = Math.floor(totalMin / 60);
  const mm = String(totalMin % 60).padStart(2, "0");
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mm} ${suffix}`;
}

function formatDateReadable(dateStr, lang) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat(lang === "mr" ? "mr-IN" : "en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(dt);
}

function getLocalFallbackBusy(dateStr) {
  try {
    const store = JSON.parse(localStorage.getItem(LOCAL_FALLBACK_KEY) || "{}");
    return Array.isArray(store[dateStr]) ? store[dateStr] : [];
  } catch {
    return [];
  }
}

function saveLocalFallbackBusy(dateStr, startMin, endMin) {
  try {
    const store = JSON.parse(localStorage.getItem(LOCAL_FALLBACK_KEY) || "{}");
    const list = Array.isArray(store[dateStr]) ? store[dateStr] : [];
    list.push({ startMin, endMin });
    store[dateStr] = list;
    localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage errors
  }
}

async function fetchBusyForDate(dateStr) {
  const dict = translations[currentLang] || translations.en;
  slotsLoading = true;
  if (slotsStatus) slotsStatus.textContent = dict.cal_loading;
  renderSlots();

  try {
    const resp = await fetch(`/api/bookings?date=${encodeURIComponent(dateStr)}`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    currentBusyIntervals = Array.isArray(data.busy) ? data.busy : [];
  } catch {
    // Static local preview fallback when /api/bookings is not running
    currentBusyIntervals = getLocalFallbackBusy(dateStr);
  } finally {
    slotsLoading = false;
    if (slotsStatus) slotsStatus.textContent = "";
    renderSlots();
  }
}

function renderCalendar() {
  if (!calGrid || !calWeekdays || !calMonthLabel) return;

  const locale = currentLang === "mr" ? "mr-IN" : "en-IN";
  const monthDate = new Date(Date.UTC(viewYear, viewMonth, 1));
  calMonthLabel.textContent = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  }).format(monthDate);

  const weekdayLabels =
    currentLang === "mr"
      ? ["रवि", "सोम", "मंगळ", "बुध", "गुरु", "शुक्र", "शनि"]
      : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  calWeekdays.innerHTML = weekdayLabels.map((w) => `<span>${w}</span>`).join("");

  const todayStr = getNowInIST().dateStr;
  const minYear = Number(todayStr.slice(0, 4));
  const minMonth = Number(todayStr.slice(5, 7)) - 1;
  if (calPrevBtn) {
    calPrevBtn.disabled = viewYear < minYear || (viewYear === minYear && viewMonth <= minMonth);
  }

  const firstDow = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();

  calGrid.innerHTML = "";
  for (let i = 0; i < firstDow; i++) {
    const empty = document.createElement("button");
    empty.type = "button";
    empty.className = "cal-day is-empty";
    empty.tabIndex = -1;
    empty.setAttribute("aria-hidden", "true");
    calGrid.appendChild(empty);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const mm = String(viewMonth + 1).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    const dateStr = `${viewYear}-${mm}-${dd}`;
    const isPast = dateStr < todayStr;
    const isSunday = new Date(Date.UTC(viewYear, viewMonth, day)).getUTCDay() === 0;
    const disabled = isPast || isSunday;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cal-day";
    btn.textContent = String(day);
    btn.disabled = disabled;
    if (dateStr === selectedDate) {
      btn.classList.add("is-selected");
      btn.setAttribute("aria-pressed", "true");
    } else {
      btn.setAttribute("aria-pressed", "false");
    }
    btn.addEventListener("click", () => {
      if (disabled) return;
      selectedDate = dateStr;
      selectedStartMin = null;
      if (slotErrorEl) slotErrorEl.hidden = true;
      renderCalendar();
      fetchBusyForDate(selectedDate);
    });
    calGrid.appendChild(btn);
  }
}

function renderSlots() {
  if (!slotsGrid) return;
  const dict = translations[currentLang] || translations.en;

  if (slotsLoading) {
    slotsGrid.innerHTML = `<div class="slots-empty">${dict.cal_loading}</div>`;
    return;
  }

  if (!isClinicOpenDay(selectedDate)) {
    slotsGrid.innerHTML = `<div class="slots-empty">${dict.cal_closed_day}</div>`;
    return;
  }

  const slots = generateDaySlots({
    dateStr: selectedDate,
    durationMin: selectedDuration,
    busyIntervals: currentBusyIntervals
  });

  const visibleSlots = slots.filter((s) => s.reason !== "past_time" && s.reason !== "past_date");
  if (!visibleSlots.length) {
    slotsGrid.innerHTML = `<div class="slots-empty">${dict.cal_no_slots}</div>`;
    return;
  }

  // Clear selection if previously selected slot became unavailable
  if (
    selectedStartMin !== null &&
    !visibleSlots.some((s) => s.startMin === selectedStartMin && s.available)
  ) {
    selectedStartMin = null;
  }

  slotsGrid.innerHTML = "";
  for (const slot of visibleSlots) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "slot-btn";
    btn.disabled = !slot.available;
    btn.setAttribute("role", "radio");
    const isSelected = slot.available && selectedStartMin === slot.startMin;
    btn.classList.toggle("is-selected", isSelected);
    btn.setAttribute("aria-checked", String(isSelected));

    const startLabel = formatTime12h(slot.startMin);
    const endLabel = formatTime12h(slot.endMin);
    const subLabel = slot.available
      ? `→ ${endLabel}`
      : slot.reason === "overlap"
      ? dict.cal_slot_booked
      : dict.cal_slot_overlap;

    btn.innerHTML = `<span>${startLabel}</span><small>${subLabel}</small>`;
    btn.addEventListener("click", () => {
      if (!slot.available) return;
      selectedStartMin = slot.startMin;
      if (slotErrorEl) slotErrorEl.hidden = true;
      if (submitErrorEl) submitErrorEl.hidden = true;
      renderSlots();
    });
    slotsGrid.appendChild(btn);
  }
}

document.querySelectorAll(".duration-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const dur = Number(btn.getAttribute("data-duration"));
    if (dur !== 30 && dur !== 60) return;
    selectedDuration = dur;
    selectedStartMin = null;
    if (slotErrorEl) slotErrorEl.hidden = true;
    document.querySelectorAll(".duration-btn").forEach((b) => {
      const sel = Number(b.getAttribute("data-duration")) === dur;
      b.classList.toggle("is-selected", sel);
      b.setAttribute("aria-checked", String(sel));
    });
    renderSlots();
  });
});

calPrevBtn?.addEventListener("click", () => {
  viewMonth -= 1;
  if (viewMonth < 0) {
    viewMonth = 11;
    viewYear -= 1;
  }
  renderCalendar();
});

calNextBtn?.addEventListener("click", () => {
  viewMonth += 1;
  if (viewMonth > 11) {
    viewMonth = 0;
    viewYear += 1;
  }
  renderCalendar();
});

/* ==========================================================================
   4. Accessible Form Validation & Booking Submission
   ========================================================================== */
const bookingForm = document.getElementById("booking-form");
const formSuccess = document.getElementById("form-success");
const formSuccessSummary = document.getElementById("form-success-summary");
const whatsappConfirmLink = document.getElementById("whatsapp-confirm-link");
const resetFormBtn = document.getElementById("reset-form-btn");
const submitBookingBtn = document.getElementById("submit-booking-btn");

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

  bookingForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const dict = translations[currentLang] || translations.en;
    if (submitErrorEl) submitErrorEl.hidden = true;

    if (selectedStartMin === null) {
      if (slotErrorEl) {
        slotErrorEl.hidden = false;
        slotErrorEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }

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
    const fullName = String(data.get("fullName") || "").trim();
    const phone = String(data.get("phone") || "").trim();
    const sessionMode = String(data.get("sessionMode") || "online");
    const preferredLanguage = String(data.get("preferredLanguage") || "marathi");
    const focusArea = String(data.get("focusArea") || "stress");
    const message = String(data.get("message") || "").trim();

    const payload = {
      date: selectedDate,
      startMin: selectedStartMin,
      durationMin: selectedDuration,
      fullName,
      phone,
      sessionMode,
      preferredLanguage,
      focusArea,
      message
    };

    if (submitBookingBtn) {
      submitBookingBtn.disabled = true;
      submitBookingBtn.textContent = dict.cal_submitting;
    }

    let bookedOk = false;
    try {
      const resp = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (resp.status === 409) {
        if (submitErrorEl) {
          submitErrorEl.textContent = dict.cal_slot_conflict;
          submitErrorEl.hidden = false;
        }
        selectedStartMin = null;
        await fetchBusyForDate(selectedDate);
        return;
      }

      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      bookedOk = true;
    } catch {
      // Static-only local fallback (e.g., python3 -m http.server)
      saveLocalFallbackBusy(selectedDate, selectedStartMin, selectedStartMin + selectedDuration);
      bookedOk = true;
    } finally {
      if (submitBookingBtn) {
        submitBookingBtn.disabled = false;
        submitBookingBtn.textContent = dict.form_submit;
      }
    }

    if (!bookedOk) return;

    const dateReadable = formatDateReadable(selectedDate, currentLang);
    const timeRange = `${formatTime12h(selectedStartMin)} – ${formatTime12h(
      selectedStartMin + selectedDuration
    )}`;

    if (formSuccessSummary) {
      formSuccessSummary.textContent =
        currentLang === "mr"
          ? `धन्यवाद, ${fullName}! तुमची ${selectedDuration === 60 ? "१ तासाची" : "३० मिनिटांची"} अपॉइंटमेंट ${dateReadable} रोजी ${timeRange} (IST) या वेळेसाठी आरक्षित झाली आहे.`
          : `Thank you, ${fullName}! Your ${
              selectedDuration === 60 ? "1-hour" : "30-minute"
            } appointment is reserved for ${dateReadable} at ${timeRange} (IST).`;
    }

    if (whatsappConfirmLink) {
      const waText = encodeURIComponent(
        `Hello, I booked an appointment:\nName: ${fullName}\nPhone: ${phone}\nDate: ${dateReadable}\nTime: ${timeRange} IST (${selectedDuration} min)\nMode: ${sessionMode}`
      );
      whatsappConfirmLink.href = `https://wa.me/919800000000?text=${waText}`;
    }

    selectedStartMin = null;
    await fetchBusyForDate(selectedDate);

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
    fetchBusyForDate(selectedDate);
  });
}

// Initialize language, calendar, and live availability on load
applyLanguage(currentLang, { persist: false });
fetchBusyForDate(selectedDate);
