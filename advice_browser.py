"""Run on the isolated lab at 8234 or set URL to the hosted Metropolis directory."""
import os
from playwright.sync_api import sync_playwright,expect
base=os.getenv('URL','http://127.0.0.1:8234/')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'))
    for width in (390,1440,320,1024):
        page=browser.new_page(viewport=dict(width=width,height=900),has_touch=True,reduced_motion='reduce')
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(base+'trip.html#decision=noon&seats=17&via=M')
        page.tap('#bulletin')
        page.wait_for_url('**/advice.html#**')
        page.context.set_offline(True)
        expect(page.locator('#arrival')).to_have_text('13:49:30')
        expect(page.locator('#most')).to_be_enabled(timeout=30000)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if os.getenv('SHOTS'):
            page.screenshot(path=os.path.join(os.getenv('SHOTS'),f'platform-{width}.jpg'),full_page=True)
        page.tap('#most')
        assert page.input_value('#recipients')=='41'
        assert '41 of 41' in page.inner_text('#recipientsCost')
        assert '29 and 41' in page.inner_text('#bounds')
        assert '12:52:00' in page.inner_text('#deadline')
        assert page.locator('#proof b').all_inner_texts()==['41','12']
        assert '1,060.5' in page.inner_text('#total')
        page.locator('#safe').press('Enter')
        assert page.input_value('#recipients')=='12'
        assert 'No delays' in page.inner_text('#bounds')
        assert '0 later' in page.inner_text('#split')
        page.locator('#recipients').fill('29')
        assert page.inner_text('#arrival')=='12:45:30'
        page.locator('#recipients').press('ArrowRight')
        assert page.inner_text('#arrival')=='12:53:30'
        page.tap('#audit summary')
        expect(page.locator('tr[data-pin]')).to_have_count(1)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.tap('#share')
        url=page.input_value('#link')
        page.context.set_offline(False)
        page.goto(url)
        page.reload()
        expect(page.locator('#arrival')).to_have_text('12:53:30')
        page.tap('#return')
        expect(page.locator('#seats')).to_have_value('17')
        expect(page.locator('#edition')).to_have_text('DECIDE AT NOON')
        assert not errors,errors
        print(width,'policy, fairness, connection, ledger, sharing and return passed')
        page.close()
