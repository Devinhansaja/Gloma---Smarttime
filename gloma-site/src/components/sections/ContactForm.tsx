"use client";

import { useState } from "react";
import { site } from "@/config/site";
import { ArrowRight } from "@/components/ui/Icons";

type Status = { kind: "idle" | "sending" | "sent" | "error" | "unconfigured"; message?: string };
type Errors = Partial<Record<"name" | "email" | "message", string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function ContactForm() {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [errors, setErrors] = useState<Errors>({});
  const endpoint = site.contact.formEndpoint;

  const validate = (fd: FormData): Errors => {
    const e: Errors = {};
    const name = String(fd.get("name") || "").trim();
    const email = String(fd.get("email") || "").trim();
    const message = String(fd.get("message") || "").trim();
    if (name.length < 2) e.name = "Please enter your name.";
    if (!EMAIL.test(email)) e.email = "Please enter a valid email address.";
    if (message.length < 10) e.message = "Please tell us a little more (at least 10 characters).";
    return e;
  };

  const onSubmit = async (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const fd = new FormData(form);
    if (fd.get("company_website")) return; // honeypot
    const e = validate(fd);
    setErrors(e);
    if (Object.keys(e).length) {
      const first = form.querySelector<HTMLElement>(`[name="${Object.keys(e)[0]}"]`);
      first?.focus();
      return;
    }
    if (!endpoint) {
      setStatus({ kind: "unconfigured" });
      return;
    }
    setStatus({ kind: "sending" });
    try {
      const payload = Object.fromEntries([...fd.entries()].filter(([k]) => k !== "company_website"));
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ ...payload, source: "gloma-website" }),
      });
      if (!res.ok) throw new Error(`Server responded ${res.status}`);
      form.reset();
      setStatus({ kind: "sent" });
    } catch (err) {
      setStatus({ kind: "error", message: err instanceof Error ? err.message : "Network error" });
    }
  };

  const field = (name: keyof Errors) => ({
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${name}-error` : undefined,
    onInput: () => errors[name] && setErrors((x) => ({ ...x, [name]: undefined })),
  });

  return (
    <form className="form" onSubmit={onSubmit} noValidate aria-describedby="form-status">
      <div className="form__row">
        <label className="form__field">
          <span>Name *</span>
          <input name="name" autoComplete="name" required {...field("name")} />
          {errors.name && <em id="name-error" className="form__error">{errors.name}</em>}
        </label>
        <label className="form__field">
          <span>Email *</span>
          <input name="email" type="email" autoComplete="email" required {...field("email")} />
          {errors.email && <em id="email-error" className="form__error">{errors.email}</em>}
        </label>
      </div>
      <div className="form__row">
        <label className="form__field">
          <span>Company</span>
          <input name="company" autoComplete="organization" />
        </label>
        <label className="form__field">
          <span>I'm interested in</span>
          <select name="interest" defaultValue="">
            <option value="" disabled>Select an area</option>
            {site.finalCta.interests.map((i) => (<option key={i}>{i}</option>))}
          </select>
        </label>
      </div>
      <label className="form__field">
        <span>Message *</span>
        <textarea name="message" rows={4} required {...field("message")} />
        {errors.message && <em id="message-error" className="form__error">{errors.message}</em>}
      </label>
      <label className="form__hp" aria-hidden="true">
        Leave empty <input name="company_website" tabIndex={-1} autoComplete="off" />
      </label>

      <div className="form__foot">
        <button type="submit" className="btn btn--primary" disabled={status.kind === "sending"} data-magnetic>
          <span className="btn__label">{status.kind === "sending" ? "Sending…" : "Send message"}</span>
          <span className="btn__icon" aria-hidden="true"><ArrowRight /></span>
        </button>
        <p id="form-status" className="form__status" role="status" aria-live="polite" data-kind={status.kind}>
          {status.kind === "sent" && "Thank you — your message has been sent. We'll be in touch soon."}
          {status.kind === "error" && `Sorry, your message could not be sent (${status.message}). Please try again.`}
          {status.kind === "unconfigured" && (
            <>
              Online submissions aren't connected yet, so your message was <strong>not sent</strong>.
              {site.contact.email ? (
                <> Please email us at <a href={`mailto:${site.contact.email}`}>{site.contact.email}</a>.</>
              ) : (
                <> Please try again later.</>
              )}
            </>
          )}
        </p>
      </div>
    </form>
  );
}
