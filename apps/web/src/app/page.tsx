import Image from "next/image";
import Link from "next/link";
import heroDesktop from "@/assets/home/hero-desktop.png";
import heroMobile from "@/assets/home/hero-mobile.png";

const ALT =
  "A typed mock-interview transcript on a sheet, marked up in red ink by Quill, the interviewer. The vague answer \u201cmore servers\u201d is circled with the note \u201cWhich part did you build?\u201d, and a quill pen rests on the page.";

function Hotspot({ href, label, className }: { href: string; label: string; className: string }) {
  return (
    <Link
      href={href}
      className={`absolute rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${className}`}
    >
      <span className="sr-only">{label}</span>
    </Link>
  );
}

export default function HomePage() {
  return (
    <main className="min-h-dvh bg-[#0f3d3a]">
      <h1 className="sr-only">Mocklith — practice interviews that push back</h1>
      <p className="sr-only">
        A written mock interview for any role. Quill reads your answer and digs into the one part
        that needs it, like a real interviewer.
      </p>

      {/* Desktop */}
      <section aria-label="Mocklith" className="relative mx-auto hidden w-full max-w-[1600px] md:block">
        <Image src={heroDesktop} alt={ALT} priority sizes="100vw" className="h-auto w-full" />
        <Hotspot href="/" label="Mocklith home" className="left-[5%] top-[4%] h-[4%] w-[10%]" />
        <Hotspot href="/interview/new" label="Practice" className="left-[78%] top-[5%] h-[3%] w-[6%]" />
        <Hotspot href="/resume" label="Résumé review" className="left-[84%] top-[5%] h-[3%] w-[6%]" />
        <Hotspot href="/history" label="Learn" className="left-[90%] top-[5%] h-[3%] w-[5%]" />
        <Hotspot
          href="/interview/new"
          label="Start a mock interview"
          className="left-[15%] top-[75%] h-[8%] w-[19%]"
        />
      </section>

      {/* Mobile */}
      <section aria-label="Mocklith" className="relative mx-auto block w-full max-w-[520px] md:hidden">
        <Image src={heroMobile} alt={ALT} priority sizes="100vw" className="h-auto w-full" />
        <Hotspot href="/" label="Mocklith home" className="left-[5%] top-[2%] h-[4%] w-[30%]" />
        <Hotspot
          href="/interview/new"
          label="Start a mock interview"
          className="left-[10%] top-[81%] h-[8%] w-[80%]"
        />
      </section>

      <footer className="mx-auto w-full max-w-[1200px] px-6 py-10 text-sm text-white/70">
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Link href="/interview/new" className="hover:text-white">Practice</Link>
          <Link href="/resume" className="hover:text-white">Resume review</Link>
          <Link href="/history" className="hover:text-white">History</Link>
          <Link href="/dashboard" className="hover:text-white">Dashboard</Link>
          <a href="https://github.com/abhiishek-sharma/mocklith" className="hover:text-white">GitHub</a>
        </nav>
        <p className="mt-4 text-white/50">Mocklith — practice interviews that push back.</p>
      </footer>
    </main>
  );
}
