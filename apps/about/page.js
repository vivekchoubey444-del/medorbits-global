
/**
 * MedOrbits Global
 * File: /apps/about/page.js
 * Version: 1.0.0
 *
 * Page: About MedOrbits Global
 * Framework: Next.js App Router
 * Runtime: React Server Component
 *
 * Purpose:
 *   Present the MedOrbits Global identity, mission, vision,
 *   educational consultancy services, and student support model.
 *
 * Dependencies:
 *   Next.js
 *   React
 *
 * Design:
 *   Responsive
 *   Premium warm neutral palette
 *   Accessible semantic HTML
 *   No external UI dependencies
 */

import Link from 'next/link';

export const metadata = {
  title: 'About Us | MedOrbits Global',
  description:
    'Discover MedOrbits Global, an education consultancy supporting students with admission guidance, medical education pathways, career counselling, and recruitment assistance.',
  alternates: {
    canonical: '/about',
  },
  openGraph: {
    title: 'About MedOrbits Global',
    description:
      'Connecting students with educational opportunities, informed guidance, and career pathways.',
    type: 'website',
    url: '/about',
  },
};

const services = [
  {
    number: '01',
    title: 'Admission Guidance',
    description:
      'Structured guidance for students exploring higher education opportunities, eligibility requirements, application procedures, and admission timelines.',
    icon: '01',
  },
  {
    number: '02',
    title: 'Medical Education',
    description:
      'Information and counselling support for MBBS, BDS, AYUSH, nursing, and other healthcare education pathways.',
    icon: '02',
  },
  {
    number: '03',
    title: 'Career Counselling',
    description:
      'Practical guidance to help students understand academic choices, career options, professional pathways, and future opportunities.',
    icon: '03',
  },
  {
    number: '04',
    title: 'International Education',
    description:
      'Guidance for students exploring international education options, university requirements, documentation, and application processes.',
    icon: '04',
  },
  {
    number: '05',
    title: 'Job Assistance',
    description:
      'Career support, recruitment guidance, employment information, and assistance in identifying relevant professional opportunities.',
    icon: '05',
  },
  {
    number: '06',
    title: 'Institutional Support',
    description:
      'Coordination and information support for students, educational institutions, and other relevant stakeholders.',
    icon: '06',
  },
];

const principles = [
  {
    title: 'Transparency',
    description:
      'Clear communication about eligibility, procedures, documentation, and applicable costs.',
  },
  {
    title: 'Student First',
    description:
      'Understanding individual academic goals and helping students make informed decisions.',
  },
  {
    title: 'Responsible Guidance',
    description:
      'Providing information based on applicable rules, official notifications, and verified institutional requirements.',
  },
  {
    title: 'Career Focus',
    description:
      'Supporting students beyond admission through career awareness and employment guidance.',
  },
];

const journey = [
  {
    step: '01',
    title: 'Understand',
    description:
      'We begin by understanding the student’s academic background, interests, eligibility, and objectives.',
  },
  {
    step: '02',
    title: 'Explore',
    description:
      'We help identify relevant courses, institutions, admission routes, and available opportunities.',
  },
  {
    step: '03',
    title: 'Prepare',
    description:
      'We provide guidance on documentation, application procedures, important dates, and requirements.',
  },
  {
    step: '04',
    title: 'Progress',
    description:
      'We continue to support students with admission-related information and future career guidance.',
  },
];

function SectionEyebrow({ children }) {
  return (
    <p className="mb-4 text-xs font-bold uppercase tracking-[0.24em] text-[#8b5b5c]">
      {children}
    </p>
  );
}

function SectionHeading({ eyebrow, title, description }) {
  return (
    <div className="mx-auto mb-12 max-w-3xl text-center">
      <SectionEyebrow>{eyebrow}</SectionEyebrow>
      <h2 className="text-3xl font-semibold leading-tight tracking-tight text-[#292c29] sm:text-4xl lg:text-5xl">
        {title}
      </h2>
      {description ? (
        <p className="mx-auto mt-5 max-w-2xl text-base leading-8 text-[#686a63]">
          {description}
        </p>
      ) : null}
    </div>
  );
}

function ArrowIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className="h-4 w-4"
    >
      <path
        d="M5 12h14M13 5l7 7-7 7"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CompassArtwork() {
  return (
    <svg
      viewBox="0 0 480 480"
      role="img"
      aria-label="Abstract compass illustration representing educational direction and opportunities"
      className="h-full w-full"
      fill="none"
    >
      <circle
        cx="240"
        cy="240"
        r="196"
        stroke="#b9a78d"
        strokeOpacity=".42"
        strokeWidth="1.5"
      />
      <circle
        cx="240"
        cy="240"
        r="155"
        stroke="#b9a78d"
        strokeOpacity=".55"
        strokeDasharray="5 9"
      />
      <circle
        cx="240"
        cy="240"
        r="111"
        fill="#e8dfce"
        fillOpacity=".8"
      />
      <path
        d="M240 91L272 208L389 240L272 272L240 389L208 272L91 240L208 208L240 91Z"
        fill="#762f3b"
      />
      <path
        d="M240 129L258 222L351 240L258 258L240 351L222 258L129 240L222 222L240 129Z"
        fill="#d4b98f"
      />
      <circle cx="240" cy="240" r="27" fill="#f2eadb" />
      <circle cx="240" cy="240" r="9" fill="#762f3b" />
      <path
        d="M240 29V60M240 420V451M29 240H60M420 240H451"
        stroke="#8d7759"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <text
        x="240"
        y="20"
        textAnchor="middle"
        fill="#765d48"
        fontSize="11"
        fontWeight="700"
        letterSpacing="3"
      >
        NORTH
      </text>
      <text
        x="240"
        y="474"
        textAnchor="middle"
        fill="#765d48"
        fontSize="11"
        fontWeight="700"
        letterSpacing="3"
      >
        DIRECTION
      </text>
    </svg>
  );
}

export default function AboutPage() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#f3efe7] text-[#292c29]">

      {/* HERO */}

      <section className="relative isolate bg-gradient-to-br from-[#eee3d8] via-[#e9e5da] to-[#dfe6dc]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 top-0 h-96 w-96 rounded-full bg-[#c8b69a]/20 blur-3xl"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-36 -left-24 h-96 w-96 rounded-full bg-[#8c5a62]/10 blur-3xl"
        />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-6 py-20 sm:px-10 sm:py-24 lg:grid-cols-[1.1fr_.9fr] lg:px-12 lg:py-28">

          <div>
            <div className="mb-8 inline-flex items-center gap-3 rounded-full border border-[#8b7762]/30 bg-[#f5eee3]/60 px-5 py-2.5">
              <span className="h-2 w-2 rounded-full bg-[#8a3d48]" />
              <span className="text-xs font-bold uppercase tracking-[0.19em] text-[#66574b]">
                About MedOrbits Global
              </span>
            </div>

            <h1 className="max-w-3xl text-4xl font-semibold leading-[1.12] tracking-tight text-[#292b28] sm:text-5xl lg:text-7xl">
              Every ambition deserves
              <span className="block font-serif italic font-normal text-[#813d48]">
                the right direction.
              </span>
            </h1>

            <p className="mt-7 max-w-2xl text-base leading-8 text-[#62645d] sm:text-lg">
              MedOrbits Global is an education and career guidance
              consultancy focused on helping students explore
              opportunities, understand admission pathways, and
              make informed decisions about their future.
            </p>

            <div className="mt-10 flex flex-wrap gap-4">
              <Link
                href="/request-guidance"
                className="inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-[#763541] px-7 py-3 text-sm font-semibold text-[#fff8ef] shadow-lg shadow-[#763541]/15 transition hover:-translate-y-0.5 hover:bg-[#612b35] focus:outline-none focus:ring-2 focus:ring-[#763541] focus:ring-offset-2"
              >
                Request Guidance
                <ArrowIcon />
              </Link>

              <Link
                href="/courses"
                className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#796d5d]/35 bg-[#f6f0e6]/55 px-7 py-3 text-sm font-semibold text-[#4e4d43] transition hover:bg-[#f8f2e9] focus:outline-none focus:ring-2 focus:ring-[#763541] focus:ring-offset-2"
              >
                Explore Courses
              </Link>
            </div>

            <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-4 border-t border-[#9d8d78]/30 pt-7">
              <div>
                <p className="text-sm font-semibold text-[#393a34]">
                  Education
                </p>
                <p className="mt-1 text-xs text-[#77756b]">
                  Informed academic choices
                </p>
              </div>

              <div className="hidden h-9 w-px bg-[#9d8d78]/40 sm:block" />

              <div>
                <p className="text-sm font-semibold text-[#393a34]">
                  Guidance
                </p>
                <p className="mt-1 text-xs text-[#77756b]">
                  Structured admission support
                </p>
              </div>

              <div className="hidden h-9 w-px bg-[#9d8d78]/40 sm:block" />

              <div>
                <p className="text-sm font-semibold text-[#393a34]">
                  Careers
                </p>
                <p className="mt-1 text-xs text-[#77756b]">
                  Future-focused assistance
                </p>
              </div>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[490px]">
            <div className="absolute inset-5 rotate-6 rounded-[2.5rem] border border-[#947d61]/25 bg-[#e2d5c1]/30" />

            <div className="relative rounded-[2.5rem] border border-[#a4937b]/25 bg-gradient-to-br from-[#f3ebdf] to-[#dce1d4] p-6 shadow-2xl shadow-[#6a5947]/10 sm:p-10">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-[0.22em] text-[#6d5a49]">
                  Find Your Direction
                </span>
                <span className="rounded-full bg-[#e9d8c6] px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#763541]">
                  MO Global
                </span>
              </div>

              <div className="aspect-square">
                <CompassArtwork />
              </div>

              <div className="mt-3 rounded-2xl border border-[#9c896e]/20 bg-[#f3ecdf]/75 p-5">
                <p className="font-serif text-2xl italic text-[#713943]">
                  Explore. Prepare. Progress.
                </p>
                <p className="mt-2 text-xs leading-6 text-[#716c60]">
                  Your journey begins with understanding the
                  opportunities ahead.
                </p>
              </div>
            </div>

            <div className="absolute -bottom-5 -left-4 rounded-2xl border border-[#c2b39e]/50 bg-[#eee5d7] px-5 py-4 shadow-xl shadow-[#5d5140]/10 sm:-left-10">
              <p className="text-xs font-bold uppercase tracking-wider text-[#806c55]">
                Our Approach
              </p>
              <p className="mt-1 text-sm font-semibold text-[#3e4039]">
                Guidance with clarity
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* INTRODUCTION */}

      <section className="bg-[#f6f1e8] px-6 py-20 sm:px-10 lg:px-12 lg:py-28">
        <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-2 lg:items-center">

          <div>
            <SectionEyebrow>Who We Are</SectionEyebrow>

            <h2 className="max-w-xl text-3xl font-semibold leading-tight tracking-tight text-[#30332e] sm:text-4xl lg:text-5xl">
              A guidance partner for educational and professional journeys.
            </h2>

            <div className="mt-7 space-y-5 text-base leading-8 text-[#696a62]">
              <p>
                Choosing the right course, institution, or career
                direction is an important decision. Students often
                need reliable information to understand eligibility,
                admission procedures, documentation, and the
                opportunities available to them.
              </p>

              <p>
                MedOrbits Global aims to simplify this process
                through structured information, individual guidance,
                and support throughout relevant stages of the
                educational journey.
              </p>

              <p>
                Our work covers educational counselling, medical
                education pathways, domestic and international
                opportunities, career guidance, and employment
                assistance.
              </p>
            </div>

            <Link
              href="/contact"
              className="mt-8 inline-flex items-center gap-3 text-sm font-bold text-[#803d49] transition hover:gap-5"
            >
              Connect with our team
              <ArrowIcon />
            </Link>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="rounded-3xl border border-[#c9bda9]/50 bg-gradient-to-br from-[#eaded0] to-[#e7dfd0] p-8">
              <span className="text-3xl font-serif text-[#853e4b]">
                01
              </span>
              <h3 className="mt-8 text-xl font-semibold text-[#35362f]">
                Understand
              </h3>
              <p className="mt-3 text-sm leading-7 text-[#69675d]">
                Understand academic goals, requirements, and
                individual aspirations.
              </p>
            </div>

            <div className="mt-0 rounded-3xl border border-[#b9c4b1]/50 bg-gradient-to-br from-[#dfe6da] to-[#e9e9dc] p-8 sm:mt-10">
              <span className="text-3xl font-serif text-[#62785d]">
                02
              </span>
              <h3 className="mt-8 text-xl font-semibold text-[#35362f]">
                Discover
              </h3>
              <p className="mt-3 text-sm leading-7 text-[#69675d]">
                Explore suitable courses, institutions, and
                professional opportunities.
              </p>
            </div>

            <div className="rounded-3xl border border-[#c8b9a8]/50 bg-gradient-to-br from-[#e8ddd6] to-[#e6d8d4] p-8">
              <span className="text-3xl font-serif text-[#853e4b]">
                03
              </span>
              <h3 className="mt-8 text-xl font-semibold text-[#35362f]">
                Prepare
              </h3>
              <p className="mt-3 text-sm leading-7 text-[#69675d]">
                Navigate documentation, applications, and
                admission requirements.
              </p>
            </div>

            <div className="mt-0 rounded-3xl border border-[#c5bda9]/50 bg-gradient-to-br from-[#e8e1ce] to-[#e9e6d9] p-8 sm:mt-10">
              <span className="text-3xl font-serif text-[#8b704d]">
                04
              </span>
              <h3 className="mt-8 text-xl font-semibold text-[#35362f]">
                Progress
              </h3>
              <p className="mt-3 text-sm leading-7 text-[#69675d]">
                Continue building academic knowledge and
                professional direction.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* MISSION AND VISION */}

      <section className="bg-gradient-to-br from-[#e5e4d9] via-[#e8e0d5] to-[#e5d8d2] px-6 py-20 sm:px-10 lg:px-12 lg:py-28">
        <div className="mx-auto max-w-7xl">

          <SectionHeading
            eyebrow="Our Purpose"
            title="What drives our work"
            description="Our purpose is rooted in making educational information easier to understand and helping individuals approach important decisions with greater clarity."
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <article className="rounded-[2rem] border border-[#a9977e]/25 bg-[#f0e9dc]/80 p-8 sm:p-12">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#783b46] text-xl text-[#f8efe3]">
                ◎
              </span>

              <p className="mt-8 text-xs font-bold uppercase tracking-[0.2em] text-[#8a5b5c]">
                Our Mission
              </p>

              <h3 className="mt-4 text-3xl font-semibold leading-tight text-[#30312c]">
                Make informed educational decisions more accessible.
              </h3>

              <p className="mt-5 text-sm leading-8 text-[#68685f]">
                To provide structured educational information,
                responsible counselling, and practical support
                that helps students understand their options,
                prepare for admissions, and explore meaningful
                professional pathways.
              </p>
            </article>

            <article className="rounded-[2rem] border border-[#9eaa99]/35 bg-[#e4e9de]/85 p-8 sm:p-12">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#68795f] text-xl text-[#f5f2e7]">
                ◈
              </span>

              <p className="mt-8 text-xs font-bold uppercase tracking-[0.2em] text-[#68795f]">
                Our Vision
              </p>

              <h3 className="mt-4 text-3xl font-semibold leading-tight text-[#30312c]">
                Build a more informed and opportunity-aware future.
              </h3>

              <p className="mt-5 text-sm leading-8 text-[#68685f]">
                To develop a trusted education and career guidance
                platform that connects students with relevant
                information, institutions, and professional
                opportunities through responsible support.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* SERVICES */}

      <section className="bg-[#f2eee5] px-6 py-20 sm:px-10 lg:px-12 lg:py-28">
        <div className="mx-auto max-w-7xl">

          <SectionHeading
            eyebrow="What We Do"
            title="Guidance across every important stage"
            description="Explore our areas of support, designed to help students navigate educational decisions and professional opportunities."
          />

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => (
              <article
                key={service.number}
                className="group rounded-3xl border border-[#c9bdac]/45 bg-gradient-to-br from-[#f3eadc] to-[#eae8dc] p-7 transition duration-300 hover:-translate-y-1 hover:border-[#9b7c71]/50 hover:shadow-xl hover:shadow-[#675744]/10"
              >
                <div className="flex items-center justify-between">
                  <span className="font-serif text-3xl text-[#85404c]">
                    {service.number}
                  </span>

                  <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#aa9680]/40 text-xs font-semibold text-[#8a5e5a] transition group-hover:bg-[#763541] group-hover:text-[#fff4e9]">
                    {service.icon}
                  </span>
                </div>

                <h3 className="mt-8 text-xl font-semibold text-[#34352f]">
                  {service.title}
                </h3>

                <p className="mt-4 text-sm leading-7 text-[#6c6b62]">
                  {service.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* JOURNEY */}

      <section className="bg-gradient-to-br from-[#e8e1d5] to-[#e1e7dd] px-6 py-20 sm:px-10 lg:px-12 lg:py-28">
        <div className="mx-auto max-w-7xl">

          <SectionHeading
            eyebrow="How We Work"
            title="A structured approach to your journey"
            description="From understanding your goals to exploring opportunities, we aim to make the process easier to navigate."
          />

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {journey.map((item, index) => (
              <article
                key={item.step}
                className="relative rounded-3xl border border-[#b5b5a2]/35 bg-[#f1ecdf]/75 p-7"
              >
                <div className="flex items-center justify-between">
                  <span className="text-4xl font-serif text-[#803e49]">
                    {item.step}
                  </span>

                  {index !== journey.length - 1 ? (
                    <span className="hidden text-[#a58d71] lg:block">
                      →
                    </span>
                  ) : null}
                </div>

                <h3 className="mt-8 text-xl font-semibold text-[#34352f]">
                  {item.title}
                </h3>

                <p className="mt-3 text-sm leading-7 text-[#6c6b62]">
                  {item.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* VALUES */}

      <section className="bg-[#f5efe5] px-6 py-20 sm:px-10 lg:px-12 lg:py-28">
        <div className="mx-auto max-w-7xl">

          <div className="grid gap-14 lg:grid-cols-[.85fr_1.15fr] lg:items-start">

            <div>
              <SectionEyebrow>Our Values</SectionEyebrow>

              <h2 className="text-3xl font-semibold leading-tight tracking-tight text-[#30322d] sm:text-4xl lg:text-5xl">
                Principles that shape our approach.
              </h2>

              <p className="mt-6 text-base leading-8 text-[#6a6b62]">
                Educational decisions deserve accurate information,
                realistic expectations, and responsible guidance.
                These principles inform how we communicate and
                support students.
              </p>
            </div>

            <div className="divide-y divide-[#c8bba8]/55 border-y border-[#c8bba8]/55">
              {principles.map((principle, index) => (
                <article
                  key={principle.title}
                  className="grid gap-3 py-7 sm:grid-cols-[60px_1fr]"
                >
                  <span className="font-serif text-xl text-[#89505a]">
                    0{index + 1}
                  </span>

                  <div>
                    <h3 className="text-lg font-semibold text-[#34352f]">
                      {principle.title}
                    </h3>

                    <p className="mt-2 text-sm leading-7 text-[#6d6c63]">
                      {principle.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* IMPORTANT INFORMATION */}

      <section className="bg-[#e9e3d8] px-6 py-16 sm:px-10 lg:px-12">
        <div className="mx-auto max-w-5xl rounded-3xl border border-[#c3b49f]/45 bg-[#f0eadd]/80 p-7 sm:p-10">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#86505a]">
            Important Information
          </p>

          <h2 className="mt-4 text-2xl font-semibold text-[#34352f]">
            Informed decisions. Clear expectations.
          </h2>

          <p className="mt-4 text-sm leading-8 text-[#6a6a61]">
            MedOrbits Global provides educational information,
            consultancy, and guidance services. Admission decisions,
            eligibility, seat allocation, fee structures, scholarships,
            licensing, and employment are determined by the relevant
            universities, regulatory authorities, institutions, and
            employers. Students should verify applicable requirements
            through official sources before making financial or
            academic commitments. No admission, scholarship,
            employment, or examination outcome is guaranteed.
          </p>
        </div>
      </section>

      {/* CTA */}

      <section className="relative isolate overflow-hidden bg-gradient-to-br from-[#62313a] via-[#783b46] to-[#4d3435] px-6 py-20 text-[#fbf2e7] sm:px-10 lg:px-12 lg:py-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-40 h-96 w-96 rounded-full border border-[#e7cbb0]/15"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-48 left-1/3 h-96 w-96 rounded-full border border-[#e7cbb0]/15"
        />

        <div className="relative mx-auto flex max-w-7xl flex-col items-start justify-between gap-10 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#e4c7a6]">
              Begin Your Next Chapter
            </p>

            <h2 className="mt-5 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
              Let&apos;s explore the possibilities ahead.
            </h2>

            <p className="mt-5 max-w-xl text-sm leading-8 text-[#e6d8cb]">
              Connect with MedOrbits Global for information and
              guidance related to your educational and professional
              goals.
            </p>
          </div>

          <div className="flex w-full flex-wrap gap-4 lg:w-auto">
            <Link
              href="/request-guidance"
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-3 rounded-full bg-[#f1e6d6] px-7 py-3 text-sm font-bold text-[#65333c] transition hover:bg-white focus:outline-none focus:ring-2 focus:ring-[#f1e6d6] focus:ring-offset-2 focus:ring-offset-[#62313a] sm:flex-none"
            >
              Request Guidance
              <ArrowIcon />
            </Link>

            <Link
              href="/contact"
              className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full border border-[#e8d1ba]/50 px-7 py-3 text-sm font-semibold text-[#fff4e9] transition hover:bg-[#ffffff]/10 focus:outline-none focus:ring-2 focus:ring-[#f1e6d6] focus:ring-offset-2 focus:ring-offset-[#62313a] sm:flex-none"
            >
              Contact Us
            </Link>
          </div>
        </div>
      </section>

    </main>
  );
}
