"""Madar v3 end-to-end check (local): dev server + s3rver emulator + Chromium.
Signs only: a synthetic test IPA (MadarTest), and two open-source catalog apps
(Delta Alpha via direct CORS, RNGTool via /api/proxy). Every other .ipa request is blocked.
Writes screenshots to shots/ and a JSON log to shots/e2e-results.json."""
import json, os, sys, time, urllib.request
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:8787')
OUT = sys.argv[1] if len(sys.argv) > 1 else 'shots'
T = '/tmp/t'
ALLOWED_IPA = ('cdn.altstore.io/file/altstore/sources/alpha/delta/1_3_a9.ipa',
               'connect.sidestore.io/public/apps/com.NCX-Programming.RNGToolMobile/app.ipa')
os.makedirs(OUT, exist_ok=True)
log = {'runs': []}
NOPROXY = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def guard(route):
    u = route.request.url
    if '.ipa' in u.split('?')[0] and not u.startswith(BASE) and not any(a in u for a in ALLOWED_IPA) and '127.0.0.1:4569' not in u:
        log.setdefault('blocked', []).append(u)
        return route.abort()
    return route.continue_()


def no_hscroll(page):
    return page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth + 0')


def shot(page, name, full=False):
    path = f'{OUT}/{name}.png'
    page.screenshot(path=path, full_page=full)
    return path


def wait_done(page, timeout=240):
    t0 = time.time()
    while time.time() - t0 < timeout:
        if page.is_visible('#done'):
            return True
        if page.is_visible('#form') and page.is_visible('#formErr'):
            return page.inner_text('#formErr')
        time.sleep(0.25)
    return 'timeout'


def check_install(page, rec):
    href = page.get_attribute('#installBtn', 'href') or ''
    rec['install_href_prefix'] = href[:60]
    rec['install_visible'] = page.is_visible('#installBtn')
    rec['note'] = page.inner_text('#dNote')
    if href.startswith('itms-services://'):
        from urllib.parse import unquote, urlparse, parse_qs
        murl = unquote(href.split('url=', 1)[1])
        plist = NOPROXY.open(murl).read().decode()
        rec['manifest_ok'] = '<key>software-package</key>' in plist or 'software-package' in plist
        ipa_url = plist.split('<key>url</key><string>')[1].split('</string>')[0].replace('&amp;', '&')
        data = NOPROXY.open(ipa_url).read()
        p = f'/tmp/e2e-{rec["name"]}.ipa'
        open(p, 'wb').write(data)
        rec['uploaded_bytes'] = len(data)
        rec['uploaded_path'] = p


def sign_flow(page, rec, prefix, slow=None):
    t0 = time.time()
    page.click('#signBtn')
    if slow:
        time.sleep(slow)
        page.wait_for_selector('#busy', state='visible')
        t1 = time.time()  # capture the bar mid-way, not at 0%
        while time.time() - t1 < 120 and not page.is_visible('#done'):
            try: pct = int(page.inner_text('#bPct').rstrip('%'))
            except Exception: pct = 0
            if 25 <= pct <= 80: break
            time.sleep(0.05)
        shot(page, prefix + '-progress')
        rec['progress_text'] = page.inner_text('#bPhase') + ' ' + page.inner_text('#bPct')
    r = wait_done(page)
    rec['result'] = r if r is not True else 'done'
    rec['seconds'] = round(time.time() - t0, 1)
    if r is True:
        rec['done_sub'] = page.inner_text('#dSub')
        check_install(page, rec)
        shot(page, prefix + '-done')
    rec['no_hscroll'] = no_hscroll(page)


def throttle(page, kbps):
    cdp = page.context.new_cdp_session(page)
    cdp.send('Network.enable')
    cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 20, 'downloadThroughput': kbps * 1024 / 8, 'uploadThroughput': kbps * 1024 / 8})
    return cdp


with sync_playwright() as p:
    browser = p.chromium.launch()
    for w, h in ((393, 852), (320, 640), (1440, 900)):
        mobile = w < 800
        ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if mobile else 1,
                                  is_mobile=mobile, has_touch=mobile, locale='ar-SA')
        ctx.route('**/*', guard)
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        tag = str(w)

        # --- catalog ---
        page.goto(BASE + '/index.html', wait_until='networkidle')
        page.wait_for_timeout(600)
        shot(page, f'catalog-{tag}')
        rows = page.evaluate("[...document.querySelectorAll('.row')].filter(r=>{const b=r.getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight}).length")
        log['runs'].append({'name': f'catalog-{tag}', 'rows_fully_visible_first_screen': rows, 'no_hscroll': no_hscroll(page)})
        page.click('.row >> nth=2')
        page.wait_for_timeout(400)
        shot(page, f'catalog-details-{tag}')
        page.click('#x')

        # --- signer: own synthetic IPA + new cert ---
        page.goto(BASE + '/signing.html', wait_until='networkidle')
        shot(page, f'signer-empty-{tag}')
        rec = {'name': f'own-synthetic-{tag}', 'empty_no_hscroll': no_hscroll(page)}
        page.set_input_files('#ipaInput', f'{T}/MadarTest.ipa')
        page.set_input_files('#p12Input', f'{T}/madar-test.p12')
        page.set_input_files('#provInput', f'{T}/madar-test.mobileprovision')
        page.fill('#pw', 'test123')
        page.click('#adv summary')
        page.fill('#oBundle', 'com.madar.e2e')
        page.fill('#oName', 'مدار')
        page.fill('#oMinOS', '14.0')
        page.check('#tWatch', force=True)
        page.wait_for_timeout(200)
        shot(page, f'signer-files-{tag}', full=True)
        rec['files_no_hscroll'] = no_hscroll(page)
        page.click('#adv summary')
        sign_flow(page, rec, f'signer-own-{tag}')
        log['runs'].append(rec)

        # --- wrong password must fail cleanly (cert not yet saved? it is saved now) ---
        # --- catalog button -> signer with saved cert (proxy path, throttled for progress shot) ---
        page.goto(BASE + '/index.html', wait_until='networkidle')
        page.fill('#q', 'RNGTool')
        page.wait_for_timeout(400)
        shot(page, f'catalog-sign-button-{tag}')
        page.click('.row [data-sign]')
        page.wait_for_selector('#ipaChosen', state='visible')
        page.wait_for_timeout(400)
        shot(page, f'signer-catalog-ready-{tag}')
        rec = {'name': f'catalog-proxy-RNGTool-{tag}', 'saved_cert_shown': page.is_visible('#certSaved'), 'source': page.inner_text('#ipaSub')}
        cdp = throttle(page, 6000)
        sign_flow(page, rec, f'signer-catalog-{tag}', slow=1.2)
        cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 0, 'downloadThroughput': -1, 'uploadThroughput': -1})
        log['runs'].append(rec)

        if w == 393:
            # direct CORS path (Delta Alpha, open-source, 19.7 MB)
            page.goto(BASE + '/signing.html?app=4493', wait_until='networkidle')
            page.wait_for_selector('#ipaChosen', state='visible')
            rec = {'name': 'catalog-direct-DeltaAlpha-393'}
            sign_flow(page, rec, 'signer-direct-393')
            log['runs'].append(rec)
            # own large IPA (Delta 1.7.1, 196 MB) for timing
            page.goto(BASE + '/signing.html', wait_until='networkidle')
            page.set_input_files('#ipaInput', f'{T}/delta.ipa')
            rec = {'name': 'own-large-Delta-196MB-393'}
            sign_flow(page, rec, 'signer-large-393', slow=2.0)
            log['runs'].append(rec)
            # wrong password with fresh cert files
            page.goto(BASE + '/signing.html', wait_until='networkidle')
            page.click('#certRemove')
            page.set_input_files('#ipaInput', f'{T}/MadarTest.ipa')
            page.set_input_files('#p12Input', f'{T}/madar-test.p12')
            page.set_input_files('#provInput', f'{T}/madar-test.mobileprovision')
            page.fill('#pw', 'wrong')
            page.click('#signBtn')
            r = wait_done(page, 30)
            shot(page, 'signer-wrongpw-393')
            log['runs'].append({'name': 'wrong-password-393', 'result': r if r is not True else 'done(!)',
                                'cert_saved_after_failure': page.is_visible('#certSaved')})
        log.setdefault('page_errors', {})[tag] = errs
        ctx.close()
    browser.close()

json.dump(log, open(f'{OUT}/e2e-results.json', 'w'), ensure_ascii=False, indent=1)
print(json.dumps(log, ensure_ascii=False, indent=1))
