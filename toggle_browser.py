"""Compare synchronous toggle work against the public trip-v1 release.
Run from this repository with Playwright and Chromium. No network required.
"""
import os
import statistics
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

baseline = '8571c6d972d0e06c766e30ba1b968f9e630d6a0e'


def sample(browser, revision):
    page = browser.new_page(reduced_motion='reduce', viewport={'width': 390, 'height': 844})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))

    def bundle(route):
        path = 'lab/' + route.request.url.split('?')[0].split('/')[-1]
        data = (Path(path).read_bytes() if revision == 'working' else
                subprocess.check_output(['git', 'show', revision + ':' + path]))
        mime = {'.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript'}
        route.fulfill(body=data, content_type=mime[Path(path).suffix] + '; charset=utf-8')

    page.route('**/*', bundle)
    page.goto('http://local.test/index.html')
    page.context.set_offline(True)
    samples = []
    for i in range(9):
        samples.append(page.evaluate("""()=>{
            const toggle = document.getElementById('alsoL')
            const start = performance.now()
            toggle.click()
            return performance.now()-start
        }"""))
        assert ('1,166' if i % 2 == 0 else '13,030') in page.inner_text('#laneResult')
    if revision == 'working':
        previous = page.input_value('#scenario')
        parsed = page.inner_text('#parsed')
        page.fill('#scenario', 'Add 50000 jobs in Midtown')
        for key in ('scale', 'riverDemand', 'oneBridge', 'alsoL'):
            assert page.is_disabled('#' + key)
        page.fill('#scenario', previous)
        assert page.is_enabled('#scale') and page.inner_text('#parsed') == parsed
        page.select_option('#riverDemand', '95')
        assert '630' in page.inner_text('#laneResult')
        page.evaluate("document.getElementById('alsoL').click()")
        assert '8,998' in page.inner_text('#laneResult')
    assert not errors, errors
    page.close()
    return samples


if __name__ == '__main__':
    with sync_playwright() as driver:
        browser = driver.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'),
                                         args=['--disable-webgl'])
        print('Chromium', browser.version)
        results = {baseline: [], 'working': []}
        for i in range(4):
            for revision in list(results)[::(-1 if i % 2 else 1)]:
                results[revision].append(sample(browser, revision))
        for revision, runs in results.items():
            first = statistics.median(run[0] for run in runs)
            warm = statistics.median(value for run in runs for value in run[1:])
            print(revision, 'median ms, first', round(first, 2), 'warm', round(warm, 2))
