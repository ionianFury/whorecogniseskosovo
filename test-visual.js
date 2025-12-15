// Test script to verify visual enhancements work correctly
const puppeteer = require('puppeteer');

async function testVisualEnhancements() {
  console.log('🚀 Starting visual enhancement tests...\n');

  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();

  const errors = [];
  const warnings = [];
  const logs = [];

  // Capture console messages
  page.on('console', msg => {
    const type = msg.type();
    const text = msg.text();
    if (type === 'error') errors.push(text);
    else if (type === 'warning') warnings.push(text);
    else logs.push(text);
  });

  // Capture page errors
  page.on('pageerror', error => {
    errors.push(error.message);
  });

  try {
    console.log('📄 Loading page...');
    await page.goto('http://localhost:8000', { waitUntil: 'networkidle0', timeout: 30000 });

    // Wait for D3 to render
    await page.waitForSelector('svg', { timeout: 10000 });
    console.log('✅ SVG element found\n');

    // Test 1: Check if main elements exist
    console.log('🔍 Testing HTML elements...');
    const tests = [
      { selector: '.nebula-container', name: 'Nebula container' },
      { selector: '.aurora-container', name: 'Aurora container' },
      { selector: '.timeline-container', name: 'Timeline' },
      { selector: '#title-particles', name: 'UI Particles container' },
      { selector: '.stat-value', name: 'Stats display' },
      { selector: '.country', name: 'Country paths' },
      { selector: '.star', name: 'Stars' },
    ];

    for (const test of tests) {
      const element = await page.$(test.selector);
      if (element) {
        console.log(`  ✅ ${test.name}`);
      } else {
        console.log(`  ❌ ${test.name} - NOT FOUND`);
        errors.push(`Missing element: ${test.selector}`);
      }
    }

    // Test 2: Check SVG gradients
    console.log('\n🎨 Testing SVG gradients...');
    const gradients = await page.evaluate(() => {
      const defs = document.querySelector('svg defs');
      if (!defs) return [];
      return Array.from(defs.querySelectorAll('linearGradient, radialGradient'))
        .map(g => g.id);
    });

    const expectedGradients = [
      'cosmic-background-gradient',
      'connection-gradient',
      'recognizes-gradient',
      'not-recognizes-gradient',
      'kosovo-gradient',
      'hover-gradient',
      'selected-gradient',
      'shooting-star-gradient'
    ];

    for (const gradient of expectedGradients) {
      if (gradients.includes(gradient)) {
        console.log(`  ✅ ${gradient}`);
      } else {
        console.log(`  ❌ ${gradient} - NOT FOUND`);
        errors.push(`Missing gradient: ${gradient}`);
      }
    }

    // Test 3: Check country count
    console.log('\n🌍 Testing country rendering...');
    const countryCount = await page.evaluate(() => {
      return document.querySelectorAll('.country').length;
    });
    console.log(`  📊 Found ${countryCount} countries`);
    if (countryCount > 150) {
      console.log('  ✅ Country count looks correct');
    } else {
      console.log('  ⚠️  Country count seems low');
      warnings.push(`Only ${countryCount} countries rendered`);
    }

    // Test 4: Check Kosovo special styling
    console.log('\n🇽🇰 Testing Kosovo territory...');
    const kosovoClass = await page.evaluate(() => {
      const kosovo = Array.from(document.querySelectorAll('.country'))
        .find(el => el.classList.contains('kosovo-territory'));
      return kosovo ? kosovo.className : null;
    });
    if (kosovoClass && kosovoClass.includes('kosovo-territory')) {
      console.log('  ✅ Kosovo has special styling class');
    } else {
      console.log('  ❌ Kosovo territory class not found');
      errors.push('Kosovo territory styling missing');
    }

    // Test 5: Check stars
    console.log('\n⭐ Testing star field...');
    const starCount = await page.evaluate(() => {
      return document.querySelectorAll('.star').length;
    });
    console.log(`  📊 Found ${starCount} stars`);
    if (starCount >= 80) {
      console.log('  ✅ Star count looks good');
    } else {
      warnings.push(`Only ${starCount} stars rendered`);
    }

    // Test 6: Check timeline markers
    console.log('\n📅 Testing timeline...');
    const markerCount = await page.evaluate(() => {
      return document.querySelectorAll('.timeline-marker').length;
    });
    console.log(`  📊 Found ${markerCount} timeline markers`);
    if (markerCount > 0) {
      console.log('  ✅ Timeline markers present');
    } else {
      warnings.push('No timeline markers found');
    }

    // Test 7: Check animations are defined
    console.log('\n🎬 Testing CSS animations...');
    const animations = await page.evaluate(() => {
      const styleSheets = Array.from(document.styleSheets);
      const animationNames = [];
      for (const sheet of styleSheets) {
        try {
          const rules = Array.from(sheet.cssRules || []);
          for (const rule of rules) {
            if (rule.type === CSSRule.KEYFRAMES_RULE) {
              animationNames.push(rule.name);
            }
          }
        } catch (e) {
          // Cross-origin stylesheet
        }
      }
      return animationNames;
    });

    const expectedAnimations = ['twinkle', 'kosovoPulse', 'auroraWave', 'floatParticle', 'nebulaPulse'];
    for (const anim of expectedAnimations) {
      if (animations.includes(anim)) {
        console.log(`  ✅ @keyframes ${anim}`);
      } else {
        console.log(`  ⚠️  @keyframes ${anim} - not found in parsed stylesheets`);
      }
    }

    // Wait a bit to catch any delayed errors
    await page.waitForTimeout(2000);

  } catch (error) {
    errors.push(`Page load error: ${error.message}`);
  }

  await browser.close();

  // Summary
  console.log('\n' + '='.repeat(50));
  console.log('📋 TEST SUMMARY');
  console.log('='.repeat(50));

  if (errors.length === 0) {
    console.log('\n✅ All tests passed! No JavaScript errors detected.\n');
  } else {
    console.log(`\n❌ Found ${errors.length} error(s):`);
    errors.forEach(e => console.log(`   - ${e}`));
  }

  if (warnings.length > 0) {
    console.log(`\n⚠️  ${warnings.length} warning(s):`);
    warnings.forEach(w => console.log(`   - ${w}`));
  }

  console.log('\n');
  process.exit(errors.length > 0 ? 1 : 0);
}

testVisualEnhancements().catch(console.error);
