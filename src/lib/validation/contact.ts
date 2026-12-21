import { z } from "zod";

import { emailSchema } from "./auth";

export const contactSchema = z.object({
  name: z.string().trim().min(1, "validation.required").max(120, "validation.tooLong"),
  email: emailSchema,
  subject: z.string().trim().min(1, "validation.required").max(200, "validation.tooLong"),
  message: z.string().trim().min(10, "contact.messageTooShort").max(5000, "validation.tooLong"),
});
