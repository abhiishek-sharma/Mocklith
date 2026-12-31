/** The built-in steps answer at once, so a slow answer means that something is wrong. */
export const BUILT_IN_WAIT_MS = 4_000;

/** People's own models think, retry and repair, and a model on their own machine has to load first. */
export function providerWait(configs: { providerId: string }[]): number {
  if (!configs.length) return BUILT_IN_WAIT_MS;
  return configs.some(config => config.providerId === "ollama") ? 600_000 : 180_000;
}

/** Say what happened with the person's own provider, and what was used in its place. */
export function providerNotice(error: unknown, used: string): string {
  const reason = error instanceof Error ? error.message.trim() : "";
  if (error instanceof DOMException && error.name === "AbortError") return `You skipped your provider. ${used}`;
  if (/timed out/i.test(reason)) return `Your provider took too long to answer. ${used}`;
  return `Your provider could not finish this step${reason ? `: ${reason.replace(/[.\s]+$/, "")}` : ""}. ${used}`;
}
