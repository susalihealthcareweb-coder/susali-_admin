import { NextResponse, after } from "next/server";
import { z, ZodError } from "zod";

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const ok = (data, init) => NextResponse.json(data, init);

// After a response is sent, run any background job that is due (no cron needed).
function scheduleDueJobs() {
  if (process.env.BACKGROUND_JOBS === "off") return;
  try {
    after(async () => (await import("./jobs")).runDueJobs());
  } catch {
    // Outside a request (scripts): nothing to schedule.
  }
}

// Field names and checks in plain words, for validation errors people read.
const FIELD = {
  name: "Name", fullName: "Full name", email: "Email", mobile: "Mobile number", password: "Password", otp: "OTP",
  employeeCode: "Employee ID", gender: "Gender", dateOfBirth: "Date of birth", address: "Address", city: "City",
  state: "State", pincode: "PIN code", phone: "Phone", code: "Code", urgency: "Urgency", relation: "Relation",
  departmentId: "Department", hospitalId: "Hospital", companyId: "Company", reason: "Reason", remarks: "Remarks",
  note: "Note", referralLetterNo: "Referral letter number", amount: "Bill amount", role: "Role", visitType: "Visit type",
};
function fieldName(path = []) {
  const key = [...path].reverse().find((k) => typeof k === "string");
  if (!key) return "This field";
  return FIELD[key] || key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()).toLowerCase().replace(/^./, (c) => c.toUpperCase());
}
export function friendlyIssue(issue) {
  if (!issue) return "Please check the form and try again.";
  const f = fieldName(issue.path);
  const custom = issue.message && !/^(Invalid input|Invalid email|Too small|Too big|Invalid option|Invalid string|Expected|Required)/i.test(issue.message);
  if (custom) return issue.message;
  switch (issue.code) {
    case "invalid_type": return issue.input === undefined || /undefined/.test(issue.message) ? `${f} is required.` : `${f} is not valid.`;
    case "too_small": return issue.origin === "string" ? (issue.minimum <= 1 ? `${f} is required.` : `${f} must be at least ${issue.minimum} characters.`) : issue.origin === "array" ? `Choose at least ${issue.minimum} for ${f.toLowerCase()}.` : `${f} must be at least ${issue.minimum}.`;
    case "too_big": return issue.origin === "string" ? `${f} must be at most ${issue.maximum} characters.` : `${f} must be at most ${issue.maximum}.`;
    case "invalid_value": case "invalid_enum_value": return `Choose a valid ${f.toLowerCase()}.`;
    case "invalid_format": case "invalid_string": return /email/i.test(issue.format || issue.validation || "") ? "Enter a valid email address." : `${f} is not in the right format.`;
    default: return `${f} is not valid.`;
  }
}

// Wraps a route handler so thrown ApiError / ZodError become JSON responses.
export function route(fn) {
  return async (req, ctx) => {
    try {
      const params = ctx?.params ? await ctx.params : {};
      const res = await fn(req, params);
      scheduleDueJobs();
      return res;
    } catch (e) {
      if (e instanceof ApiError) {
        return NextResponse.json({ error: e.message, details: e.details }, { status: e.status });
      }
      if (e instanceof ZodError) {
        const msg = friendlyIssue(e.issues[0]);
        return NextResponse.json({ error: msg, details: e.issues }, { status: 400 });
      }
      if (e?.code === "P2002") {
        return NextResponse.json({ error: "A record with this value already exists." }, { status: 409 });
      }
      if (e?.code === "P2025") {
        return NextResponse.json({ error: "Record not found." }, { status: 404 });
      }
      console.error(e);
      return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
    }
  };
}

export async function body(req, schema) {
  let data;
  try {
    data = await req.json();
  } catch {
    throw new ApiError(400, "Request body must be JSON.");
  }
  return schema.parse(data);
}

// For partial edits: keeps only the fields that were sent. Zod fills defaults in
// even on .partial(), which would reset lists and switches nobody touched.
export async function patchBody(req, schema) {
  const sent = await body(req, z.record(z.string(), z.unknown()));
  const data = schema.partial().parse(sent);
  return Object.fromEntries(Object.entries(data).filter(([k]) => k in sent));
}

export function pageParams(url, size = 20) {
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
  return { page, take: size, skip: (page - 1) * size };
}
