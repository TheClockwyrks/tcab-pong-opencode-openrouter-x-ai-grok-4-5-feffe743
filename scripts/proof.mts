/**
 * Proof capture + smoke verification.
 * Usage: node --experimental-strip-types scripts/proof.mts
 *   or:  npx tsx scripts/proof.mts
 * Served base URL via env CAROM_URL (default http://127.0.0.1:4173)
 */
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const proofDir = resolve(root, "proof");
const url = process.env.CAROM_URL || "http://127.0.0.1:4173";

async function main() {
  await mkdir(proofDir, { recursive: true });

  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const errors: string[] = [];

  // --- Title screenshot ---
  {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
    });
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    await page.screenshot({ path: resolve(proofDir, "title.png") });
    console.log("wrote proof/title.png");

    // Start Solo
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    // Wait into match
    await page.waitForTimeout(1200);
    // Force a lively rally frame for gameplay proof
    await page.evaluate(() => {
      const g = (window as unknown as {
        __carom: {
          forcePlayingWithRally: () => void;
          forceScores: (a: number, b: number) => void;
        };
      }).__carom;
      g.forcePlayingWithRally();
      g.forceScores(7, 5);
    });
    await page.waitForTimeout(50);
    await page.screenshot({ path: resolve(proofDir, "gameplay.png") });
    console.log("wrote proof/gameplay.png");

    // Game over
    await page.evaluate(() => {
      (window as unknown as { __carom: { forceMatchOver: () => void } }).__carom.forceMatchOver();
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: resolve(proofDir, "game-over.png") });
    console.log("wrote proof/game-over.png");
    await page.close();
  }

  // --- Rally webm ---
  {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: {
        dir: proofDir,
        size: { width: 1280, height: 720 },
      },
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    await page.goto(url, { waitUntil: "networkidle" });
    await page.keyboard.press("Enter"); // SOLO
    await page.waitForTimeout(1100);
    await page.evaluate(() => {
      const g = (window as unknown as { __carom: {
        forcePlayingWithRally: () => void;
        forceScores: (a: number, b: number) => void;
      } }).__carom;
      g.forcePlayingWithRally();
      g.forceScores(3, 2);
    });

    // Drive paddle a bit during rally
    for (let i = 0; i < 8; i++) {
      await page.keyboard.down(i % 2 === 0 ? "w" : "s");
      await page.waitForTimeout(280);
      await page.keyboard.up(i % 2 === 0 ? "w" : "s");
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(1500);

    const video = page.video();
    await page.close();
    await context.close();
    if (video) {
      const vpath = await video.path();
      const { rename, readdir, unlink } = await import("node:fs/promises");
      const dest = resolve(proofDir, "rally.webm");
      await rename(vpath, dest);
      // cleanup any stray webm files
      const files = await readdir(proofDir);
      for (const f of files) {
        if (f.endsWith(".webm") && f !== "rally.webm") {
          await unlink(resolve(proofDir, f)).catch(() => {});
        }
      }
      console.log("wrote proof/rally.webm");
    }
  }

  await browser.close();

  if (errors.length) {
    console.error("ERRORS:", errors);
    process.exit(1);
  }
  console.log("proof capture OK");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
