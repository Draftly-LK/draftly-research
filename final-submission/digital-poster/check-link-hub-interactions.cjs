const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {openBrowser} = require('../project-video/node_modules/@remotion/renderer');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const checks = [];
const record = (name, detail = true) => checks.push({name, passed: true, detail});

(async () => {
  const browser = await openBrowser('chrome', {
    browserExecutable: path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    chromiumOptions: {headless: true}, logLevel: 'error'
  });
  try {
    const page = await browser.newPage({context: null, logLevel: 'error', indent: false, pageIndex: 0, onBrowserLog: null, onLog: () => {}});
    const cdp = page._client();
    const errors = [];
    cdp.on('Runtime.exceptionThrown', e => errors.push(e.exceptionDetails?.exception?.description || e.exceptionDetails?.text));
    const root = process.env.HUB_TEST_URL || pathToFileURL(path.join(__dirname, 'link-hub/index.html')).href;
    const go = async (url = root) => {
      await page.goto({url, timeout: 30000});
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].filter(img => img.src).map(img => img.decode()));
      });
    };
    const click = async selector => {
      const box = await page.evaluate(s => {
        const element = document.querySelector(s);
        element.scrollIntoView({block: 'center', behavior: 'instant'});
        const r = element.getBoundingClientRect();
        return {x: r.left + r.width / 2, y: r.top + r.height / 2};
      }, selector);
      await cdp.send('Input.dispatchMouseEvent', {type: 'mousePressed', ...box, button: 'left', clickCount: 1});
      await cdp.send('Input.dispatchMouseEvent', {type: 'mouseReleased', ...box, button: 'left', clickCount: 1});
      await wait(70);
    };
    const key = async key => {
      await cdp.send('Input.dispatchKeyEvent', {type: 'keyDown', key, windowsVirtualKeyCode: key === 'Escape' ? 27 : key === 'Tab' ? 9 : undefined});
      await cdp.send('Input.dispatchKeyEvent', {type: 'keyUp', key});
      await wait(50);
    };
    const state = () => page.evaluate(() => {
      const d = document.querySelector('#poster-viewer'), stage = document.querySelector('#poster-viewport');
      const box = r => ({left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height});
      return {open: d.open, focusedInside: d.contains(document.activeElement), zoom: Number(stage.dataset.zoom), view: stage.dataset.view,
        stage: box(stage.getBoundingClientRect()), image: box(document.querySelector('#viewer-poster').getBoundingClientRect()),
        bodyLocked: document.body.classList.contains('poster-viewer-open'), focus: document.activeElement.className,
        viewport: {width: innerWidth, height: innerHeight},
        controls: [...d.querySelectorAll('button,a,output')].filter(e => e.getClientRects().length).map(e => ({text: e.textContent, ...box(e.getBoundingClientRect())}))};
    });
    const containedControls = s => assert(s.controls.every(r => r.left >= -1 && r.right <= s.viewport.width + 1 && r.top >= -1 && r.bottom <= s.viewport.height + 1), JSON.stringify(s));
    const fits = s => assert(s.image.left >= s.stage.left - 1 && s.image.right <= s.stage.right + 1 && s.image.top >= s.stage.top - 1 && s.image.bottom <= s.stage.bottom + 1, 'Whole poster must fit the stage');
    const screenshot = async name => {
      const shot = await cdp.send('Page.captureScreenshot', {format: 'png'});
      fs.writeFileSync(path.join(__dirname, name), Buffer.from(shot.value.data, 'base64'));
    };

    await page.setViewport({width: 1440, height: 1000, deviceScaleFactor: 1});
    await go();
    await click('.poster-preview');
    let s = await state();
    assert(s.open && s.focusedInside && s.bodyLocked);
    containedControls(s); fits(s);
    const fitted = s.zoom;
    record('Desktop modal, whole-poster fit, focus and visible controls');
    for (const preset of ['software', 'research', 'results']) {
      await click(`[data-poster-view="${preset}"]`);
      s = await state();
      assert.equal(s.view, preset);
      assert(s.zoom > fitted);
      containedControls(s);
      const area = {software: [16,160,610,904], research: [634,160,1266,906], results: [1490,588,420,472]}[preset];
      const pixelScale = s.image.width / 1920;
      const x = s.image.left + (area[0] + area[2] / 2) * pixelScale;
      const y = s.image.top + (area[1] + area[3] / 2) * pixelScale;
      assert(x >= s.stage.left && x <= s.stage.right && y >= s.stage.top && y <= s.stage.bottom);
    }
    await screenshot('link-hub-viewer-desktop.png');
    record('Software, research and results presets keep their focal area visible');
    await click('#zoom-fit');
    await click('#zoom-in');
    assert((await state()).zoom > fitted);
    await click('#zoom-out');
    assert(Math.abs((await state()).zoom - fitted) < .001);
    await key('+');
    assert((await state()).zoom > fitted);
    await key('0');
    fits(await state());
    s = await state();
    const center = {x: (s.stage.left + s.stage.right) / 2, y: (s.stage.top + s.stage.bottom) / 2};
    await cdp.send('Input.dispatchMouseEvent', {type: 'mouseWheel', ...center, deltaX: 0, deltaY: -500});
    await wait(100);
    const beforeDrag = await state();
    assert(beforeDrag.zoom > fitted);
    await cdp.send('Input.dispatchMouseEvent', {type: 'mousePressed', ...center, button: 'left', clickCount: 1});
    await cdp.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: center.x + 75, y: center.y + 35, button: 'left', buttons: 1});
    await cdp.send('Input.dispatchMouseEvent', {type: 'mouseReleased', x: center.x + 75, y: center.y + 35, button: 'left', clickCount: 1});
    const afterDrag = await state();
    assert(Math.abs(afterDrag.image.left - beforeDrag.image.left) > 30, JSON.stringify({beforeDrag, afterDrag}));
    record('Buttons, keyboard, wheel zoom and pointer drag');
    await click('#viewer-fullscreen');
    assert(await page.evaluate(() => document.fullscreenElement === document.documentElement));
    await click('#viewer-fullscreen');
    assert(await page.evaluate(() => !document.fullscreenElement));
    record('Fullscreen entry and exit');
    for (let i = 0; i < 16; i++) {
      await key('Tab');
      assert((await state()).focusedInside, 'Tab focus must stay in the modal');
    }
    await key('Escape');
    s = await state();
    assert(!s.open && !s.bodyLocked && s.focus === 'poster-preview');
    record('Focus stays in modal; Esc restores preview focus and page scrolling');

    await page.evaluate(() => {
      Object.defineProperty(navigator, 'share', {value: undefined, configurable: true});
      Object.defineProperty(navigator, 'clipboard', {value: {writeText: async text => {window.__sharedLink = text;}}, configurable: true});
    });
    await click('.share-link');
    assert(await page.evaluate(() => window.__sharedLink === document.querySelector('#share-url').value && document.querySelector('#share-status').textContent === 'Project link copied.'));
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {value: {writeText: async () => {throw Error('permission denied');}}, configurable: true}));
    await click('.share-link');
    assert(await page.evaluate(() => !document.querySelector('.share-fallback').hidden && document.activeElement.id === 'share-url' && document.activeElement.selectionEnd === document.activeElement.value.length));
    record('Share: copy confirmation and selected-link fallback when clipboard is unavailable');

    await page.setViewport({width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true});
    await go();
    await click('.poster-preview');
    s = await state(); fits(s); containedControls(s);
    await click('[data-poster-view="results"]');
    await screenshot('link-hub-viewer-mobile.png');
    await click('#zoom-fit');
    s = await state();
    const mx = (s.stage.left + s.stage.right) / 2, my = (s.stage.top + s.stage.bottom) / 2;
    const touches = distance => [{x: mx - distance / 2, y: my, id: 1}, {x: mx + distance / 2, y: my, id: 2}];
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: touches(80)});
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: touches(180)});
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
    assert((await state()).zoom > s.zoom * 1.5);
    record('Phone pinch zoom and results view');
    await click('#viewer-close');
    await page.setViewport({width: 320, height: 568, deviceScaleFactor: 1, isMobile: true, hasTouch: true});
    await click('.poster-preview');
    s = await state(); fits(s); containedControls(s);
    await click('#viewer-close');
    record('Small-phone modal controls and whole-poster fit');

    await cdp.send('Emulation.setScriptExecutionDisabled', {value: true});
    await go();
    assert(await page.evaluate(() => !document.documentElement.classList.contains('enhanced') && getComputedStyle(document.querySelector('.share-link')).display === 'none' && document.querySelector('.poster-preview').href.endsWith('/assets/draftly-poster.png') && document.querySelectorAll('.resource-grid a[href^="https://"]').length === 6 && document.querySelector('a[download]').getAttribute('download') === 'Draftly-digital-poster.png'));
    await cdp.send('Emulation.setScriptExecutionDisabled', {value: false});
    record('No-JavaScript poster, download and six resource links');

    const slideURL = new URL('poster/index.html', root).href;
    for (const [width,height] of [[1440,900],[390,844]]) {
      await page.setViewport({width, height, deviceScaleFactor: 1});
      await go(slideURL);
      const ids = await page.evaluate(() => window.__posterFigures.map(f => f.id));
      assert.equal(ids.length, 7);
      for (const id of ids) {
        await page.evaluate(id => window.openPosterFigure(id), id);
        assert(await page.evaluate(async () => {
          const viewer = document.querySelector('#figure-viewer'), img = viewer.querySelector('.viewer-image');
          await img.decode();
          const r = img.getBoundingClientRect(), d = viewer.getBoundingClientRect();
          const close = viewer.querySelector('.viewer-close').getBoundingClientRect();
          return viewer.open && img.naturalWidth > 0 && r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight + 1 && d.right <= innerWidth + 1 && close.right <= innerWidth + 1;
        }));
      }
      await key('Escape');
      assert(await page.evaluate(() => !document.querySelector('#figure-viewer').open));
    }
    record('Standalone slide: all seven figures load visibly on phone and desktop; Esc closes');
    assert.equal(errors.length, 0, JSON.stringify(errors));
    record('No runtime exceptions');
    fs.writeFileSync(path.join(__dirname, 'link-hub-interaction-validation.json'), JSON.stringify({url: root, checks}, null, 2) + '\n');
    console.log(`PASS: ${checks.length} interaction checks, including mouse, touch, keyboard and no-JavaScript access.`);
  } finally { await browser.close({silent: true}); }
})().catch(error => {console.error(error); process.exitCode = 1;});
