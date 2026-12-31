import Link from "next/link";
import { ArrowRight, Atom, BriefcaseBusiness, ChartNoAxesColumnIncreasing, Ellipsis, FileText, Heart, Layers, MessagesSquare, Server } from "lucide-react";
import { HeroInterview } from "@/components/home/hero-interview";
import { PracticePreview } from "@/components/home/practice-preview";
import { QuillMascot } from "@/components/QuillMascot";
import { SparkAccent } from "@/components/SparkAccent";
import { buttonVariants } from "@/components/ui/button";
import styles from "./home.module.css";

const steps = [
  { title: "Find your role", text: "Save a listing or paste a job description.", icon: BriefcaseBusiness, href: "/jobs" },
  { title: "Check your resume", text: "See which edits fit the role.", icon: FileText, href: "/resume-review" },
  { title: "Practice with Quill", text: "Try a mock interview and get feedback.", icon: MessagesSquare, href: "/practice" },
];

const roles = [
  { href: "/learn?goal=frontend", label: "Frontend", detail: "(React, etc.)", icon: Atom },
  { href: "/learn?goal=backend", label: "Backend", detail: "(Python, etc.)", icon: Server },
  { href: "/learn?goal=fullstack", label: "Full-Stack", icon: Layers },
  { href: "/learn?goal=data", label: "Data Science", icon: ChartNoAxesColumnIncreasing },
  { href: "/practice?role=product", label: "Product", icon: BriefcaseBusiness },
  { href: "/learn", label: "And more...", icon: Ellipsis },
];

export default function HomePage() {
  return (
    <div className={styles.page}>
      <title>Mocklith | Job search, resume review and interview practice</title>
      <main id="main-content" tabIndex={-1}>
        <div className={styles.opening}>
          <section aria-labelledby="home-heading" className={styles.hero}>
            <div className={styles.intro}>
              <span className={styles.early}>Free early access</span>
              <h1 id="home-heading">Practice for the{" "}
                <span>role you want.
                  <svg viewBox="0 0 343 13" fill="none" aria-hidden="true">
                    <path d="M4 8Q43 2 92 5" stroke="#b6d1bc" strokeLinecap="round" strokeWidth="4"/>
                    <path d="M122 9Q195 -1 324 8L327 12Q215 5 122 11Z" fill="#d7e3d1"/>
                  </svg>
                </span>
              </h1>
              <p>Find a role, tailor your resume and practice with Quill. All Mocklith tools are free during early access.</p>
              <div className={styles.actions}>
                <Link href="/practice" className={buttonVariants()}>Start an interview <ArrowRight aria-hidden /></Link>
                <Link href="/jobs" className={buttonVariants({ variant: "secondary" })}>Find jobs</Link>
              </div>
            </div>
            <HeroInterview />
          </section>

          <section aria-labelledby="steps-heading" className={styles.workflow}>
            <h2 id="steps-heading">From application to interview-ready.</h2>
            <p>Use the same job description at every step.</p>
            <ol>
              {steps.map(({ title, text, href, icon: Icon }, index) => (
                <li key={title}>
                  <span aria-hidden>{index + 1}</span>
                  <Icon aria-hidden strokeWidth={2.5} />
                  <h3><Link href={href}>{title}</Link></h3>
                  <p>{text}</p>
                  {index < steps.length - 1 && (
                    <svg viewBox="0 0 36 24" className={styles.stepArrow} aria-hidden>
                      <path d="M2 4Q20 -1 33 21m-9-3 10 4-2-9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </div>

        <section aria-labelledby="examples-heading" className={styles.showcase}>
          <PracticePreview />
          <div className={styles.pitch}>
            <h2 id="examples-heading">See what your interview feedback looks like.</h2>
            <p>Get detailed insights, track your progress, and improve where it matters most.</p>
            <Link href="/practice" className={buttonVariants()}>
              Try a mock interview <ArrowRight aria-hidden /><SparkAccent className={styles.burst} />
            </Link>
          </div>
        </section>

        <section aria-labelledby="role-heading" className={styles.roles}>
          <h2 id="role-heading">Practice for every role</h2>
          <p>From frontend to full-stack, Mocklith has you covered.</p>
          <ul>
            {roles.map(({ href, label, detail, icon: Icon }) => (
              <li key={label}>
                <Link href={href}>
                  <Icon aria-hidden />
                  <span>{label}{detail && <small>{detail}</small>}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="resume-heading" className={styles.resume}>
          <div className={styles.presenter}>
            <QuillMascot scene="resume" mood="encouraging" />
            <SparkAccent className={styles.spark} />
            <Heart aria-hidden className={styles.heart} />
          </div>
          <div>
            <h2 id="resume-heading">Get your resume reviewed</h2>
            <p>Make your resume stand out with AI-powered feedback and improvement tips.</p>
            <Link href="/resume-review" className={buttonVariants({ variant: "outline" })}>Review my resume</Link>
          </div>
        </section>

        <section aria-labelledby="start-heading" className={styles.cta}>
          <div>
            <h2 id="start-heading">Ready to get started?</h2>
            <p>Practice for free with Quill. No payment or API key needed.</p>
          </div>
          <Link href="/practice" aria-label="Start an interview now" className={buttonVariants({ variant: "secondary" })}>
            Start an interview <ArrowRight aria-hidden /><SparkAccent className={styles.burst} />
          </Link>
        </section>
      </main>
    </div>
  );
}
