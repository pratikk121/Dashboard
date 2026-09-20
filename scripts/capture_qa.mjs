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
    // -------------------------------------------------------------
    // 1. Desktop Viewport (1440x900) - Primary Topo (Day Ops)
    // -------------------------------------------------------------
    console.log("1. Capturing Desktop 1440x900 - Topo Basemap...");
    const desktopPage = await browser.newPage();
    await desktopPage.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    
    await desktopPage.goto("http://localhost:3000", { waitUntil: "networkidle2", timeout: 20000 });
    await new Promise((r) => setTimeout(r, 3000));

    // Explicitly click Topo button to capture Topo basemap
    await desktopPage.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const topo = btns.find(b => b.textContent && b.textContent.includes('Topo'));
      if (topo) topo.click();
    });
    await new Promise((r) => setTimeout(r, 3500));

    const desktopFile = path.join(outDir, "desktop_1440_topo.png");
    await desktopPage.screenshot({ path: desktopFile, fullPage: false });
    console.log("Saved:", desktopFile);

    // -------------------------------------------------------------
    // 2. Desktop Viewport - Satellite Imagery Layer
    // -------------------------------------------------------------
    console.log("2. Switching to Satellite Imagery Layer...");
    await desktopPage.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const sat = btns.find(b => b.textContent && b.textContent.includes('Satellite'));
      if (sat) sat.click();
    });
    await new Promise((r) => setTimeout(r, 3500));
    const satFile = path.join(outDir, "desktop_1440_satellite.png");
    await desktopPage.screenshot({ path: satFile, fullPage: false });
    console.log("Saved:", satFile);

    // -------------------------------------------------------------
    // 3. Desktop Viewport - Night Ops Mode (Dark Theme + Dark Canvas)
    // -------------------------------------------------------------
    console.log("3. Switching to Night Ops (Dark Mode)...");
    await desktopPage.evaluate(() => {
      // Switch header theme to Night Mode
      const nightThemeBtn = document.querySelector('button[aria-label="Switch to Night Mode"]');
      if (nightThemeBtn) nightThemeBtn.click();

      // Switch map basemap to Night Ops
      const btns = Array.from(document.querySelectorAll('button'));
      const nightMapBtn = btns.find(b => b.textContent && b.textContent.includes('Night Ops'));
      if (nightMapBtn) nightMapBtn.click();
    });
    await new Promise((r) => setTimeout(r, 3500));
    const nightFile = path.join(outDir, "desktop_1440_night_ops.png");
    await desktopPage.screenshot({ path: nightFile, fullPage: false });
    console.log("Saved:", nightFile);
    await desktopPage.close();

    // -------------------------------------------------------------
    // 4. Mobile Viewport (390x844) - GIS Map View
    // -------------------------------------------------------------
    console.log("4. Capturing Mobile 390x844 - GIS Map View...");
    const mobilePage = await browser.newPage();
    await mobilePage.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    
    await mobilePage.goto("http://localhost:3000", { waitUntil: "networkidle2", timeout: 20000 });
    await new Promise((r) => setTimeout(r, 3500));

    const mobileMapFile = path.join(outDir, "mobile_390_map.png");
    await mobilePage.screenshot({ path: mobileMapFile, fullPage: false });
    console.log("Saved:", mobileMapFile);

    // -------------------------------------------------------------
    // 5. Mobile Viewport - Incidents & Node Rail Pane
    // -------------------------------------------------------------
    console.log("5. Switching to Mobile Incidents & Node Pane...");
    await mobilePage.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const railBtn = btns.find(b => b.textContent && b.textContent.includes('Incidents'));
      if (railBtn) railBtn.click();
    });
    await new Promise((r) => setTimeout(r, 2000));
    const mobileRailFile = path.join(outDir, "mobile_390_incidents_node.png");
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
