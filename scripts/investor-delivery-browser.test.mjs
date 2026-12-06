import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { build } from 'vite'
import puppeteer from 'puppeteer'
import { startStaticServer } from './prerender.mjs'

const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
const uuid = suffix => `00000000-0000-4000-8000-00000000000${suffix}`
test('real SDK sends sanitised auth lifecycle/identity data and isolates account switches', {timeout:60_000}, async () => {
  const directory=await mkdtemp(join(tmpdir(),'trucycle-investor-'))
  let server,browser
  try {
    await writeFile(join(directory,'index.html'),'<!doctype html><title>Investor privacy fixture</title><script type="module" src="/entry.ts"></script>')
    const source=file=>JSON.stringify(fileURLToPath(new URL('../src/shared/lib/analytics/'+file,import.meta.url)))
    await writeFile(join(directory,'entry.ts'),`
      import {setTrackingConsentStatus,subscribeTrackingConsent} from ${source('trackingConsent.ts')};
      import {syncPostHogConsent,captureInvestorEvent,setInvestorIdentity,trackPostHogPageview} from ${source('posthogAnalytics.ts')};
      subscribeTrackingConsent(syncPostHogConsent);
      Object.assign(window,{setConsent:setTrackingConsentStatus,capture:captureInvestorEvent,identity:setInvestorIdentity,pageview:trackPostHogPageview});
    `)
    await build({root:directory,configFile:false,envDir:false,logLevel:'error',resolve:{alias:{'@':fileURLToPath(new URL('../src',import.meta.url))}},define:{
      'import.meta.env.VITE_POSTHOG_PROJECT_TOKEN':JSON.stringify('synthetic-project'),
      'import.meta.env.VITE_POSTHOG_HOST':JSON.stringify('https://collector.example.test'),
      'import.meta.env.VITE_APP_ENV':JSON.stringify('staging'),
    },build:{outDir:join(directory,'dist'),emptyOutDir:true}})
    server=await startStaticServer({directory:join(directory,'dist')})
    const origin=`http://127.0.0.1:${server.address().port}`
    browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-blink-features=AutomationControlled'],...(process.env.CHROME_EXECUTABLE_PATH?{executablePath:process.env.CHROME_EXECUTABLE_PATH}:{})})
    const page=await browser.newPage();const events=[],errors=[],parseErrors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.setUserAgent((await browser.userAgent()).replace('HeadlessChrome','Chrome'))
    await page.setRequestInterception(true)
    page.on('request',request=>{
      const url=new URL(request.url())
      if(url.origin===origin)return void request.continue()
      if(url.origin==='https://collector.example.test'&&['/e/','/i/v0/e/'].includes(url.pathname)) {
        if(request.method()==='OPTIONS')return void request.respond({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}})
        try { const data=JSON.parse(request.postData()||'null'); events.push(...(Array.isArray(data)?data:Array.isArray(data?.batch)?data.batch:[data])) } catch(error){parseErrors.push(error.message)}
        return void request.respond({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:'{"status":1}'})
      }
      return void request.abort()
    })
    await page.goto(origin,{waitUntil:'networkidle0'})
    await page.waitForFunction(()=>typeof window.identity==='function')
    await page.evaluate(()=>history.replaceState(null,'','/login?token=synthetic-private-token#synthetic-private-fragment'))
    const personA={id:uuid(1),roles:['customer'],postcode:'SW1A 1AA',email:'synthetic-private@example.test',firstName:'Synthetic private name'}
    await page.evaluate(person=>{window.identity(person);window.capture('user_logged_in',{method:'email'})},personA)
    await pause(250);assert.equal(events.length,0,'unknown choice')
    await page.evaluate(()=>{window.setConsent('rejected');window.capture('email_verified',{})});await pause(250);assert.equal(events.length,0,'rejected choice')
    await page.evaluate(()=>{window.setConsent('accepted');window.pageview('/login');window.capture('user_logged_in',{method:'email',email:'synthetic-private@example.test',environment:'forged'})})
    const waitFor=async predicate=>{const deadline=Date.now()+10_000;while(!predicate()&&Date.now()<deadline)await pause(50);assert.ok(predicate(),JSON.stringify({names:events.map(e=>e?.event),parseErrors,errors}))}
    await waitFor(()=>events.some(e=>e?.event==='user_logged_in'))
    assert.ok(events.some(e=>e.event==='$identify'&&e.properties.distinct_id===uuid(1)))
    assert.equal(events.some(e=>e.event==='$pageview'),false,'auth pageview stays off')
    for(const event of events){assert.equal(event.properties.environment,'staging');assert.doesNotMatch(JSON.stringify(event),/synthetic-private|SW1A 1AA|forged|\$current_url|\$pathname|\$initial|\$set_once/)}
    const stored=await page.evaluate(()=>JSON.stringify({local:{...localStorage},session:{...sessionStorage},cookies:document.cookie}))
    assert.doesNotMatch(stored,/synthetic-private|SW1A 1AA|Synthetic private name/)
    const firstIdentity=events.find(e=>e.event==='$identify')
    assert.equal(firstIdentity.$set.postcode_district,'SW1A')
    await page.evaluate(()=>window.identity({id:'00000000-0000-4000-8000-000000000001',roles:['partner'],postcode:'SW1A 1AA'}))
    await waitFor(()=>events.some(e=>e.event==='$set'))
    assert.equal(events.find(e=>e.event==='$set').properties.$set.is_partner,true)
    await page.evaluate(()=>{window.capture('user_logged_out',{});window.identity(null);window.identity({id:'00000000-0000-4000-8000-000000000002',roles:['collector'],postcode:'SW1A 1AA'});window.capture('user_logged_in',{method:'google'})})
    await waitFor(()=>events.some(e=>e.event==='user_logged_in'&&e.properties.method==='google'))
    const second=events.find(e=>e.event==='$identify'&&e.properties.distinct_id===uuid(2))
    assert.ok(second);assert.notEqual(second.properties.$anon_distinct_id,uuid(1),'account B cannot alias account A')
    assert.equal(events.find(e=>e.event==='user_logged_in'&&e.properties.method==='google').properties.distinct_id,uuid(2))
    await page.evaluate(()=>{window.setConsent('rejected');window.capture('email_verified',{})})
    const deniedCount=events.length;await pause(3500);assert.equal(events.length,deniedCount,'no denied/retry delivery')
    assert.deepEqual(errors,[]);assert.deepEqual(parseErrors,[])
  } finally {
    if(browser)await browser.close()
    if(server)await new Promise(resolve=>server.close(resolve))
    await rm(directory,{recursive:true,force:true})
  }
})
