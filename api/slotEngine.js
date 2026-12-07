export const CLINIC_TZ = "Asia/Kolkata";
export const OPEN_MIN = 10 * 60; // 10:00 AM
export const CLOSE_MIN = 19 * 60; // 7:00 PM
export const STEP_MIN = 30;
export const ALLOWED_DURATIONS = [30, 60];

/**
 * Returns today's YYYY-MM-DD and current minutes-since-midnight in Asia/Kolkata (+05:30).
 */
export function getNowInIST(now = new Date()) {
  const istMs = now.getTime() + 330 * 60 * 1000;
  const ist = new Date(istMs);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const day = String(ist.getUTCDate()).padStart(2, "0");
  const dateStr = `${year}-${month}-${day}`;
  const minutes = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  return { dateStr, minutes };
}

/**
 * Validates YYYY-MM-DD and returns weekday (0=Sun..6=Sat) in UTC calendar math.
 */
export function getDayOfWeek(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt.getUTCDay();
}

export function isClinicOpenDay(dateStr) {
  const dow = getDayOfWeek(dateStr);
  return dow !== null && dow >= 1 && dow <= 6; // Mon–Sat
}

export function intervalsOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

export function isSlotBookable({ dateStr, startMin, durationMin, busyIntervals = [], now = new Date() }) {
  if (!isClinicOpenDay(dateStr)) return { ok: false, reason: "closed_day" };
  if (!ALLOWED_DURATIONS.includes(durationMin)) return { ok: false, reason: "invalid_duration" };
  if (!Number.isInteger(startMin) || startMin < OPEN_MIN || startMin + durationMin > CLOSE_MIN) {
    return { ok: false, reason: "outside_hours" };
  }
  if ((startMin - OPEN_MIN) % STEP_MIN !== 0) {
    return { ok: false, reason: "invalid_step" };
  }

  const istNow = getNowInIST(now);
  if (dateStr < istNow.dateStr) return { ok: false, reason: "past_date" };
  if (dateStr === istNow.dateStr && startMin <= istNow.minutes + 15) {
    return { ok: false, reason: "past_time" };
  }

  const endMin = startMin + durationMin;
  for (const b of busyIntervals) {
    if (intervalsOverlap(startMin, endMin, b.startMin, b.endMin)) {
      return { ok: false, reason: "overlap" };
    }
  }
  return { ok: true };
}

export function generateDaySlots({ dateStr, durationMin, busyIntervals = [], now = new Date() }) {
  const slots = [];
  for (let startMin = OPEN_MIN; startMin + durationMin <= CLOSE_MIN; startMin += STEP_MIN) {
    const check = isSlotBookable({ dateStr, startMin, durationMin, busyIntervals, now });
    slots.push({
      startMin,
      endMin: startMin + durationMin,
      available: check.ok,
      reason: check.ok ? null : check.reason
    });
  }
  return slots;
}

export function minutesToISTIso(dateStr, minutes) {
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return `${dateStr}T${hh}:${mm}:00+05:30`;
}

export function isoToISTMinutes(isoStr, targetDateStr) {
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return null;
  const istMs = dt.getTime() + 330 * 60 * 1000;
  const ist = new Date(istMs);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  const datePart = `${y}-${m}-${d}`;

  if (datePart < targetDateStr) return 0;
  if (datePart > targetDateStr) return 24 * 60;
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}
