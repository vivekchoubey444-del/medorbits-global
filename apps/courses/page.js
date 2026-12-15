"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

const courses = [
  {
    id: "mbbs",
    name: "Bachelor of Medicine and Bachelor of Surgery",
    shortName: "MBBS",
    category: "Medical",
    level: "Undergraduate",
    duration: "5.5 years including internship",
    description:
      "An undergraduate medical programme focused on clinical sciences, medical education and supervised practical training.",
    eligibility: "10+2 with applicable Physics, Chemistry and Biology requirements; NEET-UG and current counselling rules apply.",
    href: "/courses/medical/mbbs",
    tone: "rose",
    popular: true,
  },
  {
    id: "bds",
    name: "Bachelor of Dental Surgery",
    shortName: "BDS",
    category: "Dental",
    level: "Undergraduate",
    duration: "5 years including internship",
    description:
      "A professional programme covering dental sciences, oral healthcare, diagnosis and clinical practice.",
    eligibility: "Applicable 10+2 science requirements, entrance examination and counselling rules.",
    href: "/courses/dental/bds",
    tone: "sage",
    popular: true,
  },
  {
    id: "bams",
    name: "Bachelor of Ayurvedic Medicine and Surgery",
    shortName: "BAMS",
    category: "Ayush",
    level: "Undergraduate",
    duration: "As prescribed by the regulator",
    description:
      "A programme in Ayurveda, foundational medical sciences and associated clinical education.",
    eligibility: "Applicable science qualifications and current entrance and counselling requirements.",
    href: "/courses/ayush/bams",
    tone: "lavender",
    popular: true,
  },
  {
    id: "bhms",
    name: "Bachelor of Homeopathic Medicine and Surgery",
    shortName: "BHMS",
    category: "Ayush",
    level: "Undergraduate",
    duration: "As prescribed by the regulator",
    description:
      "An undergraduate programme covering homeopathic education, basic medical sciences and clinical training.",
    eligibility: "Applicable science qualifications and current entrance and counselling requirements.",
    href: "/courses/ayush/bhms",
    tone: "peach",
    popular: false,
  },
  {
    id: "bums",
    name: "Bachelor of Unani Medicine and Surgery",
    shortName: "BUMS",
    category: "Ayush",
    level: "Undergraduate",
    duration: "As prescribed by the regulator",
    description:
      "A professional programme in Unani medicine, healthcare principles and clinical learning.",
    eligibility: "Applicable science qualifications and current entrance and counselling requirements.",
    href: "/courses/ayush/bums",
    tone: "blue",
    popular: false,
  },
  {
    id: "bsc-nursing",
    name: "Bachelor of Science in Nursing",
    shortName: "B.Sc Nursing",
    category: "Nursing",
    level: "Undergraduate",
    duration: "As prescribed by the applicable programme",
    description:
      "A nursing programme combining healthcare theory, patient care, clinical experience and professional development.",
    eligibility: "Applicable 10+2 science and institution-specific admission requirements.",
    href: "/courses/nursing/bsc-nursing",
    tone: "sage",
    popular: true,
  },
  {
    id: "gnm",
    name: "General Nursing and Midwifery",
    shortName: "GNM",
    category: "Nursing",
    level: "Diploma",
    duration: "As prescribed by the applicable programme",
    description:
      "A nursing education pathway focused on patient care, clinical practice and midwifery.",
    eligibility: "As prescribed by the applicable nursing authority and institution.",
    href: "/courses/nursing/gnm",
    tone: "peach",
    popular: false,
  },
  {
    id: "anm",
    name: "Auxiliary Nurse Midwifery",
    shortName: "ANM",
    category: "Nursing",
    level: "Diploma",
    duration: "As prescribed by the applicable programme",
    description:
      "A nursing and community healthcare pathway covering essential maternal and public health services.",
    eligibility: "As prescribed by the applicable nursing authority and institution.",
    href: "/courses/nursing/anm",
    tone: "lavender",
    popular: false,
  },
  {
    id: "bmlt",
    name: "Bachelor of Medical Laboratory Technology",
    shortName: "BMLT",
    category: "Paramedical",
    level: "Undergraduate",
    duration: "Institution-dependent",
    description:
      "A programme focused on laboratory diagnostics, clinical testing and medical laboratory operations.",
    eligibility: "Applicable science qualifications and institution-specific requirements.",
    href: "/courses/paramedical/bmlt",
    tone: "blue",
    popular: true,
  },
  {
    id: "radiology",
    name: "Medical Imaging and Radiology Technology",
    shortName: "Radiology Technology",
    category: "Paramedical",
    level: "Undergraduate",
    duration: "Institution-dependent",
    description:
      "A technical healthcare pathway involving diagnostic imaging, patient preparation and imaging procedures.",
    eligibility: "Programme-specific academic and admission requirements.",
    href: "/courses/paramedical/radiology",
    tone: "sand",
    popular: false,
  },
  {
    id: "bpharm",
    name: "Bachelor of Pharmacy",
    shortName: "B.Pharm",
    category: "Pharmacy",
    level: "Undergraduate",
    duration: "As prescribed by the regulator",
    description:
      "An undergraduate programme in pharmaceutical sciences, medicines, formulation and pharmacy practice.",
    eligibility: "Applicable science qualifications and current institution and regulatory requirements.",
    href: "/courses/pharmacy/bpharm",
    tone: "rose",
    popular: false,
  },
  {
    id: "btech",
    name: "Bachelor of Technology",
    shortName: "B.Tech",
    category: "Engineering",
    level: "Undergraduate",
    duration: "Institution-dependent",
    description:
      "An engineering degree pathway with specialisations across technology and applied sciences.",
    eligibility: "Applicable subject requirements and institution-specific entrance or admission criteria.",
    href: "/courses/engineering/btech",
    tone: "sage",
    popular: false,
  },
  {
    id: "bba",
    name: "Bachelor of Business Administration",
    shortName: "BBA",
    category: "Management",
    level: "Undergraduate",
    duration: "Institution-dependent",
    description:
      "An undergraduate programme covering management, business operations and organisational practices.",
    eligibility: "As prescribed by the institution and applicable admission rules.",
    href: "/courses/management/bba",
    tone: "lavender",
    popular: false,
  },
  {
    id: "mba",
    name: "Master of Business Administration",
    shortName: "MBA",
    category: "Management",
    level: "Postgraduate",
    duration: "Institution-dependent",
    description:
      "A postgraduate management programme covering leadership, strategy, finance and business management.",
    eligibility: "A recognised undergraduate qualification and applicable entrance or selection requirements.",
    href: "/courses/management/mba",
    tone: "peach",
    popular: false,
  },
  {
    id: "bsc-data-science",
    name: "Bachelor of Science in Data Science",
    shortName: "B.Sc Data Science",
    category: "Technology",
    level: "Undergraduate",
    duration: "Institution-dependent",
    description:
      "An interdisciplinary programme in data analytics, statistics, computing and applied data science.",
    eligibility: "Institution-specific academic and mathematics requirements.",
    href: "/courses/technology/data-science",
    tone: "blue",
    popular: false,
  },
  {
    id: "study-abroad",
    name: "International Education Programmes",
    shortName: "Study Abroad",
    category: "International",
    level: "International",
    duration: "Country and programme dependent",
    description:
      "Explore international undergraduate and postgraduate education opportunities across multiple disciplines.",
    eligibility: "Country, university, programme and visa-specific requirements.",
    href: "/courses/international",
    tone: "sand",
    popular: true,
  },
];

const categories = [
  "All",
  "Medical",
  "Dental",
  "Ayush",
  "Nursing",
  "Paramedical",
  "Pharmacy",
  "Engineering",
  "Management",
  "Technology",
  "International",
];

const levels = [
  "All levels",
  "Undergraduate",
  "Postgraduate",
  "Diploma",
  "International",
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
    <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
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

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
      <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.7" />
      <path d="m16 16 5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function CourseCard({ course }) {
  const tones = {
    rose: "bg-[#f3e3df] text-[#8b514b]",
    sage: "bg-[#e1ebe2] text-[#456c54]",
    lavender: "bg-[#ebe5f1] text-[#71608d]",
    peach: "bg-[#f6e8d9] text-[#996c49]",
    blue: "bg-[#e1eaf0] text-[#4e7185]",
    sand: "bg-[#eee8d9] text-[#88754b]",
  };

  return (
    <article className="group flex h-full flex-col rounded-[24px] border border-[#e6ded2] bg-[#faf7f0] p-6 transition duration-300 hover:-translate-y-1 hover:border-[#bba58f] hover:shadow-[0_18px_45px_rgba(56,65,54,0.09)]">
      <div className="flex items-start justify-between gap-3">
        <span className={`rounded-xl px-4 py-2 text-sm font-bold ${tones[course.tone]}`}>
          {course.shortName}
        </span>

        {course.popular && (
          <span className="rounded-full bg-[#e6eadf] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#54705a]">
            Popular
          </span>
        )}
      </div>

      <div className="mt-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#98775e]">
          {course.category}
        </p>
        <h3 className="mt-2 text-lg font-semibold leading-snug text-[#2d4037]">
          {course.name}
        </h3>
      </div>

      <p className="mt-4 flex-1 text-sm leading-6 text-[#718078]">
        {course.description}
      </p>

      <div className="mt-6 space-y-3 border-t border-[#e8e0d4] pt-5">
        <div className="flex justify-between gap-3 text-xs">
          <span className="text-[#92958b]">Study level</span>
          <span className="font-semibold text-[#526459]">{course.level}</span>
        </div>

        <div className="flex justify-between gap-3 text-xs">
          <span className="text-[#92958b]">Duration</span>
          <span className="text-right font-semibold text-[#526459]">
            {course.duration}
          </span>
        </div>
      </div>

      <Link
        href={course.href}
        className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#456451] transition group-hover:gap-3"
      >
        Explore course <ArrowIcon />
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

export default function CoursesPage() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [level, setLevel] = useState("All levels");
  const [popularOnly, setPopularOnly] = useState(false);

  const filteredCourses = useMemo(() => {
    const query = search.trim().toLowerCase();

    return courses.filter((course) => {
      const matchesSearch =
        !query ||
        [
          course.name,
          course.shortName,
          course.category,
          course.description,
          course.eligibility,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query);

      const matchesCategory =
        category === "All" || course.category === category;

      const matchesLevel =
        level === "All levels" || course.level === level;

      const matchesPopular = !popularOnly || course.popular;

      return (
        matchesSearch &&
        matchesCategory &&
        matchesLevel &&
        matchesPopular
      );
    });
  }, [search, category, level, popularOnly]);

  function resetFilters() {
    setSearch("");
    setCategory("All");
    setLevel("All levels");
    setPopularOnly(false);
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[#f1ece2] text-[#2d4037]">
      {/* HERO */}
      <section className="relative isolate overflow-hidden bg-[#e9e5d9]">
        <div className="absolute -right-28 -top-32 -z-10 h-[420px] w-[420px] rounded-full border border-[#cfc5b4]/70" />
        <div className="absolute -right-12 -top-16 -z-10 h-[300px] w-[300px] rounded-full border border-[#cfc5b4]/70" />
        <div className="absolute -bottom-32 -left-20 -z-10 h-[320px] w-[320px] rounded-full bg-[#dce5d9]/60 blur-3xl" />

        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
          <div className="max-w-4xl">
            <Eyebrow>Academic programmes · MedOrbits Global</Eyebrow>

            <h1 className="text-4xl font-semibold leading-[1.12] tracking-tight text-[#263b32] sm:text-5xl lg:text-6xl">
              Explore courses.
              <br />
              <span className="font-serif italic text-[#98775e]">
                Discover possibilities.
              </span>
            </h1>

            <p className="mt-7 max-w-2xl text-base leading-8 text-[#68766e] sm:text-lg">
              Discover academic programmes across medical education,
              healthcare, engineering, management, technology and international
              education. Compare pathways and understand your next academic step.
            </p>

            <div className="mt-9 flex flex-wrap gap-4">
              <a
                href="#course-directory"
                className="inline-flex items-center gap-3 rounded-full bg-[#29483a] px-7 py-4 text-sm font-semibold text-[#f7f1e7] transition hover:bg-[#1d382c]"
              >
                Browse courses <ArrowIcon />
              </a>

              <Link
                href="/request-guidance"
                className="inline-flex items-center justify-center rounded-full border border-[#b9ad9b] bg-[#f4f0e7]/70 px-7 py-4 text-sm font-semibold text-[#42584a] transition hover:bg-[#e4dfd3]"
              >
                Get guidance
              </Link>
            </div>

            <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-xs font-medium text-[#758078]">
              <span>✓ Multiple study pathways</span>
              <span>✓ Course-oriented discovery</span>
              <span>✓ Admission information</span>
            </div>
          </div>
        </div>
      </section>

      {/* COURSE DIRECTORY */}
      <section
        id="course-directory"
        className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12 lg:py-24"
      >
        <div className="mb-10 max-w-3xl">
          <Eyebrow>Course directory</Eyebrow>
          <h2 className="text-3xl font-semibold tracking-tight text-[#2d4037] sm:text-4xl">
            Find a programme that matches your interests.
          </h2>
          <p className="mt-4 text-base leading-7 text-[#718078]">
            Search the course directory, select a category or filter by
            qualification level.
          </p>
        </div>

        {/* SEARCH */}
        <div className="rounded-[26px] border border-[#e5ddd1] bg-[#f8f4ec] p-5 shadow-sm sm:p-7">
          <label
            htmlFor="course-search"
            className="mb-3 block text-sm font-semibold text-[#405247]"
          >
            Search courses
          </label>

          <div className="flex items-center gap-3 rounded-xl border border-[#ded6ca] bg-[#fbf8f1] px-4 py-3.5 focus-within:border-[#8a9c87] focus-within:ring-2 focus-within:ring-[#8a9c87]/20">
            <span className="text-[#8a998c]">
              <SearchIcon />
            </span>
            <input
              id="course-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search MBBS, Nursing, Engineering, MBA..."
              className="w-full bg-transparent text-sm text-[#34483d] outline-none placeholder:text-[#aaa69c]"
            />
          </div>

          <div className="mt-6">
            <p className="mb-3 text-xs font-bold uppercase tracking-widest text-[#8b8b80]">
              Course category
            </p>

            <div className="flex flex-wrap gap-2">
              {categories.map((item) => {
                const selected = category === item;

                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCategory(item)}
                    aria-pressed={selected}
                    className={`rounded-full px-4 py-2.5 text-xs font-semibold transition ${
                      selected
                        ? "bg-[#29483a] text-[#f7f1e7]"
                        : "border border-[#ded6ca] bg-[#f3eee5] text-[#637168] hover:border-[#9eaf9d]"
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-end justify-between gap-5">
            <div className="min-w-[190px]">
              <label
                htmlFor="course-level"
                className="mb-2 block text-xs font-bold uppercase tracking-widest text-[#8b8b80]"
              >
                Qualification level
              </label>

              <select
                id="course-level"
                value={level}
                onChange={(event) => setLevel(event.target.value)}
                className="w-full rounded-xl border border-[#ded6ca] bg-[#fbf8f1] px-4 py-3 text-sm text-[#526459] outline-none focus:border-[#8a9c87]"
              >
                {levels.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-[#68766e]">
                <input
                  type="checkbox"
                  checked={popularOnly}
                  onChange={(event) => setPopularOnly(event.target.checked)}
                  className="h-4 w-4 accent-[#456451]"
                />
                Popular courses
              </label>

              <button
                type="button"
                onClick={resetFilters}
                className="text-sm font-semibold text-[#8c6d54] underline underline-offset-4"
              >
                Reset filters
              </button>
            </div>
          </div>
        </div>

        {/* RESULTS */}
        <div className="mb-7 mt-10 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[#748078]" aria-live="polite">
            Showing{" "}
            <strong className="text-[#34483d]">
              {filteredCourses.length}
            </strong>{" "}
            {filteredCourses.length === 1 ? "course" : "courses"}
          </p>
          <p className="text-xs text-[#9a988e]">
            Explore programme details and applicable eligibility.
          </p>
        </div>

        {filteredCourses.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCourses.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </div>
        ) : (
          <div className="rounded-[24px] border border-dashed border-[#cfc4b4] bg-[#f8f4ec] px-6 py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e6eadf] text-2xl text-[#526e57]">
              ?
            </div>
            <h3 className="mt-5 text-xl font-semibold text-[#34483d]">
              No matching courses found
            </h3>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#788078]">
              Try another search term or remove one or more filters.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-6 rounded-full bg-[#29483a] px-6 py-3 text-sm font-semibold text-[#f7f1e7] hover:bg-[#1d382c]"
            >
              Clear filters
            </button>
          </div>
        )}
      </section>

      {/* EDUCATION PATHWAYS */}
      <section className="border-y border-[#e1d8ca] bg-[#e9e4d9]">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12">
          <Eyebrow>Explore academic pathways</Eyebrow>
          <h2 className="max-w-3xl text-3xl font-semibold tracking-tight text-[#2d4037] sm:text-4xl">
            Education across different disciplines.
          </h2>

          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: "Medical & Healthcare",
                text: "Medical, dental, Ayush and allied healthcare programmes.",
                href: "/courses/medical",
                icon: "✚",
              },
              {
                title: "Nursing & Paramedical",
                text: "Nursing education and healthcare technical programmes.",
                href: "/courses/nursing",
                icon: "♡",
              },
              {
                title: "Engineering & Technology",
                text: "Engineering, computing and technology-related pathways.",
                href: "/courses/engineering",
                icon: "⌘",
              },
              {
                title: "Management & Business",
                text: "Business administration, management and professional studies.",
                href: "/courses/management",
                icon: "◇",
              },
            ].map((item) => (
              <Link
                href={item.href}
                key={item.title}
                className="group rounded-[22px] border border-[#e2d9cc] bg-[#f5f0e7] p-6 transition hover:-translate-y-1 hover:shadow-lg"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e2e9de] text-2xl text-[#55705a]">
                  {item.icon}
                </span>
                <h3 className="mt-6 font-semibold text-[#34483d]">
                  {item.title}
                </h3>
                <p className="mt-3 text-sm leading-6 text-[#748078]">
                  {item.text}
                </p>
                <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#456451] group-hover:gap-3">
                  Explore pathway <ArrowIcon />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ELIGIBILITY */}
      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
          <div>
            <Eyebrow>Before applying</Eyebrow>
            <h2 className="text-3xl font-semibold leading-tight tracking-tight text-[#2d4037] sm:text-4xl">
              Understand the requirements before choosing a course.
            </h2>
            <p className="mt-5 text-base leading-8 text-[#718078]">
              Every programme has its own academic requirements, entrance
              examinations, recognition rules and application procedures.
              Verify the current requirements before making an admission
              decision.
            </p>
            <Link
              href="/admissions"
              className="mt-7 inline-flex items-center gap-3 rounded-full bg-[#29483a] px-7 py-4 text-sm font-semibold text-[#f7f1e7] hover:bg-[#1d382c]"
            >
              Admission information <ArrowIcon />
            </Link>
          </div>

          <div className="space-y-4">
            {[
              {
                title: "Academic qualifications",
                text: "Review the required subjects, marks and previous qualifications.",
              },
              {
                title: "Entrance examinations",
                text: "Identify applicable national, state or institution-level examinations.",
              },
              {
                title: "Recognition and approval",
                text: "Check institutional and programme recognition with relevant regulators.",
              },
              {
                title: "Fees and documentation",
                text: "Verify current fee schedules, required documents and application timelines.",
              },
            ].map((item, index) => (
              <div
                key={item.title}
                className="flex gap-5 rounded-2xl border border-[#e5ddd1] bg-[#f8f4ec] p-5"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e3e9df] text-sm font-bold text-[#56715b]">
                  0{index + 1}
                </span>
                <div>
                  <h3 className="font-semibold text-[#34483d]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#748078]">
                    {item.text}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* GUIDANCE CTA */}
      <section className="bg-[#dfe7dc]">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-16 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:px-12">
          <div className="max-w-2xl">
            <Eyebrow>Personalised education guidance</Eyebrow>
            <h2 className="text-3xl font-semibold leading-tight text-[#2b4234]">
              Need help selecting your academic pathway?
            </h2>
            <p className="mt-4 text-sm leading-7 text-[#68786d]">
              Share your qualifications, course interests and preferences.
              Get guidance on relevant programmes and the next steps to
              investigate.
            </p>
          </div>

          <Link
            href="/request-guidance"
            className="inline-flex shrink-0 items-center justify-center gap-3 rounded-full bg-[#29483a] px-7 py-4 text-sm font-semibold text-[#f7f1e7] hover:bg-[#1d382c]"
          >
            Request guidance <ArrowIcon />
          </Link>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-5xl px-5 py-20 sm:px-8 lg:py-24">
        <Eyebrow>Frequently asked questions</Eyebrow>
        <h2 className="mb-10 text-3xl font-semibold tracking-tight text-[#2d4037] sm:text-4xl">
          Courses and programmes explained.
        </h2>

        <div>
          {[
            {
              question: "How do I choose the right course?",
              answer:
                "Consider your academic background, interests, long-term career objectives, eligibility and the recognition of the institution and programme.",
            },
            {
              question: "Are the course durations fixed?",
              answer:
                "Course duration can depend on the programme, applicable regulator, institution and current academic rules. Verify the official programme details before applying.",
            },
            {
              question: "Can I get admission guidance for medical courses?",
              answer:
                "Yes. MedOrbits provides guidance on medical education pathways, admission information, eligibility and relevant counselling processes.",
            },
            {
              question: "Are admission requirements the same in every institution?",
              answer:
                "No. Requirements can vary by programme, institution, state, entrance examination and applicable regulatory framework.",
            },
            {
              question: "Can I explore courses abroad?",
              answer:
                "Yes. International education enquiries can cover programme selection, institutional requirements and country-specific admission considerations.",
            },
          ].map((faq) => (
            <FAQItem
              key={faq.question}
              question={faq.question}
              answer={faq.answer}
            />
          ))}
        </div>
      </section>

      {/* DISCLAIMER */}
      <section className="border-t border-[#e2d9cb] bg-[#e9e3d8]">
        <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 lg:px-12">
          <p className="text-xs leading-6 text-[#77796f]">
            <strong className="text-[#59675d]">Important information:</strong>{" "}
            Course descriptions and durations are indicative. Eligibility,
            entrance requirements, programme duration, recognition, fees and
            admission conditions are subject to current regulations and
            institutional policies. Verify all details with the relevant
            official regulator, institution and counselling authority.
            MedOrbits does not guarantee admission, a seat, a scholarship or
            an employment outcome.
          </p>
        </div>
      </section>
    </main>
  );
}
