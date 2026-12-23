import Link from "next/link";
import { ArrowRight, FileText, Github, MessageSquareText } from "lucide-react";
import { PracticePreview } from "@/components/home/practice-preview";
import { BrandLink } from "@/components/layout/brand-link";
import { buttonVariants } from "@/components/ui/button";

const WORKFLOWS = [
  {
    href: "/interview/new",
    icon: FileText,
    title: "Practice for a specific role",
    shortTitle: "Practice",
    description: "Use a job description or your resume to get a tailored plan and questions that adapt to your answers.",
  },
  {
    href: "/history",
    icon: MessageSquareText,
    title: "Know what to work on",
    shortTitle: "Feedback",
    description: "Revisit past interviews and see your scores by skill, example answers, and what to practice next.",
  },
  {
    href: "/resume",
    icon: Github,
    title: "Update your resume",
    shortTitle: "Resume review",
    description: "Use your GitHub projects to inform suggested edits, then export an sb2nov draft for Overleaf.",
  },
];

const contentWidth = "mx-auto w-full max-w-[82rem] px-3 min-[375px]:px-5 sm:px-8 lg:px-10";
const columns = "md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] md:gap-x-6 lg:gap-x-10 xl:gap-x-14";
const columnInset = "sm:px-5 lg:px-7";
const footerHeading = "text-xs font-semibold sm:text-sm md:flex md:h-8 md:items-center lg:text-base";
const footerLinks = "mt-1 text-xs text-white/90 sm:text-sm [&_a]:inline-block [&_a]:py-1 [&_a]:underline-offset-4 [&_a:hover]:underline";
const developerEmail = "abhisheksharmaa1404@gmail.com";

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col font-sans">
      <title>Mocklith | Interview practice</title>
      <header className="border-b border-slate-200 bg-white">
        <nav
          aria-label="Main navigation"
          className={`${contentWidth} grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 py-1.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-x-5 sm:py-3 [@media(min-height:850px)]:sm:pt-5`}
        >
          <BrandLink className="w-fit gap-1 text-lg sm:gap-2 sm:text-xl [&_img]:size-5 min-[360px]:[&_img]:size-7 min-[375px]:[&_img]:size-8 sm:[&_img]:size-11" />
          <div className="flex items-center justify-center gap-2 whitespace-nowrap sm:gap-5 lg:gap-7">
            <Link href="/interview/new" className="hidden rounded-sm text-sm font-medium text-slate-700 hover:text-brand sm:inline-flex">
              Practice
            </Link>
            <Link href="/resume" className="hidden rounded-sm text-sm font-medium text-slate-700 hover:text-brand md:inline-flex">
              Resume review
            </Link>
            <Link href="/jobs" className="rounded-sm text-xs font-medium text-slate-700 hover:text-brand sm:text-sm">
              Jobs
            </Link>
            <Link href="/history" className="hidden rounded-sm text-xs font-medium text-slate-700 hover:text-brand min-[375px]:inline-flex sm:text-sm">
              History
            </Link>
            <Link
              href="/settings/providers"
              aria-label="Provider settings"
              className="hidden rounded-sm text-xs font-medium text-slate-700 hover:text-brand min-[375px]:inline-flex sm:text-sm"
            >
              <span className="lg:hidden">Providers</span>
              <span className="hidden lg:inline">Provider settings</span>
            </Link>
          </div>
          <Link
            href="/dashboard"
            aria-label="Open Dashboard"
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "justify-self-end border-slate-300 bg-transparent px-1 min-[360px]:px-1.5 min-[375px]:px-2 sm:h-9 sm:px-3 sm:text-sm",
            })}
          >
            Dashboard <ArrowRight className="hidden size-3.5 text-slate-500 sm:block" aria-hidden="true" />
          </Link>
        </nav>
      </header>

      <main className="flex flex-1 flex-col">
        <div className={`${contentWidth} ${columns} grid items-start gap-y-3 py-3 max-md:[@media(max-height:600px)]:py-2 md:py-5 [@media(min-height:850px)]:lg:py-8`}>
          <section aria-labelledby="home-heading" className="max-w-xl md:pt-2 lg:pt-4">
            <h1 id="home-heading" className="max-w-[15ch] text-[clamp(1.875rem,4.6vw,3.75rem)] leading-[1.06] font-bold tracking-[-0.04em] text-slate-950">
              Practice for the{" "}
              <span className="block text-brand">role you want.</span>
            </h1>
            <p className="mt-2 max-w-[46ch] text-sm leading-relaxed text-slate-600 max-md:[@media(max-height:600px)]:leading-snug md:mt-4 md:text-base lg:text-lg">
              Turn a job description or resume into a mock interview and get feedback on what to practice next.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 md:mt-4 md:gap-x-3 lg:mt-5 lg:gap-x-5">
              <Link href="/interview/new" className={buttonVariants({ variant: "primary", className: "min-h-11 max-md:px-3" })}>
                Start an interview <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
              </Link>
              <Link href="/resume" className="inline-flex min-h-10 items-center rounded-sm text-sm font-semibold text-brand underline-offset-4 hover:underline">
                Review my resume
              </Link>
            </div>
          </section>
          <PracticePreview />
        </div>

        <section aria-label="Practice tools" className="flex flex-1 items-center border-t border-slate-300 bg-white max-md:[@media(max-height:780px)]:hidden">
          <ul className={`${contentWidth} grid grid-cols-3 divide-x divide-slate-200 py-2 md:py-4 [@media(min-height:850px)]:lg:py-6`}>
            {WORKFLOWS.map(({ href, icon: Icon, title, shortTitle, description }) => (
              <li key={href} className={`${columnInset} px-1.5 first:pl-0 last:pr-0`}>
                <Link href={href} className="group grid min-h-9 grid-cols-[auto_minmax(0,1fr)] items-center gap-1.5 rounded-sm md:items-start md:gap-3">
                  <Icon className="size-4 text-brand md:mt-0.5 md:size-5" aria-hidden="true" />
                  <div>
                    <span className="flex items-start gap-2 text-xs font-semibold text-slate-950 group-hover:text-brand md:text-sm lg:text-base">
                      <span className="md:hidden">{shortTitle}</span>
                      <span className="hidden md:inline">{title}</span>
                      <ArrowRight className="mt-1 hidden size-3.5 shrink-0 text-brand md:block" aria-hidden="true" />
                    </span>
                    <p className="mt-1 hidden max-w-[36ch] text-sm leading-relaxed text-slate-600 md:block">{description}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <footer className="bg-brand text-white">
        <div className={`${contentWidth} grid items-start gap-y-2 py-3 max-md:[@media(max-height:600px)]:py-2 md:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] md:py-4 [@media(min-height:850px)]:lg:py-7`}>
          <div className="flex items-center gap-x-3 max-md:[@media(max-height:600px)]:hidden md:block md:pr-5">
            <BrandLink className="min-h-8 text-base text-white [&_img]:size-6 [&_img]:rounded-sm [&_img]:bg-white [&_img]:p-0.5 md:[&_img]:size-8" />
            <p className="max-w-[30ch] text-xs leading-snug text-white/90 md:mt-1 md:py-1 md:text-sm">
              Interview sessions and reports are saved locally.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-x-2 border-t border-white/25 pt-2 max-md:[@media(max-height:600px)]:border-t-0 max-md:[@media(max-height:600px)]:pt-0 md:border-t-0 md:pt-0">
            <nav aria-label="Footer navigation" className="col-span-2 grid grid-cols-2 gap-x-2">
              <div className={columnInset}>
                <h2 className={footerHeading}>Prepare</h2>
                <ul className={footerLinks}>
                  <li><Link href="/interview/new">Mock interview</Link></li>
                  <li><Link href="/history">History</Link></li>
                  <li><Link href="/resume">Review a resume</Link></li>
                </ul>
              </div>
              <div className={columnInset}>
                <h2 className={footerHeading}>Workspace</h2>
                <ul className={footerLinks}>
                  <li><Link href="/dashboard">Dashboard</Link></li>
                  <li><Link href="/settings/providers">AI providers</Link></li>
                </ul>
              </div>
            </nav>
            <div className="min-w-0 md:pl-5">
              <h2 className={footerHeading}>Developer</h2>
              <ul className={footerLinks}>
                <li className="py-1">Abhishek Sharma</li>
                <li>
                  <a className="break-all" href={`mailto:${developerEmail}`} aria-label={`Email Abhishek Sharma at ${developerEmail}`}>
                    <span className="xl:hidden">Email</span>
                    <span className="hidden xl:inline">{developerEmail}</span>
                  </a>
                </li>
                <li><a href="https://github.com/abhiishek-sharma">GitHub</a></li>
              </ul>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
