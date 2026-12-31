import { expect, test } from "@playwright/test";
import { applyOne, portalHome, portalMatches, readPortal } from "../src/lib/auto-apply/browser";
import type { Match } from "../src/lib/auto-apply/matching";

const url = "https://jobs.lever.co/example/11111111-1111-4111-8111-111111111111/apply";
const job = { id: url, title: "Data Scientist", board: "Example", locations: ["Noida"], workplaceType: "Hybrid",
  minimumYears: 3, annualSalaries: [], jobUrl: url, applyUrl: url };
const match: Match = { token: "fixture", job, source: "Career pages" };
const contact = { first: "Test", last: "Candidate", email: "test@example.invalid", phone: "0000000000", resume: Buffer.from("%PDF-fixture") };

test("career forms stop at questions and only count an explicit submission receipt", async ({ page }) => {
  let extra = "<label>Work permit<input required></label>";
  await page.route("**/*", route => route.request().url() === url ? route.fulfill({ contentType: "text/html", body:
    '<h1>Data Scientist</h1><form onsubmit="event.preventDefault();document.body.textContent=\'Application submitted!\'">' +
    '<label>Full name<input required></label><label>Email<input required type="email"></label>' +
    '<label>Resume<input required type="file"></label>' + extra + '<button>Submit application</button></form>' }) : route.abort());
  expect((await applyOne(page, match, contact)).state).toBe("review");
  expect(await page.getByLabel("Email").inputValue()).toBe("");
  extra = '<input autocomplete="one-time-code">';
  expect((await applyOne(page, match, contact)).state).toBe("review");
  extra = "";
  expect((await applyOne(page, match, contact)).state).toBe("submitted");
  for (const applyUrl of ["https://apply.workable.com/example/j/123ABC/apply/", "https://example.recruitee.com/o/test/c/new"]) {
    await page.route(applyUrl, route => route.fulfill({ contentType: "text/html", body:
      '<h1>Data Scientist</h1><form onsubmit="event.preventDefault();document.body.textContent=\'Application received\'">' +
      '<label>Name<input required></label><label>Email<input type="email" required></label>' +
      '<label>CV<input type="file" required></label><button>Submit application</button></form>' }));
    expect((await applyOne(page, { ...match, job: { ...job, applyUrl } }, contact)).state).toBe("submitted");
  }
});

test("portal links come from rendered results and applying requires a profile", async ({ page }) => {
  for (const source of ["Naukri", "Instahyre"] as const) {
    const path = source === "Naukri" ? "/job-listings-scientist-1234" : "/job-1234-scientist/";
    let profile = "";
    await page.route("**/*", route => route.fulfill({ contentType: "text/html", body:
      route.request().url() === portalHome[source]
      ? '<article><a href="' + path + '">Data Scientist</a><span class="company">Example</span><span class="location">Noida</span><span class="experience">2-3 Yrs</span></article>'
      : profile + '<h1>Data Scientist</h1><button onclick="this.innerText=\'Applied\'">Apply</button>' }));
    await page.goto(portalHome[source]);
    const results = await readPortal(page, source);
    expect(results).toHaveLength(1);
    expect(results[0].minimumYears).toBe(2);
    const listing = { ...match, source, job: results[0] };
    expect((await applyOne(page, listing)).state).toBe("review");
    profile = '<a href="' + (source === "Naukri" ? "/mnjuser/profile" : "/candidate/profile") + '">Profile</a>';
    expect((await applyOne(page, listing)).state).toBe("submitted");
    await page.unroute("**/*");
  }
});

test("batch selection requires consent, connects locally, and skips repeat jobs", async ({ page }) => {
  let applications = 0;
  await page.route("**/api/jobs/auto-apply", route => {
    const body = route.request().postData() ?? "";
    if (body.includes('"action":"connect"')) return route.fulfill({ json: { opened: "Naukri" } });
    if (body.includes('"action":"preview"')) return route.fulfill({ json: { matches: [match], notes: [] } });
    if (body.includes('"action":"apply"') && body.includes('"confirmed":true')) {
      applications++;
      return route.fulfill({ json: { state: "submitted", message: "Confirmed by fixture" } });
    }
    return route.abort();
  });
  await page.goto("/jobs/auto-apply");
  await page.locator("main:not([inert]) h1").waitFor();
  await page.getByLabel("Naukri", { exact: true }).check();
  await page.getByRole("button", { name: "Connect Naukri" }).click();
  await expect(page.getByRole("button", { name: "Return to Naukri" })).toBeVisible();
  await page.getByLabel("Career pages", { exact: true }).check();
  await page.getByLabel("Job titles or keywords").fill("Data Scientist, ML Engineer");
  await page.getByLabel("Years of experience").fill("3");
  await page.getByLabel("Country you work from").fill("India");
  await page.getByLabel("Preferred cities").fill("Noida");
  const preview = page.getByRole("button", { name: "Preview matches" });
  await expect(preview).toBeDisabled();
  await page.getByLabel("I have permission").check();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: test.info().outputPath("setup.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await preview.click();
  await page.getByLabel("Data Scientist at Example").check();
  await page.getByLabel("First name").fill(contact.first);
  await page.getByLabel("Last name").fill(contact.last);
  await page.getByLabel("Email", {exact:true}).fill(contact.email);
  await page.getByLabel("Phone").fill(contact.phone);
  await page.locator("input[type=file]").setInputFiles({ name: "test.pdf", mimeType: "application/pdf", buffer: contact.resume });
  const submit = page.getByRole("button", { name: "Auto Apply to 1 job" });
  await expect(submit).toBeDisabled();
  expect(applications).toBe(0);
  await page.getByLabel("I authorize").check();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: test.info().outputPath("batch.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await submit.click();
  await expect(page.getByText("1 confirmed", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Edit preferences" }).click();
  await preview.click();
  await expect(page.getByText(/Previously attempted/)).toBeVisible();
  expect(applications).toBe(1);
});

test("a signed-in modal-only feed falls back to a linked keyword search", async ({ context, page }) => {
  await context.route("**/*", route => route.fulfill({ contentType: "text/html", body:
    route.request().url() === portalHome.Instahyre ? '<a href="/candidate/profile/">Profile</a>' :
    route.request().url() === "https://www.instahyre.com/data-scientist-jobs/" ?
      '<article><a href="/job-123-data/">Example - Data Scientist</a><span class="location">Noida</span></article>' : "" }));
  await page.goto(portalHome.Instahyre);
  const jobs = await portalMatches(page, "Instahyre", { sources: ["Instahyre"], roles: ["science"],
    keywords: ["data scientist"], years: 3, locations: ["Noida"], remote: true, country: "India" });
  expect(jobs[0]).toMatchObject({ title: "Data Scientist", board: "Example" });
  expect(context.pages()).toHaveLength(1);
  expect(page.url()).toBe(portalHome.Instahyre);
});

test("Hirist and iimjobs parse linked listings and require a signed-in profile", async ({ page }) => {
  for (const source of ["Hirist", "iimjobs"] as const) {
    let signedIn = false;
    await page.route("**/*", route => route.fulfill({ contentType: "text/html", body:
      route.request().url() === portalHome[source]
        ? '<a href="/j/example-data-scientist-123456?ref=list">Example - Data Scientist<br>2 - 4 yrs<br>Noida<br>Python</a>'
        : (signedIn ? '<a href="/myprofile">My profile</a>' : '') +
          '<h1>Example - Data Scientist</h1><button onclick="this.innerText=\'Applied\'">Quick Apply</button>' }));
    await page.goto(portalHome[source]);
    const [result] = await readPortal(page, source);
    expect(result).toMatchObject({ board: "Example", title: "Data Scientist", locations: ["Noida"], minimumYears: 2,
      applyUrl: portalHome[source] + "j/example-data-scientist-123456" });
    const listing = { ...match, source, job: result };
    expect((await applyOne(page, listing)).state).toBe("review");
    signedIn = true;
    expect((await applyOne(page, listing)).state).toBe("submitted");
    await page.unroute("**/*");
  }
});

test("extra portals, public boards and manual results stay separate from submission", async ({ page }) => {
  const manual = { ...job, title: "ML Engineer", applyUrl: "https://remotive.com/remote-jobs/example", id: "manual", source: "Remotive" };
  await page.route("**/api/jobs/auto-apply", route => {
    const body = route.request().postData() ?? "";
    if (body.includes('"action":"connect"')) return route.fulfill({ json: { opened: true } });
    if (body.includes('"action":"preview"') && ["iimjobs","Hirist","Job boards"].every(name => body.includes(name))) {
      return route.fulfill({ json: { matches: [match], manual: [manual], notes: ["Searched Remotive."] } });
    }
    return route.abort();
  });
  await page.goto("/jobs/auto-apply");
  await page.locator("main:not([inert]) h1").waitFor();
  for (const name of ["Hirist", "iimjobs"]) {
    await page.getByLabel(name, {exact:true}).check();
    await page.getByRole("button", {name: "Connect " + name}).click();
    await expect(page.getByRole("button", {name: "Return to " + name})).toBeVisible();
  }
  await page.getByLabel("Job boards", {exact:true}).check();
  await page.getByLabel("Job titles or keywords").fill("Machine Learning, Data Scientist");
  await page.getByLabel("Years of experience").fill("3");
  await page.getByLabel("Country you work from").fill("India");
  await page.getByLabel("I have permission").check();
  await page.context().route("https://**/*", route => route.abort());
  for (const site of ["LinkedIn","Indeed","Foundit","TimesJobs","Wellfound","Cutshort","Shine","Internshala","Y Combinator"]) {
    const link = page.getByRole("link", { name: site, exact: true });
    await expect(link).toHaveAttribute("href", /^https:\/\//);
    if (["LinkedIn","Indeed","Foundit"].includes(site)) await expect(link).toHaveAttribute("href", /machine(%20|-)learning/i);
    const destination = await link.getAttribute("href");
    await page.context().route(url => url.href === destination, route => route.fulfill({contentType: "text/html", body: "Fixture " + site}));
    const popup = page.waitForEvent("popup");
    await link.click();
    const tab = await popup;
    await expect(tab.locator("body")).toContainText("Fixture " + site);
    await tab.close();
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: test.info().outputPath("sources.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", {name: "Preview matches"}).click();
  await expect(page.getByText("Searched Remotive.")).toBeVisible();
  await page.getByText("Manual applications (1)").click();
  await expect(page.getByRole("link", { name: /ML Engineer/ })).toHaveAttribute("href", manual.applyUrl);
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await page.screenshot({ path: test.info().outputPath("manual.png"), fullPage: true });
});

test("publisher search shows configuration status and supports selecting all nine portals independently", async ({page}) => {
  const sites = ["LinkedIn", "Indeed", "Foundit", "TimesJobs", "Wellfound", "Cutshort", "Shine", "Internshala", "Y Combinator"];
  let configured = false;
  let payload = "";
  await page.route("**/api/jobs/auto-apply", route => {
    const body = route.request().postData() ?? "";
    if (body.includes('"action":"capabilities"')) return route.fulfill({ json: { jsearch: configured } });
    if (body.includes('"action":"preview"')) {
      payload = body;
      return route.fulfill({ json: { matches: [match], manual: [], notes: ["Indeed · 1 listing from JSearch before filtering."] } });
    }
    return route.abort();
  });
  await page.goto("/jobs/auto-apply");
  await page.locator("main:not([inert]) h1").waitFor();
  await page.getByText(/Search more portals/).click();
  await expect(page.getByPlaceholder("Paste your key")).toBeVisible();
  configured = true;
  await page.reload();
  await expect(page.getByText(/Search more portals · 0 selected/)).toBeVisible();
  for (const [index, site] of sites.entries()) {
    await page.getByRole("checkbox", {name:site, exact:true}).check();
    await expect(page.getByText("Search more portals · " + (index + 1) + " selected")).toBeVisible();
  }
  await page.getByLabel("Job titles or keywords").fill("Data Scientist");
  await page.getByLabel("Years of experience").fill("3");
  await page.getByLabel("Country you work from").fill("India");
  await page.getByLabel("I have permission").check();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: test.info().outputPath("publishers.png"), fullPage: true });
  await page.getByRole("button",{name:"Preview matches"}).click();
  await expect(page.getByText(/Indeed · 1 listing/)).toBeVisible();
  expect(payload).toContain('"publishers":' + JSON.stringify(sites));
  expect(payload).toContain('"sources":[]');
});

test("local users can add a masked key, opt into persistence and remove it", async ({page}) => {
  const key = "fake-portal-key-for-test";
  let submitted = "";
  await page.route("**/api/jobs/auto-apply", route => {
    const data = route.request().postData() ?? "";
    if (data.includes('"action":"capabilities"')) return route.fulfill({json:{jsearch:false}});
    submitted = data;
    return route.fulfill({json:{matches:[],notes:["No listings for this search"]}});
  });
  await page.goto("/jobs/auto-apply");
  const panel = page.getByText(/Search more portals/);
  const input = page.getByPlaceholder("Paste your key");
  const use = page.getByRole("button", {name:"Use key"});
  await page.locator("main:not([inert]) h1").waitFor();
  await panel.click();
  await expect(input).toHaveAttribute("type","password");
  await expect(use).toBeDisabled();
  await input.fill(key);
  await use.click();
  await expect(page.getByText("Key set for this page")).toBeVisible();
  await page.reload();
  await page.locator("main:not([inert]) h1").waitFor();
  await panel.click();
  await expect(input).toHaveValue("");
  await input.fill(key);
  await page.getByLabel(/Remember on this device/).check();
  await use.click();
  await expect(page.getByText("Key saved in this browser")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Key saved in this browser")).toBeVisible();
  await page.getByRole("checkbox",{name:"Indeed"}).check();
  await page.getByLabel("Job titles or keywords").fill("ML");
  await page.getByLabel("Years of experience").fill("2");
  await page.getByLabel("Country you work from").fill("India");
  await page.getByLabel("I have permission").check();
  await page.getByRole("button",{name:"Preview matches"}).click();
  await expect(page.getByText("No listings for this search")).toBeVisible();
  expect(submitted).toContain(key);
  await page.getByRole("button",{name:"Edit preferences"}).click();
  await page.getByRole("button",{name:"Remove key"}).click();
  await expect(input).toHaveValue("");
  await page.reload();
  await page.locator("main:not([inert]) h1").waitFor();
  await panel.click();
  await expect(input).toHaveValue("");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior:"instant" }));
  await page.screenshot({path:test.info().outputPath("configure.png"),fullPage:true});
});

test("fit screening holds uncertain roles outside the authorized batch", async ({ page }) => {
  let applications = 0;
  await page.route("**/api/jobs/auto-apply", async route => {
    const body=route.request().postData() ?? "";
    if (body.includes('"action":"capabilities"')) return route.fulfill({json:{jsearch:false}});
    if (body.includes('"action":"preview"')) {
      expect(body).toContain('"skills":["Python","SQL"]');
      expect(body).toContain('"workRights":"authorized"');
      expect(body).toContain('"fullTime":true');
      expect(body).toContain('"minimum":900000');
      expect(body).toContain('"currency":"INR"');
      return route.fulfill({json:{ matches:[match], notes:[], screened:[
        {job:{...job,id:"two",title:"Lead Analyst",applyUrl:url+"?2"},status:"review",reason:"Check seniority."},
        {job:{...job,id:"three",title:"BI Analyst",applyUrl:url+"?3"},status:"skip",reason:"Below your minimum salary."}
      ]}});
    }
    if (body.includes('"action":"apply"')) applications++;
    return route.abort();
  });
  await page.goto("/jobs/auto-apply");
  await page.locator("main:not([inert]) h1").waitFor();
  await page.getByLabel("Career pages",{exact:true}).check();
  await page.getByLabel("Job titles or keywords").fill("Data Scientist, Analyst");
  await page.getByLabel("Years of experience").fill("3");
  await page.getByLabel("Country you work from").fill("India");
  await page.getByLabel("Preferred cities").fill("Noida");
  const screen=page.getByLabel("Screen matches before applying");
  await screen.check();
  await expect(page.getByLabel("Skills on your résumé")).toBeVisible();
  await screen.uncheck();
  await expect(page.getByLabel("Skills on your résumé")).toBeHidden();
  await screen.check();
  await page.getByLabel("Skills on your résumé").fill("Python, SQL");
  await page.getByLabel("Work authorization").selectOption("authorized");
  await page.getByLabel("Full-time only").check();
  await page.getByLabel("Minimum annual pay").fill("900000");
  await page.getByLabel("Currency").fill("inr");
  await page.getByLabel("I have permission").check();
  await page.getByRole("button",{name:"Preview matches"}).click();
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByText(/Noida · Hybrid · Career pages/)).toBeVisible();
  await page.getByText("Outside the batch (2)").click();
  await expect(page.getByText("Review · Check seniority.")).toBeVisible();
  await expect(page.getByText("Skip · Below your minimum salary.")).toBeVisible();
  await expect(page.getByRole("checkbox",{name:/Lead Analyst|BI Analyst/})).toHaveCount(0);
  await expect(page.getByLabel("Data Scientist at Example")).not.toBeChecked();
  await expect(page.getByRole("button",{name:/Auto Apply to/})).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({path:test.info().outputPath("screen.png"),fullPage:true});
  expect(applications).toBe(0);
});

test("stale titles, changed questions and extra consent stop a simulated application", async ({ page }) => {
  let title = "Senior Data Scientist";
  let extra = "";
  let after = "";
  let sent = 0;
  await page.exposeFunction("countAttempt", () => { sent++; });
  await page.route("**/*", route => route.request().url() === url ? route.fulfill({
    contentType: "text/html",
    body: `<h1>${title}</h1><form onsubmit="event.preventDefault();countAttempt();document.body.textContent='Application submitted!'">
      <label>Name<input required></label><label>Email<input type="email" required></label>
      <label>Resume<input type="file" required></label>${extra}
      <button>Submit application</button></form>
      <script>document.querySelector('input[type=file]').onchange = () => {
        document.querySelector("form").insertAdjacentHTML('beforeend', ${JSON.stringify(after)});
      };</script>` }) : route.abort());
  expect((await applyOne(page, match, contact)).state).toBe("review");
  await expect(page.getByLabel("Email")).toHaveValue("");
  title = job.title;
  for (const question of ['<label>Visa status<select><option>Citizen</option></select></label>',
    '<label>Share my data<input type="checkbox" checked></label>', '<textarea aria-label="Salary"></textarea>']) {
    extra = question;
    expect((await applyOne(page, match, contact)).state).toBe("review");
    await expect(page.getByLabel("Email")).toHaveValue("");
    extra = "";
    after = question;
    expect((await applyOne(page, match, contact)).state).toBe("review");
    after = "";
  }
  expect(sent).toBe(0);
});
