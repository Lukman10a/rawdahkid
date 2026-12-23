import {
  REGISTRATION_COLUMNS,
  appendRegistrationToSheet,
  localeFromReferer,
  registrationRowFromPayload,
} from "./appendRow";

const payload = {
  fullName: " Aisha Bello ",
  email: "aisha@example.com",
  phoneNumber: "08012345678",
  cityCountry: "Lagos, NG",
  childName: "Yusuf",
  childAge: "9",
  programmeInterest: "Individual Subjects",
  classFormat: "Group",
  selectedCourses: ["Arabic", "Mathematics"],
  additionalInfo: "Prefers evenings",
  planId: "monthly-basic",
};

describe("registrationRowFromPayload", () => {
  it("maps the form payload to one value per sheet column", () => {
    const row = registrationRowFromPayload(payload, { locale: "en" }, new Date("2026-12-23T10:00:00Z"));
    expect(Object.keys(row)).toEqual([...REGISTRATION_COLUMNS]);
    expect(row).toMatchObject({
      Timestamp: "2026-12-23T10:00:00.000Z",
      "Parent Name": "Aisha Bello",
      Email: "aisha@example.com",
      Phone: "08012345678",
      "City / Country": "Lagos, NG",
      "Child Name": "Yusuf",
      "Child Age": "9",
      Programme: "Individual Subjects",
      "Class Format": "Group",
      Courses: "Arabic, Mathematics",
      "Additional Info": "Prefers evenings",
      Plan: "monthly-basic",
      Language: "en",
    });
  });

  it("accepts the alternative parent*/student* field names", () => {
    const row = registrationRowFromPayload({
      parentName: "Umar",
      parentEmail: "umar@example.com",
      parentPhone: "+447700900000",
      parentCity: "London",
      parentCountry: "GB",
      studentName: "Maryam",
      studentAge: 7,
    });
    expect(row["Parent Name"]).toBe("Umar");
    expect(row.Email).toBe("umar@example.com");
    expect(row.Phone).toBe("+447700900000");
    expect(row["City / Country"]).toBe("London, GB");
    expect(row["Child Name"]).toBe("Maryam");
    expect(row["Child Age"]).toBe("7");
    expect(row.Courses).toBe("");
  });

  it("lets normalized values override the raw payload", () => {
    const row = registrationRowFromPayload(payload, { phone: "+2348012345678" });
    expect(row.Phone).toBe("+2348012345678");
  });
});

describe("localeFromReferer", () => {
  it("reads the locale from the referring page path", () => {
    expect(localeFromReferer("https://rawdahkids.org/ar/enrol")).toBe("ar");
    expect(localeFromReferer("https://rawdahkids.org/en/enrol")).toBe("en");
  });
  it("defaults to en when missing or invalid", () => {
    expect(localeFromReferer(null)).toBe("en");
    expect(localeFromReferer("not a url")).toBe("en");
  });
});

describe("appendRegistrationToSheet", () => {
  const row = registrationRowFromPayload(payload);
  const OLD_ENV = process.env;
  let fetchMock: jest.Mock;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    process.env = { ...OLD_ENV, GOOGLE_SHEETS_WEBHOOK_URL: "https://script.google.com/macros/s/abc/exec", GOOGLE_SHEETS_SECRET: "s3cret" };
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = OLD_ENV;
    errorSpy.mockRestore();
  });

  it("skips quietly when the webhook URL is not configured", async () => {
    delete process.env.GOOGLE_SHEETS_WEBHOOK_URL;
    await expect(appendRegistrationToSheet(row)).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the secret, tab name and row to the webhook", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
    await expect(appendRegistrationToSheet(row)).resolves.toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://script.google.com/macros/s/abc/exec");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ secret: "s3cret", sheet: "Registrations", columns: [...REGISTRATION_COLUMNS], row });
  });

  it("returns false (never throws) when the script reports an error", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: false, error: "unauthorized" }) });
    await expect(appendRegistrationToSheet(row)).resolves.toBe(false);
    expect(errorSpy).toHaveBeenCalled();
  });

  it("returns false on a non-2xx response", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    await expect(appendRegistrationToSheet(row)).resolves.toBe(false);
  });

  it("returns false (never throws) when the network fails", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));
    await expect(appendRegistrationToSheet(row)).resolves.toBe(false);
  });
});
