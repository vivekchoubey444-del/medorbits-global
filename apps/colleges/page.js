
import Link from "next/link";

export const metadata = {
  title: "Explore Colleges & Universities | MedOrbits Global",
  description:
    "Explore colleges, universities and educational institutions in India and abroad. Find institution information and get guidance for your admission journey.",
  alternates: {
    canonical: "/colleges",
  },
  openGraph: {
    title: "Colleges & Universities | MedOrbits Global",
    description:
      "Discover educational institutions and explore admission guidance with MedOrbits Global.",
    url: "/colleges",
    type: "website",
  },
};

const categories = [
  {
    number: "01",
    title: "Medical Colleges",
    description:
      "Explore institutions offering undergraduate and postgraduate medical education.",
    courses: "MBBS · MD · MS",
    href: "/colleges/medical",
    icon: "✚",
    tone: "rose",
  },
  {
    number: "02",
    title: "Dental Colleges",
    description:
      "Discover dental institutions and programmes in dentistry and oral healthcare.",
    courses: "BDS · MDS",
    href: "/colleges/dental",
    icon: "◈",
    tone: "sage",
  },
  {
    number: "03",
    title: "Ayush Colleges",
    description:
      "Explore institutions offering traditional and complementary healthcare programmes.",
    courses: "BAMS · BHMS · BUMS",
    href: "/colleges/ayush",
    icon: "✳",
    tone: "lavender",
  },
  {
    number: "04",
    title: "Nursing Colleges",
    description:
      "Find nursing education institutions and professional healthcare training pathways.",
    courses: "ANM · GNM · BSc Nursing",
    href: "/colleges/nursing",
    icon: "♡",
    tone: "peach",
  },
  {
    number: "05",
    title: "Paramedical Colleges",
    description:
      "Explore allied health, diagnostics, laboratory and technical education institutions.",
    courses: "BMLT · Radiology · Allied Health",
    href: "/colleges/paramedical",
    icon: "⌘",
    tone: "blue",
  },
  {
    number: "06",
    title: "Universities",
    description:
      "Discover universities offering undergraduate, postgraduate and research programmes.",
    courses: "UG · PG · Research",
    href: "/universities",
    icon: "⌂",
    tone: "sand",
  },
];

const regions = [
  {
    name: "North India",
    description: "Explore institutions across northern states and union territories.",
    href: "/colleges/north-india",
  },
  {
    name: "South India",
    description: "Discover colleges and universities across southern India.",
    href: "/colleges/south-india",
  },
  {
    name: "East India",
    description: "Explore educational institutions across eastern India.",
    href: "/colleges/east-india",
  },
  {
    name: "West India",
    description: "Find institutions across western states and regions.",
    href: "/colleges/west-india",
  },
  {
    name: "North-East India",
    description: "Discover institutions across the North-Eastern states.",
    href: "/colleges/north-east-india",
  },
  {
    name: "International",
    description: "Explore education opportunities and institutions abroad.",
    href: "/colleges/international",
  },
];

const guidanceSteps = [
  {
    number: "01",
    title: "Share your preferences",
    description:
      "Tell us your preferred course, location, academic background and admission goals.",
  },
  {
    number: "02",
    title: "Explore institutions",
    description:
      "Review relevant institutions, programme details and available official information.",
  },
  {
    number: "03",
    title: "Understand eligibility",
    description:
      "Check applicable eligibility criteria, entrance requirements and documentation.",
  },
  {
    number: "04",
    title: "Plan your application",
    description:
      "Get guidance on application steps, counselling information and next actions.",
  },
];

const faqs = [
  {
    question: "How can I find a college for my preferred course?",
    answer:
      "Start by selecting a course category. You can then explore relevant institutions and request guidance based on your academic background, location preferences and eligibility.",
  },
  {
    question: "Does MedOrbits provide admission guidance?",
    answer:
      "MedOrbits provides educational counselling and admission guidance, including information about courses, eligibility, application processes and relevant documentation.",
  },
  {
    question: "Are college fees and seat availability guaranteed?",
    answer:
      "No. Fees, seat availability, eligibility and admission conditions can change. Always verify current information through the institution and the relevant official counselling authority.",
  },
  {
    question: "Can I explore colleges outside India?",
    answer:
      "Yes. You can request guidance about international education opportunities, subject to the institution's eligibility, recognition, admission and applicable regulatory requirements.",
  },
];

function Eyebrow({ children }) {
  return (
    <div className="mb-4 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.22em] text-[#92715e]">
      <span className="h-px w-8 bg-[#b28b70]" />
      {children}
    </div>
  );
}

function SectionHeading({ eyebrow, title, description, center = false }) {
  return (
    <div className={center ? "mx-auto mb-12 max-w-2xl text-center" : "mb-10 max-w-2xl"}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="text-3xl font-semibold leading-tight tracking-tight text-[#263b34] sm:text-4xl">
        {title}
      </h2>
      <p className="mt-4 text-base leading-7 text-[#68766e]">
        {description}
      </p>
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
        d="M5 12h14m-6-6 6 6-6 6"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CategoryCard({ item }) {
  const tones = {
    rose: "bg-[#f3e3df] text-[#8b514b]",
    sage: "bg-[#e1ebe2] text-[#456c54]",
    lavender: "bg-[#ebe5f1] text-[#71608d]",
    peach: "bg-[#f6e8d9] text-[#996c49]",
    blue: "bg-[#e1eaf0] text-[#4e7185]",
    sand: "bg-[#eee8d9] text-[#88754b]",
  };

  return (
    <article className="group flex h-full flex-col rounded-[25px] border border-[#e8e1d7] bg-[#faf7f0] p-6 transition duration-300 hover:-translate-y-1 hover:border-[#bba58f] hover:shadow-[0_18px_45px_rgba(56,65,54,0.09)]">
      <div className="flex items-start justify-between">
        <span
          className={`flex h-12 w-12 items-center justify-center rounded-2xl text-2xl ${tones[item.tone]}`}
          aria-hidden="true"
        >
          {item.icon}
        </span>
        <span className="text-xs font-semibold tracking-widest text-[#a99c8d]">
          {item.number}
        </span>
      </div>

      <h3 className="mt-7 text-xl font-semibold text-[#2c4037]">
        {item.title}
      </h3>

      <p className="mt-3 flex-1 text-sm leading-6 text-[#718078]">
        {item.description}
      </p>

      <div className="mt-5 border-t border-[#e9e1d6] pt-4">
        <p className="text-xs font-medium leading-5 text-[#9a806c]">
          {item.courses}
        </p>

        <Link
          href={item.href}
          className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#456451] transition group-hover:gap-3"
        >
          Explore institutions <ArrowIcon />
        </Link>
      </div>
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
    <details className="group border-b border-[#e6ded2] py-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-5 text-left font-semibold text-[#35483e] marker:hidden">
        <span>{question}</span>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e9e3d8] text-[#6d7b70] transition group-open:rotate-45">
          +
        </span>
      </summary>
      <p className="max-w-3xl pt-4 text-sm leading-7 text-[#6e7b73]">
        {answer}
      </p>
    </details>
  );
}

export default function CollegesPage() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#f1ece2] text-[#2d4037]">
      {/* HERO */}
      <section className="relative isolate overflow-hidden bg-[#e9e5d9]">
        <div className="absolute -right-28 -top-32 -z-10 h-[430px] w-[430px] rounded-full border border-[#cfc5b4]/60" />
        <div className="absolute -right-12 -top-16 -z-10 h-[300px] w-[300px] rounded-full border border-[#cfc5b4]/60" />
        <div className="absolute -bottom-36 -left-24 -z-10 h-[350px] w-[350px] rounded-full bg-[#dce5d9]/60 blur-3xl" />

        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[1.15fr_0.85fr] lg:px-12 lg:py-28">
          <div>
            <Eyebrow>Institution discovery · MedOrbits Global</Eyebrow>

            <h1 className="max-w-3xl text-4xl font-semibold leading-[1.12] tracking-tight text-[#263b32] sm:text-5xl lg:text-6xl">
              Find the right institution for your{" "}
              <span className="font-serif italic text-[#98775e]">
                next chapter.
              </span>
            </h1>

            <p className="mt-7 max-w-2xl text-base leading-8 text-[#66756c] sm:text-lg">
              Explore colleges and universities across India and abroad.
              Discover educational pathways, understand admission requirements
              and plan your next step with informed guidance.
            </p>

            <div className="mt-9 flex flex-wrap gap-4">
              <Link
                href="/request-guidance"
                className="inline-flex items-center justify-center gap-3 rounded-full bg-[#29483a] px-7 py-4 text-sm font-semibold text-[#f7f1e7] shadow-lg shadow-[#29483a]/10 transition hover:bg-[#1d382c]"
              >
                Get admission guidance <ArrowIcon />
              </Link>

              <Link
                href="/courses"
                className="inline-flex items-center justify-center rounded-full border border-[#b9ad9b] bg-[#f4f0e7]/70 px-7 py-4 text-sm font-semibold text-[#42584a] transition hover:bg-[#e4dfd3]"
              >
                Browse courses
              </Link>
            </div>

            <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-xs font-medium text-[#758078]">
              <span>✓ Course-oriented discovery</span>
              <span>✓ Admission information</span>
              <span>✓ Guidance support</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-md">
            <div className="absolute -inset-5 rounded-[40px] border border-[#c7b9a7]/70" />
            <div className="relative overflow-hidden rounded-[32px] border border-[#d7cbbc] bg-[#dce4d9] p-7 shadow-[0_25px_70px_rgba(49,64,51,0.12)] sm:p-9">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#617567]">
                  Your education journey
                </span>
                <span className="h-2.5 w-2.5 rounded-full bg-[#9baf92]" />
              </div>

              <div className="my-12 flex items-center justify-center">
                <div className="relative flex h-48 w-48 items-center justify-center rounded-full border border-[#aab9a4] bg-[#e8ece2]">
                  <div className="absolute h-36 w-36 rounded-full border border-dashed border-[#a1b19b]" />
                  <div className="absolute h-24 w-24 rounded-full border border-[#a1b19b]" />
                  <svg
                    viewBox="0 0 120 120"
                    fill="none"
                    className="h-24 w-24 text-[#46634e]"
                    aria-hidden="true"
                  >
                    <path
                      d="M60 8 70 49 112 60 70 71 60 112 50 71 8 60 50 49 60 8Z"
                      fill="#8ea78d"
                    />
                    <circle cx="60" cy="60" r="12" fill="#e9e3d6" />
                    <path
                      d="M60 8v104M8 60h104"
                      stroke="#4b6952"
                      strokeWidth="1.5"
                    />
                  </svg>
                </div>
              </div>

              <div className="rounded-2xl border border-[#cbd4c5] bg-[#e8ece3]/90 p-5">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#748276]">
                  Start with clarity
                </p>
                <p className="mt-2 text-lg font-semibold text-[#344c3d]">
                  Course. College. Career.
                </p>
                <p className="mt-2 text-sm leading-6 text-[#718074]">
                  Make informed education decisions with a structured approach.
                </p>
              </div>

              <div className="absolute right-5 top-20 rounded-xl border border-[#e2d6c7] bg-[#f5e9d8] px-4 py-3 shadow-lg">
                <span className="block text-xs font-bold text-[#8a6d52]">
                  EXPLORE
                </span>
                <span className="mt-1 block text-sm font-semibold text-[#66513e]">
                  Opportunities
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CATEGORY DIRECTORY */}
      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
        <SectionHeading
          eyebrow="Explore by category"
          title="Discover institutions by your field of interest."
          description="Choose an education category to explore relevant institution types and programme pathways."
        />

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((item) => (
            <CategoryCard key={item.number} item={item} />
          ))}
        </div>
      </section>

      {/* REGIONAL DISCOVERY */}
      <section className="border-y border-[#e1d8ca] bg-[#e9e4d9]">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12">
          <SectionHeading
            eyebrow="Explore by geography"
            title="Explore institutions across regions."
            description="Narrow your discovery by geography. Institutional information, eligibility and admission processes should always be checked against the relevant official sources."
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {regions.map((region) => (
              <RegionCard key={region.name} region={region} />
            ))}
          </div>
        </div>
      </section>

      {/* GUIDANCE PROCESS */}
      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <Eyebrow>Admission planning</Eyebrow>
            <h2 className="text-3xl font-semibold leading-tight tracking-tight text-[#293e34] sm:text-4xl">
              From exploration to a more informed application.
            </h2>
            <p className="mt-5 text-base leading-8 text-[#718078]">
              Choosing an institution involves more than comparing names.
              Course recognition, eligibility, location, fees, counselling
              rules and documentation all deserve careful consideration.
            </p>
            <Link
              href="/request-guidance"
              className="mt-8 inline-flex items-center gap-3 rounded-full bg-[#29483a] px-6 py-4 text-sm font-semibold text-[#f7f1e7] transition hover:bg-[#1d382c]"
            >
              Request guidance <ArrowIcon />
            </Link>
          </div>

          <div className="space-y-4">
            {guidanceSteps.map((step) => (
              <div
                key={step.number}
                className="flex gap-5 rounded-2xl border border-[#e5ddd1] bg-[#f8f4ec] p-5 sm:p-6"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#e3e9df] text-sm font-bold text-[#56715b]">
                  {step.number}
                </div>
                <div>
                  <h3 className="font-semibold text-[#34483d]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#748078]">
                    {step.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* STUDENT SUPPORT */}
      <section className="bg-[#dfe7dc]">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_auto] lg:items-center lg:px-12">
          <div>
            <Eyebrow>Student support</Eyebrow>
            <h2 className="max-w-2xl text-3xl font-semibold leading-tight text-[#2b4234]">
              Need help understanding your college options?
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-[#68786d]">
              Share your academic background and preferred course. Our team
              can help you understand relevant pathways, admission information
              and the next steps to investigate.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/request-guidance"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#29483a] px-6 py-4 text-sm font-semibold text-[#f7f1e7] transition hover:bg-[#1d382c]"
            >
              Request guidance <ArrowIcon />
            </Link>
            <Link
              href="/contact"
              className="inline-flex items-center justify-center rounded-full border border-[#9eae9c] px-6 py-4 text-sm font-semibold text-[#405a46] transition hover:bg-[#d3dfd1]"
            >
              Contact us
            </Link>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-5xl px-5 py-20 sm:px-8 lg:py-24">
        <div className="mb-10">
          <Eyebrow>Frequently asked questions</Eyebrow>
          <h2 className="text-3xl font-semibold tracking-tight text-[#2d4037] sm:text-4xl">
            College discovery, explained.
          </h2>
        </div>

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

      {/* DISCLAIMER */}
      <section className="border-t border-[#e2d9cb] bg-[#e9e3d8]">
        <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 lg:px-12">
          <p className="text-xs leading-6 text-[#77796f]">
            <strong className="text-[#59675d]">Important information:</strong>{" "}
            Institution listings, course recognition, eligibility, fees, seat
            availability, entrance requirements and admission schedules are
            subject to change. Verify all material details with the relevant
            institution, regulator and official counselling authority before
            making decisions. MedOrbits provides guidance and does not
            guarantee admission, a seat, a scholarship or an employment outcome.
          </p>
        </div>
      </section>
    </main>
  );
}
