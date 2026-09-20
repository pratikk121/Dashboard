import puppeteer from "puppeteer-core";
import fs from "fs";
import path from "path";

const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const outDir = path.resolve(process.cwd(), "qa_screenshots");

if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

async function run() {
  console.log("Launching Chrome for Visual QA Audit...");
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--window-size=1440,900"
    ]
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    
    console.log("Navigating to http://localhost:3000...");
    await page.goto("http://localhost:3000", { waitUntil: "domcontentloaded", timeout: 25000 });
    await new Promise((r) => setTimeout(r, 4000));

    // -------------------------------------------------------------
    // 1. Dark Mode (Night Ops) Default
    // -------------------------------------------------------------
    console.log("1. Capturing Desktop 1440x900 - Night Ops (Dark Mode)...");
    const darkFile = path.join(outDir, "desktop_1440_night_mode.png");
    await page.screenshot({ path: darkFile, fullPage: false });
    console.log("Saved:", darkFile);

    // -------------------------------------------------------------
    // 2. Light Mode (Day Mode)
    // -------------------------------------------------------------
    console.log("2. Switching to Day Mode (Light Theme)...");
    await page.evaluate(() => {
      const dayBtn = document.querySelector('button[aria-label="Switch to Day Mode"]');
      if (dayBtn) dayBtn.click();
    });
    await new Promise((r) => setTimeout(r, 4000));

    const lightFile = path.join(outDir, "desktop_1440_day_mode.png");
    await page.screenshot({ path: lightFile, fullPage: false });
    console.log("Saved:", lightFile);

    // -------------------------------------------------------------
    // 3. Day Mode - Satellite Layer
    // -------------------------------------------------------------
    console.log("3. Switching to Satellite Imagery Layer in Day Mode...");
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const sat = btns.find(b => b.textContent && b.textContent.includes('Satellite'));
      if (sat) sat.click();
    });
    await new Promise((r) => setTimeout(r, 4000));
    const satFile = path.join(outDir, "desktop_1440_satellite.png");
    await page.screenshot({ path: satFile, fullPage: false });
    console.log("Saved:", satFile);

    await page.close();

    // -------------------------------------------------------------
    // 4. Mobile Viewport (390x844) - Light Mode
    // -------------------------------------------------------------
    console.log("4. Capturing Mobile 390x844 in Day Mode...");
    const mobilePage = await browser.newPage();
    await mobilePage.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    
    await mobilePage.goto("http://localhost:3000", { waitUntil: "domcontentloaded", timeout: 25000 });
    await new Promise((r) => setTimeout(r, 4000));

    // Switch mobile to Day Mode
    await mobilePage.evaluate(() => {
      const dayBtn = document.querySelector('button[aria-label="Switch to Day Mode"]');
      if (dayBtn) dayBtn.click();
    });
    await new Promise((r) => setTimeout(r, 2000));

    // Switch to Mobile Incidents & Node Pane
    await mobilePage.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const railBtn = btns.find(b => b.textContent && b.textContent.includes('Incidents'));
      if (railBtn) railBtn.click();
    });
    await new Promise((r) => setTimeout(r, 2000));

    const mobileRailFile = path.join(outDir, "mobile_390_day_mode_telemetry.png");
    await mobilePage.screenshot({ path: mobileRailFile, fullPage: false });
    console.log("Saved:", mobileRailFile);
    await mobilePage.close();

    console.log("ALL QA SCREENSHOTS CAPTURED SUCCESSFULLY!");
  } catch (err) {
    console.error("QA Capture error:", err);
  } finally {
    await browser.close();
  }
}

run();
