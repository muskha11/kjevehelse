import type { z } from "zod";

/** Result of a Server Action used with useActionState. Messages are i18n keys. */
export type FormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Echo of non-secret field values so the form can be refilled after an error. */
  values?: Record<string, string>;
};

export const initialFormState: FormState = { status: "idle" };

export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    out[key] ??= issue.message;
  }
  return out;
}

const SECRET = /password|token|code/i;

export function echoValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData.entries()) {
    if (typeof v === "string" && !SECRET.test(k) && !k.startsWith("$") && !k.startsWith("cf-"))
      out[k] = v;
  }
  return out;
}
