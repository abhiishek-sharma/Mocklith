import Link from "next/link";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <WorkspacePage guidance="You can start again from the Mocklith homepage." title="Page Not Found" subtitle="This address does not lead anywhere in Mocklith.">
      <Link href="/dashboard" className={buttonVariants()}>Go to Dashboard</Link>
    </WorkspacePage>
  );
}
