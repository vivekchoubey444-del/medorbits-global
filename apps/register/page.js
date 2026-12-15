
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const inputClass =
  "w-full rounded-xl border border-[#ded6ca] bg-[#fbf8f1] px-4 py-3.5 text-sm text-[#34483d] outline-none transition placeholder:text-[#aaa69c] focus:border-[#8a9c87] focus:ring-2 focus:ring-[#8a9c87]/20 disabled:cursor-not-allowed disabled:opacity-60";

function BrandMark() {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#29483a] text-lg font-bold text-[#f7f1e7]">
        M
      </div>
      <div>
        <p className="text-lg font-bold tracking-tight text-[#29483a]">
          MedOrbits
        </p>
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#98775e]">
          Global Education
        </p>
      </div>
    </div>
  );
}

function ArrowIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path
        d="M5 12h14m-6-6 6 6-6 6"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function EyeIcon({ visible }) {
  return visible ? (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <path
        d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5 0 8.5 4.3 9.5 7-.3.9-1.2 2.4-2.7 3.8M6.2 6.2C4.3 7.5 3 9.5 2.5 12c.9 2.7 4.5 7 9.5 7 1.4 0 2.6-.3 3.7-.8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <path
        d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle
        cx="12"
        cy="12"
        r="3"
        stroke="currentColor"
        strokeWidth="1.7"
      />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <path
        d="M12 3 20 6v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6l8-3Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="m9 12 2 2 4-4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  visible,
  onToggle,
  autoComplete,
  disabled,
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-2 block text-sm font-semibold text-[#405247]"
      >
        {label} <span className="text-[#a35d53]">*</span>
      </label>

      <div className="relative">
        <input
          id={id}
          name={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          placeholder="Enter password"
          minLength={12}
          maxLength={128}
          required
          disabled={disabled}
          className={`${inputClass} pr-12`}
        />

        <button
          type="button"
          onClick={onToggle}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          disabled={disabled}
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-2 text-[#7b877e] hover:bg-[#eee9df]"
        >
          <EyeIcon visible={visible} />
        </button>
      </div>
    </div>
  );
}

function PasswordStrength({ password }) {
  const checks = [
    {
      label: "At least 12 characters",
      valid: password.length >= 12,
    },
    {
      label: "Contains uppercase and lowercase letters",
      valid: /[a-z]/.test(password) && /[A-Z]/.test(password),
    },
    {
      label: "Contains a number",
      valid: /\d/.test(password),
    },
    {
      label: "Contains a special character",
      valid: /[^A-Za-z0-9]/.test(password),
    },
  ];

  const score = checks.filter((item) => item.valid).length;

  const strength =
    !password
      ? "Not entered"
      : score <= 1
        ? "Weak"
        : score <= 2
          ? "Fair"
          : score === 3
            ? "Good"
            : "Strong";

  return (
    <div className="mt-3 rounded-xl bg-[#f0ece3] p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-[#69766d]">
          Password strength
        </span>
        <span
          className={`text-xs font-bold ${
            score >= 3 ? "text-[#4e7655]" : "text-[#98775e]"
          }`}
        >
          {strength}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-1.5" aria-hidden="true">
        {checks.map((item) => (
          <div
            key={item.label}
            className={`h-1.5 rounded-full ${
              item.valid ? "bg-[#65866a]" : "bg-[#ded6ca]"
            }`}
          />
        ))}
      </div>

      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {checks.map((item) => (
          <li
            key={item.label}
            className={`flex items-center gap-2 text-xs ${
              item.valid ? "text-[#55745a]" : "text-[#92948a]"
            }`}
          >
            <span aria-hidden="true">{item.valid ? "✓" : "○"}</span>
            {item.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function RegisterPage() {
  const router = useRouter();

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    accountType: "student",
    password: "",
    confirmPassword: "",
    termsAccepted: false,
    privacyAccepted: false,
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const passwordMatches = useMemo(
    () => form.password === form.confirmPassword,
    [form.password, form.confirmPassword]
  );

  const isPasswordStrong = useMemo(() => {
    return (
      form.password.length >= 12 &&
      /[a-z]/.test(form.password) &&
      /[A-Z]/.test(form.password) &&
      /\d/.test(form.password) &&
      /[^A-Za-z0-9]/.test(form.password)
    );
  }, [form.password]);

  function updateField(event) {
    const { name, value, checked, type } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  function validateForm() {
    const fullName = form.fullName.trim();
    const email = form.email.trim();
    const phone = form.phone.trim();

    if (!fullName || !email || !phone) {
      return "Please complete your name, email address and phone number.";
    }

    if (fullName.length < 2 || fullName.length > 100) {
      return "Please enter a name between 2 and 100 characters.";
    }

    if (/[\u0000-\u001F\u007F]/.test(fullName)) {
      return "Please enter a valid name.";
    }

    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return "Please enter a valid email address.";
    }

    if (!/^\+?[0-9\s()-]{7,20}$/.test(phone)) {
      return "Please enter a valid contact number.";
    }

    if (!["student", "parent", "professional"].includes(form.accountType)) {
      return "Please select a valid account type.";
    }

    if (form.password.length < 12 || form.password.length > 128) {
      return "Your password must contain between 12 and 128 characters.";
    }

    if (!isPasswordStrong) {
      return "Please use uppercase, lowercase, numeric and special characters in your password.";
    }

    if (!passwordMatches) {
      return "Your passwords do not match.";
    }

    if (!form.termsAccepted || !form.privacyAccepted) {
      return "Please accept the Terms of Service and Privacy Policy.";
    }

    return null;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setSuccessMessage("");

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      setStatus("error");
      return;
    }

    setStatus("submitting");

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim(),
          accountType: form.accountType,
          password: form.password,
          termsAccepted: form.termsAccepted,
          privacyAccepted: form.privacyAccepted,
        }),
      });

      let result = {};

      try {
        result = await response.json();
      } catch {
        result = {};
      }

      if (!response.ok) {
        if (response.status === 409) {
          throw new Error(
            "An account may already exist with these details. Try signing in or recovering your password."
          );
        }

        if (response.status === 422) {
          throw new Error(
            "Some registration details could not be accepted. Please review your information."
          );
        }

        if (response.status === 429) {
          throw new Error(
            "Too many registration attempts. Please wait and try again."
          );
        }

        if (response.status >= 500) {
          throw new Error(
            "Registration is temporarily unavailable. Please try again later."
          );
        }

        throw new Error(
          "Unable to complete registration. Please review your details."
        );
      }

      if (result.success !== true) {
        throw new Error(
          "The registration service returned an invalid response."
        );
      }

      setStatus("success");
      setSuccessMessage(
        result.message ||
          "Your registration request has been received. Follow the verification instructions sent to your registered email address."
      );

      setForm((previous) => ({
        ...previous,
        password: "",
        confirmPassword: "",
      }));

      // Do not automatically authenticate the new account.
      // Email or phone verification should be completed first.
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
      setStatus("error");
    }
  }

  const isSubmitting = status === "submitting";

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f1ece2] px-4 py-10 sm:px-6">
      {/* Background decoration */}
      <div className="pointer-events-none absolute -right-32 -top-32 h-[420px] w-[420px] rounded-full border border-[#d3c8b8]" />
      <div className="pointer-events-none absolute -left-28 bottom-0 h-[380px] w-[380px] rounded-full bg-[#dce5d9]/60 blur-3xl" />
      <div className="pointer-events-none absolute right-1/4 top-1/2 h-48 w-48 rounded-full bg-[#eee2d5]/60 blur-3xl" />

      <div className="relative z-10 w-full max-w-6xl">
        <div className="grid overflow-hidden rounded-[32px] border border-[#e2d9cc] bg-[#f8f4ec] shadow-[0_30px_90px_rgba(45,60,47,0.12)] lg:grid-cols-[0.9fr_1.1fr]">
          {/* BRAND PANEL */}
          <section className="relative hidden min-h-[850px] overflow-hidden bg-[#29483a] p-12 text-[#f7f1e7] lg:flex lg:flex-col lg:justify-between">
            <div className="absolute -right-28 -top-24 h-96 w-96 rounded-full border border-[#829985]/30" />
            <div className="absolute -right-12 -top-10 h-64 w-64 rounded-full border border-[#829985]/30" />
            <div className="absolute -bottom-28 -left-24 h-80 w-80 rounded-full bg-[#6d8b70]/20 blur-3xl" />

            <div className="relative">
              <BrandMark />
            </div>

            <div className="relative max-w-md">
              <p className="text-xs font-bold uppercase tracking-[0.24em] text-[#c6b49b]">
                Create your account
              </p>

              <h1 className="mt-6 text-5xl font-semibold leading-[1.13] tracking-tight">
                Begin your
                <br />
                education journey
                <br />
                <span className="font-serif italic text-[#d4bda0]">
                  with clarity.
                </span>
              </h1>

              <p className="mt-7 text-base leading-8 text-[#d0d9cf]">
                Build your MedOrbits account to explore academic programmes,
                discover institutions, manage enquiries and stay connected
                with your education goals.
              </p>

              <div className="mt-10 space-y-5">
                {[
                  "Explore courses and institutions",
                  "Manage your admission enquiries",
                  "Access education and career guidance",
                  "Keep your account information organised",
                ].map((item) => (
                  <div key={item} className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#55735d] text-sm text-[#f7f1e7]">
                      ✓
                    </span>
                    <span className="text-sm text-[#e1e7dd]">{item}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="relative border-t border-[#78917b]/40 pt-6">
              <p className="text-xs leading-6 text-[#bfcdbf]">
                Education · Admissions · Careers · Global Opportunities
              </p>
              <p className="mt-2 text-[10px] uppercase tracking-[0.2em] text-[#91a493]">
                MedOrbits Global
              </p>
            </div>
          </section>

          {/* REGISTRATION PANEL */}
          <section className="px-6 py-10 sm:px-10 sm:py-12 lg:px-12">
            <div className="mb-9 lg:hidden">
              <BrandMark />
            </div>

            <div className="mx-auto max-w-xl">
              <div className="mb-8">
                <div className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e4eadf] text-[#48664e]">
                  <ShieldIcon />
                </div>

                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#98775e]">
                  Create your MedOrbits account
                </p>

                <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#2c4035] sm:text-4xl">
                  Join MedOrbits.
                </h2>

                <p className="mt-3 text-sm leading-7 text-[#788078]">
                  Enter your details to create your account and begin exploring
                  education opportunities.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                <div>
                  <label
                    htmlFor="fullName"
                    className="mb-2 block text-sm font-semibold text-[#405247]"
                  >
                    Full name <span className="text-[#a35d53]">*</span>
                  </label>

                  <input
                    id="fullName"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    value={form.fullName}
                    onChange={updateField}
                    placeholder="Enter your full name"
                    minLength={2}
                    maxLength={100}
                    required
                    disabled={isSubmitting || status === "success"}
                    className={inputClass}
                  />
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="email"
                      className="mb-2 block text-sm font-semibold text-[#405247]"
                    >
                      Email address <span className="text-[#a35d53]">*</span>
                    </label>

                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      value={form.email}
                      onChange={updateField}
                      placeholder="you@example.com"
                      maxLength={254}
                      required
                      disabled={isSubmitting || status === "success"}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="phone"
                      className="mb-2 block text-sm font-semibold text-[#405247]"
                    >
                      Mobile number <span className="text-[#a35d53]">*</span>
                    </label>

                    <input
                      id="phone"
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      value={form.phone}
                      onChange={updateField}
                      placeholder="+91 XXXXX XXXXX"
                      maxLength={20}
                      required
                      disabled={isSubmitting || status === "success"}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="accountType"
                    className="mb-2 block text-sm font-semibold text-[#405247]"
                  >
                    I am registering as
                  </label>

                  <select
                    id="accountType"
                    name="accountType"
                    value={form.accountType}
                    onChange={updateField}
                    disabled={isSubmitting || status === "success"}
                    className={inputClass}
                  >
                    <option value="student">Student / Applicant</option>
                    <option value="parent">Parent / Guardian</option>
                    <option value="professional">Working Professional</option>
                  </select>

                  <p className="mt-2 text-xs text-[#92948a]">
                    This describes your account purpose; it does not grant
                    administrative or staff permissions.
                  </p>
                </div>

                <PasswordField
                  id="password"
                  label="Create password"
                  value={form.password}
                  onChange={updateField}
                  visible={showPassword}
                  onToggle={() => setShowPassword((value) => !value)}
                  autoComplete="new-password"
                  disabled={isSubmitting || status === "success"}
                />

                <PasswordStrength password={form.password} />

                <PasswordField
                  id="confirmPassword"
                  label="Confirm password"
                  value={form.confirmPassword}
                  onChange={updateField}
                  visible={showConfirmPassword}
                  onToggle={() =>
                    setShowConfirmPassword((value) => !value)
                  }
                  autoComplete="new-password"
                  disabled={isSubmitting || status === "success"}
                />

                {form.confirmPassword && (
                  <p
                    className={`text-xs ${
                      passwordMatches
                        ? "text-[#55745a]"
                        : "text-[#a35d53]"
                    }`}
                    aria-live="polite"
                  >
                    {passwordMatches
                      ? "✓ Passwords match"
                      : "Passwords do not match"}
                  </p>
                )}

                <div className="space-y-4 rounded-2xl border border-[#e5ddd1] bg-[#f2eee5] p-4">
                  <label className="flex items-start gap-3 text-xs leading-6 text-[#718078]">
                    <input
                      type="checkbox"
                      name="termsAccepted"
                      checked={form.termsAccepted}
                      onChange={updateField}
                      required
                      disabled={isSubmitting || status === "success"}
                      className="mt-1 h-4 w-4 shrink-0 accent-[#456451]"
                    />
                    <span>
                      I agree to the{" "}
                      <Link
                        href="/terms"
                        className="font-semibold text-[#49644f] underline underline-offset-2"
                      >
                        Terms of Service
                      </Link>
                      .
                      <span className="ml-1 text-[#a35d53]">*</span>
                    </span>
                  </label>

                  <label className="flex items-start gap-3 text-xs leading-6 text-[#718078]">
                    <input
                      type="checkbox"
                      name="privacyAccepted"
                      checked={form.privacyAccepted}
                      onChange={updateField}
                      required
                      disabled={isSubmitting || status === "success"}
                      className="mt-1 h-4 w-4 shrink-0 accent-[#456451]"
                    />
                    <span>
                      I acknowledge the{" "}
                      <Link
                        href="/privacy-policy"
                        className="font-semibold text-[#49644f] underline underline-offset-2"
                      >
                        Privacy Policy
                      </Link>{" "}
                      and consent to the processing of my registration
                      information as described in it.
                      <span className="ml-1 text-[#a35d53]">*</span>
                    </span>
                  </label>
                </div>

                {error && (
                  <div
                    role="alert"
                    aria-live="polite"
                    className="rounded-xl border border-[#e5c5be] bg-[#f5e5e0] p-4 text-sm leading-6 text-[#8d4d43]"
                  >
                    {error}
                  </div>
                )}

                {successMessage && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="rounded-xl border border-[#c7d8c4] bg-[#e5eee2] p-4 text-sm leading-6 text-[#456451]"
                  >
                    <p className="font-semibold">Registration received</p>
                    <p className="mt-1">{successMessage}</p>

                    <Link
                      href="/login"
                      className="mt-3 inline-flex items-center gap-2 font-semibold underline underline-offset-4"
                    >
                      Go to sign in <ArrowIcon />
                    </Link>
                  </div>
                )}

                {status !== "success" && (
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex w-full items-center justify-center gap-3 rounded-full bg-[#29483a] px-7 py-4 text-sm font-semibold text-[#f7f1e7] shadow-lg shadow-[#29483a]/10 transition hover:bg-[#1d382c] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#f7f1e7]/40 border-t-[#f7f1e7]" />
                        Creating account...
                      </>
                    ) : (
                      <>
                        Create my account <ArrowIcon />
                      </>
                    )}
                  </button>
                )}
              </form>

              <div className="my-8 flex items-center gap-4">
                <div className="h-px flex-1 bg-[#e5ddd1]" />
                <span className="text-xs text-[#aaa397]">ALREADY REGISTERED?</span>
                <div className="h-px flex-1 bg-[#e5ddd1]" />
              </div>

              <p className="text-center text-sm text-[#718078]">
                Already have an account?{" "}
                <Link
                  href="/login"
                  className="font-semibold text-[#456451] underline-offset-4 hover:underline"
                >
                  Sign in
                </Link>
              </p>

              <div className="mt-8 rounded-2xl border border-[#e5ddd1] bg-[#f2eee5] p-4">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 text-[#607963]">
                    <ShieldIcon />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-[#526459]">
                      Protect your account
                    </p>
                    <p className="mt-1 text-xs leading-5 text-[#8a8d83]">
                      Use a unique password. Never share your password or
                      verification codes with anyone.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-8 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-[#96948a]">
                <Link href="/privacy-policy" className="hover:text-[#526459]">
                  Privacy Policy
                </Link>
                <Link href="/terms" className="hover:text-[#526459]">
                  Terms of Service
                </Link>
                <Link href="/contact" className="hover:text-[#526459]">
                  Help & Support
                </Link>
              </div>
            </div>
          </section>
        </div>

        <p className="mt-6 text-center text-xs text-[#98968c]">
          © {new Date().getFullYear()} MedOrbits Global. All rights reserved.
        </p>
      </div>
    </main>
  );
}
