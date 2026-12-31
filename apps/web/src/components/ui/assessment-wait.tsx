"use client";

import { useEffect, useState } from "react";

/** A delayed message avoids flashing a loading panel on a reused result. */
export function AssessmentWait({ lesson = false }: { lesson?: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 8000);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div role="status" className="text-sm text-body">
      {slow && (lesson
        ? "Still checking your answer. You can read the example while you wait."
        : "The review is taking a little longer. Keep this tab open. You only need to submit once.")}
    </div>
  );
}
