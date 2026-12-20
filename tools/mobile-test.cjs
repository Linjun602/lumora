const { chromium } = require('C:/Users/Admin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs = require('node:fs');
const base='http://127.0.0.1:4186/';
const output='tools/mobile-test-20261220.json';
function summarize(name, data){
  const dt=data.slice(1).map((v,i)=>v[0]-data[i][0]).filter(Number.isFinite).sort((a,b)=>a-b);
  const total=data.length>1?data.at(-1)[0]-data[0][0]:0;
  return {name, frames:data.length, durationMs:Math.round(total), fps:total?Number((1000*dt.length/total).toFixed(1)):0,
    drawWidth:[...new Set(data.map(v=>v[1]))], p50:Math.round(dt[Math.floor(dt.length*.5)]||0),
    p95:Math.round(dt[Math.floor(dt.length*.95)]||0), over100:dt.filter(v=>v>100).length};
}
async function startTrace(page){await page.evaluate(()=>{const canvas=document.querySelector('.scn canvas');window.__frames=[];window.__traceRunning=true;function tick(){if(!window.__traceRunning)return;window.__frames.push([performance.now(),canvas?.width||0,canvas?.height||0]);requestAnimationFrame(tick)}tick()})}
async function stopTrace(page,name){const data=await page.evaluate(()=>{window.__traceRunning=false;return window.__frames||[]});return summarize(name,data)}
(async()=>{
  const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']});
  const results=[], errors=[];
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3,reducedMotion:'no-preference'});
    page.setDefaultTimeout(30000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
    await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:2_000_000,uploadThroughput:750_000});
    const tapPage=(pg,sel)=>pg.locator(sel).first().tap();
    await page.goto(base+'?scene=gem',{waitUntil:'domcontentloaded'}); await page.waitForSelector('.scn.in'); await page.waitForTimeout(600);
    const device=await page.evaluate(()=>{const c=document.querySelector('.scn canvas');const gl=c?.getContext('webgl2')||c?.getContext('webgl');return {innerWidth,innerHeight,devicePixelRatio,canvas:[c?.width,c?.height],renderer:gl?.getParameter(gl.RENDERER)||'unavailable'}});
    await startTrace(page); await tapPage(page,'[data-a=enter]'); await page.waitForSelector('[data-a=collect]'); results.push(await stopTrace(page,'gem-entry')); await page.waitForTimeout(180);
    await startTrace(page); await tapPage(page,'[data-a=collect]'); await page.waitForSelector('[data-a=string]'); results.push(await stopTrace(page,'gem-collect')); await page.close();
    const uni=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3,reducedMotion:'no-preference'}); uni.setDefaultTimeout(30000); uni.on('pageerror',e=>errors.push(e.message));
    await uni.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    const ucdp=await uni.context().newCDPSession(uni); await ucdp.send('Emulation.setCPUThrottlingRate',{rate:4}); await ucdp.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:2_000_000,uploadThroughput:750_000});
    await uni.goto(base+'?scene=universe#inspo',{waitUntil:'domcontentloaded'}); await uni.waitForSelector('.scn.in'); await uni.waitForTimeout(800);
    await tapPage(uni,'[data-a=next]'); await uni.waitForTimeout(900); await startTrace(uni); await tapPage(uni,'[data-a=open]');
    await uni.waitForSelector('[data-d=remix]'); results.push(await stopTrace(uni,'universe-crack')); await uni.close();
    const report={date:new Date().toISOString(),profile:{device:'Chrome mobile emulation',viewport:'390x844 CSS px',deviceScaleFactor:3,cpuThrottle:4,latencyMs:80,downlinkMbps:2,upLinkMbps:.75},device,results,errors}; fs.writeFileSync(output,JSON.stringify(report,null,2)); console.log(JSON.stringify(report,null,2));
  }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
