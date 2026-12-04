import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().max(254, "That email is too long.").pipe(z.email("Enter a valid email address."));

export const passwordSchema = z.string()
  .min(10, "Use at least 10 characters.")
  .max(128, "Use 128 characters or fewer.")
  .refine((p) => /[a-zA-Z]/.test(p) && /[0-9\W_]/.test(p), "Mix letters with numbers or symbols.");

export const phoneSchema = z.string().trim()
  .transform((p) => p.replace(/[\s-]/g, ""))
  .refine((p) => /^(?:\+94|0)7\d{8}$/.test(p), "Enter a Sri Lankan mobile number, e.g. 07X XXX XXXX.");

export const handleSchema = z.string().trim().toLowerCase()
  .regex(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/, "Use 3–40 letters, numbers or hyphens (not at the start or end).");

export const DISTRICTS = [
  "Ampara", "Anuradhapura", "Badulla", "Batticaloa", "Colombo", "Galle", "Gampaha", "Hambantota", "Jaffna", "Kalutara",
  "Kandy", "Kegalle", "Kilinochchi", "Kurunegala", "Mannar", "Matale", "Matara", "Monaragala", "Mullaitivu", "Nuwara Eliya",
  "Polonnaruwa", "Puttalam", "Ratnapura", "Trincomalee", "Vavuniya",
] as const;

export const sellerSignupSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name.").max(120),
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
  shopName: z.string().trim().min(3, "Shop names need at least 3 characters.").max(60),
  handle: handleSchema,
  district: z.enum(DISTRICTS, { error: "Choose your district." }),
  acceptTerms: z.literal(true, { error: "Please accept the seller terms to continue." }),
});

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password.").max(128),
});

export const slugifyHandle = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

/** First error message per field, for forms. */
export function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of err.issues) {
    const k = String(i.path[0] ?? "_");
    out[k] ??= i.message;
  }
  return out;
}

export const supplierSignupSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name.").max(120),
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
  businessName: z.string().trim().min(2, "Enter your business name.").max(120),
  legalName: z.string().trim().max(160).optional().default(""),
  registrationNo: z.string().trim().max(60).optional().default(""),
  district: z.enum(DISTRICTS, { error: "Choose your district." }),
  address: z.string().trim().min(5, "Enter your business address.").max(300),
  acceptTerms: z.literal(true, { error: "Please accept the supplier terms to continue." }),
});
