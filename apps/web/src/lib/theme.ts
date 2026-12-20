export function readBrandColor(): string {
  return getComputedStyle(document.documentElement).getPropertyValue("--color-brand").trim();
}
