
/**
 * MedOrbits Global
 * File: /apps/careers/page.js
 * Version: 1.0.0
 *
 * Page: Careers & Professional Opportunities
 * Framework: Next.js App Router
 * Runtime: React Server Component
 *
 * Purpose:
 *   Present career counselling, job assistance, recruitment,
 *   professional development, and employer engagement services.
 *
 * Dependencies:
 *   Next.js
 *   React
 *
 * Design:
 *   Premium responsive layout
 *   Champagne / maroon / sage palette
 *   Accessible semantic HTML
 *   Server-side rendering
 */

import Link from 'next/link';

export const metadata = {
  title: 'Careers & Job Assistance | MedOrbits Global',
  description:
    'Explore career counselling, job assistance, recruitment support, professional development, and employment opportunities with MedOrbits Global.',
  alternates: {
    canonical: '/careers',
  },
  openGraph: {
    title: 'Careers & Professional Opportunities | MedOrbits Global',
    description:
      'Build your professional direction with career guidance, employment assistance, and recruitment support.',
    type: 'website',
    url: '/careers',
  },
};

const careerServices = [
  {
    number: '01',
    title: 'Career Counselling',
    subtitle: 'Plan your professional direction',
    description:
      'Understand career options, academic pathways, professional requirements, and opportunities aligned with your qualifications and interests.',
    features: [
      'Career pathway exploration',
      'Qualification assessment',
      'Professional direction',
      'Further education guidance',
    ],
    tone: 'maroon',
  },
  {
    number: '02',
    title: 'Job Assistance',
    subtitle: 'Prepare for employment opportunities',
    description:
      'Receive assistance identifying relevant employment opportunities and understanding application and recruitment processes.',
    features: [
      'Job opportunity information',
      'Application guidance',
      'CV preparation support',
      'Interview preparation',
    ],
    tone: 'sage',
  },
  {
    number: '03',
    title: 'Recruitment Services',
    subtitle: 'Connect employers with talent',
    description:
      'Support recruitment coordination and candidate sourcing for organisations seeking appropriately qualified professionals.',
    features: [
      'Candidate sourcing',
      'Profile screening coordination',
      'Recruitment assistance',
      'Employer coordination',
    ],
    tone: 'sand',
  },
  {
    number: '04',
    title: 'Professional Development',
    subtitle: 'Strengthen workplace readiness',
    description:
      'Explore opportunities to improve professional skills, workplace awareness, communication, and career readiness.',
    features: [
      'Professional skills awareness',
      'Communication guidance',
      'Workplace preparation',
      'Career development planning',
    ],
    tone: 'lavender',
  },
  {
    number: '05',
    title: 'Healthcare Careers',
    subtitle: 'Explore healthcare professions',
    description:
      'Understand professional opportunities across healthcare, allied health, nursing, medical administration, and related sectors.',
    features: [
      'Healthcare career pathways',
      'Allied health opportunities',
      'Nursing career information',
      'Healthcare administration',
    ],
    tone: 'peach',
  },
  {
    number: '06',
    title: 'International Career Guidance',
    subtitle: 'Explore global professional pathways',
    description:
      'Understand international employment pathways, qualification considerations, documentation, and relevant professional requirements.',
    features: [
      'International opportunity research',
      'Qualification considerations',
      'Documentation guidance',
      'Professional licensing information',
    ],
    tone: 'blue',
  },
];

const careerFields = [
  {
    title: 'Healthcare & Medical',
    description:
      'Explore professional pathways in healthcare services, clinical support, medical administration, and related disciplines.',
    tags: ['Healthcare', 'Medical Administration', 'Clinical Support'],
  },
  {
    title: 'Nursing & Allied Health',
    description:
      'Explore opportunities associated with nursing, laboratory services, diagnostics, and allied healthcare.',
    tags: ['Nursing', 'Laboratory', 'Diagnostics'],
  },
  {
    title: 'Education & Academic',
    description:
      'Understand opportunities in education, academic coordination, institutional administration, and student support.',
    tags: ['Teaching', 'Academic Operations', 'Administration'],
  },
  {
    title: 'Business & Management',
    description:
      'Explore professional opportunities in business operations, management, customer relations, and organisational support.',
    tags: ['Management', 'Operations', 'Business Support'],
  },
  {
    title: 'Technology & Digital',
    description:
      'Explore technology-related career pathways across software, digital operations, IT support, and related fields.',
    tags: ['IT', 'Software', 'Digital Operations'],
  },
  {
    title: 'International Opportunities',
    description:
      'Understand global employment pathways and the requirements associated with working in different countries.',
    tags: ['Global Careers', 'Documentation', 'Licensing'],
  },
];

const candidateJourney = [
  {
    number: '01',
    title: 'Share Your Profile',
    description:
      'Tell us about your qualifications, experience, skills, and professional interests.',
  },
  {
    number: '02',
    title: 'Profile Understanding',
    description:
      'Review your professional background and identify potentially relevant career pathways.',
  },
  {
    number: '03',
    title: 'Explore Opportunities',
    description:
      'Understand suitable employment opportunities and the requirements associated with them.',
  },
  {
    number: '04',
    title: 'Application Preparation',
    description:
      'Prepare your CV, supporting documents, and application information.',
  },
  {
    number: '05',
    title: 'Recruitment Coordination',
    description:
      'Where applicable, receive assistance with employer communication and recruitment processes.',
  },
];

const employerBenefits = [
  {
    title: 'Candidate Sourcing',
    description:
      'Support identifying potential candidates against defined role requirements.',
  },
  {
    title: 'Profile Coordination',
    description:
      'Organise candidate profiles and relevant qualification information for employer review.',
  },
  {
    title: 'Recruitment Assistance',
    description:
      'Coordinate communication and recruitment-related activities.',
  },
  {
    title: 'Sector-focused Support',
    description:
      'Explore recruitment requirements across healthcare, education, business, and other sectors.',
  },
];

const faqs = [
  {
    question: 'Does MedOrbits Global provide job assistance?',
    answer:
      'MedOrbits Global offers career guidance, employment opportunity information, application preparation assistance, and recruitment-related support, depending on the service and opportunity available.',
  },
  {
    question: 'Can freshers request career guidance?',
    answer:
      'Yes. Students and recent graduates can request guidance about career options, qualification requirements, professional development, and employment preparation.',
  },
  {
    question: 'Does MedOrbits provide recruitment services to employers?',
    answer:
      'Employers and institutions can submit recruitment enquiries to discuss candidate sourcing, profile coordination, and recruitment assistance.',
  },
  {
    question: 'Can I submit my CV?',
    answer:
      'You can submit a career enquiry through the designated career application channel when available. Share personal documents only through authorised and secure submission facilities.',
  },
  {
    question: 'Are employment opportunities guaranteed?',
    answer:
      'No. Employment depends on employer requirements, candidate qualifications, selection procedures, and applicable laws. MedOrbits Global does not guarantee job placement.',
  },
  {
    question: 'Does MedOrbits support international careers?',
    answer:
      'Students and professionals can request information about international professional pathways, qualification recognition, licensing requirements, and documentation.',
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

function BriefcaseIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className="h-6 w-6"
    >
      <rect
        x="3"
        y="7"
        width="18"
        height="14"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M8 7V4h8v3M3 12h18M10 12v2h4v-2"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CareerServiceCard({ service }) {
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
        className={`bg-gradient-to-br p-7 ${tones[service.tone]}`}
      >
        <div className="flex items-center justify-between">
          <span className="font-serif text-4xl">
            {service.number}
          </span>

          <span className="flex h-11 w-11 items-center justify-center rounded-full border border-current/25">
            <BriefcaseIcon />
          </span>
        </div>

        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.15em]">
          {service.subtitle}
        </p>
      </div>

      <div className="flex flex-1 flex-col p-7">
        <h3 className="text-xl font-semibold text-[#34352f]">
          {service.title}
        </h3>

        <p className="mt-4 text-sm leading-7 text-[#6a6a61]">
          {service.description}
        </p>

        <ul className="mt-6 space-y-3">
          {service.features.map((feature) => (
            <li
              key={feature}
              className="flex items-start gap-3 text-sm text-[#5e6058]"
            >
              <span className="mt-1 text-[#7e4650]">✓</span>
              <span>{feature}</span>
            </li>
          ))}
        </ul>

        <div className="mt-auto pt-8">
          <Link
            href="/contact"
            className="inline-flex items-center gap-3 text-sm font-bold text-[#813e49] transition group-hover:gap-5"
          >
            Make an enquiry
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

export default function CareersPage() {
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
                MedOrbits Global Careers
              </span>
            </div>

            <h1 className="max-w-3xl text-4xl font-semibold leading-[1.12] tracking-tight text-[#292c28] sm:text-5xl lg:text-7xl">
              Build your future.
              <span className="block font-serif italic font-normal text-[#813d48]">
                Find your direction.
              </span>
            </h1>

            <p className="mt-7 max-w-2xl text-base leading-8 text-[#64665e] sm:text-lg">
              Explore career pathways, professional development,
              employment assistance, and recruitment support
              through MedOrbits Global.
            </p>

            <div className="mt-10 flex flex-wrap gap-4">
              <Link
                href="/request-guidance"
                className="inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-[#783843] px-7 py-3 text-sm font-semibold text-[#fff6ec] shadow-lg shadow-[#783843]/15 transition hover:-translate-y-0.5 hover:bg-[#622d37] focus:outline-none focus:ring-2 focus:ring-[#783843] focus:ring-offset-2"
              >
                Career Guidance Enquiry
                <ArrowIcon />
              </Link>

              <Link
                href="/contact"
                className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#887a67]/40 bg-[#f4ede2]/60 px-7 py-3 text-sm font-semibold text-[#504f46] transition hover:bg-[#f8f2e9] focus:outline-none focus:ring-2 focus:ring-[#783843] focus:ring-offset-2"
              >
                Employer Enquiry
              </Link>
            </div>

            <div className="mt-12 border-t border-[#9c8b77]/30 pt-7">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#80715e]">
                Our career support areas
              </p>

              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-3 text-sm font-medium text-[#575950]">
                <span>Career Counselling</span>
                <span>•</span>
                <span>Job Assistance</span>
                <span>•</span>
                <span>Recruitment</span>
                <span>•</span>
                <span>Professional Development</span>
              </div>
            </div>
          </div>

          {/* HERO VISUAL */}

          <div className="relative mx-auto w-full max-w-[490px]">
            <div className="absolute inset-5 rotate-6 rounded-[2.5rem] border border-[#aa987d]/30 bg-[#dcd1bd]/30" />

            <div className="relative rounded-[2.5rem] border border-[#a9977d]/25 bg-gradient-to-br from-[#f4eadc] to-[#dce3d7] p-7 shadow-2xl shadow-[#655744]/10 sm:p-10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-[0.19em] text-[#705c49]">
                  Career Pathways
                </span>

                <span className="rounded-full bg-[#e8d7c5] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#783843]">
                  Explore
                </span>
              </div>

              <div className="relative mx-auto my-10 flex aspect-square max-w-[330px] items-center justify-center">
                <div className="absolute inset-4 rounded-full border border-[#a48f71]/40" />
                <div className="absolute inset-10 rounded-full border border-dashed border-[#a48f71]/50" />
                <div className="absolute inset-[4.5rem] rounded-full bg-gradient-to-br from-[#e5d6c3] to-[#d9e1d5]" />

                <div className="relative flex h-36 w-36 flex-col items-center justify-center rounded-full border border-[#a18d73]/45 bg-[#f2e9dc] shadow-xl">
                  <BriefcaseIcon />
                  <span className="mt-3 font-serif text-xl font-semibold text-[#783843]">
                    Careers
                  </span>
                </div>

                {[
                  { label: 'SKILLS', top: '2%', left: '36%' },
                  { label: 'JOBS', top: '43%', right: '0%' },
                  { label: 'GROWTH', bottom: '2%', left: '34%' },
                  { label: 'GUIDANCE', top: '43%', left: '0%' },
                ].map((item) => (
                  <span
                    key={item.label}
                    className="absolute rounded-full border border-[#b5a287]/50 bg-[#f2e9dc] px-3 py-2 text-[10px] font-bold tracking-wider text-[#783843] shadow-md"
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
                  Discover your potential.
                </p>

                <p className="mt-2 text-xs leading-6 text-[#716d62]">
                  Connect your qualifications, interests, and
                  professional ambitions with relevant pathways.
                </p>
              </div>
            </div>

            <div className="absolute -bottom-5 -left-4 rounded-2xl border border-[#c4b59f]/50 bg-[#f0e7d9] px-5 py-4 shadow-xl shadow-[#625543]/10 sm:-left-9">
              <p className="text-xs font-bold uppercase tracking-wider text-[#866d55]">
                Career Development
              </p>

              <p className="mt-1 text-sm font-semibold text-[#373831]">
                Plan. Prepare. Progress.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* INTRODUCTION */}

      <section className="bg-[#f5f0e7] px-6 py-20 sm:px-10 lg:px-12 lg:py-24">
        <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-2 lg:items-center">

          <div>
            <Eyebrow>Career Development</Eyebrow>

            <h2 className="max-w-xl text-3xl font-semibold leading-tight tracking-tight text-[#30322d] sm:text-4xl lg:text-5xl">
              Your professional journey deserves thoughtful planning.
            </h2>

            <div className="mt-7 space-y-5 text-base leading-8 text-[#696a62]">
              <p>
                Career decisions involve more than finding a job.
                They require an understanding of qualifications,
                professional interests, industry requirements,
                skills, and long-term opportunities.
              </p>

              <p>
                MedOrbits Global aims to support students,
                graduates, and professionals through career
                information, employment assistance, recruitment
                coordination, and professional development guidance.
              </p>

              <p>
                Our services are designed to help candidates
                understand available options and help employers
                communicate their recruitment requirements.
              </p>
            </div>

            <Link
              href="/request-guidance"
              className="mt-8 inline-flex items-center gap-3 text-sm font-bold text-[#813e49] transition hover:gap-5"
            >
              Discuss your career goals
              <ArrowIcon />
            </Link>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="rounded-3xl border border-[#c9bda9]/50 bg-gradient-to-br from-[#eaded0] to-[#e7dfd0] p-8">
              <span className="font-serif text-3xl text-[#853e4b]">
                01
              </span>

              <h3 className="mt-8 text-xl font-semibold text-[#35362f]">
                Discover
              </h3>

              <p className="mt-3 text-sm leading-7 text-[#69675d]">
                Understand your professional interests and
                explore relevant career opportunities.
              </p>
            </div>

            <div className="mt-0 rounded-3xl border border-[#b9c4b1]/50 bg-gradient-to-br from-[#dfe6da] to-[#e9e9dc] p-8 sm:mt-10">
              <span className="font-serif text-3xl text-[#62785d]">
                02
              </span>

              <h3 className="mt-8 text-xl font-semibold text-[#35362f]">
                Prepare
              </h3>

              <p className="mt-3 text-sm leading-7 text-[#69675d]">
                Build awareness of professional requirements,
                skills, and application procedures.
              </p>
            </div>

            <div className="rounded-3xl border border-[#c8b9a8]/50 bg-gradient-to-br from-[#e8ddd6] to-[#e6d8d4] p-8">
              <span className="font-serif text-3xl text-[#853e4b]">
                03
              </span>

              <h3 className="mt-8 text-xl font-semibold text-[#35362f]">
                Connect
              </h3>

              <p className="mt-3 text-sm leading-7 text-[#69675d]">
                Explore relevant opportunities and recruitment
                connections.
              </p>
            </div>

            <div className="mt-0 rounded-3xl border border-[#c5bda9]/50 bg-gradient-to-br from-[#e8e1ce] to-[#e9e6d9] p-8 sm:mt-10">
              <span className="font-serif text-3xl text-[#8b704d]">
                04
              </span>

              <h3 className="mt-8 text-xl font-semibold text-[#35362f]">
                Progress
              </h3>

              <p className="mt-3 text-sm leading-7 text-[#69675d]">
                Continue developing your professional
                knowledge and career direction.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CAREER SERVICES */}

      <section className="bg-[#f2eee5] px-6 py-20 sm:px-10 lg:px-12 lg:py-28">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto mb-14 max-w-3xl text-center">
            <Eyebrow>Our Services</Eyebrow>

            <h2 className="text-3xl font-semibold tracking-tight text-[#30322d] sm:text-4xl lg:text-5xl">
              Professional support for different ambitions.
            </h2>

            <p className="mt-5 text-base leading-8 text-[#686960]">
              Explore our career-related services for students,
              graduates, professionals, and organisations.
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {careerServices.map((service) => (
              <CareerServiceCard
                key={service.number}
                service={service}
              />
            ))}
          </div>
        </div>
      </section>

      {/* INDUSTRY AREAS */}

      <section className="bg-gradient-to-br from-[#e8e1d5] to-[#e1e7dc] px-6 py-20 sm:px-10 lg:px-12 lg:py-28">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto mb-14 max-w-3xl text-center">
            <Eyebrow>Career Fields</Eyebrow>

            <h2 className="text-3xl font-semibold tracking-tight text-[#30322d] sm:text-4xl lg:text-5xl">
              Explore professional sectors.
            </h2>

            <p className="mt-5 text-base leading-8 text-[#686960]">
              Understand different industries and the types
              of professional opportunities they may offer.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {careerFields.map((field, index) => (
              <article
                key={field.title}
                className="rounded-3xl border border-[#b9b39f]/40 bg-[#f0eadf]/80 p-7 transition hover:-translate-y-1 hover:shadow-lg hover:shadow-[#655541]/10"
              >
                <span className="font-serif text-3xl text-[#813e49]">
                  0{index + 1}
                </span>

                <h3 className="mt-7 text-xl font-semibold text-[#34352f]">
                  {field.title}
                </h3>

                <p className="mt-3 text-sm leading-7 text-[#6c6b62]">
                  {field.description}
                </p>

                <div className="mt-6 flex flex-wrap gap-2">
                  {field.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-[#c6b9a7]/55 bg-[#eae4d9] px-3 py-1.5 text-xs text-[#605f56]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* CANDIDATE PROCESS */}

      <section className="bg-[#f5f0e7] px-6 py-20 sm:px-10 lg:px-12 lg:py-28">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto mb-14 max-w-3xl text-center">
            <Eyebrow>Candidate Journey</Eyebrow>

            <h2 className="text-3xl font-semibold tracking-tight text-[#30322d] sm:text-4xl lg:text-5xl">
              A clear approach to career assistance.
            </h2>

            <p className="mt-5 text-base leading-8 text-[#686960]">
              Understand how a career enquiry may progress
              through the guidance and recruitment process.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {candidateJourney.map((step, index) => (
              <article
                key={step.number}
                className="relative rounded-3xl border border-[#c9bdac]/45 bg-gradient-to-br from-[#eee7da] to-[#e9e7dc] p-6"
              >
                <span className="font-serif text-4xl text-[#813e49]">
                  {step.number}
                </span>

                {index !== candidateJourney.length - 1 ? (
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

      {/* EMPLOYER SERVICES */}

      <section className="bg-gradient-to-br from-[#e7ddd3] to-[#e5e6da] px-6 py-20 sm:px-10 lg:px-12 lg:py-28">
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1fr_1fr]">

          <div>
            <Eyebrow>For Employers & Institutions</Eyebrow>

            <h2 className="text-3xl font-semibold leading-tight tracking-tight text-[#30322d] sm:text-4xl lg:text-5xl">
              Recruitment support for organisations seeking talent.
            </h2>

            <p className="mt-6 text-base leading-8 text-[#696a61]">
              MedOrbits Global welcomes recruitment enquiries
              from employers, healthcare organisations,
              educational institutions, and other professional
              organisations.
            </p>

            <p className="mt-5 text-sm leading-8 text-[#696a61]">
              Discuss your staffing requirements, candidate
              qualifications, professional profiles, and
              recruitment coordination needs with our team.
            </p>

            <Link
              href="/contact"
              className="mt-8 inline-flex items-center gap-3 rounded-full bg-[#783843] px-7 py-3 text-sm font-semibold text-[#fff5e9] transition hover:bg-[#612d37]"
            >
              Submit Employer Enquiry
              <ArrowIcon />
            </Link>
          </div>

          <div className="rounded-[2rem] border border-[#b9a58f]/35 bg-[#f0e8dc]/85 p-8 sm:p-10">
            <div className="mb-8 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#775b4d]">
                Recruitment Support
              </span>

              <BriefcaseIcon />
            </div>

            <div className="space-y-7">
              {employerBenefits.map((benefit, index) => (
                <article
                  key={benefit.title}
                  className="flex gap-5 border-b border-[#b9ad9c]/35 pb-6 last:border-0 last:pb-0"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#9b756e]/45 text-sm font-semibold text-[#813e49]">
                    {index + 1}
                  </span>

                  <div>
                    <h3 className="text-base font-semibold text-[#34352f]">
                      {benefit.title}
                    </h3>

                    <p className="mt-2 text-sm leading-7 text-[#6b6a61]">
                      {benefit.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CANDIDATE CTA */}

      <section className="bg-[#f3eee5] px-6 py-20 sm:px-10 lg:px-12">
        <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-2">

          <article className="rounded-[2rem] border border-[#c5b7a3]/45 bg-gradient-to-br from-[#eadfd4] to-[#e9e2d7] p-8 sm:p-11">
            <Eyebrow>For Candidates</Eyebrow>

            <h2 className="text-3xl font-semibold text-[#30322d]">
              Take the next step in your career.
            </h2>

            <p className="mt-5 text-sm leading-8 text-[#696a61]">
              Share your qualifications and professional
              interests to explore career guidance and
              employment assistance.
            </p>

            <Link
              href="/request-guidance"
              className="mt-8 inline-flex items-center gap-3 rounded-full bg-[#783843] px-7 py-3 text-sm font-semibold text-[#fff5e9] transition hover:bg-[#612d37]"
            >
              Request Career Guidance
              <ArrowIcon />
            </Link>
          </article>

          <article className="rounded-[2rem] border border-[#b5c0ad]/45 bg-gradient-to-br from-[#dfe7dc] to-[#e9e9dc] p-8 sm:p-11">
            <Eyebrow>For Employers</Eyebrow>

            <h2 className="text-3xl font-semibold text-[#30322d]">
              Connect with recruitment support.
            </h2>

            <p className="mt-5 text-sm leading-8 text-[#696a61]">
              Discuss your staffing requirements and
              recruitment coordination needs with our team.
            </p>

            <Link
              href="/contact"
              className="mt-8 inline-flex items-center gap-3 rounded-full border border-[#77856e]/45 bg-[#eef0e5] px-7 py-3 text-sm font-semibold text-[#4f664a] transition hover:bg-[#e5eadc]"
            >
              Contact Recruitment Team
              <ArrowIcon />
            </Link>
          </article>
        </div>
      </section>

      {/* FAQ */}

      <section className="bg-[#eee8dd] px-6 py-20 sm:px-10 lg:px-12 lg:py-28">
        <div className="mx-auto max-w-4xl">
          <div className="mb-12 text-center">
            <Eyebrow>Frequently Asked Questions</Eyebrow>

            <h2 className="text-3xl font-semibold tracking-tight text-[#30322d] sm:text-4xl">
              Career support, explained.
            </h2>

            <p className="mt-5 text-sm leading-7 text-[#6b6b62]">
              Answers to common questions about career guidance,
              job assistance, and recruitment support.
            </p>
          </div>

          <div className="border-t border-[#c7bba9]/55">
            {faqs.map((item) => (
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
            Career & Employment Disclaimer
          </p>

          <p className="mt-4 text-sm leading-8 text-[#69685f]">
            Career counselling, job assistance, and recruitment
            services are intended to provide information and
            coordination support. Employment decisions, candidate
            selection, compensation, professional licensing,
            qualification recognition, work permits, and visa
            approvals are determined by relevant employers,
            authorities, and regulatory bodies. Employment and
            recruitment outcomes are not guaranteed. Candidates
            should independently verify job offers, employer
            credentials, employment conditions, and applicable
            legal requirements before accepting any opportunity
            or making payments.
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
            <Eyebrow>Move Forward With Clarity</Eyebrow>

            <h2 className="text-3xl font-semibold leading-tight sm:text-4xl lg:text-5xl">
              Your next opportunity begins with a conversation.
            </h2>

            <p className="mt-5 text-sm leading-8 text-[#e8d8ca]">
              Connect with MedOrbits Global for career guidance,
              job assistance, or recruitment-related enquiries.
            </p>
          </div>

          <div className="flex flex-wrap gap-4">
            <Link
              href="/request-guidance"
              className="inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-[#f1e6d6] px-7 py-3 text-sm font-bold text-[#65333c] transition hover:bg-white"
            >
              Get Career Guidance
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
