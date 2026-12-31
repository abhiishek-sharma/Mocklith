// Launch the actual desktop executable with a disposable browser profile.
const assert = require("node:assert/strict");
const { mkdtempSync, existsSync } = require("node:fs");
const { join, resolve } = require("node:path");
const { tmpdir } = require("node:os");
const { _electron: electron } = require("../../apps/web/node_modules/playwright");
const { setTimeout: sleep } = require("node:timers/promises");
const dir = resolve(__dirname, "../../dist/Mocklith-" + process.platform + "-" + process.arch);
const binary = join(dir, process.platform === "darwin" ? "Mocklith.app/Contents/MacOS/Mocklith"
  : process.platform === "win32" ? "Mocklith.exe" : "Mocklith");
const profile = mkdtempSync(join(tmpdir(), "Mocklith smoke "));
const base = "http://127.0.0.1:3416";
const api = "http://127.0.0.1:8416";
const failures = [];
async function reachable(url) {
  try { await fetch(url, {signal:AbortSignal.timeout(1200)}); return true; } catch { return false; }
}

async function run(relaunch) {
  const instance = await electron.launch({ executablePath:binary, args:["--user-data-dir=" + profile], timeout:45000 });
  instance.process().stderr.on("data", text => {
    if (/Error|Traceback|Exception|not found|failed to load/i.test(text)) console.error(String(text).slice(0, 450));
  });
  try {
    const page = await instance.firstWindow({timeout:30000});
    page.on("pageerror", error => failures.push(error.message));
    page.setDefaultTimeout(40000);
    await page.waitForURL(base + "/", {timeout:70000});
    await page.locator("main:not([inert])").first().waitFor();
    assert.equal(await page.evaluate(() => typeof window.require), "undefined");
    const health = await (await fetch(api + "/health")).json();
    assert.equal(health.dependencies.database, "ok");
    const curriculum = await fetch(api + "/api/v1/coach/curriculum");
    assert.equal(curriculum.status,200);
    assert.ok((await curriculum.text()).length > 100);
    console.log("Verified API, database, lessons, renderer isolation");
    if (relaunch) {
      assert.equal(await page.evaluate(() => localStorage.getItem("mocklith-smoke")), "saved");
      console.log("Verified profile persistence after restart");
      return;
    }
    await page.evaluate(() => localStorage.setItem("mocklith-smoke","saved"));
    await page.screenshot({path:join(profile, "home.png")});
    for (const path of ["/practice","/resume-review","/learn","/jobs","/jobs/auto-apply","/history","/dashboard","/settings"]) {
      await page.goto(base+path,{waitUntil:"domcontentloaded"});
      const main = page.locator("main:not([inert])").first();
      await main.waitFor();
      assert.ok((await main.innerText()).length>10, "Empty route " + path);
      console.log(path, await page.title());
      if (path === "/jobs/auto-apply") {
        await page.getByText(/Search more portals/).click();
        await page.getByPlaceholder("Paste your key").waitFor();
        await page.getByLabel("Career pages", {exact:true}).check();
        await page.getByLabel("Job titles or keywords").fill("Engineering");
        await page.getByLabel("Years of experience").fill("3");
        assert.equal(await page.getByRole("button",{name:"Preview matches"}).isDisabled(),true);
      }
    }
  } finally {
    await instance.close();
    for (let i=0; i<40 && ((await reachable(api + "/health")) || (await reachable(base))); ++i) await sleep(250);
    assert.equal(await reachable(base),false,"Web service still running");
    assert.equal(await reachable(api + "/health"),false,"API still running");
  }
}
(async()=>{
  assert.ok(existsSync(binary), binary);
  assert.ok(!await reachable(base) && !await reachable(api+"/health"), "Ports in use");
  console.log("Testing",binary, "profile",profile);
  await run(false);
  await run(true);
  assert.deepEqual(failures,[]);
  if (process.platform === "darwin") {
    require("node:child_process").execFileSync("codesign", ["--verify", "--deep", "--strict", join(dir,"Mocklith.app")]);
    console.log("Verified signature after two launches");
  }
  console.log("Desktop smoke passed");
})().catch(error=>{ console.error(error); process.exitCode=1; });
