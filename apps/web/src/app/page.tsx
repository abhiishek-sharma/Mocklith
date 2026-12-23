import Link from "next/link";
import { ArrowRight, BookOpen, BriefcaseBusiness, FileText, Menu } from "lucide-react";
import { HeroInterview } from "@/components/home/hero-interview";
import { PracticePreview } from "@/components/home/practice-preview";
import { BrandLink } from "@/components/layout/brand-link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NAVIGATION = [
  { href: "/interview/new", label: "Practice" },
  { href: "/resume", label: "Resume review" },
  { href: "/learn", label: "Learn" },
  { href: "/jobs", label: "Jobs" },
  { href: "/history", label: "History" },
  { href: "/settings/providers", label: "AI providers" },
];

const STEPS = [
  {
    title: "Add the job or your resume",
    text: "Paste a job description or upload your resume. Mocklith plans the interview around it.",
  },
  {
    title: "Answer Quill’s questions",
    text: "Type your answers, and write and run code when the role needs it. Follow-up questions build on what you said.",
  },
  {
    title: "See what to practice next",
    text: "Get a score for each skill, feedback on every answer and an example of a stronger one.",
  },
];

const TOOLS = [
  {
    href: "/learn",
    icon: BookOpen,
    title: "Learn",
    text: "Lessons on languages, tools and DevOps from basic to advanced, and DSA problems with a code editor.",
  },
  {
    href: "/resume",
    icon: FileText,
    title: "Resume review",
    text: "Suggested edits backed by your GitHub work, and a draft for Overleaf.",
  },
  {
    href: "/jobs",
    icon: BriefcaseBusiness,
    title: "Job dashboard",
    text: "Search openings, save the ones you like and track your applications.",
  },
];

const contentWidth = "mx-auto w-full max-w-[76rem] px-5 sm:px-8 lg:px-10";
const sectionTitle = "text-[1.75rem] leading-tight font-bold tracking-[-0.03em] text-balance text-slate-950 sm:text-4xl";
const lightButton = "min-h-13 bg-white px-6 text-base font-semibold text-brand hover:bg-blue-50 focus-visible:ring-white focus-visible:ring-offset-brand";
const heroButton = "min-h-12 flex-1 basis-[8.5rem] px-2 text-sm min-[24rem]:text-[0.9375rem] sm:min-h-13 sm:flex-none sm:px-6 sm:text-base";
const footerLinks = "mt-2 text-sm text-white/85 [&_a]:inline-block [&_a]:py-1.5 [&_a]:underline-offset-4 [&_a:hover]:underline";
const developerEmail = "abhisheksharmaa1404@gmail.com";

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col font-sans">
      <title>Mocklith | Interview practice</title>
      <header className="relative z-20 bg-white">
        <nav aria-label="Main navigation" className={`${contentWidth} flex items-center justify-between gap-2 py-2 sm:gap-4 lg:py-3`}>
          <BrandLink className="[&_img]:size-9 lg:[&_img]:size-10" />
          <ul className="hidden items-center gap-7 lg:flex">
            {NAVIGATION.map(({ href, label }) => (
              <li key={href}>
                <Link href={href} className="rounded-sm py-2 text-sm font-medium text-slate-700 hover:text-brand">{label}</Link>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2">
            <Link href="/dashboard" aria-label="Open Dashboard" className={cn(buttonVariants({ variant: "outline" }), "min-h-11 border-slate-300 px-3 sm:px-4")}>
              Dashboard
            </Link>
            <details className="-mr-2.5 lg:hidden">
              <summary
                aria-label="Menu"
                className="grid size-11 cursor-pointer list-none place-items-center rounded-md p-0 text-slate-800 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden"
              >
                <Menu className="size-6" aria-hidden="true" />
              </summary>
              <ul className="absolute inset-x-0 top-full border-t border-slate-200 bg-white px-5 py-2 shadow-lg sm:px-8">
                {NAVIGATION.map(({ href, label }) => (
                  <li key={href} className="border-b border-slate-100 last:border-0">
                    <Link href={href} className="flex min-h-12 items-center text-base font-medium text-slate-900">{label}</Link>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        </nav>
      </header>

      <main className="flex-1">
        <section aria-labelledby="home-heading" className="overflow-hidden bg-brand text-white">
          <div className={`${contentWidth} grid items-center gap-5 pt-5 pb-5 sm:gap-10 sm:py-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-14 lg:py-20`}>
            <div>
              <h1 id="home-heading" className="text-[clamp(2.125rem,10vw,2.75rem)] leading-[1.04] font-bold tracking-[-0.045em] text-balance sm:max-w-[11ch] sm:text-[4.5rem] lg:text-[clamp(3.75rem,6vw,5rem)]">
                Practice for the role you want.
              </h1>
              <p className="mt-3 max-w-[40ch] text-base leading-normal text-pretty text-white/90 sm:mt-5 sm:text-lg sm:leading-relaxed lg:text-xl lg:leading-relaxed">
                Turn a job description or resume into a mock interview, and get feedback on what to practice next.
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5 sm:mt-7 sm:gap-3">
                <Link href="/interview/new" className={cn(buttonVariants(), lightButton, heroButton)}>
                  Start an interview <ArrowRight className="hidden size-5 shrink-0 min-[25rem]:block" aria-hidden="true" />
                </Link>
                <Link
                  href="/resume"
                  className={cn(buttonVariants(), "border border-white/50 bg-transparent text-base font-semibold hover:bg-white/10 focus-visible:ring-white focus-visible:ring-offset-brand", heroButton)}
                >
                  Review my resume
                </Link>
              </div>
            </div>
            <HeroInterview />
          </div>
        </section>

        <section aria-labelledby="steps-heading" className="bg-white">
          <div className={`${contentWidth} py-14 lg:py-20`}>
            <h2 id="steps-heading" className={sectionTitle}>From job post to feedback</h2>
            <ol className="mt-8 grid gap-7 md:grid-cols-3 md:gap-10 lg:mt-10">
              {STEPS.map(({ title, text }, index) => (
                <li key={title} className="flex gap-4 md:block">
                  <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-lg font-semibold text-white">{index + 1}</span>
                  <div className="md:mt-5">
                    <h3 className="text-lg font-semibold text-slate-950">{title}</h3>
                    <p className="mt-1.5 max-w-[40ch] text-base leading-relaxed text-pretty text-slate-600">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="examples-heading">
          <div className={`${contentWidth} py-14 lg:py-20`}>
            <h2 id="examples-heading" className={sectionTitle}>See what you get back</h2>
            <p className="mt-3 max-w-[52ch] text-base leading-relaxed text-pretty text-slate-600 sm:text-lg">
              Examples for a backend engineer. Choose a row, or drag the model to turn it.
            </p>
            <PracticePreview />
          </div>
        </section>

        <section aria-labelledby="tools-heading" className="bg-white">
          <div className={`${contentWidth} py-14 lg:py-20`}>
            <h2 id="tools-heading" className={sectionTitle}>Get ready between interviews</h2>
            <ul className="mt-6 divide-y divide-slate-200 border-y border-slate-200 md:mt-10 md:grid md:grid-cols-3 md:gap-10 md:divide-y-0 md:border-0">
              {TOOLS.map(({ href, icon: Icon, title, text }) => (
                <li key={href}>
                  <Link href={href} className="group flex items-center gap-4 rounded-md py-5 md:block md:py-0">
                    <Icon className="size-7 shrink-0 text-brand" strokeWidth={1.75} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-lg font-semibold text-slate-950 group-hover:text-brand md:mt-4">{title}</span>
                      <span className="mt-1 block max-w-[36ch] text-base leading-relaxed text-pretty text-slate-600">{text}</span>
                    </span>
                    <ArrowRight className="size-5 shrink-0 text-brand md:mt-4" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="start-heading" className="bg-brand text-white">
          <div className={`${contentWidth} grid gap-6 py-14 md:grid-cols-[minmax(0,1fr)_auto] md:items-center lg:py-16`}>
            <div>
              <h2 id="start-heading" className={cn(sectionTitle, "text-white")}>Ready for the first question?</h2>
              <p className="mt-3 max-w-[52ch] text-base leading-relaxed text-white/90 sm:text-lg">
                Use your own AI key or a model on your computer. Your interviews and reports stay in your browser.
              </p>
            </div>
            <Link href="/interview/new" className={cn(buttonVariants(), lightButton)}>
              Set up an interview <ArrowRight className="size-5 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/20 bg-brand text-white">
        <div className={`${contentWidth} grid grid-cols-2 gap-x-6 gap-y-8 py-10 md:grid-cols-[minmax(0,1.6fr)_1fr_1fr_1fr]`}>
          <BrandLink className="col-span-2 w-fit self-start text-white md:col-span-1 [&_img]:rounded-md [&_img]:bg-white [&_img]:p-1" />
          <nav aria-label="Prepare">
            <h2 className="text-base font-semibold">Prepare</h2>
            <ul className={footerLinks}>
              <li><Link href="/interview/new">Mock interview</Link></li>
              <li><Link href="/learn">Learn</Link></li>
              <li><Link href="/resume">Resume review</Link></li>
            </ul>
          </nav>
          <nav aria-label="Workspace">
            <h2 className="text-base font-semibold">Workspace</h2>
            <ul className={footerLinks}>
              <li><Link href="/dashboard">Dashboard</Link></li>
              <li><Link href="/history">History</Link></li>
              <li><Link href="/settings/providers">AI providers</Link></li>
            </ul>
          </nav>
          <div className="col-span-2 md:col-span-1">
            <h2 className="text-base font-semibold">Developer</h2>
            <ul className={footerLinks}>
              <li className="py-1.5">Abhishek Sharma</li>
              <li><a href="https://github.com/abhiishek-sharma">GitHub</a></li>
              <li>
                <a href={`mailto:${developerEmail}`} aria-label={`Email Abhishek Sharma at ${developerEmail}`}>Email</a>
              </li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
}
