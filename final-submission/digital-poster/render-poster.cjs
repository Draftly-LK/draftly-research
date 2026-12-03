// Uses the existing project's Remotion Chromium controller. No visible window.
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const root = __dirname;
const {openBrowser} = require('../project-video/node_modules/@remotion/renderer');
// Use the installed local Chrome in an isolated headless session.
const chrome = process.env.POSTER_CHROME || path.join(process.env.LOCALAPPDATA,'Google/Chrome/Application/chrome.exe');
async function ready(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('.poster img')].map(img => img.decode()));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}
(async () => {
  const browser = await openBrowser('chrome',{browserExecutable:chrome,chromiumOptions:{headless:true},logLevel:'error'});
  try {
    const page = await browser.newPage({context:null,logLevel:'error',indent:false,pageIndex:0,onBrowserLog:null,onLog:()=>{}});
    const errors=[];
    page._client().on('Runtime.exceptionThrown',e => errors.push(e.exceptionDetails?.text || 'Runtime exception'));
    await page.setViewport({width:1920,height:1080,deviceScaleFactor:1});
    await page._client().send('Network.enable');
    await page._client().send('Network.setBlockedURLs',{urls:['http://*','https://*']});
    const url = pathToFileURL(path.join(root,'index.html')).href;
    await page.goto({url:url+'?export=1',timeout:30000});
    await ready(page);
    const bounds = await page.evaluate(() => {
      const box = document.querySelector('.poster-canvas').getBoundingClientRect();
      const overflow = [...document.querySelectorAll('.poster-canvas *')].filter(el => {
        const r=el.getBoundingClientRect(); return r.width>0&&r.height>0&&(r.left<box.left-1||r.right>box.right+1||r.top<box.top-1||r.bottom>box.bottom+1);
      }).map(el => ({tag:el.tagName,class:el.className,text:el.textContent?.slice(0,65)}));
      const body=document.querySelector('.poster-body').getBoundingClientRect();
      const storyOverflow=[...document.querySelectorAll('.story')].flatMap(story=>[...story.querySelectorAll('*')].filter(el=>el.getBoundingClientRect().bottom>body.bottom+1).map(el=>({class:el.className,text:el.textContent?.slice(0,50)})));
      const header=document.querySelector('.poster-header').getBoundingClientRect();
      const headerOverflow=[...document.querySelectorAll('.poster-header *')].filter(el=>{
        const r=el.getBoundingClientRect();return r.top<header.top-1||r.bottom>header.bottom-5;
      }).map(el=>({class:el.className,text:el.textContent?.slice(0,50)}));
      const figures=[...document.querySelectorAll('.poster .figure-button')].map(el=>{
        const r=el.getBoundingClientRect();return {id:el.dataset.figure,width:r.width,height:r.height};
      });
      return {canvas:{width:box.width,height:box.height},body:{top:body.top,height:body.height},overflow,storyOverflow,headerOverflow,figurePanels:figures,images:[...document.querySelectorAll('.poster img')].map(i=>({src:i.getAttribute('src'),loaded:i.complete&&i.naturalWidth>0})),scroll:{width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight},figures:window.__posterFigures.length};
    });
    const shot = await page._client().send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    fs.writeFileSync(path.join(root,'draftly-digital-poster.png'),Buffer.from(shot.value.data,'base64'));
    // Exercise the visible modal in the ordinary view, not the export-only page.
    await page.goto({url,timeout:30000});
    await ready(page);
    const gallery = [];
    for (const id of ['workflow','corpus','benchmark','retrieval','case-law','document-processing','matter-agent']) {
      await page.evaluate(id => window.openPosterFigure(id),id);
      await page.evaluate(async () => {await document.querySelector('.viewer-image').decode();});
      gallery.push(await page.evaluate(() => ({title:document.querySelector('#viewer-title').textContent,open:document.querySelector('#figure-viewer').open,visible:document.querySelector('#figure-viewer').getBoundingClientRect().width>0,loaded:document.querySelector('.viewer-image').naturalWidth>0})));
    }
    await page._client().send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    const closed = await page.evaluate(() => !document.querySelector('#figure-viewer').open);
    // Recheck proportionate fitting on a smaller laptop viewport.
    await page.setViewport({width:1366,height:768,deviceScaleFactor:1});
    await ready(page);
    const small = await page.evaluate(() => {const r=document.querySelector('.poster-canvas').getBoundingClientRect();return {width:r.width,height:r.height,left:r.left,top:r.top};});
    // Presenter shell is retained. Check notes, overview, static mode and controls.
    await page.goto({url:url+'?mode=presenter',timeout:30000});
    await ready(page);
    const presenter = await page.evaluate(() => ({state:window.__pptPresenter.debugState(),notes:window.__SPEAKER_NOTES__.length,controls:['ppt-timer-toggle','ppt-timer-reset','ppt-grid','ppt-reopen','ppt-preflight'].every(id=>!!document.getElementById(id))}));
    const report = {bounds,gallery,escapeClosed:closed,small,presenter,offlineExternalNetworkBlocked:true,errors};
    fs.writeFileSync(path.join(root,'validation.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report,null,2));
    if (bounds.overflow.length || bounds.storyOverflow.length || bounds.headerOverflow.length || errors.length || !closed || small.left< -1 || small.top< -1 || small.left+small.width>1367 || small.top+small.height>769 || !bounds.images.every(i=>i.loaded) || !gallery.every(i=>i.open&&i.visible&&i.loaded)) process.exitCode=1;
  } finally {await browser.close({silent:true});}
})().catch(e => {console.error(e);process.exitCode=1;});
