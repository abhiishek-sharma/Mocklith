import { createRequire } from "node:module";
import { packager } from "@electron/packager";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const desktop = join(root, "desktop");
const build = join(desktop, "build");
const version = JSON.parse(readFileSync(join(root, "package.json"))).version;
const { dependencies, ...manifest } = JSON.parse(readFileSync(join(desktop, "package.json")));
const assets = mkdtempSync(join(build, "stage-"));
const app = join(assets, "shell");
const web = join(assets, "web");
const source = resolve(process.env.MOCKLITH_WEB_BUILD || join(root, "apps", "web"));
const next = join(source, ".next");
const standalone = join(next, "standalone");
const server = standalone;
if (!existsSync(join(server, "server.js"))) throw new Error("Build the standalone Next.js server before packaging.");
mkdirSync(app);
for (const file of ["main.cjs", "starting.html", "icon.png"]) cpSync(join(desktop, file), join(app, file));
writeFileSync(join(app, "package.json"), JSON.stringify({ ...manifest, version }));
for (const filename of ["LICENSE", "LICENSE-MIT"]) cpSync(join(root, filename), join(app, filename));
const copyTree = (from, to) => cpSync(from, to, { recursive: true, verbatimSymlinks: true });
copyTree(server, web);
copyTree(join(next, "static"), join(web, ".next/static"));
copyTree(join(source, "public"), join(web, "public"));
// Playwright loads the installed Chrome driver dynamically, outside Next's static trace.
copyTree(join(source, "node_modules/playwright-core"), join(web, "node_modules/playwright-core"));
const mac = process.platform === "darwin";
let icon;
if (mac) {
  const icons = join(assets, "Mocklith.iconset");
  mkdirSync(icons);
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const side = String(size * scale);
      const filename = "icon_" + size + "x" + size + (scale === 2 ? "@2x" : "") + ".png";
      execFileSync("sips", ["-z", side, side, join(desktop, "icon.png"), "--out", join(icons, filename)]);
    }
  }
  icon = join(assets, "Mocklith.icns");
  execFileSync("iconutil", ["-c", "icns", icons, "-o", icon]);
} else if (process.platform === "win32") {
  // ICO containers accept a PNG payload at 256px.
  const sharp = createRequire(join(source, "package.json"))("sharp");
  const png = await sharp(join(desktop, "icon.png")).resize(256, 256).png().toBuffer();
  const header = Buffer.from([0,0,1,0,1,0,0,0,0,0,1,0,32,0,0,0,0,0,22,0,0,0]);
  header.writeUInt32LE(png.length, 14);
  icon = join(assets, "Mocklith.ico");
  writeFileSync(icon, Buffer.concat([header, png]));
}
const [output] = await packager({
  dir: app, name: "Mocklith", appBundleId: "app.mocklith.desktop", appVersion: version,
  electronVersion: dependencies.electron, electronZipDir: process.env.MOCKLITH_ELECTRON_ZIPS,
  platform: process.platform, arch: process.arch, icon,
  out: join(root, "dist"), overwrite: true, prune: false, asar: false,
  extraResource: [web],
  ...(mac ? { osxSign: false } : {}),
});
// Preserve PyInstaller's relative framework links when moving the API.
const resources = mac ? join(output, "Mocklith.app/Contents/Resources") : join(output, "resources");
copyTree(join(build, "mocklith-api"), join(resources, "mocklith-api"));
if (mac) {
  const bundle = join(output, "Mocklith.app");
  execFileSync("codesign", ["--force", "--deep", "--sign", "-", bundle]);
  execFileSync("codesign", ["--verify", "--deep", "--strict", bundle]);
}
console.log("Packaged " + output);
