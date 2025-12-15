const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const SCREENSHOTS_DIR = path.join(__dirname, 'test-screenshots');

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runTests() {
  // Create screenshots directory
  if (!fs.existsSync(SCREENSHOTS_DIR)) {
    fs.mkdirSync(SCREENSHOTS_DIR);
  }

  console.log('🚀 Starting interaction tests...\n');

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 }
  });
  const page = await context.newPage();

  // Collect console errors
  const errors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      errors.push(msg.text());
    }
  });
  page.on('pageerror', error => errors.push(error.message));

  try {
    // 1. Load page and wait for render
    console.log('📄 Loading page...');
    await page.goto('http://localhost:8000', { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForSelector('svg', { timeout: 10000 });
    await sleep(3000); // Wait for animations to start

    console.log('📸 Taking initial screenshot...');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01-initial-load.png'), fullPage: true });
    console.log('   ✅ 01-initial-load.png\n');

    // 2. Test hover on a recognizing country (find one that's visible)
    console.log('🖱️  Testing country hover (green country - recognizes)...');

    // Get all country paths and find one that recognizes Kosovo
    const greenCountry = await page.evaluate(() => {
      const countries = document.querySelectorAll('.country');
      for (const country of countries) {
        const fill = country.getAttribute('fill');
        if (fill && fill.includes('recognizes-gradient')) {
          const bbox = country.getBBox();
          const svg = document.querySelector('svg');
          const pt = svg.createSVGPoint();
          pt.x = bbox.x + bbox.width / 2;
          pt.y = bbox.y + bbox.height / 2;
          const screenCTM = country.getScreenCTM();
          if (screenCTM) {
            const transformed = pt.matrixTransform(screenCTM);
            return { x: transformed.x, y: transformed.y };
          }
        }
      }
      return null;
    });

    if (greenCountry) {
      await page.mouse.move(greenCountry.x, greenCountry.y);
      await sleep(500);
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02-hover-green-country.png'), fullPage: true });
      console.log('   ✅ 02-hover-green-country.png (should show hover effect + connection line)\n');
    }

    // 3. Test hover on non-recognizing country
    console.log('🖱️  Testing country hover (red country - does not recognize)...');
    const redCountry = await page.evaluate(() => {
      const countries = document.querySelectorAll('.country');
      for (const country of countries) {
        const fill = country.getAttribute('fill');
        if (fill && fill.includes('not-recognizes-gradient')) {
          const bbox = country.getBBox();
          const svg = document.querySelector('svg');
          const pt = svg.createSVGPoint();
          pt.x = bbox.x + bbox.width / 2;
          pt.y = bbox.y + bbox.height / 2;
          const screenCTM = country.getScreenCTM();
          if (screenCTM) {
            const transformed = pt.matrixTransform(screenCTM);
            return { x: transformed.x, y: transformed.y };
          }
        }
      }
      return null;
    });

    if (redCountry) {
      await page.mouse.move(redCountry.x, redCountry.y);
      await sleep(500);
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '03-hover-red-country.png'), fullPage: true });
      console.log('   ✅ 03-hover-red-country.png (should show hover effect, no connection line)\n');
    }

    // 4. Test tooltip visibility
    console.log('💬 Testing tooltip...');
    const tooltipVisible = await page.evaluate(() => {
      const tooltip = document.getElementById('tooltip');
      return tooltip && tooltip.classList.contains('visible');
    });
    console.log(`   Tooltip visible: ${tooltipVisible ? '✅ Yes' : '⚠️ Check manually'}\n`);

    // 5. Test clicking a country (opens modal)
    console.log('🖱️  Testing country click (should open modal)...');
    if (greenCountry) {
      await page.mouse.click(greenCountry.x, greenCountry.y);
      await sleep(1500); // Wait for zoom animation and modal
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '04-country-clicked-modal.png'), fullPage: true });
      console.log('   ✅ 04-country-clicked-modal.png (should show modal panel)\n');
    }

    // 6. Test modal close
    console.log('🖱️  Testing modal close...');
    const closeBtn = await page.$('.modal-close');
    if (closeBtn) {
      await closeBtn.click();
      await sleep(800);
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '05-modal-closed.png'), fullPage: true });
      console.log('   ✅ 05-modal-closed.png\n');
    }

    // 7. Test zoom controls
    console.log('🔍 Testing zoom in...');
    const zoomInBtn = await page.$('.control-button:first-child');
    if (zoomInBtn) {
      await zoomInBtn.click();
      await sleep(500);
      await zoomInBtn.click();
      await sleep(500);
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '06-zoomed-in.png'), fullPage: true });
      console.log('   ✅ 06-zoomed-in.png\n');
    }

    // 8. Test reset zoom
    console.log('🔄 Testing reset zoom...');
    const resetBtn = await page.$('.control-button:last-child');
    if (resetBtn) {
      await resetBtn.click();
      await sleep(1000);
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '07-zoom-reset.png'), fullPage: true });
      console.log('   ✅ 07-zoom-reset.png\n');
    }

    // 9. Test timeline interaction
    console.log('📅 Testing timeline marker hover...');
    const timelineMarker = await page.$('.timeline-marker');
    if (timelineMarker) {
      await timelineMarker.hover();
      await sleep(300);
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '08-timeline-hover.png'), fullPage: true });
      console.log('   ✅ 08-timeline-hover.png\n');

      console.log('📅 Testing timeline marker click...');
      await timelineMarker.click();
      await sleep(500);
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '09-timeline-clicked.png'), fullPage: true });
      console.log('   ✅ 09-timeline-clicked.png (countries from that year should highlight)\n');
    }

    // 10. Test search functionality
    console.log('🔎 Testing search...');
    const searchInput = await page.$('#country-search');
    if (searchInput) {
      await searchInput.click();
      await searchInput.type('United', { delay: 100 });
      await sleep(500);
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '10-search-results.png'), fullPage: true });
      console.log('   ✅ 10-search-results.png (should show dropdown with matches)\n');

      // Click on a search result
      const searchResult = await page.$('.search-result-item');
      if (searchResult) {
        await searchResult.click();
        await sleep(1500);
        await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '11-search-selected.png'), fullPage: true });
        console.log('   ✅ 11-search-selected.png (should zoom to selected country)\n');
      }
    }

    // 11. Test title panel minimize
    console.log('📦 Testing title panel minimize...');
    const minimizeBtn = await page.$('.minimize-button');
    if (minimizeBtn) {
      // First close any open modal
      await page.click('svg');
      await sleep(500);

      await minimizeBtn.click();
      await sleep(500);
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '12-title-minimized.png'), fullPage: true });
      console.log('   ✅ 12-title-minimized.png\n');

      // Restore
      const restoreBtn = await page.$('#restore-title-btn');
      if (restoreBtn) {
        await restoreBtn.click();
        await sleep(500);
      }
    }

    // 12. Test legend minimize
    console.log('📦 Testing legend minimize...');
    const legendMinBtn = await page.$('.legend-minimize');
    if (legendMinBtn) {
      await legendMinBtn.click();
      await sleep(500);
      await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '13-legend-minimized.png'), fullPage: true });
      console.log('   ✅ 13-legend-minimized.png\n');
    }

    // 13. Final screenshot with effects visible
    console.log('🌟 Taking final screenshot (wait for shooting star)...');
    await sleep(5000);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '14-final-with-effects.png'), fullPage: true });
    console.log('   ✅ 14-final-with-effects.png\n');

    // Summary
    console.log('=' .repeat(60));
    console.log('📋 TEST SUMMARY');
    console.log('='.repeat(60));
    console.log(`\n📁 Screenshots saved to: ${SCREENSHOTS_DIR}`);
    console.log(`📸 Total screenshots: 14\n`);

    if (errors.length === 0) {
      console.log('✅ No JavaScript errors detected!\n');
    } else {
      console.log(`❌ ${errors.length} JavaScript error(s):`);
      errors.forEach(e => console.log(`   - ${e}`));
      console.log('');
    }

    // List screenshots
    const files = fs.readdirSync(SCREENSHOTS_DIR).filter(f => f.endsWith('.png'));
    console.log('Screenshots created:');
    files.forEach(f => console.log(`   📷 ${f}`));

  } catch (error) {
    console.error('❌ Test error:', error.message);
  }

  await browser.close();
  console.log('\n✨ Tests complete! Open the screenshots to review visual effects.\n');
}

runTests().catch(console.error);
