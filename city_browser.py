"""Run against local static lab server. Optional Playwright + Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, statistics
with sync_playwright() as w:
    browser=w.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    page=browser.new_page(has_touch=True,reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e:errors.append(e))
    for width in (1440,320,390,1024):
        page.set_viewport_size({'width':width,'height':900})
        page.goto(os.environ.get('URL','http://127.0.0.1:8234/'))
        page.tap("#city > summary")
        page.context.set_offline(True)
        assert page.locator('#map path').count()==59
        assert '302 → 103 → 101' in page.locator('#route').inner_text()
        assert '151,262' in page.locator('#impact').inner_text()
        assert not page.evaluate('document.documentElement.scrollWidth>innerWidth')
        page.locator('#run').focus()
        page.keyboard.press('Enter')
        page.locator('#examples button').nth(1).tap()
        assert 'Queens' in page.locator('#parsed').inner_text()
        print(width,page.evaluate("performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd"))
        if width==1024:
            print('median ms',statistics.median(page.evaluate("()=>{const t=performance.now();document.querySelector('#run').click();return performance.now()-t}") for _ in range(7)))
        page.locator('#examples button').nth(2).tap()
        assert '105' in page.locator('#parsed').inner_text()
        page.select_option('#district','105')
        page.select_option('#layer','jobs')
        assert '+50,000' in page.locator('#change').inner_text()
        page.locator('#share').click()
        url=page.input_value('#url')
        page.context.set_offline(False)
        page.goto(url)
        page.reload()
        assert '+50,000' in page.locator('#change').inner_text()
    with page.expect_download() as saved:
        page.locator('#save').click()
    assert 'Sensitivity' in saved.value.path().read_text()
    assert not errors,errors
