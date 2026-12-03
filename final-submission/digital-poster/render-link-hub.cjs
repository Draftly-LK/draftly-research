const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {openBrowser}=require('../project-video/node_modules/@remotion/renderer');
(async()=>{
  const browser=await openBrowser('chrome',{browserExecutable:path.join(process.env.LOCALAPPDATA,'Google/Chrome/Application/chrome.exe'),chromiumOptions:{headless:true},logLevel:'error'});
  try{
    const page=await browser.newPage({context:null,logLevel:'error',indent:false,pageIndex:0,onBrowserLog:null,onLog:()=>{}});
    const checks=[];
    const errors=[];
    page._client().on('Runtime.exceptionThrown',event=>errors.push(event.exceptionDetails?.text||'Runtime exception'));
    for(const width of [390,1440,320,768,1024]){
      await page.setViewport({width,height:1000,deviceScaleFactor:1});
      await page.goto({url:pathToFileURL(path.join(__dirname,'link-hub/index.html')).href,timeout:30000});
      await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()));});
      const result=await page.evaluate(()=>{
        const textOverflow=[];
        for(const card of document.querySelectorAll('.resource-grid a')){
          const box=card.getBoundingClientRect();
          const walker=document.createTreeWalker(card,NodeFilter.SHOW_TEXT);
          while(walker.nextNode()){
            const node=walker.currentNode;
            if(!node.textContent.trim()||node.parentElement.closest('[aria-hidden="true"]'))continue;
            const range=document.createRange();range.selectNodeContents(node);
            for(const rect of range.getClientRects())if(rect.width&&rect.height&&(rect.left<box.left||rect.right>box.right||rect.top<box.top||rect.bottom>box.bottom))textOverflow.push(node.textContent.trim());
          }
        }
        return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,resources:[...document.querySelectorAll('.resource-grid a')].map(a=>({href:a.href,height:a.getBoundingClientRect().height})),images:[...document.images].every(i=>i.complete&&i.naturalWidth>0),textOverflow,supervisorMatchesTeam:getComputedStyle(document.querySelector('.supervisor-credit a')).fontSize===getComputedStyle(document.querySelector('.team-grid strong')).fontSize};
      });
      checks.push(result);
      if(width===390||width===1440){
        const shot=await page._client().send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width,height:result.height,scale:1}});
        fs.writeFileSync(path.join(__dirname,`link-hub-${width===390?'mobile':'desktop'}.png`),Buffer.from(shot.value.data,'base64'));
      }
    }
    fs.writeFileSync(path.join(__dirname,'link-hub-validation.json'),JSON.stringify(checks,null,2)+'\n');
    if(errors.length||checks.some(c=>c.scrollWidth>c.width||!c.images||!c.supervisorMatchesTeam||c.textOverflow.length||c.resources.length!==6||c.resources.some(a=>a.height<44)))throw Error('Links-page layout check failed: '+JSON.stringify({checks,errors}));
    console.log('PASS: six resource links, images, text bounds and layout at 320, 390, 768, 1024 and 1440 px; no runtime exceptions.');
  }finally{await browser.close({silent:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
