
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const inputClass =
  "w-full rounded-xl border border-[#ded6ca] bg-[#fbf8f1] px-4 py-3.5 text-sm text-[#34483d] outline-none transition placeholder:text-[#aaa69c] focus:border-[#8a9c87] focus:ring-2 focus:ring-[#8a9c87]/20";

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
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="h-5 w-5"
      aria-hidden="true"
    >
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
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="h-5 w-5"
      aria-hidden="true"
    >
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
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="h-5 w-5"
      aria-hidden="true"
    >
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

export default function LoginPage() {
  const router = useRouter();

  const [form, setForm] = useState({
    identifier: "",
    password: "",
    rememberMe: false,
  });

  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");

  function updateField(event) {
    const { name, value, checked, type } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const identifier = form.identifier.trim();

    if (!identifier || !form.password) {
      setError("Enter your registered email/mobile number and password.");
      return;
    }

    if (identifier.length > 254 || form.password.length > 256) {
      setError("Please check your login details.");
      return;
    }

    setStatus("submitting");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          identifier,
          password: form.password,
          rememberMe: form.rememberMe,
        }),
      });

      let result = {};

      try {
        result = await response.json();
      } catch {
        result = {};
      }

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new Error("Invalid login details or access not permitted.");
        }

        if (response.status === 429) {
          throw new Error(
            "Too many login attempts. Please wait before trying again."
          );
        }

        if (response.status >= 500) {
          throw new Error(
            "The authentication service is temporarily unavailable."
          );
        }

        throw new Error(
          "Unable to sign in. Please check your details and try again."
        );
      }

      if (result.success !== true) {
        throw new Error(
          "The authentication service returned an invalid response."
        );
      }

      // Only allow same-origin relative application paths.
      const destination =
        typeof result.redirectTo === "string" &&
        result.redirectTo.startsWith("/") &&
        !result.redirectTo.startsWith("//") &&
        !result.redirectTo.includes("\\")
          ? result.redirectTo
          : "/dashboard";

      setStatus("success");

      router.replace(destination);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to sign in. Please try again."
      );
      setStatus("error");
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f1ece2] px-4 py-10 sm:px-6">
      {/* Background decoration */}
      <div className="pointer-events-none absolute -right-32 -top-32 h-[420px] w-[420px] rounded-full border border-[#d3c8b8]" />
      <div className="pointer-events-none absolute -left-28 bottom-0 h-[380px] w-[380px] rounded-full bg-[#dce5d9]/60 blur-3xl" />
      <div className="pointer-events-none absolute right-1/4 top-1/2 h-48 w-48 rounded-full bg-[#eee2d5]/60 blur-3xl" />

      <div className="relative z-10 w-full max-w-6xl">
        <div className="grid overflow-hidden rounded-[32px] border border-[#e2d9cc] bg-[#f8f4ec] shadow-[0_30px_90px_rgba(45,60,47,0.12)] lg:grid-cols-2">
          {/* LEFT BRAND PANEL */}
          <section className="relative hidden min-h-[690px] overflow-hidden bg-[#29483a] p-12 text-[#f7f1e7] lg:flex lg:flex-col lg:justify-between">
            <div className="absolute -right-28 -top-24 h-96 w-96 rounded-full border border-[#829985]/30" />
            <div className="absolute -right-12 -top-10 h-64 w-64 rounded-full border border-[#829985]/30" />
            <div className="absolute -bottom-28 -left-24 h-80 w-80 rounded-full bg-[#6d8b70]/20 blur-3xl" />

            <div className="relative">
              <BrandMark />
            </div>

            <div className="relative max-w-md">
              <p className="text-xs font-bold uppercase tracking-[0.24em] text-[#c6b49b]">
                Welcome to your learning journey
              </p>

              <h1 className="mt-6 text-5xl font-semibold leading-[1.13] tracking-tight">
                Your future.
                <br />
                Your ambition.
                <br />
                <span className="font-serif italic text-[#d4bda0]">
                  Your journey.
                </span>
              </h1>

              <p className="mt-7 text-base leading-8 text-[#d0d9cf]">
                Access your MedOrbits account to explore education
                opportunities, manage your enquiries and stay connected with
                your academic journey.
              </p>

              <div className="mt-10 space-y-5">
                {[
                  "Manage your admission enquiries",
                  "Explore courses and institutions",
                  "Access your student dashboard",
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

          {/* LOGIN PANEL */}
          <section className="flex min-h-[690px] flex-col justify-center px-6 py-12 sm:px-12 lg:px-14">
            <div className="mb-10 lg:hidden">
              <BrandMark />
            </div>

            <div className="mx-auto w-full max-w-md">
              <div className="mb-9">
                <div className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e4eadf] text-[#48664e]">
                  <ShieldIcon />
                </div>

                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#98775e]">
                  Secure account access
                </p>

                <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#2c4035] sm:text-4xl">
                  Welcome back.
                </h2>

                <p className="mt-3 text-sm leading-7 text-[#788078]">
                  Sign in to continue to your MedOrbits account.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                <div>
                  <label
                    htmlFor="identifier"
                    className="mb-2 block text-sm font-semibold text-[#405247]"
                  >
                    Email address or mobile number
                  </label>

                  <input
                    id="identifier"
                    name="identifier"
                    type="text"
                    autoComplete="username"
                    value={form.identifier}
                    onChange={updateField}
                    placeholder="Enter email or mobile number"
                    maxLength={254}
                    required
                    disabled={status === "submitting"}
                    className={inputClass}
                  />
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <label
                      htmlFor="password"
                      className="text-sm font-semibold text-[#405247]"
                    >
                      Password
                    </label>

                    <Link
                      href="/forgot-password"
                      className="text-xs font-semibold text-[#8c6d54] hover:text-[#5d4738] hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>

                  <div className="relative">
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={form.password}
                      onChange={updateField}
                      placeholder="Enter your password"
                      maxLength={256}
                      required
                      disabled={status === "submitting"}
                      className={`${inputClass} pr-12`}
                    />

                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      aria-pressed={showPassword}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-2 text-[#7b877e] hover:bg-[#eee9df]"
                    >
                      <EyeIcon visible={showPassword} />
                    </button>
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-3 text-sm text-[#718078]">
                  <input
                    type="checkbox"
                    name="rememberMe"
                    checked={form.rememberMe}
                    onChange={updateField}
                    disabled={status === "submitting"}
                    className="h-4 w-4 rounded accent-[#456451]"
                  />
                  Remember me on this device
                </label>

                {error && (
                  <div
                    role="alert"
                    aria-live="polite"
                    className="rounded-xl border border-[#e5c5be] bg-[#f5e5e0] p-4 text-sm leading-6 text-[#8d4d43]"
                  >
                    {error}
                  </div>
                )}

                {status === "success" && (
                  <div
                    role="status"
                    className="rounded-xl border border-[#c7d8c4] bg-[#e5eee2] p-4 text-sm text-[#456451]"
                  >
                    Sign-in successful. Redirecting...
                  </div>
                )}

                <button
                  type="submit"
                  disabled={status === "submitting" || status === "success"}
                  className="flex w-full items-center justify-center gap-3 rounded-full bg-[#29483a] px-7 py-4 text-sm font-semibold text-[#f7f1e7] shadow-lg shadow-[#29483a]/10 transition hover:bg-[#1d382c] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {status === "submitting" ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#f7f1e7]/40 border-t-[#f7f1e7]" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      Sign in to your account <ArrowIcon />
                    </>
                  )}
                </button>
              </form>

              <div className="my-8 flex items-center gap-4">
                <div className="h-px flex-1 bg-[#e5ddd1]" />
                <span className="text-xs text-[#aaa397]">NEW TO MEDORBITS?</span>
                <div className="h-px flex-1 bg-[#e5ddd1]" />
              </div>

              <p className="text-center text-sm text-[#718078]">
                Don&apos;t have an account?{" "}
                <Link
                  href="/register"
                  className="font-semibold text-[#456451] underline-offset-4 hover:underline"
                >
                  Create an account
                </Link>
              </p>

              <div className="mt-9 rounded-2xl border border-[#e5ddd1] bg-[#f2eee5] p-4">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 text-[#607963]">
                    <ShieldIcon />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-[#526459]">
                      Account security
                    </p>
                    <p className="mt-1 text-xs leading-5 text-[#8a8d83]">
                      Never share your password or one-time verification codes.
                      MedOrbits will not ask you to disclose your password
                      through email or messaging.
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
