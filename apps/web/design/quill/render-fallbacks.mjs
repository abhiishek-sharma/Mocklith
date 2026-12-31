// Render the two page illustrations from the same rig used at runtime.
// Run with the local web app on port 3100.
import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";

const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1376, height: 2050 },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  });
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, options) {
      return getContext.call(this, type, type === "webgl2" ? { ...options, preserveDrawingBuffer: true } : options);
    };
  });
  await page.goto("http://127.0.0.1:3100/");
  for (const pose of ["peeking", "presenting"]) {
    const canvas = page.locator(`[data-quill-controller=rive][data-quill-state=${pose}] canvas[data-quill-renderer=webgl]`);
    await canvas.waitFor();
    const url = await canvas.evaluate((node) => node.toDataURL("image/webp", .96));
    const bytes = Buffer.from(url.split(",")[1], "base64");
    if (bytes.length < 4000) throw new Error(`Missing frame for ${pose}`);
    await writeFile(new URL(`../../public/mascots/${pose}.webp`, import.meta.url), bytes);
    console.log(pose, bytes.length);
  }
} finally {
  await browser.close();
}
