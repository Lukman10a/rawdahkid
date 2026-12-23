/**
 * Google Sheets sync for enrolment registrations.
 *
 * Rows are POSTed to a Google Apps Script web app (see docs/GOOGLE_SHEETS_SETUP.md)
 * which appends them to the "Registrations" tab of the school's spreadsheet.
 *
 * This is a side effect only: it never throws, so a Sheets outage can never
 * block or fail a registration.
 */

export const REGISTRATION_COLUMNS = [
  "Timestamp",
  "Parent Name",
  "Email",
  "Phone",
  "City / Country",
  "Child Name",
  "Child Age",
  "Programme",
  "Class Format",
  "Courses",
  "Additional Info",
  "Plan",
  "Language",
] as const;

export type RegistrationColumn = (typeof REGISTRATION_COLUMNS)[number];
export type RegistrationSheetRow = Record<RegistrationColumn, string>;

export type RegistrationRowOverrides = {
  phone?: string;
  cityCountry?: string;
  locale?: string;
};

const SHEET_NAME = "Registrations";
const TIMEOUT_MS = 8000;

function str(...values: unknown[]): string {
  for (const v of values) {
    if (v === undefined || v === null) continue;
    const s = String(v).trim();
    if (s) return s;
  }
  return "";
}

/** Builds one sheet row from the raw /api/register payload (both field-name shapes). */
export function registrationRowFromPayload(
  payload: Record<string, unknown>,
  overrides: RegistrationRowOverrides = {},
  now: Date = new Date(),
): RegistrationSheetRow {
  const city = str(payload.cityCountry, payload.parentCity);
  const country = str(payload.parentCountry);
  const cityCountry =
    overrides.cityCountry ?? (city && country && !city.includes(",") ? `${city}, ${country}` : city || country);
  const courses = Array.isArray(payload.selectedCourses) ? payload.selectedCourses.map(String).join(", ") : "";

  return {
    Timestamp: now.toISOString(),
    "Parent Name": str(payload.fullName, payload.parentName),
    Email: str(payload.email, payload.parentEmail),
    Phone: overrides.phone ?? str(payload.phoneNumber, payload.parentPhone),
    "City / Country": cityCountry,
    "Child Name": str(payload.childName, payload.studentName),
    "Child Age": str(payload.childAge, payload.studentAge),
    Programme: str(payload.programmeInterest, payload.programme),
    "Class Format": str(payload.classFormat),
    Courses: courses,
    "Additional Info": str(payload.additionalInfo),
    Plan: str(payload.planId),
    Language: overrides.locale ?? "",
  };
}

/** The site is localised under /en and /ar; the form's page tells us which one the parent used. */
export function localeFromReferer(referer: string | null): string {
  if (!referer) return "en";
  try {
    const first = new URL(referer).pathname.split("/")[1];
    return first === "ar" ? "ar" : "en";
  } catch {
    return "en";
  }
}

/** Appends a row to the spreadsheet. Resolves true on success, false otherwise; never throws. */
export async function appendRegistrationToSheet(row: RegistrationSheetRow): Promise<boolean> {
  const url = process.env.GOOGLE_SHEETS_WEBHOOK_URL;
  if (!url) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "POST",
      // Apps Script reads the raw body; text/plain avoids a CORS preflight and works server-side too.
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        secret: process.env.GOOGLE_SHEETS_SECRET ?? "",
        sheet: SHEET_NAME,
        columns: [...REGISTRATION_COLUMNS],
        row,
      }),
      redirect: "follow",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) {
      console.error(`[sheets] append failed with HTTP ${res.status}`);
      return false;
    }
    const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (body.ok !== true) {
      console.error("[sheets] append rejected by script:", body.error ?? "unknown response");
      return false;
    }
    return true;
  } catch (err) {
    console.error("[sheets] append failed", err);
    return false;
  } finally {
    clearTimeout(timer);
  }
}
