const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {chromium}=require('playwright')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined})
 try{
  const lab=path.resolve(__dirname,'../../lab')
  const page=await browser.newPage({offline:true,hasTouch:true,reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('https://offline.test/*',route=>{
    const name=new URL(route.request().url()).pathname.slice(1)
    if(!/^[a-z0-9-]+\.(js|html|css)$/.test(name))return route.fulfill({status:204})
    if(name==='index.html'){
      let source=fs.readFileSync(path.join(lab,name),'utf8')
      if(!source.includes('src="gcheck.js"'))source=source.replace('</html>','<script src="gcheck.js"></script></html>')
      return route.fulfill({contentType:'text/html',body:source})
    }
    return route.fulfill({path:path.join(name==='gcheck.js'?__dirname:lab,name)})
  })
  await page.goto('https://offline.test/index.html')
  for(const width of [320,390,1024,1440]){
    await page.setViewportSize({width,height:920})
    const select=page.locator('#gcheck select')
    await select.selectOption('fresh')
    assert.match(await page.textContent('#gcheck .gc-result'),/111 to 566/)
    if(process.env.CAPTURE)await page.locator('#gcheck').screenshot({path:path.join(__dirname,'.cache','sample'+width+'.png')})
    await page.tap('#gcheck summary')
    assert.equal(await page.locator('#gcheck tbody tr').count(),6)
    assert.match(await page.textContent('#gcheck .gc-sensitivity'),/\+528 to \+603/)
    await select.focus()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    assert.equal(await select.inputValue(),'known')
    assert.match(await page.textContent('#gcheck .gc-result'),/147 to 628/)
    await select.selectOption('placebo')
    assert.match(await page.textContent('#gcheck .gc-result'),/7 to 499/)
    assert.equal(await page.locator('#gcheck').evaluate(el=>el.scrollWidth<=el.clientWidth),true)
    await page.tap('#gcheck summary')
    console.log('Verified',width)
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
