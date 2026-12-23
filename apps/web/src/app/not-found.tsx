import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <AppShell title="Page Not Found" subtitle="This address does not lead anywhere in Mocklith.">
      <Link href="/dashboard" className={buttonVariants()}>Go to Dashboard</Link>
    </AppShell>
  );
}
