
/**
 * MedOrbits Global
 * File: /apps/admissions/page.js
 * Version: 1.0.0
 *
 * Page: Admissions
 * Framework: Next.js App Router
 * Runtime: React Server Component
 *
 * Purpose:
 *   Present admission guidance services, educational pathways,
 *   eligibility information, application support, and counselling.
 *
 * Dependencies:
 *   Next.js
 *   React
 *
 * Design:
 *   Responsive premium interface
 *   Warm champagne / maroon / sage palette
 *   Accessible semantic HTML
 *   Server-side rendering
 */

import Link from 'next/link';

export const metadata = {
  title: 'Admissions | MedOrbits Global',
  description:
    'Explore admission guidance for MBBS, BDS, AYUSH, nursing, paramedical, and other higher education pathways with MedOrbits Global.',
  alternates: {
    canonical: '/admissions',
  },
  openGraph: {
    title: 'Admissions | MedOrbits Global',
    description:
      'Explore educational pathways, admission requirements, counselling, and application guidance.',
    type: 'website',
    url: '/admissions',
  },
};

const admissionCategories = [
  {
    id: 'medical',
    number: '01',
    title: 'Medical Education',
    subtitle: 'Undergraduate medical programmes',
    description:
      'Explore medical education pathways, entrance examination requirements, counselling procedures, and institutional admission information.',
    courses: ['MBBS', 'BDS', 'BAMS', 'BHMS', 'BUMS', 'BSMS'],
    href: '/courses/medical',
    tone: 'maroon',
  },
  {
    id: 'nursing',
    number: '02',
    title: 'Nursing & Healthcare',
    subtitle: 'Professional healthcare education',
    description:
      'Understand nursing and healthcare programmes, academic eligibility, course structures, and application requirements.',
    courses: ['B.Sc Nursing', 'GNM', 'ANM', 'Post Basic B.Sc Nursing'],
    href: '/courses/nursing',
    tone: 'sage',
  },
  {
    id: 'paramedical',
    number: '03',
    title: 'Paramedical Sciences',
    subtitle: 'Allied health education',
    description:
      'Explore allied health and paramedical courses that prepare students for technical and clinical support careers.',
    courses: [
      'Medical Laboratory Technology',
      'Radiology',
      'Operation Theatre Technology',
      'Physiotherapy',
    ],
    href: '/courses/paramedical',
    tone: 'sand',
  },
  {
    id: 'international',
    number: '04',
    title: 'International Education',
    subtitle: 'Study opportunities abroad',
    description:
      'Explore international universities, admission criteria, documentation, language requirements, and application processes.',
    courses: [
      'MBBS Abroad',
      'Bachelors Programmes',
      'Masters Programmes',
      'Professional Courses',
    ],
    href: '/courses/international',
    tone: 'lavender',
  },
  {
    id: 'higher',
    number: '05',
    title: 'Higher Education',
    subtitle: 'Academic and professional programmes',
    description:
      'Discover undergraduate and postgraduate programmes across academic and professional disciplines.',
    courses: [
      'BBA',
      'BCA',
      'B.Sc',
      'B.Com',
      'MBA',
      'MCA',
      'M.Sc',
    ],
    href: '/courses/higher-education',
    tone: 'peach',
  },
  {
    id: 'career',
    number: '06',
    title: 'Career & Professional Pathways',
    subtitle: 'Beyond academic admissions',
    description:
      'Get information about professional development, career planning, recruitment services, and employment assistance.',
    courses: [
      'Career Counselling',
      'Job Assistance',
      'Recruitment Support',
      'Professional Development',
    ],
    href: '/career',
    tone: 'blue',
  },
];

const admissionSteps = [
  {
    number: '01',
    title: 'Submit an Enquiry',
    description:
      'Share your academic background, preferred course, and educational objectives.',
  },
  {
    number: '02',
    title: 'Eligibility Assessment',
    description:
      'Understand the relevant eligibility requirements, entrance examinations, and admission routes.',
  },
  {
    number: '03',
    title: 'Explore Institutions',
    description:
      'Review relevant institutions, programme details, admission notifications, and applicable fees.',
  },
  {
    number: '04',
    title: 'Prepare Documents',
    description:
      'Organise academic certificates, identity documents, entrance examination records, and other required paperwork.',
  },
  {
    number: '05',
    title: 'Application Guidance',
    description:
      'Receive guidance on application procedures, counselling registration, deadlines, and relevant next steps.',
  },
];

const supportItems = [
  {
    title: 'Course Selection',
    description:
      'Understand programme options based on your academic background and interests.',
  },
  {
    title: 'Eligibility Guidance',
    description:
      'Review qualification requirements, entrance examinations, and applicable admission criteria.',
  },
  {
    title: 'College Information',
    description:
      'Explore institutional information, available programmes, fee structures, and admission notifications.',
  },
  {
    title: 'Documentation',
    description:
      'Understand the documents generally required during application and counselling.',
  },
  {
    title: 'Counselling Support',
    description:
      'Get assistance understanding registration, choice filling, allotment, and reporting procedures.',
  },
  {
    title: 'Career Planning',
    description:
      'Explore further education, professional pathways, and career assistance.',
  },
];

const frequentlyAskedQuestions = [
  {
    question: 'Does MedOrbits Global provide admission guidance?',
    answer:
      'Yes. MedOrbits Global provides educational information and consultancy guidance covering course selection, eligibility, institutional information, documentation, and admission procedures.',
  },
  {
    question: 'Can I get guidance for MBBS admission?',
    answer:
      'Students can request guidance about MBBS admission pathways, NEET requirements, counselling procedures, institutional information, and applicable eligibility criteria.',
  },
  {
    question: 'Do I need to qualify an entrance examination?',
    answer:
      'Entrance examination requirements depend on the programme, institution, admission route, and applicable regulatory rules. Students should verify the latest official notification for their chosen course.',
  },
  {
    question: 'Can I apply for courses outside India?',
    answer:
      'Students can explore international education opportunities and request information about university requirements, documentation, application procedures, and relevant regulatory considerations.',
  },
  {
    question: 'Does MedOrbits guarantee admission?',
    answer:
      'No. Admission decisions and seat allocation are determined by the relevant universities, counselling authorities, institutions, and regulatory bodies. No admission outcome is guaranteed.',
  },
  {
    question: 'Can I receive career and employment assistance?',
    answer:
      'Career counselling, recruitment guidance, professional development information, and employment assistance are among the support areas offered by MedOrbits Global.',
  },
];

function Eyebrow({ children }) {
  return (
    <p className="mb-4 text-xs font-bold uppercase tracking-[0.23em] text-[#8a5059]">
      {children}
    </p>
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

function AdmissionCard({ item }) {
  const tones = {
    maroon: 'from-[#efe0d8] to-[#e8ddd1] text-[#813e49]',
    sage: 'from-[#dfe7d9] to-[#e8e8dc] text-[#64785e]',
    sand: 'from-[#eee4d0] to-[#e8e1d2] text-[#88704d]',
    lavender: 'from-[#e7e1ec] to-[#e8e5e9] text-[#766182]',
    peach: 'from-[#f0e0d5] to-[#eee3d8] text-[#96634e]',
    blue: 'from-[#dce6e8] to-[#e5e8e1] text-[#5c7580]',
  };

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-[1.8rem] border border-[#c9bca9]/45 bg-gradient-to-br from-[#f4ede2] to-[#eae6da] transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-[#655541]/10">
      <div
        className={`flex min-h-36 items-start justify-between bg-gradient-to-br p-7 ${tones[item.tone]}`}
      >
        <div>
          <span className="text-4xl font-serif">
            {item.number}
          </span>
          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em]">
            {item.subtitle}
          </p>
        </div>

        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-current/25 text-sm">
          ↗
        </span>
      </div>

      <div className="flex flex-1 flex-col p-7">
        <h3 className="text-xl font-semibold text-[#33352f]">
          {item.title}
        </h3>

        <p className="mt-4 text-sm leading-7 text-[#6a6a61]">
          {item.description}
        </p>

        <div className="mt-6 flex flex-wrap gap-2">
          {item.courses.map((course) => (
            <span
              key={course}
              className="rounded-full border border-[#c8bba8]/60 bg-[#eee8dc] px-3 py-1.5 text-xs text-[#605f56]"
            >
              {course}
            </span>
          ))}
        </div>

        <div className="mt-auto pt-8">
          <Link
            href={item.href}
            className="inline-flex items-center gap-3 text-sm font-bold text-[#813e49] transition group-hover:gap-5"
          >
            Explore programmes
            <ArrowIcon />
          </Link>
        </div>
      </div>
    </article>
  );
}

function FAQItem({ item }) {
  return (
    <details className="group border-b border-[#c7bba9]/55 py-6">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-5 text-left">
        <span className="text-base font-semibold text-[#383932]">
          {item.question}
        </span>

        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#b9a58d]/50 text-[#813e49] transition group-open:rotate-45"
        >
          +
        </span>
      </summary>

      <p className="max-w-3xl pt-4 text-sm leading-8 text-[#6b6a61]">
        {item.answer}
      </p>
    </details>
  );
}

export default function AdmissionsPage() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#f2eee5] text-[#30322d]">

      {/* HERO */}

      <section className="relative isolate bg-gradient-to-br from-[#eee2d5] via-[#e8e4d9] to-[#dfe6db]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-36 -top-24 h-[30rem] w-[30rem] rounded-full bg-[#9b6b67]/10 blur-3xl"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-32 h-[28rem] w-[28rem] rounded-full bg-[#8c9a7d]/15 blur-3xl"
        />

        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-6 py-20 sm:px-10 sm:py-24 lg:grid-cols-[1.1fr_.9fr] lg:px-12 lg:py-28">

          <div>
            <div className="mb-8 inline-flex items-center gap-3 rounded-full border border-[#927e68]/30 bg-[#f5ede1]/65 px-5 py-2.5">
              <span className="h-2 w-2 rounded-full bg-[#813e49]" />
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#6d594a]">
                MedOrbits Global Admissions
              </span>
            </div>

            <h1 className="max-w-3xl text-4xl font-semibold leading-[1.12] tracking-tight text-[#292c28] sm:text-5xl lg:text-7xl">
              Your education.
              <span className="block font-serif italic font-normal text-[#813d48]">
                Your opportunities.
              </span>
              <span className="block">
                Your next chapter.
              </span>
            </h1>

            <p className="mt-7 max-w-2xl text-base leading-8 text-[#64665e] sm:text-lg">
              Explore educational pathways, understand admission
              requirements, discover institutions, and receive
              structured guidance throughout your academic journey.
            </p>

            <div className="mt-10 flex flex-wrap gap-4">
              <Link
                href="/request-guidance"
                className="inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-[#783843] px-7 py-3 text-sm font-semibold text-[#fff6ec] shadow-lg shadow-[#783843]/15 transition hover:-translate-y-0.5 hover:bg-[#622d37] focus:outline-none focus:ring-2 focus:ring-[#783843] focus:ring-offset-2"
              >
                Start Your Admission Enquiry
                <ArrowIcon />
              </Link>

              <Link
                href="/courses"
                className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#887a67]/40 bg-[#f4ede2]/60 px-7 py-3 text-sm font-semibold text-[#504f46] transition hover:bg-[#f8f2e9] focus:outline-none focus:ring-2 focus:ring-[#783843] focus:ring-offset-2"
              >
                Browse Courses
              </Link>
            </div>

            <div className="mt-12 border-t border-[#9c8b77]/30 pt-7">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#80715e]">
                Explore educational pathways
              </p>

              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-3 text-sm font-medium text-[#575950]">
                <span>Medical</span>
                <span>•</span>
                <span>Nursing</span>
                <span>•</span>
                <span>Paramedical</span>
                <span>•</span>
                <span>International</span>
                <span>•</span>
                <span>Higher Education</span>
              </div>
            </div>
          </div>

          {/* HERO VISUAL */}

          <div className="relative mx-auto w-full max-w-[490px]">
            <div className="absolute inset-5 rotate-6 rounded-[2.5rem] border border-[#aa987d]/30 bg-[#dcd1bd]/30" />

            <div className="relative rounded-[2.5rem] border border-[#a9977d]/25 bg-gradient-to-br from-[#f4eadc] to-[#dce3d7] p-6 shadow-2xl shadow-[#655744]/10 sm:p-9">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-[0.19em] text-[#705c49]">
                  Admission Pathways
                </span>

                <span className="rounded-full bg-[#e8d7c5] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#783843]">
                  Explore
                </span>
              </div>

              <div className="relative mx-auto my-9 flex aspect-square max-w-[330px] items-center justify-center">
                <div className="absolute inset-4 rounded-full border border-[#a48f71]/40" />
                <div className="absolute inset-10 rounded-full border border-dashed border-[#a48f71]/50" />
                <div className="absolute inset-[4.5rem] rounded-full bg-gradient-to-br from-[#e5d6c3] to-[#d9e1d5]" />

                <div className="relative flex h-36 w-36 flex-col items-center justify-center rounded-full border border-[#a18d73]/45 bg-[#f2e9dc] shadow-xl">
                  <span className="font-serif text-4xl font-semibold text-[#783843]">
                    MO
                  </span>
                  <span className="mt-2 text-[9px] font-bold uppercase tracking-[0.18em] text-[#71604f]">
                    Global
                  </span>
                </div>

                {[
                  { label: 'MBBS', top: '2%', left: '40%' },
                  { label: 'BDS', top: '40%', right: '0%' },
                  { label: 'BAMS', bottom: '4%', left: '40%' },
                  { label: 'B.Sc', top: '40%', left: '0%' },
                ].map((item) => (
                  <span
                    key={item.label}
                    className="absolute rounded-full border border-[#b5a287]/50 bg-[#f2e9dc] px-4 py-2 text-xs font-bold text-[#783843] shadow-md"
                    style={{
                      top: item.top,
                      left: item.left,
                      right: item.right,
                      bottom: item.bottom,
                    }}
                  >
                    {item.label}
                  </span>
                ))}
              </div>

              <div className="rounded-2xl border border-[#aa967c]/25 bg-[#f2ecdf]/80 p-5">
                <p className="font-serif text-2xl italic text-[#783843]">
                  Discover your pathway.
                </p>
                <p className="mt-2 text-xs leading-6 text-[#716d62]">
                  Understand your choices before taking your next
                  academic step.
                </p>
              </div>
            </div>

            <div className="absolute -bottom-5 -left-4 rounded-2xl border border-[#c4b59f]/50 bg-[#f0e7d9] px-5 py-4 shadow-xl shadow-[#625543]/10 sm:-left-9">
              <p className="text-xs font-bold uppercase tracking-wider text-[#866d55]">
                Student Support
              </p>
              <p className="mt-1 text-sm font-semibold text-[#373831]">
                Guidance through the process
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ADMISSION CATEGORY INTRO */}

      <section className="bg-[#f5f0e7] px-6 py-20 sm:px-10 lg:px-12 lg:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-10 lg:grid-cols-[.85fr_1.15fr] lg:items-end">
            <div>
              <Eyebrow>Find Your Programme</Eyebrow>

              <h2 className="text-3xl font-semibold leading-tight tracking-tight text-[#30322d] sm:text-4xl lg:text-5xl">
                Different ambitions.
                <span className="block font-serif italic font-normal text-[#813e49]">
                  Multiple pathways.
                </span>
              </h2>
            </div>

            <p className="max-w-2xl text-base leading-8 text-[#686960]">
              Whether you are planning a medical career, exploring
              healthcare education, considering international
              universities, or choosing a professional degree,
              explore the available programme categories.
            </p>
          </div>
        </div>
      </section>

      {/* COURSE CATEGORIES */}

      <section className="bg-[#f5f0e7] px-6 pb-20 sm:px-10 lg:px-12 lg:pb-28">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {admissionCategories.map((item) => (
              <AdmissionCard
                key={item.id}
                item={item}
              />
            ))}
          </div>
        </div>
      </section>

      {/* ADMISSION PROCESS */}

      <section className="bg-gradient-to-br from-[#e9e1d5] via-[#e7e4d8] to-[#e1e7dc] px-6 py-20 sm:px-10 lg:px-12 lg:py-28">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto mb-14 max-w-3xl text-center">
            <Eyebrow>Admission Process</Eyebrow>

            <h2 className="text-3xl font-semibold tracking-tight text-[#30322d] sm:text-4xl lg:text-5xl">
              From enquiry to informed application.
            </h2>

            <p className="mt-5 text-base leading-8 text-[#686a61]">
              Understand the general stages involved in exploring
              and preparing for an educational admission.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {admissionSteps.map((step, index) => (
              <article
                key={step.number}
                className="relative rounded-3xl border border-[#b9b39f]/40 bg-[#f0eadf]/80 p-6"
              >
                <span className="font-serif text-4xl text-[#813e49]">
                  {step.number}
                </span>

                {index !== admissionSteps.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className="absolute right-6 top-9 hidden text-[#9e8a6f] lg:block"
                  >
                    →
                  </span>
                ) : null}

                <h3 className="mt-7 text-lg font-semibold text-[#34352f]">
                  {step.title}
                </h3>

                <p className="mt-3 text-sm leading-7 text-[#6c6b62]">
                  {step.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* SUPPORT SERVICES */}

      <section className="bg-[#f2eee5] px-6 py-20 sm:px-10 lg:px-12 lg:py-28">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-14 lg:grid-cols-[.85fr_1.15fr]">
            <div>
              <Eyebrow>How We Support You</Eyebrow>

              <h2 className="text-3xl font-semibold leading-tight tracking-tight text-[#30322d] sm:text-4xl lg:text-5xl">
                More than course information.
              </h2>

              <p className="mt-6 text-base leading-8 text-[#696a62]">
                An admission journey involves multiple decisions.
                Our guidance services help students understand
                relevant procedures, available information, and
                the next steps in their academic planning.
              </p>

              <Link
                href="/request-guidance"
                className="mt-8 inline-flex items-center gap-3 rounded-full bg-[#783843] px-6 py-3 text-sm font-semibold text-[#fff5e9] transition hover:bg-[#612d37]"
              >
                Request Personal Guidance
                <ArrowIcon />
              </Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {supportItems.map((item, index) => (
                <article
                  key={item.title}
                  className="rounded-2xl border border-[#c9bdac]/45 bg-gradient-to-br from-[#eee6d9] to-[#e9e7dc] p-6"
                >
                  <span className="text-sm font-bold text-[#8a4b55]">
                    0{index + 1}
                  </span>

                  <h3 className="mt-5 text-lg font-semibold text-[#34352f]">
                    {item.title}
                  </h3>

                  <p className="mt-3 text-sm leading-7 text-[#6b6a61]">
                    {item.description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* MEDICAL ADMISSIONS FEATURE */}

      <section className="bg-gradient-to-br from-[#e9ddd4] to-[#e7e5d9] px-6 py-20 sm:px-10 lg:px-12 lg:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[1.1fr_.9fr]">
          <div>
            <Eyebrow>Medical Admissions</Eyebrow>

            <h2 className="max-w-2xl text-3xl font-semibold leading-tight tracking-tight text-[#30322d] sm:text-4xl lg:text-5xl">
              Planning your medical education journey?
            </h2>

            <p className="mt-6 max-w-2xl text-base leading-8 text-[#696a61]">
              Explore medical education pathways and understand
              important admission considerations, including NEET
              eligibility, counselling procedures, college
              information, documentation, and applicable
              regulatory requirements.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              {['MBBS', 'BDS', 'BAMS', 'BHMS', 'BUMS', 'BSMS'].map(
                (course) => (
                  <span
                    key={course}
                    className="rounded-full border border-[#b99f91]/50 bg-[#f1e8dc] px-4 py-2 text-sm font-semibold text-[#793c46]"
                  >
                    {course}
                  </span>
                ),
              )}
            </div>

            <Link
              href="/courses/medical"
              className="mt-9 inline-flex items-center gap-3 text-sm font-bold text-[#813e49] transition hover:gap-5"
            >
              Explore Medical Programmes
              <ArrowIcon />
            </Link>
          </div>

          <div className="rounded-[2rem] border border-[#b9a58f]/35 bg-gradient-to-br from-[#f0e6d9] to-[#e4e6d9] p-8 sm:p-10">
            <div className="mb-8 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#775b4d]">
                Admission Checklist
              </span>
              <span className="text-2xl text-[#813e49]">◇</span>
            </div>

            {[
              'Review programme eligibility',
              'Check entrance examination requirements',
              'Understand counselling procedures',
              'Prepare academic documents',
              'Review official admission notifications',
              'Verify institution and fee information',
            ].map((item, index) => (
              <div
                key={item}
                className="flex items-start gap-4 border-b border-[#b9ad9c]/35 py-4 last:border-0"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#9b756e]/45 text-xs font-bold text-[#813e49]">
                  {index + 1}
                </span>

                <p className="text-sm leading-6 text-[#55574f]">
                  {item}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* DOCUMENTS */}

      <section className="bg-[#f3eee5] px-6 py-20 sm:px-10 lg:px-12">
        <div className="mx-auto max-w-7xl">
          <div className="rounded-[2rem] border border-[#c5b7a3]/45 bg-gradient-to-br from-[#eae2d5] to-[#e7e8dd] p-8 sm:p-12 lg:p-14">
            <div className="grid gap-10 lg:grid-cols-[1fr_auto] lg:items-center">
              <div>
                <Eyebrow>Application Preparation</Eyebrow>

                <h2 className="max-w-2xl text-3xl font-semibold leading-tight text-[#30322d] sm:text-4xl">
                  Prepare your admission documents with confidence.
                </h2>

                <p className="mt-5 max-w-2xl text-sm leading-8 text-[#696a61]">
                  Academic records, identity documents, entrance
                  examination details, photographs, and category
                  certificates may be required depending on the
                  course and admission authority.
                </p>
              </div>

              <Link
                href="/documents"
                className="inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-[#783843] px-7 py-3 text-sm font-semibold text-[#fff5e9] transition hover:bg-[#612d37]"
              >
                Document Checklist
                <ArrowIcon />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}

      <section className="bg-[#eee8dd] px-6 py-20 sm:px-10 lg:px-12 lg:py-28">
        <div className="mx-auto max-w-4xl">
          <div className="mb-12 text-center">
            <Eyebrow>Frequently Asked Questions</Eyebrow>

            <h2 className="text-3xl font-semibold tracking-tight text-[#30322d] sm:text-4xl">
              Admissions information, explained.
            </h2>

            <p className="mt-5 text-sm leading-7 text-[#6b6b62]">
              Find answers to common questions about admission
              guidance and educational opportunities.
            </p>
          </div>

          <div className="border-t border-[#c7bba9]/55">
            {frequentlyAskedQuestions.map((item) => (
              <FAQItem
                key={item.question}
                item={item}
              />
            ))}
          </div>
        </div>
      </section>

      {/* DISCLAIMER */}

      <section className="bg-[#e7dfd3] px-6 py-14 sm:px-10 lg:px-12">
        <div className="mx-auto max-w-5xl rounded-2xl border border-[#bfae99]/40 bg-[#eee7db]/80 p-7 sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#87505a]">
            Admission Disclaimer
          </p>

          <p className="mt-4 text-sm leading-8 text-[#69685f]">
            Admission eligibility, entrance examination requirements,
            counselling schedules, seat availability, fee structures,
            institutional recognition, and admission decisions are
            governed by the relevant universities, counselling
            authorities, institutions, and regulatory bodies.
            Information may change according to official notifications.
            Students should verify all requirements through the
            relevant official authorities before making decisions.
            MedOrbits Global provides consultancy and guidance services
            and does not guarantee admission, seat allocation,
            scholarships, or examination outcomes.
          </p>
        </div>
      </section>

      {/* FINAL CTA */}

      <section className="relative isolate overflow-hidden bg-gradient-to-br from-[#61313a] via-[#783b46] to-[#493537] px-6 py-20 text-[#fbf2e7] sm:px-10 lg:px-12 lg:py-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-36 h-96 w-96 rounded-full border border-[#e9d4b9]/15"
        />

        <div className="relative mx-auto flex max-w-7xl flex-col justify-between gap-10 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <Eyebrow>
              Your Next Step Starts Here
            </Eyebrow>

            <h2 className="text-3xl font-semibold leading-tight sm:text-4xl lg:text-5xl">
              Let&apos;s plan your educational journey.
            </h2>

            <p className="mt-5 text-sm leading-8 text-[#e8d8ca]">
              Tell us about your academic interests and receive
              guidance on relevant educational pathways and
              admission procedures.
            </p>
          </div>

          <div className="flex flex-wrap gap-4">
            <Link
              href="/request-guidance"
              className="inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-[#f1e6d6] px-7 py-3 text-sm font-bold text-[#65333c] transition hover:bg-white"
            >
              Submit Admission Enquiry
              <ArrowIcon />
            </Link>

            <Link
              href="/contact"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#e8d1ba]/50 px-7 py-3 text-sm font-semibold text-[#fff4e9] transition hover:bg-white/10"
            >
              Contact Us
            </Link>
          </div>
        </div>
      </section>

    </main>
  );
}
