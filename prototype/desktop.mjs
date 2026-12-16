import {chromium} from 'playwright-core'
import {createServer} from 'node:http'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {cpus} from 'node:os'
import assert from 'node:assert/strict'

const server=createServer(async(req,res)=>{
  const path=req.url==='/'?'/index.html':req.url
  if(!/^\/(index\.html|assets\/[\w.-]+)$/.test(path)) return res.writeHead(404).end()
  const type=path.endsWith('.html')?'text/html':path.endsWith('.wasm')?'application/wasm':'text/javascript'
  try {const file=await readFile('dist'+path);res.writeHead(200,{'Content-Type':type});res.end(file)}
  catch {res.writeHead(404).end()}
})
await mkdir('out',{recursive:true})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
let browser
try {
  browser=await chromium.launch({channel:'msedge',headless:true})
  const page=await browser.newPage()
  page.on('pageerror',err=>console.error(err))
  await page.goto('http://127.0.0.1:'+server.address().port)
  await page.click('#run')
  await page.waitForFunction(()=>window.report||window.failure,null,{timeout:90000})
  const result=await page.evaluate(()=>window.report||window.failure)
  assert.equal(typeof result,'object',String(result))
  assert.equal(await page.locator('article a').count(),8)
  for(const width of [360,1280]){
    await page.setViewportSize({width,height:800})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  result.cpu=cpus()[0].model
  result.version=browser.version()
  console.log(JSON.stringify(result))
  await writeFile('out/desktop.json',JSON.stringify(result,null,2))
} finally {await browser?.close();server.close()}
