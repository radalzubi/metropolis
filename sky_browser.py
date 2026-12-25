"""Serve lab on 8234. Run python sky_browser.py with Playwright and Chromium."""
import os, statistics, json
from pathlib import Path
from playwright.sync_api import sync_playwright
url=os.getenv('URL','http://127.0.0.1:8234/')
folder=Path(os.getenv('SHOTS','/tmp/east-river'))
folder.mkdir(exist_ok=True)
with sync_playwright() as pw:
 for gl in [True,False]:
  renderer='WebGL' if gl else 'Canvas'
  browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
    args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'] if gl else ['--disable-webgl'])
  for w in [390,1440,320,1024]:
   p=browser.new_page(viewport={'width':w,'height':900},has_touch=True,reduced_motion='reduce')
   errs=[]
   p.on('pageerror',lambda e:errs.append(str(e)))
   p.goto(url+"#city")
   sky=p.locator('[data-sky]')
   p.locator('[data-sky][data-ready]').wait_for()
   p.context.set_offline(True)
   assert sky.get_attribute('data-ready')==renderer
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   assert sky.evaluate('h=>h.metrics.frames.length===0')
   p.screenshot(path=folder/f'{renderer}-{w}.png')
   assert '151,262' in p.inner_text('#impact')
   assert sky.get_attribute("data-markers")=="0"
   assert '13,030' in p.inner_text('#laneResult')
   p.tap('#riverShare')
   p.tap('#alsoL')
   assert 'shut+the+L' not in p.input_value('#riverURL')
   assert p.input_value('#scenario').endswith('six hours')
   assert 'CLOSED' in p.inner_text('#gate') and p.inner_text('#riverFlow').startswith('0 crossings')
   assert '1,166' in p.inner_text('#laneResult')
   p.tap('#trace summary')
   assert '648 → 2,570' in p.inner_text('#bottleneck')
   p.tap('#trace summary')
   p.select_option('#riverDemand','95')
   p.tap('#alsoL')
   assert '8,998' in p.inner_text('#laneResult')
   assert p.input_value('#scale')=='95'
   assert 'shut+the+L' in p.input_value('#riverURL') and 'scale=95' in p.input_value('#riverURL')
   p.tap('#alsoL')
   p.select_option('#riverDemand','100')
   p.tap('#riverPlan')
   assert p.input_value('#plan')=='2'
   p.locator('#recovery').press('Enter')
   assert 'OPEN' in p.inner_text('#gate') and p.input_value('#hour')=='14'
   assert p.input_value('#riverTime')=='14'
   assert int(sky.get_attribute("data-markers"))>0
   p.locator('#riverTime').press('ArrowLeft')
   assert 'CLOSED' in p.inner_text('#gate') and p.input_value('#hour')=='13'
   assert sky.get_attribute("data-markers")=="0"
   p.tap('#oneBridge')
   assert int(sky.get_attribute("data-markers"))>0
   assert 'OPEN'  in p.inner_text('#gate') and '0 rerouted' in p.inner_text('#impact')
   p.locator('canvas').press('ArrowRight')
   p.locator('canvas').press('Home')
   if w==1440:
    for light in ['night','dawn','day','blue']:
     p.select_option('[data-light]',light)
     p.screenshot(path=folder/f'{renderer}-{light}.png')
    p.tap('[data-pause]')
    p.wait_for_function('document.querySelector("[data-sky]").metrics.intervals.length>=30')
    metrics=sky.evaluate('el=>el.metrics')
    (folder/f'{renderer}.json').write_text(json.dumps(metrics))
    print(renderer,'median ms',[(k,round(statistics.median(metrics[k]),2)) for k in ['frames','intervals','builds']])
   print(renderer,w,p.inner_text('#dispatched'),flush=True)
   assert not errs,errs
   p.close()
  browser.close()
