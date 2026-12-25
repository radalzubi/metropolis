"""Run with Playwright and Chromium against a local lab server."""
from playwright.sync_api import sync_playwright,expect
import os
base=os.environ.get('URL','http://127.0.0.1:8234/')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--disable-webgl'])
 for w in [320,390,1024,1440]:
  p=b.new_page(has_touch=True,reduced_motion='reduce',viewport=dict(width=w,height=920))
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(base+'index.html#scenario=Close+the+Brooklyn+Bridge+at+8am+for+six+hours&hour=10&district=301&scale=95')
  p.tap('#followTrip')
  p.wait_for_url('**/trip.html#**')
  expect(p.locator('#stamp')).to_contain_text('12:02:30')
  p.context.set_offline(True)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert '#104 now' in p.inner_text('#location')
  p.tap('#when')
  assert '12:41:30' in p.inner_text('#outcome')
  assert '5m 30s earlier' in p.inner_text('#difference')
  assert '13m 57s' in p.inner_text('#intro')
  p.locator('#seats').fill('17')
  assert 'depends on weekday' in p.inner_text('#dayVerdict')
  assert p.locator('#dayRows .wins').all_inner_texts()==['12:37:00','12:41:30','12:37:00']
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  p.locator('#seats').fill('14')
  p.tap('#edge')
  assert '12:41:30' in p.inner_text('#outcome')
  assert p.inner_text('#now')=='12:19:30'
  assert 'Ride M' in p.inner_text('#location')
  p.locator('#clock').fill('44800')
  assert 'Delancey' in p.inner_text('#station')
  pos=p.get_attribute('#dot','transform')
  p.locator('#clock').fill('44849')
  assert p.get_attribute('#dot','transform')==pos
  p.locator('#clock').fill('44851')
  assert p.get_attribute('#dot','transform')!=pos
  p.focus('#edge');p.keyboard.press('Enter')
  assert '12:53:30' in p.inner_text('#outcome')
  assert '6m 30s later' in p.inner_text('#difference')
  assert 'Wait for M' in p.inner_text('#location')
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  p.tap('#share')
  replay=p.input_value('#link')
  p.context.set_offline(False)
  p.goto(replay);p.reload()
  assert '12:53:30' in p.inner_text('#outcome')
  p.context.set_offline(True)
  p.tap('#when')
  assert '12:17:30' in p.inner_text('#outcome')
  p.tap('#choose')
  assert '100' in p.inner_text('#queueNote')
  assert '12:47:00' in p.inner_text('#outcome')
  p.locator('#clock').press('Home')
  assert p.inner_text('#now')=='11:40:03'
  p.tap('#nextEvent')
  assert p.inner_text('#now')=='11:46:03'
  assert 'Wait for L' in p.inner_text('#location')
  p.tap('#choose')
  p.locator('#clock').press('End')
  assert '12:17:30' in p.inner_text('#outcome')
  assert '29m 30s earlier' in p.inner_text('#difference')
  assert '10 others earlier' in p.inner_text('#trade')
  assert 'rider 874' in p.inner_text('#handoff') and '50m' in p.inner_text('#trade')
  p.tap('#audit')
  assert p.locator('#exchanges tr').count()==13
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  p.tap('#choose')
  p.select_option('#limit','30')
  assert "12:17:30" in p.inner_text("#outcome")
  assert "82 more" in p.inner_text("#patience")
  p.select_option("#limit","15")
  assert 'No train' in p.inner_text('#outcome')
  p.tap('#reset')
  p.locator('#seats').press('End')
  assert p.input_value('#seats')=='36'
  p.tap('#share')
  url=p.input_value('#link')
  p.context.set_offline(False)
  p.goto(url);p.reload()
  assert p.input_value('#seats')=='36'
  p.tap('#back')
  p.wait_for_url('**/index.html#**')
  expect(p.locator('#riverTime')).to_have_value('10')
  assert p.input_value('#district')=='301' and p.input_value('#riverDemand')=='95'
  assert not errors,errors
  print(w,'clock, missed train, transfer, timeout, replay and return OK',flush=True)
  p.close()
