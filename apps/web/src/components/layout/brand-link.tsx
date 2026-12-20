import Image from "next/image";
import Link from "next/link";
import mark from "@/assets/mocklith-mark.png";
import { cn } from "@/lib/utils";

export function BrandLink({ className, onClick }: { className?: string; onClick?: () => void }) {
  return (
    <Link
      href="/"
      aria-label="Mocklith home"
      className={cn("inline-flex min-h-11 shrink-0 items-center gap-2 rounded-sm font-sans text-xl font-semibold tracking-tight text-slate-950", className)}
      onClick={onClick}
    >
      <Image src={mark} alt="" width={40} height={40} className="size-10 shrink-0 object-contain" unoptimized />
      <span>Mocklith</span>
    </Link>
  );
}
