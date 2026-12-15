
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

const universities = [
  {
    id: "central-universities",
    name: "Central Universities",
    category: "Central",
    country: "India",
    location: "Multiple locations",
    type: "Public",
    description:
      "Explore centrally established universities offering programmes across diverse academic disciplines.",
    programmes: "UG · PG · Doctoral",
    href: "/universities/central",
    tone: "sage",
  },
  {
    id: "state-universities",
    name: "State Universities",
    category: "State",
    country: "India",
    location: "Multiple locations",
    type: "Public",
    description:
      "Discover state-established universities and their undergraduate and postgraduate programmes.",
    programmes: "UG · PG · Research",
    href: "/universities/state",
    tone: "rose",
  },
  {
    id: "private-universities",
    name: "Private Universities",
    category: "Private",
    country: "India",
    location: "Multiple locations",
    type: "Private",
    description:
      "Explore private universities across professional, technical, management and academic disciplines.",
    programmes: "UG · PG · Professional",
    href: "/universities/private",
    tone: "lavender",
  },
  {
    id: "deemed-universities",
    name: "Deemed-to-be Universities",
    category: "Deemed",
    country: "India",
    location: "Multiple locations",
    type: "Deemed",
    description:
      "Explore institutions declared as deemed-to-be universities under applicable Indian regulations.",
    programmes: "UG · PG · Research",
    href: "/universities/deemed",
    tone: "peach",
  },
  {
    id: "medical-universities",
    name: "Medical & Health Science Universities",
    category: "Medical",
    country: "India",
    location: "Multiple locations",
    type: "Public / Private",
    description:
      "Discover universities and health science institutions associated with medical and allied healthcare education.",
    programmes: "Medical · Dental · Health Sciences",
    href: "/universities/medical",
    tone: "blue",
  },
  {
    id: "international-universities",
    name: "International Universities",
    category: "International",
    country: "International",
    location: "Multiple countries",
    type: "International",
    description:
      "Explore international higher education opportunities and university pathways abroad.",
    programmes: "UG · PG · Doctoral",
    href: "/universities/international",
    tone: "sand",
  },
];

const regions = [
  {
    name: "North India",
    description: "Explore universities across northern India.",
    href: "/universities/north-india",
  },
  {
    name: "South India",
    description: "Discover higher education institutions across southern India.",
    href: "/universities/south-india",
  },
  {
    name: "East India",
    description: "Explore universities across eastern India.",
    href: "/universities/east-india",
  },
  {
    name: "West India",
    description: "Discover universities across western India.",
    href: "/universities/west-india",
  },
  {
    name: "North-East India",
    description: "Explore universities across the North-Eastern states.",
    href: "/universities/north-east-india",
  },
  {
    name: "International",
    description: "Explore higher education opportunities worldwide.",
    href: "/universities/international",
  },
];

const categories = [
  "All",
  "Central",
  "State",
  "Private",
  "Deemed",
  "Medical",
  "International",
];

const countries = ["All countries", "India", "International"];

const types = [
  "All types",
  "Public",
  "Private",
  "Deemed",
  "Public / Private",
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

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <circle
        cx="10.8"
        cy="10.8"
        r="6.8"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path
        d="m16 16 5 5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function UniversityCard({ university }) {
  const tones = {
    sage: "bg-[#e1ebe2] text-[#456c54]",
    rose: "bg-[#f3e3df] text-[#8b514b]",
    lavender: "bg-[#ebe5f1] text-[#71608d]",
    peach: "bg-[#f6e8d9] text-[#996c49]",
    blue: "bg-[#e1eaf0] text-[#4e7185]",
    sand: "bg-[#eee8d9] text-[#88754b]",
  };

  return (
    <article className="group flex h-full flex-col rounded-[25px] border border-[#e8e1d7] bg-[#faf7f0] p-6 transition duration-300 hover:-translate-y-1 hover:border-[#bba58f] hover:shadow-[0_18px_45px_rgba(56,65,54,0.09)]">
      <div className="flex items-start justify-between gap-3">
        <span
          className={`flex h-12 w-12 items-center justify-center rounded-2xl text-xl font-semibold ${tones[university.tone]}`}
          aria-hidden="true"
        >
          U
        </span>

        <span className="rounded-full border border-[#e5ddd1] bg-[#f4efe6] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#8b806e]">
          {university.category}
        </span>
      </div>

      <h3 className="mt-7 text-xl font-semibold leading-snug text-[#2d4037]">
        {university.name}
      </h3>

      <p className="mt-3 flex-1 text-sm leading-6 text-[#718078]">
        {university.description}
      </p>

      <div className="mt-6 space-y-3 border-t border-[#e8e0d4] pt-5">
        <div className="flex justify-between gap-3 text-xs">
          <span className="text-[#92958b]">Location</span>
          <span className="text-right font-semibold text-[#526459]">
            {university.location}
          </span>
        </div>

        <div className="flex justify-between gap-3 text-xs">
          <span className="text-[#92958b]">Institution type</span>
          <span className="text-right font-semibold text-[#526459]">
            {university.type}
          </span>
        </div>

        <div className="flex justify-between gap-3 text-xs">
          <span className="text-[#92958b]">Programmes</span>
          <span className="text-right font-semibold text-[#526459]">
            {university.programmes}
          </span>
        </div>
      </div>

      <Link
        href={university.href}
        className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#456451] transition group-hover:gap-3"
      >
        Explore universities <ArrowIcon />
      </Link>
    </article>
  );
}

function RegionCard({ region }) {
  return (
    <Link
      href={region.href}
      className="group rounded-2xl border border-[#e7dfd3] bg-[#f5f0e7] p-5 transition hover:border-[#b8a38d] hover:bg-[#eee7da]"
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold text-[#35483e]">{region.name}</h3>
        <span className="text-[#987b64] transition group-hover:translate-x-1">
          <ArrowIcon />
        </span>
      </div>

      <p className="mt-2 text-sm leading-6 text-[#748078]">
        {region.description}
      </p>
    </Link>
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

export default function UniversitiesPage() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [country, setCountry] = useState("All countries");
  const [type, setType] = useState("All types");

  const filteredUniversities = useMemo(() => {
    const query = search.trim().toLowerCase();

    return universities.filter((university) => {
      const matchesSearch =
        !query ||
        [
          university.name,
          university.category,
          university.country,
          university.location,
          university.type,
          university.description,
          university.programmes,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query);

      const matchesCategory =
        category === "All" || university.category === category;

      const matchesCountry =
        country === "All countries" || university.country === country;

      const matchesType =
        type === "All types" || university.type === type;

      return (
        matchesSearch &&
        matchesCategory &&
        matchesCountry &&
        matchesType
      );
    });
  }, [search, category, country, type]);

  function resetFilters() {
    setSearch("");
    setCategory("All");
    setCountry("All countries");
    setType("All types");
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[#f1ece2] text-[#2d4037]">
      {/* HERO */}
      <section className="relative isolate overflow-hidden bg-[#e9e5d9]">
        <div className="absolute -right-28 -top-32 -z-10 h-[430px] w-[430px] rounded-full border border-[#cfc5b4]/70" />
        <div className="absolute -right-12 -top-16 -z-10 h-[300px] w-[300px] rounded-full border border-[#cfc5b4]/70" />
        <div className="absolute -bottom-32 -left-20 -z-10 h-[320px] w-[320px] rounded-full bg-[#dce5d9]/60 blur-3xl" />

        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[1.15fr_0.85fr] lg:px-12 lg:py-28">
          <div>
            <Eyebrow>University discovery · MedOrbits Global</Eyebrow>

            <h1 className="max-w-3xl text-4xl font-semibold leading-[1.12] tracking-tight text-[#263b32] sm:text-5xl lg:text-6xl">
              Explore universities.
              <br />
              <span className="font-serif italic text-[#98775e]">
                Expand your horizons.
              </span>
            </h1>

            <p className="mt-7 max-w-2xl text-base leading-8 text-[#68766e] sm:text-lg">
              Discover higher education institutions across India and
              international destinations. Explore academic pathways, compare
              university types and understand admission requirements.
            </p>

            <div className="mt-9 flex flex-wrap gap-4">
              <a
                href="#university-directory"
                className="inline-flex items-center gap-3 rounded-full bg-[#29483a] px-7 py-4 text-sm font-semibold text-[#f7f1e7] transition hover:bg-[#1d382c]"
              >
                Explore universities <ArrowIcon />
              </a>

              <Link
                href="/request-guidance"
                className="inline-flex items-center justify-center rounded-full border border-[#b9ad9b] bg-[#f4f0e7]/70 px-7 py-4 text-sm font-semibold text-[#42584a] transition hover:bg-[#e4dfd3]"
              >
                Get guidance
              </Link>
            </div>

            <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-xs font-medium text-[#758078]">
              <span>✓ Indian institutions</span>
              <span>✓ International pathways</span>
              <span>✓ Admission guidance</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-md">
            <div className="absolute -inset-5 rounded-[40px] border border-[#c7b9a7]/70" />

            <div className="relative overflow-hidden rounded-[32px] border border-[#d7cbbc] bg-[#dce4d9] p-7 shadow-[0_25px_70px_rgba(49,64,51,0.12)] sm:p-9">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#617567]">
                Higher education pathways
              </p>

              <div className="my-12 flex items-center justify-center">
                <div className="relative flex h-52 w-52 items-center justify-center rounded-full border border-[#aab9a4] bg-[#e8ece2]">
                  <div className="absolute h-40 w-40 rounded-full border border-dashed border-[#a1b19b]" />

                  <svg
                    viewBox="0 0 160 140"
                    fill="none"
                    className="h-32 w-36 text-[#46634e]"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 48 80 19l68 29-68 29L12 48Z"
                      fill="#8ea78d"
                      stroke="#46634e"
                      strokeWidth="2"
                    />
                    <path
                      d="M35 61v35c25 17 65 17 90 0V61"
                      stroke="#46634e"
                      strokeWidth="3"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M80 77v38M146 48v42"
                      stroke="#46634e"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M137 91c0 7 4 12 9 12s9-5 9-12"
                      stroke="#46634e"
                      strokeWidth="2"
                    />
                    <circle cx="80" cy="48" r="5" fill="#e9e3d6" />
                  </svg>
                </div>
              </div>

              <div className="rounded-2xl border border-[#cbd4c5] bg-[#e8ece3]/90 p-5">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#748276]">
                  Your next academic chapter
                </p>

                <p className="mt-2 text-lg font-semibold text-[#344c3d]">
                  Discover. Compare. Plan.
                </p>

                <p className="mt-2 text-sm leading-6 text-[#718074]">
                  Explore institutions with a focus on academic fit,
                  recognition and eligibility.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* DIRECTORY */}
      <section
        id="university-directory"
        className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12 lg:py-24"
      >
        <div className="mb-10 max-w-3xl">
          <Eyebrow>University directory</Eyebrow>

          <h2 className="text-3xl font-semibold tracking-tight text-[#2d4037] sm:text-4xl">
            Find universities by institution type.
          </h2>

          <p className="mt-4 text-base leading-7 text-[#718078]">
            Search and filter university categories to explore higher education
            pathways.
          </p>
        </div>

        {/* SEARCH */}
        <div className="rounded-[26px] border border-[#e5ddd1] bg-[#f8f4ec] p-5 shadow-sm sm:p-7">
          <label
            htmlFor="university-search"
            className="mb-3 block text-sm font-semibold text-[#405247]"
          >
            Search universities
          </label>

          <div className="flex items-center gap-3 rounded-xl border border-[#ded6ca] bg-[#fbf8f1] px-4 py-3.5 focus-within:border-[#8a9c87] focus-within:ring-2 focus-within:ring-[#8a9c87]/20">
            <span className="text-[#8a998c]">
              <SearchIcon />
            </span>

            <input
              id="university-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search university type, country or programme..."
              className="w-full bg-transparent text-sm text-[#34483d] outline-none placeholder:text-[#aaa69c]"
            />
          </div>

          <div className="mt-6">
            <p className="mb-3 text-xs font-bold uppercase tracking-widest text-[#8b8b80]">
              Institution category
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

          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="university-country"
                className="mb-2 block text-xs font-bold uppercase tracking-widest text-[#8b8b80]"
              >
                Country
              </label>

              <select
                id="university-country"
                value={country}
                onChange={(event) => setCountry(event.target.value)}
                className="w-full rounded-xl border border-[#ded6ca] bg-[#fbf8f1] px-4 py-3 text-sm text-[#526459] outline-none focus:border-[#8a9c87]"
              >
                {countries.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="university-type"
                className="mb-2 block text-xs font-bold uppercase tracking-widest text-[#8b8b80]"
              >
                University type
              </label>

              <select
                id="university-type"
                value={type}
                onChange={(event) => setType(event.target.value)}
                className="w-full rounded-xl border border-[#ded6ca] bg-[#fbf8f1] px-4 py-3 text-sm text-[#526459] outline-none focus:border-[#8a9c87]"
              >
                {types.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="text-sm font-semibold text-[#8c6d54] underline underline-offset-4"
            >
              Reset filters
            </button>
          </div>
        </div>

        {/* RESULTS */}
        <div className="mb-7 mt-10 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[#748078]" aria-live="polite">
            Showing{" "}
            <strong className="text-[#34483d]">
              {filteredUniversities.length}
            </strong>{" "}
            {filteredUniversities.length === 1 ? "result" : "results"}
          </p>

          <p className="text-xs text-[#9a988e]">
            Browse institution categories and pathways.
          </p>
        </div>

        {filteredUniversities.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredUniversities.map((university) => (
              <UniversityCard
                key={university.id}
                university={university}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-[24px] border border-dashed border-[#cfc4b4] bg-[#f8f4ec] px-6 py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e6eadf] text-2xl text-[#526e57]">
              ?
            </div>

            <h3 className="mt-5 text-xl font-semibold text-[#34483d]">
              No matching universities found
            </h3>

            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#788078]">
              Try another search term or change your selected filters.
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

      {/* REGIONAL DISCOVERY */}
      <section className="border-y border-[#e1d8ca] bg-[#e9e4d9]">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12">
          <Eyebrow>Explore by region</Eyebrow>

          <h2 className="max-w-3xl text-3xl font-semibold tracking-tight text-[#2d4037] sm:text-4xl">
            Discover universities across India and beyond.
          </h2>

          <p className="mt-4 max-w-2xl text-base leading-7 text-[#718078]">
            Explore regional higher education pathways and international
            destinations.
          </p>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {regions.map((region) => (
              <RegionCard key={region.name} region={region} />
            ))}
          </div>
        </div>
      </section>

      {/* UNIVERSITY SELECTION */}
      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <Eyebrow>Choosing a university</Eyebrow>

            <h2 className="text-3xl font-semibold leading-tight tracking-tight text-[#293e34] sm:text-4xl">
              Look beyond the university name.
            </h2>

            <p className="mt-5 text-base leading-8 text-[#718078]">
              Evaluate the institution, programme, regulatory recognition,
              academic environment, fees and career opportunities before
              making your decision.
            </p>

            <Link
              href="/request-guidance"
              className="mt-8 inline-flex items-center gap-3 rounded-full bg-[#29483a] px-6 py-4 text-sm font-semibold text-[#f7f1e7] transition hover:bg-[#1d382c]"
            >
              Request university guidance <ArrowIcon />
            </Link>
          </div>

          <div className="space-y-4">
            {[
              {
                title: "Recognition and accreditation",
                text: "Check the legal status of the university and applicable programme approvals.",
              },
              {
                title: "Academic programmes",
                text: "Review curriculum, teaching structure, research facilities and programme outcomes.",
              },
              {
                title: "Admission eligibility",
                text: "Understand academic qualifications, entrance requirements and selection processes.",
              },
              {
                title: "Fees and student support",
                text: "Review tuition, additional costs, accommodation and available student services.",
              },
            ].map((item, index) => (
              <div
                key={item.title}
                className="flex gap-5 rounded-2xl border border-[#e5ddd1] bg-[#f8f4ec] p-5 sm:p-6"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#e3e9df] text-sm font-bold text-[#56715b]">
                  0{index + 1}
                </div>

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

      {/* COURSES CTA */}
      <section className="bg-[#dfe7dc]">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-16 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:px-12">
          <div className="max-w-2xl">
            <Eyebrow>Academic programmes</Eyebrow>

            <h2 className="text-3xl font-semibold leading-tight text-[#2b4234]">
              Find a programme that fits your ambitions.
            </h2>

            <p className="mt-4 text-sm leading-7 text-[#68786d]">
              Explore undergraduate, postgraduate, professional and
              international education pathways.
            </p>
          </div>

          <Link
            href="/courses"
            className="inline-flex shrink-0 items-center justify-center gap-3 rounded-full bg-[#29483a] px-7 py-4 text-sm font-semibold text-[#f7f1e7] transition hover:bg-[#1d382c]"
          >
            Explore courses <ArrowIcon />
          </Link>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-5xl px-5 py-20 sm:px-8 lg:py-24">
        <Eyebrow>Frequently asked questions</Eyebrow>

        <h2 className="mb-10 text-3xl font-semibold tracking-tight text-[#2d4037] sm:text-4xl">
          University discovery, explained.
        </h2>

        <div>
          {[
            {
              question: "What is the difference between central and state universities?",
              answer:
                "Central universities are established under central legislation, while state universities are established under state legislation. Their governance and funding structures can differ.",
            },
            {
              question: "What is a deemed-to-be university?",
              answer:
                "An institution may be declared a deemed-to-be university under Section 3 of the University Grants Commission Act, subject to applicable regulatory requirements.",
            },
            {
              question: "How can I verify university recognition?",
              answer:
                "Check the relevant official regulator and government records. For India, consult the University Grants Commission and the relevant professional regulatory authority where applicable.",
            },
            {
              question: "Can I explore international universities?",
              answer:
                "Yes. MedOrbits can provide guidance on international education pathways, institutional requirements and country-specific admission considerations.",
            },
            {
              question: "Does MedOrbits guarantee university admission?",
              answer:
                "No. Admission decisions are made by universities and relevant authorities based on their eligibility criteria, application procedures and available places.",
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
            This directory presents university categories and discovery
            pathways. It is not a verified live ranking or an exhaustive
            institutional register. University status, recognition, programme
            approvals, fees, eligibility and admission conditions must be
            verified with the relevant official authority and institution
            before applying. MedOrbits does not guarantee admission,
            scholarships or employment.
          </p>
        </div>
      </section>
    </main>
  );
}
