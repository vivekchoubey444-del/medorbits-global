"use client";

import { useState } from "react";
import Link from "next/link";

const enquiryTypes = [
  "MBBS / Medical Admission",
  "BDS / Dental Admission",
  "BAMS / BHMS / BUMS",
  "Nursing / Paramedical",
  "Study Abroad",
  "College / University Information",
  "Career Guidance",
  "Recruitment Services",
  "General Enquiry",
];

const contactChannels = [
  {
    number: "01",
    title: "Admission Enquiries",
    description:
      "Get assistance understanding courses, eligibility, admission processes and documentation.",
    action: "Explore admissions",
    href: "/admissions",
    icon: "01",
  },
  {
    number: "02",
    title: "Student Support",
    description:
      "Discuss your education goals, academic background and preferred institutions.",
    action: "Request guidance",
    href: "/request-guidance",
    icon: "02",
  },
  {
    number: "03",
    title: "Career & Recruitment",
    description:
      "Connect with our team regarding career guidance, job assistance and recruitment services.",
    action: "Explore careers",
    href: "/careers",
    icon: "03",
  },
];

const faqs = [
  {
    question: "How can I contact MedOrbits for admission guidance?",
    answer:
      "Use the enquiry form on this page or visit the Request Guidance page. Share your preferred course and academic background so the team can understand your enquiry.",
  },
  {
    question: "Can I enquire about multiple courses?",
    answer:
      "Yes. Select the closest enquiry category and mention your additional course interests in the message field.",
  },
  {
    question: "How can I enquire about international education?",
    answer:
      "Choose Study Abroad as your enquiry category and mention your preferred country, programme and academic qualifications.",
  },
  {
    question: "Does submitting an enquiry guarantee admission?",
    answer:
      "No. Submitting an enquiry does not guarantee admission, a seat, a scholarship or employment. Final decisions depend on institutional requirements and applicable official rules.",
  },
];

function Eyebrow({ children }) {
  return (
    <div className="mb-4 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.22em] text-[#98775e]">
      <span className="h-px w-8 bg-[#b28b70]" />
      {children}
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

function ContactCard({ item }) {
  return (
    <article className="rounded-[24px] border border-[#e5ddd1] bg-[#f8f4ec] p-6 transition duration-300 hover:-translate-y-1 hover:shadow-[0_16px_40px_rgba(48,63,51,0.08)]">
      <div className="flex items-center justify-between">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e5eadd] text-sm font-bold text-[#526e57]">
          {item.icon}
        </span>
        <span className="text-xs font-semibold tracking-widest text-[#ad9d8a]">
          {item.number}
        </span>
      </div>

      <h3 className="mt-6 text-lg font-semibold text-[#34483d]">
        {item.title}
      </h3>

      <p className="mt-3 min-h-[72px] text-sm leading-6 text-[#718078]">
        {item.description}
      </p>

      <Link
        href={item.href}
        className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#48654f] hover:gap-3"
      >
        {item.action} <ArrowIcon />
      </Link>
    </article>
  );
}

function FAQItem({ question, answer }) {
  return (
    <details className="group border-b border-[#e4dbce] py-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-5 font-semibold text-[#35483e] marker:hidden">
        <span>{question}</span>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e9e3d8] text-[#6d7b70] transition group-open:rotate-45">
          +
        </span>
      </summary>
      <p className="pt-4 text-sm leading-7 text-[#718078]">{answer}</p>
    </details>
  );
}

function FormField({ label, required, children, hint }) {
  return (
    <div>
      <label className="mb-2 block text-sm font-semibold text-[#405247]">
        {label}
        {required && <span className="ml-1 text-[#a35d53]">*</span>}
      </label>
      {children}
      {hint && (
        <p className="mt-2 text-xs leading-5 text-[#879087]">{hint}</p>
      )}
    </div>
  );
}

const inputClass =
  "w-full rounded-xl border border-[#ded6ca] bg-[#fbf8f1] px-4 py-3.5 text-sm text-[#34483d] outline-none transition placeholder:text-[#aaa69c] focus:border-[#8a9c87] focus:ring-2 focus:ring-[#8a9c87]/20";

export default function ContactPage() {
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    enquiryType: "",
    preferredCountry: "",
    message: "",
    consent: false,
  });

  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");

  function updateField(event) {
    const { name, value, type, checked } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!form.fullName.trim() || !form.email.trim() || !form.phone.trim()) {
      setError("Please complete your name, email address and phone number.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }

    if (!/^[+()\d\s-]{7,20}$/.test(form.phone.trim())) {
      setError("Please enter a valid contact number.");
      return;
    }

    if (!form.enquiryType) {
      setError("Please select an enquiry category.");
      return;
    }

    if (!form.message.trim()) {
      setError("Please describe your enquiry.");
      return;
    }

    if (!form.consent) {
      setError("Please confirm consent before submitting your enquiry.");
      return;
    }

    setStatus("error");
    setError(
      "The enquiry submission service is not connected yet. Please configure the contact API endpoint before accepting submissions."
    );
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[#f1ece2] text-[#2d4037]">
      {/* HERO */}
      <section className="relative isolate overflow-hidden bg-[#e9e4d9]">
        <div className="absolute -right-28 -top-32 -z-10 h-[420px] w-[420px] rounded-full border border-[#cfc5b4]/70" />
        <div className="absolute -right-12 -top-16 -z-10 h-[300px] w-[300px] rounded-full border border-[#cfc5b4]/70" />
        <div className="absolute -bottom-32 -left-20 -z-10 h-[300px] w-[300px] rounded-full bg-[#dce5d9]/60 blur-3xl" />

        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
          <div className="max-w-3xl">
            <Eyebrow>Contact MedOrbits Global</Eyebrow>

            <h1 className="text-4xl font-semibold leading-[1.12] tracking-tight text-[#263b32] sm:text-5xl lg:text-6xl">
              Let&apos;s start a conversation about your{" "}
              <span className="font-serif italic text-[#98775e]">
                future.
              </span>
            </h1>

            <p className="mt-7 max-w-2xl text-base leading-8 text-[#68766e] sm:text-lg">
              Whether you are exploring admission opportunities, comparing
              institutions, planning international education or seeking career
              support, we are here to understand your enquiry.
            </p>

            <div className="mt-9 flex flex-wrap gap-4">
              <a
                href="#contact-form"
                className="inline-flex items-center gap-3 rounded-full bg-[#29483a] px-7 py-4 text-sm font-semibold text-[#f7f1e7] transition hover:bg-[#1d382c]"
              >
                Send an enquiry <ArrowIcon />
              </a>

              <Link
                href="/request-guidance"
                className="inline-flex items-center justify-center rounded-full border border-[#b9ad9b] bg-[#f4f0e7]/70 px-7 py-4 text-sm font-semibold text-[#42584a] transition hover:bg-[#e4dfd3]"
              >
                Request guidance
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* CONTACT CHANNELS */}
      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12">
        <div className="mb-10 max-w-2xl">
          <Eyebrow>How we can help</Eyebrow>
          <h2 className="text-3xl font-semibold tracking-tight text-[#2d4037] sm:text-4xl">
            Connect with the right team.
          </h2>
          <p className="mt-4 text-base leading-7 text-[#718078]">
            Choose the area closest to your requirement to find the relevant
            information and support.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {contactChannels.map((item) => (
            <ContactCard key={item.number} item={item} />
          ))}
        </div>
      </section>

      {/* CONTACT FORM AND INFORMATION */}
      <section
        id="contact-form"
        className="border-y border-[#e4dbce] bg-[#e9e4d9] py-20"
      >
        <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:px-12">
          <div>
            <Eyebrow>Get in touch</Eyebrow>

            <h2 className="text-3xl font-semibold leading-tight tracking-tight text-[#2b4035] sm:text-4xl">
              Tell us what you are looking for.
            </h2>

            <p className="mt-5 text-base leading-8 text-[#718078]">
              Complete the enquiry details and provide enough information for
              the team to understand your requirements.
            </p>

            <div className="mt-9 space-y-4">
              <div className="rounded-2xl border border-[#ded6c9] bg-[#f4f0e7] p-5">
                <p className="text-xs font-bold uppercase tracking-widest text-[#96775d]">
                  Education enquiries
                </p>
                <p className="mt-2 text-sm leading-6 text-[#6e7b72]">
                  Admission guidance, college discovery, course information
                  and international education.
                </p>
                <Link
                  href="/admissions"
                  className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[#49644f]"
                >
                  Explore admissions <ArrowIcon />
                </Link>
              </div>

              <div className="rounded-2xl border border-[#ded6c9] bg-[#f4f0e7] p-5">
                <p className="text-xs font-bold uppercase tracking-widest text-[#96775d]">
                  Careers and professional support
                </p>
                <p className="mt-2 text-sm leading-6 text-[#6e7b72]">
                  Career counselling, job assistance and recruitment-related
                  enquiries.
                </p>
                <Link
                  href="/careers"
                  className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[#49644f]"
                >
                  Explore career services <ArrowIcon />
                </Link>
              </div>
            </div>

            <div className="mt-8 rounded-2xl border border-[#d9d0c2] bg-[#e2e8dc] p-5">
              <p className="text-sm font-semibold text-[#3e5945]">
                Prefer a focused admission discussion?
              </p>
              <p className="mt-2 text-sm leading-6 text-[#6d7b70]">
                Use our dedicated guidance request page to share your course
                preferences and academic details.
              </p>
              <Link
                href="/request-guidance"
                className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#456451]"
              >
                Request admission guidance <ArrowIcon />
              </Link>
            </div>
          </div>

          {/* ENQUIRY FORM */}
          <div className="rounded-[28px] border border-[#e1d8cc] bg-[#f8f4ec] p-6 shadow-[0_20px_60px_rgba(49,64,51,0.07)] sm:p-9">
            <div className="mb-8">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#98775e]">
                Enquiry form
              </p>
              <h3 className="mt-3 text-2xl font-semibold text-[#2f4438]">
                Submit your details
              </h3>
              <p className="mt-2 text-sm leading-6 text-[#788078]">
                Fields marked with an asterisk are required.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6" noValidate>
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField label="Full name" required>
                  <input
                    type="text"
                    name="fullName"
                    autoComplete="name"
                    value={form.fullName}
                    onChange={updateField}
                    placeholder="Enter your full name"
                    maxLength={100}
                    required
                    className={inputClass}
                  />
                </FormField>

                <FormField label="Email address" required>
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={updateField}
                    placeholder="you@example.com"
                    maxLength={254}
                    required
                    className={inputClass}
                  />
                </FormField>

                <FormField label="Contact number" required>
                  <input
                    type="tel"
                    name="phone"
                    autoComplete="tel"
                    value={form.phone}
                    onChange={updateField}
                    placeholder="+91 XXXXX XXXXX"
                    maxLength={20}
                    required
                    className={inputClass}
                  />
                </FormField>

                <FormField label="Enquiry category" required>
                  <select
                    name="enquiryType"
                    value={form.enquiryType}
                    onChange={updateField}
                    required
                    className={inputClass}
                  >
                    <option value="">Select category</option>
                    {enquiryTypes.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <FormField
                label="Preferred country"
                hint="Optional. Mention your preferred destination if relevant."
              >
                <input
                  type="text"
                  name="preferredCountry"
                  value={form.preferredCountry}
                  onChange={updateField}
                  placeholder="e.g. India, Germany, United Kingdom"
                  maxLength={100}
                  className={inputClass}
                />
              </FormField>

              <FormField label="How can we help you?" required>
                <textarea
                  name="message"
                  value={form.message}
                  onChange={updateField}
                  placeholder="Describe your course interests, academic background or enquiry..."
                  rows={5}
                  maxLength={3000}
                  required
                  className={`${inputClass} resize-y`}
                />
                <p className="mt-2 text-right text-xs text-[#99968c]">
                  {form.message.length}/3000 characters
                </p>
              </FormField>

              <label className="flex items-start gap-3 text-sm leading-6 text-[#718078]">
                <input
                  type="checkbox"
                  name="consent"
                  checked={form.consent}
                  onChange={updateField}
                  className="mt-1 h-4 w-4 shrink-0 accent-[#456451]"
                  required
                />
                <span>
                  I consent to MedOrbits using the information provided to
                  respond to this enquiry, in accordance with the applicable
                  privacy policy.
                  <span className="ml-1 text-[#a35d53]">*</span>
                  <span className="mt-1 block">
                    <Link
                      href="/privacy-policy"
                      className="font-semibold text-[#49644f] underline underline-offset-2"
                    >
                      Read Privacy Policy
                    </Link>
                  </span>
                </span>
              </label>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#e5c5be] bg-[#f5e5e0] p-4 text-sm leading-6 text-[#8d4d43]"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={status === "submitting"}
                className="inline-flex w-full items-center justify-center gap-3 rounded-full bg-[#29483a] px-7 py-4 text-sm font-semibold text-[#f7f1e7] transition hover:bg-[#1d382c] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {status === "submitting" ? "Submitting..." : "Submit enquiry"}
                <ArrowIcon />
              </button>

              <p className="text-center text-xs leading-5 text-[#96948a]">
                Your information should be handled securely and only for
                legitimate enquiry-related purposes.
              </p>
            </form>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-5xl px-5 py-20 sm:px-8 lg:py-24">
        <Eyebrow>Frequently asked questions</Eyebrow>
        <h2 className="mb-10 text-3xl font-semibold tracking-tight text-[#2d4037] sm:text-4xl">
          Before you contact us.
        </h2>

        <div>
          {faqs.map((faq) => (
            <FAQItem
              key={faq.question}
              question={faq.question}
              answer={faq.answer}
            />
          ))}
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="bg-[#29483a]">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-16 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:px-12">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#c6b49b]">
              Your next step begins here
            </p>
            <h2 className="mt-4 text-3xl font-semibold leading-tight text-[#f5efe5] sm:text-4xl">
              Make your education plans more informed.
            </h2>
            <p className="mt-4 text-sm leading-7 text-[#d1d9cf]">
              Explore courses, discover institutions and understand the
              admission process with structured guidance.
            </p>
          </div>

          <Link
            href="/courses"
            className="inline-flex shrink-0 items-center justify-center gap-3 rounded-full bg-[#e8dfcf] px-7 py-4 text-sm font-semibold text-[#29483a] transition hover:bg-[#f4ecdf]"
          >
            Explore courses <ArrowIcon />
          </Link>
        </div>
      </section>
    </main>
  );
}
