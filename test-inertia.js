const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto('http://localhost:8000', { waitUntil: 'networkidle' });
  await page.waitForSelector('.country');
  await page.waitForTimeout(500);

  // Simulate a fast drag and release
  await page.mouse.move(960, 400);
  await page.mouse.down();
  await page.mouse.move(760, 400, { steps: 5 });
  await page.mouse.up();

  // Check positions over time to verify inertia
  const pos1 = await page.evaluate(() => document.querySelector('.country').getAttribute('d').substring(0, 30));
  await page.waitForTimeout(500);
  const pos2 = await page.evaluate(() => document.querySelector('.country').getAttribute('d').substring(0, 30));
  await page.waitForTimeout(500);
  const pos3 = await page.evaluate(() => document.querySelector('.country').getAttribute('d').substring(0, 30));

  console.log('After release:', pos1);
  console.log('After 500ms:', pos2);
  console.log('After 1000ms:', pos3);

  if (pos1 !== pos2 && pos2 !== pos3) {
    console.log('\n✅ Inertia working - globe continues spinning smoothly after release');
  } else if (pos1 !== pos2 || pos2 !== pos3) {
    console.log('\n⚠️ Partial inertia detected');
  } else {
    console.log('\n❌ No inertia - globe stops immediately');
  }

  await browser.close();
})();
