/* Browser regression uses fixture routes; never writes real customer records. */
const fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http"),
  { spawn } = require("node:child_process");
const out = path.resolve(process.env.UI_OUTPUT_DIR || "output/ui-regression");
fs.mkdirSync(out, { recursive: true });
for (const file of ["failure.txt", "results.json"])
  fs.rmSync(path.join(out, file), { force: true });
const session = "ui-contract-" + process.pid;
const results = [];
let server;
let directBrowser, directContext, directPage;
const directPlaywright = process.env.UI_DIRECT_PLAYWRIGHT_PATH;
async function directCommand(args) {
  switch (args[0]) {
    case "open": {
      const { chromium } = require(directPlaywright);
      const config = JSON.parse(fs.readFileSync(args[args.indexOf("--config") + 1], "utf8")).browser;
      directBrowser = await chromium.launch(config.launchOptions);
      directContext = await directBrowser.newContext(config.contextOptions);
      // Direct mode is exclusively for isolated fixture tests, never real account data.
      await directContext.route("**/*", async route => {
        const target = new URL(route.request().url());
        if (["127.0.0.1","localhost"].includes(target.hostname)) return route.continue();
        return route.abort("blockedbyclient");
      });
      if (directContext.routeWebSocket) await directContext.routeWebSocket("**/*", socket => socket.close());
      directPage = await directContext.newPage();
      // Navigation can abort an asynchronous fixture request before it finishes.
      // Newer Playwright reports the late mock response as already handled.
      const registerRoute = directPage.route.bind(directPage);
      directPage.route = (url, handler, options) => registerRoute(url, async (...routeArgs) => {
        try { return await handler(...routeArgs); }
        catch (error) {
          if (!String(error?.message).includes("Route is already handled!")) throw error;
        }
      }, options);
      directPage.on("console", msg => {
        if (process.env.UI_TRACE_CONSOLE) console.warn(msg.type(), msg.text());
      });
      return "";
    }
    case "state-load":
      throw Error("Direct fixture execution does not accept saved authentication state.");
    case "goto":
      await directPage.goto(args[1]);
      return "";
    case "run-code": {
      const run = eval("(" + args[1] + ")");
      const result = await run(directPage);
      return "### Result\n" + JSON.stringify(result);
    }
    case "screenshot":
      await directPage.screenshot({path:args[args.indexOf("--filename")+1]});
      return "";
    case "close":
      await directContext?.close();
      await directBrowser?.close();
      return "";
    default: throw Error("Unknown direct fixture command: " + args[0]);
  }
}

function command(args) {
  if (directPlaywright) return directCommand(args);
  return new Promise((resolve, reject) => {
    const child = spawn(
      "npx",
      [
        "--yes",
        "--package",
        "@playwright/cli@0.1.25",
        "playwright-cli",
        "-s=" + session,
        ...args,
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    let stdout = "",
      stderr = "";
    child.stdout.on("data", (b) => (stdout += b));
    child.stderr.on("data", (b) => (stderr += b));
    child.on("error", reject);
    child.on("exit", (code) =>
      code || stdout.includes("### Error")
        ? reject(Error((stdout + "\n" + stderr).slice(0, 2500)))
        : resolve(stdout),
    );
  });
}
(async () => {
  let base = process.env.UI_BASE_URL;
  if (directPlaywright && (base || process.env.UI_AUTH_URL || process.env.UI_STORAGE_STATE)) throw Error("Direct fixture runner accepts only its own local static fixture server.");
  if (!base) {
    server = http.createServer((req, res) => {
      let file = path.resolve(
        "dist",
        "." + decodeURIComponent(new URL(req.url, "http://local").pathname),
      );
      if (
        file !== path.resolve("dist") &&
        !file.startsWith(path.resolve("dist") + path.sep)
      ) {
        res.writeHead(403).end();
        return;
      }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory())
        file = path.join(file, "index.html");
      if (!fs.existsSync(file)) {
        res.writeHead(404).end();
        return;
      }
      const ext = path.extname(file);
      res.setHeader(
        "Content-Type",
        {
          ".html": "text/html",
          ".js": "application/javascript",
          ".css": "text/css",
          ".svg": "image/svg+xml",
        }[ext] || "application/octet-stream",
      );
      fs.createReadStream(file).pipe(res);
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    base = "http://127.0.0.1:" + server.address().port;
  }
  const config = path.join(out, "cli.config.json");
  const contextOptions = process.env.VERCEL_OIDC_TOKEN
    ? {
        extraHTTPHeaders: {
          "x-vercel-trusted-oidc-idp-token": process.env.VERCEL_OIDC_TOKEN,
        },
      }
    : undefined;
  fs.writeFileSync(
    config,
    JSON.stringify({
      browser: {
        browserName: "chromium",
        isolated: true,
        launchOptions: {
          channel: process.env.CI ? "chromium" : "chrome",
          headless: true,
          ...(process.env.UI_BROWSER_EXECUTABLE_PATH ? { executablePath: process.env.UI_BROWSER_EXECUTABLE_PATH } : {}),
          ...(process.env.UI_BROWSER_PROXY_SERVER ? {proxy: {server: process.env.UI_BROWSER_PROXY_SERVER, bypass: "127.0.0.1,localhost"}} : {}),
        },
        ...(contextOptions ? { contextOptions } : {}),
      },
      outputDir: out,
      outputMode: "file",
      timeouts: { action: 7000, navigation: 20000 },
    }),
  );
  await command(["open", "about:blank", "--config", config]);
  if(process.env.UI_STORAGE_STATE)await command(["state-load",process.env.UI_STORAGE_STATE]);
  if (process.env.UI_AUTH_URL) await command(["goto", process.env.UI_AUTH_URL]);
  async function run(name, file) {
    if(file==="live-vision-quality.js"&&process.env.LIVE_VISION!=="1")throw Error("Live provider tests require explicit LIVE_VISION=1");
    let code = fs
      .readFileSync("tests/ui/" + file, "utf8")
      .trim()
      .replace(/;$/, "")
      .replaceAll("__BASE_URL__", base.replace(/\/$/, ""));
    if (process.env.UI_NAVIGATION_WAIT_UNTIL === "domcontentloaded") {
      code = `async page => {
        const goto = page.goto.bind(page), reload = page.reload.bind(page);
        page.goto = (url, options = {}) => goto(url, {waitUntil: "domcontentloaded", timeout: ${Number(process.env.UI_NAVIGATION_TIMEOUT_MS) || 30000}, ...options});
        page.reload = (options = {}) => reload({waitUntil: "domcontentloaded", timeout: ${Number(process.env.UI_NAVIGATION_TIMEOUT_MS) || 30000}, ...options});
        return await (${code})(page);
      }`;
    }
    let output;try {output=await command(["run-code", code]);}catch(e){await command(["screenshot","--filename",path.join(out,"failure.png")]).catch(()=>{});const state=await command(["run-code", 'async page => ({body:await page.locator("body").innerText(), requests:page._follow?.requests})']).catch(()=>"");fs.writeFileSync(path.join(out,"failure-state.txt"),state);throw e;}
    if(!output.includes("### Result")){const state=await command(["run-code",'async page=>({body:await page.locator("body").innerText(),dialogs:page._dialogs})']).catch(()=>"unable to read");fs.writeFileSync(path.join(out,"missing-result-state.txt"),state);}
    const match = output.match(/### Result\s*\n([^\n]+)/);
    if (!match)
      throw Error(name + ": missing result: " + output.slice(0, 1200));
    const result = JSON.parse(match[1]);
    if (result.errors?.length)
      throw Error(name + ": " + result.errors.join("\n"));
    results.push({ name, ...result });
    console.log("PASS " + name);
  }
  if(process.env.UI_SCENARIO){await run("fixture load","setup.js");await run(process.env.UI_SCENARIO,process.env.UI_SCENARIO);fs.writeFileSync(path.join(out,"results.json"),JSON.stringify({passed:true,results},null,2));return;}
  await run("fixture load", "setup.js");
  await run("desktop date/select/keyboard", "controls.js");
  await run("fixture reset", "setup.js");
  await run("shared component system", "component-system.js");
  await run("fixture reset", "setup.js");
  await run("mobile modal/scroll/drawer", "mobile.js");
  await run("search alignment and filtering", "search.js");
  await run("fixture reset", "setup.js");
  await run("follow-up failure/retry", "followup.js");
  await run("fixture reset", "setup.js");
  await run("settings menu and separate account dialogs", "settings-menu.js");
  await run("fixture reset", "setup.js");
  await run("agent capture settings and agenda", "agent-capture.js");
  await run("fixture reset", "setup.js");
  await run("account gate, login and logout", "account.js");
  await run("fixture reset", "setup.js");
  await run("invite code and linked registration", "invite-links.js");
  await run("fixture reset", "setup.js");
  await run("business entry regression", "workflows.js");
  await run("Mingya automatic capture and install guide", "mingya-capture.js");
  await run("fixture reset", "setup.js");
  await run("Kachabao shared source tab, install and manual fallback", "kachabao-capture.js");
  await run("fixture reset", "setup.js");
  await run("FWD automatic capture and install guide", "fwd-capture.js");
  await run("FWD import footer layout", "fwd-footer-measure.js");
  await run("FWD import bulk merge", "fwd-bulk-probe.js");
  await run("FWD import stale page resync", "fwd-cloud-mismatch.js");
  await run("fixture reset", "setup.js");
  await run("mobile compact page headers", "mobile-header.js");
  await run("fixture reset", "setup.js");
  await run("mobile AI icon, quick add, filters and sheet footer", "mobile-comments.js");
  await run("fixture reset", "setup.js");
  await run("full mobile preview data", "mock-data-preview.js");
  await run("fixture reset", "setup.js");
  await run("mobile task-group visibility and type hierarchy", "followup-future-mobile.js");
  await run("fixture reset", "setup.js");
  await run("workbench renewal reminders and copy", "renewal-reminders.js");
  await run("fixture reset", "setup.js");
  await run("row-scoped reminder writes and failure recovery", "renewal-row-saving.js");
  await run("fixture reset", "setup.js");
  await run("renewal decision, customer link and contact cards", "renewal-decision.js");
  await run("fixture reset", "setup.js");
  await run("workbench section navigation", "workbench-navigation.js");
  await run("fixture reset", "setup.js");
  await run("applicant reminders, editable draft and payment confirmation", "customer-policy-reminders.js");
  await run("fixture reset", "setup.js");
  await run("confirmed installment advances across all renewal entrypoints", "renewal-paid-state.js");
  await run("fixture reset", "setup.js");
  await run("mobile redesign flow", "mobile-redesign.js");
  await run("fixture reset", "setup.js");
  await run("desktop layout preservation", "desktop-redesign-check.js");
  await run("fixture reset", "setup.js");
  await run("density and customer search", "density.js");
  await run("fixture reset", "setup.js");
  await run("contact basic information", "contact-basics.js");
  await run("fixture reset", "setup.js");
  await run("chat OCR, evidence, archive and tasks", "chat-followup.js");
  await run("fixture reset", "setup.js");
  await run("paste chat screenshots", "chat-paste.js");
  await run("fixture reset", "setup.js");
  await run("unified customer profile/followup/policies", "customer-detail.js");
  await run("fixture reset", "setup.js");
  await run("AI configuration and connected analysis", "ai-settings.js");
  await run("fixture reset", "setup.js");
  await run("AI generated todo list", "ai-todos.js");
  await run("fixture reset", "setup.js");
  await run("AI fresh follow-up evidence and policy context", "followup-evidence-v2.js");
  await run("fixture reset", "setup.js");
  await run("AI auto refresh, retry and stale result guard", "analysis-refresh-retry.js");
  await run("fixture reset", "setup.js");
  await run("manual AI retry joins automatic evidence read", "analysis-auto-manual-race.js");
  await run("fixture reset", "setup.js");
  await run("vision tiles, retry and full-bubble review", "vision-import.js");
  await run("fixture reset", "setup.js");
  await run("timeline, colors, date and motion", "followup-presentation.js");
  await run("fixture reset", "setup.js");
  await run("AI evidence long-text collapse", "evidence-collapse.js");
  await run("fixture reset", "setup.js");
  await run("record edit/delete, zoom, marquee and partial drafts", "history-import-actions.js");
  await run("fixture reset", "setup.js");
  await run("customer category filters, task deletion and simplified import", "filter-task-simplify.js");
  await run("fixture reset", "setup.js");
  await run("explicit profile save, shared selection and original dialog", "autosave-components.js");
  await run("fixture reset", "setup.js");
  await run("global notices, category deletion and breathing motion", "global-notifications.js");
  await run("fixture reset", "setup.js");
  await run("recording import, segmentation and neutral summary", "audio-import.js");
  await run("fixture reset", "setup.js");
  await run("MOV and MP4 recording import and playback", "audio-mov.js");
  await run("fixture reset", "setup.js");
  await run("long record fold by overflow", "long-text-fold.js");
  await run("fixture reset", "setup.js");
  await run("contact card record fold", "card-text-fold.js");
  await run("fixture reset", "setup.js");
  await run("profile wheel scrolling and long-text collapse", "profile-scroll.js");
  await run("fixture reset", "setup.js");
  await run("site style: shell, mobile account and downloads", "site-style-coverage.js");
  await run("fixture reset", "setup.js");
  await run("policy style, payment semantics and mobile layout", "policy-v28.js");
  await run("fixture reset", "setup.js");
  await run("grouped tags and management", "tag-groups.js");
  await run("fixture reset", "setup.js");
  await run("inline contact creation across person pickers", "people-create.js");
  await run("fixture reset", "setup.js");
  await run("multiple custom tasks on one lead", "lead-tasks.js");
  await run("fixture reset", "setup.js");
  await run("standalone to-dos and optional follow-up", "workbench-tasks-v32.js");
  await run("fixture reset", "setup.js");
  await run("workbench calendar layering, collision and date selection", "workbench-date-layer.js");
  await run("fixture reset", "setup.js");
  await run("retired status remains discoverable without a separate filter", "followup-status-v31.js");
  await run("fixture reset", "setup.js");
  await run("compact policy-number and product search", "policy-search-v31.js");
  await run("component acceptance", "acceptance.js");
  await run("fixture reset", "setup.js");
  await run("mobile visible viewport navigation", "mobile-viewport-nav.js");
  fs.writeFileSync(
    path.join(out, "results.json"),
    JSON.stringify({ passed: true, results }, null, 2),
  );
})()
  .catch((e) => {
    fs.writeFileSync(path.join(out, "failure.txt"), String(e));
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await command(["close"]).catch(() => {});
    fs.rmSync(path.join(out, "cli.config.json"), { force: true });
    server?.close();
  });
