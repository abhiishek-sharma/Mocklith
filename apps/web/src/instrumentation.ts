export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { startEmployerJobIndex } = await import("./lib/employer-jobs");
    const { startJobWatch } = await import("./lib/job-watch");
    startEmployerJobIndex();
    startJobWatch();
  }
}
