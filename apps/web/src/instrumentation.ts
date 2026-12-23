export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { startJobWatch } = await import("./lib/job-watch");
    startJobWatch();
  }
}
