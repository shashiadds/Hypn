import crypto from "node:crypto";
import {
  CLINIC_TZ,
  getDayOfWeek,
  isSlotBookable,
  minutesToISTIso,
  isoToISTMinutes
} from "./slotEngine.js";

const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

// Fallback in-memory store used only when Google Calendar env vars are not configured yet
if (!globalThis.__hypnDemoBookings) {
  globalThis.__hypnDemoBookings = new Map();
}

function getGoogleCredentials() {
  const calendarId = process.env.GOOGLE_CALENDAR_ID?.trim();
  if (!calendarId) return null;

  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    try {
      const parsed = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
      if (parsed.client_email && parsed.private_key) {
        return {
          calendarId,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, "\n")
        };
      }
    } catch {
      return null;
    }
  }

  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (clientEmail && privateKey) {
    return { calendarId, clientEmail, privateKey };
  }
  return null;
}

function base64Url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getGoogleAccessToken(creds) {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64Url(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: CALENDAR_SCOPE,
      aud: TOKEN_URL,
      exp: nowSec + 3600,
      iat: nowSec
    })
  );
  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  const signature = signer
    .sign(creds.privateKey, "base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  const assertion = `${signingInput}.${signature}`;
  const resp = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Google OAuth failed (${resp.status}): ${errText}`);
  }
  const data = await resp.json();
  return data.access_token;
}

async function fetchGoogleBusyIntervals(creds, accessToken, dateStr) {
  const timeMin = `${dateStr}T00:00:00+05:30`;
  const timeMax = `${dateStr}T23:59:59+05:30`;

  const resp = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      timeMin,
      timeMax,
      timeZone: CLINIC_TZ,
      items: [{ id: creds.calendarId }]
    })
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Google FreeBusy failed (${resp.status}): ${errText}`);
  }

  const data = await resp.json();
  const busyList = data.calendars?.[creds.calendarId]?.busy || [];
  return busyList
    .map((b) => ({
      startMin: isoToISTMinutes(b.start, dateStr),
      endMin: isoToISTMinutes(b.end, dateStr)
    }))
    .filter((b) => b.startMin !== null && b.endMin !== null && b.endMin > b.startMin);
}

async function createGoogleCalendarEvent(creds, accessToken, booking) {
  const startIso = minutesToISTIso(booking.dateStr, booking.startMin);
  const endIso = minutesToISTIso(booking.dateStr, booking.startMin + booking.durationMin);

  const summary = `Appointment (${booking.durationMin}m) — ${booking.fullName}`;
  const description = [
    `Client Name: ${booking.fullName}`,
    `Phone / WhatsApp: ${booking.phone}`,
    `Duration: ${booking.durationMin} minutes`,
    `Session Type: ${booking.sessionMode}`,
    `Preferred Language: ${booking.preferredLanguage}`,
    `Focus Area: ${booking.focusArea}`,
    booking.message ? `Notes: ${booking.message}` : null
  ]
    .filter(Boolean)
    .join("\n");

  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
    creds.calendarId
  )}/events`;

  const resp = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      summary,
      description,
      start: { dateTime: startIso, timeZone: CLINIC_TZ },
      end: { dateTime: endIso, timeZone: CLINIC_TZ }
    })
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Google Event create failed (${resp.status}): ${errText}`);
  }

  return await resp.json();
}

function getDemoBusy(dateStr) {
  return globalThis.__hypnDemoBookings.get(dateStr) || [];
}

function addDemoBooking(dateStr, entry) {
  const existing = globalThis.__hypnDemoBookings.get(dateStr) || [];
  existing.push(entry);
  globalThis.__hypnDemoBookings.set(dateStr, existing);
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  try {
    const creds = getGoogleCredentials();

    if (req.method === "GET") {
      const dateStr = String(req.query?.date || "").trim();
      if (getDayOfWeek(dateStr) === null) {
        return res.status(400).json({ error: "invalid_date" });
      }

      if (creds) {
        const token = await getGoogleAccessToken(creds);
        const busy = await fetchGoogleBusyIntervals(creds, token, dateStr);
        return res.status(200).json({
          date: dateStr,
          timezone: CLINIC_TZ,
          mode: "google_calendar",
          busy
        });
      }

      return res.status(200).json({
        date: dateStr,
        timezone: CLINIC_TZ,
        mode: "preview_memory",
        busy: getDemoBusy(dateStr).map(({ startMin, endMin }) => ({ startMin, endMin }))
      });
    }

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
      const dateStr = String(body.date || "").trim();
      const startMin = Number(body.startMin);
      const durationMin = Number(body.durationMin);
      const fullName = String(body.fullName || "").trim();
      const phone = String(body.phone || "").trim();
      const sessionMode = String(body.sessionMode || "online").trim();
      const preferredLanguage = String(body.preferredLanguage || "marathi").trim();
      const focusArea = String(body.focusArea || "stress").trim();
      const message = String(body.message || "").trim().slice(0, 1000);

      if (fullName.length < 2 || !/^[0-9\s+\-]{10,15}$/.test(phone)) {
        return res.status(400).json({ error: "invalid_contact" });
      }

      if (creds) {
        const token = await getGoogleAccessToken(creds);
        const busy = await fetchGoogleBusyIntervals(creds, token, dateStr);
        const check = isSlotBookable({ dateStr, startMin, durationMin, busyIntervals: busy });

        if (!check.ok) {
          const status = check.reason === "overlap" ? 409 : 400;
          return res.status(status).json({ error: check.reason });
        }

        const event = await createGoogleCalendarEvent(creds, token, {
          dateStr,
          startMin,
          durationMin,
          fullName,
          phone,
          sessionMode,
          preferredLanguage,
          focusArea,
          message
        });

        return res.status(201).json({
          ok: true,
          mode: "google_calendar",
          bookingId: event.id,
          date: dateStr,
          startMin,
          durationMin
        });
      }

      // Preview fallback mode (no Google Calendar env vars configured yet)
      const busy = getDemoBusy(dateStr);
      const check = isSlotBookable({ dateStr, startMin, durationMin, busyIntervals: busy });
      if (!check.ok) {
        const status = check.reason === "overlap" ? 409 : 400;
        return res.status(status).json({ error: check.reason });
      }

      const bookingId = `demo_${crypto.randomBytes(4).toString("hex")}`;
      addDemoBooking(dateStr, {
        id: bookingId,
        startMin,
        endMin: startMin + durationMin,
        fullName,
        phone
      });

      return res.status(201).json({
        ok: true,
        mode: "preview_memory",
        bookingId,
        date: dateStr,
        startMin,
        durationMin
      });
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "method_not_allowed" });
  } catch (err) {
    console.error("Bookings API error:", err);
    return res.status(500).json({ error: "server_error", message: err.message });
  }
}
