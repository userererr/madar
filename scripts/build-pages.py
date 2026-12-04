#!/usr/bin/env python3
"""Generates the static pages in site/ from one shell (head, glass bars, tab bar) so every
page stays consistent. Arabic is the default markup; boot.js swaps to English.
    python3 scripts/build-pages.py
"""
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site')
V = '2.0.0'

def svg(p, w='1.8'):
    return f'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{p}</svg>'

I = {
    'lib': '<rect x="3.5" y="3.5" width="7" height="7" rx="2.2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2.2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2.2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2.2"/>',
    'src': '<path d="m12 3.5 8.5 4.5-8.5 4.5L3.5 8z"/><path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5"/>',
    'sign': '<path d="M12 3.5 5 6.3v5.2c0 4.3 3 7.7 7 9 4-1.3 7-4.7 7-9V6.3z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    'news': '<rect x="3.5" y="4.5" width="14" height="15" rx="2.5"/><path d="M17.5 8.5h2a1 1 0 0 1 1 1v8a2 2 0 0 1-2 2h-1M7 8.5h7M7 12h7M7 15.5h4"/>',
    'set': '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    'search': '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>',
    'x': '<path d="M6 6l12 12M18 6 6 18"/>',
    'down': '<path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14"/>',
    'key': '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9m-4 4 3 3m-6 0 2 2"/>',
    'doc': '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    'lock': '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    'phone': '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    'clock': '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    'gift': '<rect x="3.5" y="8" width="17" height="4.5" rx="1.5"/><path d="M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5M12 8v12.5M12 8C10 4 6.5 4.5 7 7c.3 1.2 2.5 1 5 1zm0 0c2-4 5.5-3.5 5-1-.3 1.2-2.5 1-5 1z"/>',
    'chev': '<path d="m9 6 6 6-6 6"/>',
    'plus': '<path d="M12 5v14M5 12h14"/>',
    'sliders': '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    'qr': '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.5"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1.5"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1.5"/><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM18 14h2.5M14 18v2.5"/>',
    'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
    'globe': '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z"/>',
    'copy': '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    'trash': '<path d="M4.5 7h15M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2M6.5 7l.8 12a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9l.8-12"/>',
    'heart': '<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>',
    'history': '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5M12 8v4l2.5 2"/>',
    'home': '<path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-4v-6h-5v6h-4A1.5 1.5 0 0 1 4 19z"/>',
    'sparkle': '<path d="M12 3c.8 4.6 2.4 6.2 7 7-4.6.8-6.2 2.4-7 7-.8-4.6-2.4-6.2-7-7 4.6-.8 6.2-2.4 7-7z"/>',
    'link': '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    'star': '<path d="M12 3.5c.6 3.9 2.1 5.4 6 6-3.9.6-5.4 2.1-6 6-.6-3.9-2.1-5.4-6-6 3.9-.6 5.4-2.1 6-6z"/>',
    'grid4': '<rect x="3.5" y="3.5" width="7" height="7" rx="2.2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2.2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2.2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2.2"/>',
    'up': '<path d="M12 15V4m0 0L8 8m4-4 4 4"/><path d="M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14"/>',
}
TABS = [('lib', './', 'nav.lib', 'المكتبة'), ('src', 'sources.html', 'nav.src', 'المصادر'), ('sign', 'signing.html', 'nav.sign', 'التوقيع'),
        ('news', 'news.html', 'nav.news', 'الأخبار'), ('set', 'settings.html', 'nav.set', 'الإعدادات')]

def page(name, title_key, title_ar, body, scripts, cur, desc=''):
    nav = ''.join(f'<a href="{h}"{" aria-current=\"page\"" if k == cur else ""}>{svg(I[k])}<span data-i18n="{tk}">{ta}</span></a>' for k, h, tk, ta in TABS)
    tb = ''.join(f'<a href="{h}"{" aria-current=\"page\"" if k == cur else ""}>{svg(I[k])}<span data-i18n="{tk}">{ta}</span></a>' for k, h, tk, ta in TABS)
    js = ''.join(f'\n  <script src="{s}"></script>' for s in scripts)
    return f'''<!doctype html>
<html lang="ar" dir="rtl" data-title="{title_key}" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
  <meta name="theme-color" content="#08070a">
  <meta name="color-scheme" content="dark light">
  <meta name="description" content="{desc or 'مَدار — مكتبة التطبيقات وتوقيع IPA على جهازك'}">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <meta name="apple-mobile-web-app-title" content="مدار">
  <meta name="format-detection" content="telephone=no">
  <title>مَدار — {title_ar}</title>
  <script src="js/boot.js"></script>
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="icon" href="icons/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="icons/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
  <link rel="apple-touch-startup-image" media="(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="icons/splash/splash-1179x2556.png">
  <link rel="apple-touch-startup-image" media="(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="icons/splash/splash-1290x2796.png">
  <link rel="apple-touch-startup-image" media="(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="icons/splash/splash-1170x2532.png">
  <link rel="apple-touch-startup-image" media="(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="icons/splash/splash-1125x2436.png">
  <link rel="apple-touch-startup-image" media="(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="icons/splash/splash-750x1334.png">
  <link rel="preload" href="fonts/readex-pro-arabic.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="fonts/alexandria-arabic.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="fonts/fonts.css">
  <link rel="stylesheet" href="css/app.css">
  <script defer src="/_vercel/insights/script.js"></script>
</head>
<body>
  <div class="sky" aria-hidden="true"><i class="aur a1"></i><i class="aur a2"></i><canvas id="stars"></canvas></div>
  <header class="nb"><div class="wrap nb-in">
    <a class="nb-brand" href="./" aria-label="مَدار"><img src="icons/mark-simple.svg" alt="" width="30" height="30"><span data-i18n="app">مَدار</span></a>
    <span class="nb-t" aria-hidden="true" data-i18n="{title_key}">{title_ar}</span>
    <div class="nb-end"><nav class="nav" aria-label="التنقل">{nav}</nav></div>
  </div></header>
  <main class="scroller" id="scroller"><div class="wrap">
{body}
  </div></main>
  <nav class="tb" aria-label="التنقل">{tb}</nav>
  <script src="js/sky.js"></script>
  <script src="js/shell.js"></script>{js}
</body>
</html>
'''

def sec_h(title_key, title_ar, icon, extra='', hid='', id_=''):
    return f'<div class="sec-h"><span class="glyph">{svg(I[icon], "2")}</span><h2{f" id=\"{hid}\"" if hid else ""} data-i18n="{title_key}">{title_ar}</h2><span class="ln" aria-hidden="true"></span>{extra}</div>'

SKROW = '<div class="row sk"><span class="ico"></span><span class="info"><i class="l"></i><i class="l"></i></span></div>'

# ---------------- library ----------------
lib_body = f'''    <section class="lt"><div><h1 data-i18n="lib.title">المكتبة</h1><p class="sub" id="total">&nbsp;</p></div></section>
    <div id="banner"></div>
    <div class="sbar"><div class="search" role="combobox" aria-haspopup="listbox">{svg(I['search'], '2')}<input id="q" type="search" dir="auto" data-i18n-ph="search" placeholder="ابحث عن تطبيق" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" data-i18n-aria="search" aria-label="ابحث عن تطبيق"><button class="clr" id="qClr" type="button" hidden aria-label="مسح">{svg(I['x'], '3')}</button><div class="sugg" id="sugg" role="listbox" hidden></div></div></div>
    <div id="home">
      <section class="sec" id="secUpd" hidden>{sec_h('sec.updates', 'تحديثات لتطبيقاتك', 'up')}<div class="mini" id="upd"></div></section>
      <section class="sec" id="secNew">{sec_h('sec.new', 'الأحدث', 'sparkle')}<div class="rail" id="rail" aria-busy="true"><div class="fc sk"></div><div class="fc sk"></div><div class="fc sk"></div></div></section>
      <section class="sec" id="secTop" hidden>{sec_h('sec.top', 'الأكثر تحميل', 'down')}<div class="mini" id="top"></div></section>
      <section class="sec" id="secFav" hidden>{sec_h('sec.favs', 'المفضلة', 'heart')}<div class="mini" id="favs"></div></section>
      <section class="sec">{sec_h('sec.cats', 'الأقسام', 'grid4')}<div class="cats" id="cats"></div></section>
      <section class="sec promos">
        <a class="promo lux tap" href="signing.html#free"><span class="g">{svg(I['gift'], '2')}</span><b data-i18n="guide.free">توقيع مجاني</b><small data-i18n="guide.free.sub">بحساب Apple العادي</small><span class="arr">{svg(I['chev'], '2.2')}</span></a>
        <a class="promo lux tap" href="signing.html#mycert"><span class="g">{svg(I['key'], '2')}</span><b data-i18n="guide.cert">شهادة المطوّر</b><small data-i18n="guide.cert.sub">وقّع بشهادتك أنت</small><span class="arr">{svg(I['chev'], '2.2')}</span></a>
      </section>
    </div>
    <section class="sec" id="secAll">
      <div class="sec-h"><span class="glyph">{svg(I['lib'], '2')}</span><h2 id="allT" data-i18n="sec.all">كل التطبيقات</h2><span class="ln" aria-hidden="true"></span><small id="allN" dir="ltr"></small></div>
      <div class="chips" id="chips" role="tablist"></div>
      <div class="list lux" id="list" aria-busy="true" style="margin-top:12px">{SKROW * 6}</div>
      <div class="empty lux" id="empty" hidden data-i18n="empty">لا نتائج</div>
      <div class="sentinel" id="sentinel"></div>
    </section>'''

# ---------------- sources ----------------
src_body = f'''    <section class="lt"><div><h1 data-i18n="src.title">المصادر</h1><p class="sub" data-i18n="src.formats">AltStore · ESign · Scarlet · Feather</p></div></section>
    <div class="narrow-in">
      <form class="card lux" id="addForm" autocomplete="off">
        <div class="add-row"><input class="field" id="url" type="url" inputmode="url" dir="ltr" placeholder="https://…/repo.json" data-i18n-aria="src.url" aria-label="رابط المصدر" autocapitalize="off" spellcheck="false" enterkeyhint="go"><button class="btn primary sm" id="addBtn" type="submit">{svg(I['plus'], '2.4')}<span data-i18n="src.add">إضافة</span></button></div>
        <p class="err" id="err" role="alert" hidden></p>
      </form>
      <p class="empty" id="none" data-i18n="src.none" hidden>أضف رابط مصدر لتبدأ</p>
      <div class="g-h" id="mineH" data-i18n="src.mine" hidden>مصادرك</div>
      <div class="group" id="mine" hidden></div>
      <div class="g-h" id="sugH" data-i18n="src.suggest" hidden>مقترح</div>
      <div class="group" id="sug" hidden></div>
    </div>
    <section class="sec" id="appsSec" hidden>
      <div class="sec-h"><span class="glyph">{svg(I['src'], '2')}</span><h2 data-i18n="src.apps">تطبيقات المصادر</h2><span class="ln" aria-hidden="true"></span><small id="appsN" dir="ltr"></small></div>
      <div class="sbar"><label class="search">{svg(I['search'], '2')}<input id="q" type="search" dir="auto" data-i18n-ph="search.src" placeholder="ابحث في مصادرك" autocomplete="off" spellcheck="false" enterkeyhint="search" data-i18n-aria="search.src" aria-label="ابحث في مصادرك"></label></div>
      <div class="chips" id="chips"></div>
      <div class="list lux" id="list" style="margin-top:12px"></div>
      <div class="empty lux" id="empty" hidden data-i18n="empty">لا نتائج</div>
      <div class="sentinel" id="sentinel"></div>
    </section>'''

# ---------------- guides (Arabic always) ----------------
def a(h, t): return f'<a href="{h}" target="_blank" rel="noopener">{t}</a>'
guides = f'''    <section class="guides sec" lang="ar" dir="rtl">
      <article class="guide lux" id="free">
        <div class="guide-h"><span class="g">{svg(I['gift'], '2')}</span><div><h2>توقيع مجاني</h2><p>بحسابك في Apple، بدون شهادة مدفوعة</p></div></div>
        <div class="facts"><span class="fact">{svg(I['clock'], '2')}7 أيام وتجدّدها</span><span class="fact">{svg(I['lib'], '2')}3 تطبيقات بنفس الوقت</span><span class="fact">{svg(I['phone'], '2')}كمبيوتر أول مرة بس</span></div>
        <ol class="steps-g">
          <li><div><b>جهّز جوالك</b><p>لازم iOS 15 أو أحدث، وعليه رمز قفل، وواي فاي. نزّل تطبيق LocalDevVPN من App Store.</p></div></li>
          <li><div><b>ركّب SideStore من الكمبيوتر</b><p>نزّل برنامج iloader على الكمبيوتر، وصّل الجوال بالسلك، سجّل بحساب Apple حقك واختر Install SideStore. الخطوات كاملة في {a('https://docs.sidestore.io/docs/installation/prerequisites', 'دليل SideStore')}.</p></div></li>
          <li><div><b>وثّق التطبيق</b><p>الإعدادات ← عام ← إدارة VPN والجهاز ← اختر حسابك واضغط «وثوق». بـ iOS 16 وأحدث شغّل «وضع المطوّر» من الخصوصية والأمان.</p></div></li>
          <li><div><b>شغّل SideStore</b><p>شغّل LocalDevVPN، افتح SideStore وسجّل بنفس الحساب، وفي My Apps اضغط عدّاد 7 DAYS عشان يجدّد.</p></div></li>
          <li><div><b>ركّب تطبيقاتك وجدّدها</b><p>من SideStore اضغط + واختر ملف IPA. كل أسبوع جدّد وLocalDevVPN شغّال.</p></div></li>
        </ol>
        <p class="note">الحساب المجاني: 3 تطبيقات بنفس الوقت (منها SideStore)، و10 تطبيقات جديدة بالأسبوع. مدار ما يطلب منك كلمة مرور Apple أبدًا.</p>
        <div class="links"><a class="btn sm" href="https://sidestore.io/" target="_blank" rel="noopener">sidestore.io</a><a class="btn sm" href="https://docs.sidestore.io/docs/installation/install" target="_blank" rel="noopener">دليل التركيب</a><a class="btn sm" href="https://docs.sidestore.io/docs/faq" target="_blank" rel="noopener">الأسئلة</a></div>
      </article>
      <article class="guide lux" id="mycert">
        <div class="guide-h"><span class="g">{svg(I['key'], '2')}</span><div><h2>شهادة المطوّر</h2><p>وقّع أي تطبيق بشهادتك أنت</p></div></div>
        <div class="facts"><span class="fact">{svg(I['up'], '2')}ترفعها مرة وحدة</span><span class="fact">{svg(I['lock'], '2')}تبقى بجوالك</span><span class="fact">{svg(I['clock'], '2')}عدّاد الأيام</span></div>
        <ol class="steps-g">
          <li><div><b>وش هي الشهادة؟</b><p>ملفين: <bdi dir="ltr">.p12</bdi> وهو الشهادة مع كلمة مرورها، و <bdi dir="ltr">.mobileprovision</bdi> وهو ملف يحدد أجهزتك.</p></div></li>
          <li><div><b>من وين أجيبها؟</b><p>من حسابك في برنامج مطوري Apple (<bdi dir="ltr">$99</bdi> بالسنة). من {a('https://developer.apple.com/account/resources/certificates/list', 'developer.apple.com')} تسوي شهادة، تضيف جهازك، وتنزّل ملف provisioning.</p></div></li>
          <li><div><b>ارفعها مرة وحدة</b><p>هنا بالتوقيع اختر الملفين واكتب كلمة المرور. تنحفظ مشفّرة على جوالك بس، وما تنرفع لأي مكان.</p></div></li>
          <li><div><b>وقّع بضغطة</b><p>اختر أي تطبيق من المكتبة أو مصادرك واضغط «توقيع وتثبيت».</p></div></li>
          <li><div><b>انتبه للعدّاد</b><p>يطلع لك كم يوم باقي على الشهادة. إذا خلصت جدّدها من حسابك.</p></div></li>
        </ol>
        <div class="links"><a class="btn sm" href="https://developer.apple.com/programs/" target="_blank" rel="noopener">برنامج المطورين</a><a class="btn sm" href="https://developer.apple.com/account/resources/devices/list" target="_blank" rel="noopener">أجهزتك</a></div>
      </article>
    </section>'''

def tg(id_, k, ar, sk, sar, checked=False):
    return f'<label class="cell tg"><span class="t"><b data-i18n="{k}">{ar}</b><small data-i18n="{sk}">{sar}</small></span><input type="checkbox" id="{id_}"{" checked" if checked else ""}><i class="sw"></i></label>'

sign_body = f'''    <section class="lt"><div><h1 data-i18n="sg.title">التوقيع</h1></div></section>
    <div class="sg-grid">
    <section class="card lux" id="card" aria-label="التوقيع">
      <div id="form">
        <div class="g-h" data-i18n="sg.ipa">ملف IPA</div>
        <label class="drop big tap" id="ipaDrop">
          <input type="file" id="ipaInput" accept=".ipa,application/octet-stream" hidden>
          <span class="drop-empty"><span class="d-ic">{svg(I['up'], '2')}</span><b data-i18n="sg.pick">اضغط للاختيار</b><small dir="ltr">.ipa</small></span>
        </label>
        <div id="recentBox" hidden><div class="g-h" data-i18n="sg.recent">آخر تطبيقاتك</div><div class="mini" id="recent"></div></div>
        <div class="chosen" id="ipaChosen" hidden>
          <span id="ipaIcon"></span>
          <span class="c-info"><b id="ipaName"></b><small id="ipaSub"></small></span>
          <button class="icon-btn" type="button" id="ipaClear" aria-label="إزالة" data-i18n-aria="sg.remove">{svg(I['x'], '2.6')}</button>
        </div>

        <div class="g-h" data-i18n="sg.cert">الشهادة</div>
        <div class="chosen" id="certSaved" hidden>
          <span class="tile gold" aria-hidden="true">{svg(I['sign'], '2')}</span>
          <span class="c-info"><b id="certTeam"></b><small id="certSub"></small></span>
          <button class="btn sm danger-btn" type="button" id="certRemove" data-i18n="sg.remove">حذف</button>
        </div>
        <div id="certForm">
          <div class="group">
            <label class="drop cell" id="p12Drop"><input type="file" id="p12Input" accept=".p12,.pfx,application/x-pkcs12" hidden><span class="tile">{svg(I['key'], '2')}</span><span class="t"><b><bdi class="ib" dir="ltr">.p12</bdi></b><small dir="ltr">p12</small></span><span class="chk" aria-hidden="true"></span></label>
            <label class="drop cell" id="provDrop"><input type="file" id="provInput" accept=".mobileprovision" hidden><span class="tile">{svg(I['doc'], '2')}</span><span class="t"><b><bdi class="ib" dir="ltr">.mobileprovision</bdi></b><small dir="ltr">mobileprovision</small></span><span class="chk" aria-hidden="true"></span></label>
            <div class="cell"><span class="tile">{svg(I['lock'], '2')}</span><input class="field bare" id="pw" type="password" data-i18n-ph="sg.pw" placeholder="كلمة مرور الشهادة" autocomplete="off" data-i18n-aria="sg.pw" aria-label="كلمة مرور الشهادة"></div>
          </div>
          <label class="check"><input type="checkbox" id="saveCert" checked><span data-i18n="sg.save">احفظ الشهادة على هذا الجهاز فقط</span></label>
        </div>

        <div class="group" style="margin-top:14px">{tg('tClone', 'sg.clone', 'نسخة ثانية', 'sg.clone.sub', 'ثبّته بجنب الأصلي')}</div>

        <details class="adv group" id="adv">
          <summary class="cell">{svg(I['sliders'], '2')}<span class="t"><b data-i18n="sg.adv">خيارات متقدمة</b></span><svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary>
          <div class="adv-body">
            <div class="grid2">
              <label class="f"><span>Bundle ID</span><input class="field" id="oBundle" dir="ltr" placeholder="com.example.app" autocomplete="off" spellcheck="false" autocapitalize="off"></label>
              <label class="f"><span data-i18n="sg.name">اسم التطبيق</span><input class="field" id="oName" data-i18n-ph="sg.opt" placeholder="اختياري" autocomplete="off"></label>
              <label class="f"><span data-i18n="sg.ver">الإصدار</span><input class="field" id="oVersion" dir="ltr" placeholder="1.0" autocomplete="off"></label>
              <label class="f"><span data-i18n="sg.minos">أقل iOS</span><input class="field" id="oMinOS" dir="ltr" placeholder="14.0" inputmode="decimal" autocomplete="off"></label>
            </div>
            <label class="f"><span>Entitlements</span><span class="file-btn"><input type="file" id="oEnt" accept=".plist,.xml,.entitlements"><span id="oEntName" data-i18n="sg.ent">اختر ملف plist</span></span></label>
            <div class="group" style="margin-top:12px">
              {tg('tRand', 'sg.rand', 'معرّف عشوائي', 'sg.rand.sub', 'يضيف لاحقة عشوائية')}
              {tg('tExt', 'sg.ext', 'حذف الإضافات', 'sg.ext.sub', 'PlugIns و Extensions')}
              {tg('tWatch', 'sg.watch', 'حذف تطبيق الساعة', 'sg.watch.sub', 'Watch')}
              {tg('tDevices', 'sg.dev', 'حذف قيد الأجهزة', 'sg.dev.sub', 'UISupportedDevices')}
              {tg('tFiles', 'sg.files', 'تطبيق الملفات', 'sg.files.sub', 'مشاركة الملفات')}
              {tg('tSha', 'sg.sha', 'SHA256 فقط', 'sg.sha.sub', 'توقيع SHA256 فقط')}
            </div>
          </div>
        </details>

        <p class="err" id="formErr" role="alert" hidden></p>
        <button class="btn primary block lg" id="signBtn" type="button" disabled data-i18n="sg.needIpa">اختر ملف IPA أولًا</button>
      </div>

      <div id="busy" class="stage" hidden aria-live="polite">
        <div class="pg">
          <svg class="pg-svg" viewBox="0 0 132 132" aria-hidden="true"><defs><linearGradient id="pgG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF0D4"/><stop offset=".5" stop-color="#EEC38D"/><stop offset="1" stop-color="#C98A52"/></linearGradient></defs>
            <rect class="trk" x="3" y="3" width="126" height="126" rx="34"/><path class="val" id="pgRing" d="M66 3H95A34 34 0 0 1 129 37V95A34 34 0 0 1 95 129H37A34 34 0 0 1 3 95V37A34 34 0 0 1 37 3Z" pathLength="100"/></svg>
          <span id="bApp"></span>
        </div>
        <b class="st-name" id="bName"></b>
        <div class="pg-pct" dir="ltr"><span id="bPct">0</span><small>%</small></div>
        <div class="pg-meta"><span id="bPhase"></span><span class="pg-speed" id="bSpeed" dir="ltr"></span></div>
        <ol class="pg-steps" id="steps">
          <li data-s="download"><i></i><span data-i18n="st.download">تنزيل</span></li>
          <li data-s="read"><i></i><span data-i18n="st.read">قراءة</span></li>
          <li data-s="sign"><i></i><span data-i18n="st.sign">توقيع</span></li>
          <li data-s="pack"><i></i><span data-i18n="st.pack">تجهيز</span></li>
          <li data-s="upload"><i></i><span data-i18n="st.upload">رفع</span></li>
        </ol>
        <button class="btn block" id="cancelBtn" type="button" data-i18n="sg.cancel">إلغاء</button>
      </div>

      <div id="done" class="stage" hidden>
        <div class="pg done-pg"><svg class="pg-svg" viewBox="0 0 132 132" aria-hidden="true"><defs><linearGradient id="pgD" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF0D4"/><stop offset=".5" stop-color="#EEC38D"/><stop offset="1" stop-color="#C98A52"/></linearGradient></defs><rect class="full" x="3" y="3" width="126" height="126" rx="34"/></svg><span id="dApp"></span><span class="ok-dot" aria-hidden="true">{svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>', '3')}</span></div>
        <b class="st-name" id="dName"></b>
        <small id="dSub"></small>
        <a class="btn primary block lg" id="installBtn" href="#" hidden>{svg(I['down'], '2.2')}<span data-i18n="sg.install">تثبيت</span></a>
        <div class="d-row"><a class="btn" id="dlBtn" href="#" download data-i18n="sg.dl">تنزيل IPA</a><button class="btn" id="qrBtn" type="button" hidden>{svg(I['qr'], '2')}<span data-i18n="sg.qr">جهاز آخر</span></button></div>
        <button class="btn block ghost" id="againBtn" type="button" data-i18n="sg.again">توقيع آخر</button>
        <p class="hint" id="dNote"></p>
      </div>
    </section>

    <ul class="feats lux">
      <li><span class="tile gold">{svg(I['phone'], '2')}</span><p><b data-i18n="f.device">على جهازك</b><span data-i18n="f.device.s">التوقيع داخل المتصفح</span></p></li>
      <li><span class="tile">{svg(I['sign'], '2')}</span><p><b data-i18n="f.safe">شهادتك بأمان</b><span data-i18n="f.safe.s">ما تطلع من جوالك</span></p></li>
      <li><span class="tile">{svg(I['clock'], '2')}</span><p><b data-i18n="f.temp">رابط مؤقت</b><span data-i18n="f.temp.s">يُحذف خلال 24 ساعة</span></p></li>
    </ul>
    </div>
{guides}
  </div></main>
  <div class="sheet" id="qrSheet" hidden tabindex="-1" role="dialog" aria-modal="true"><div class="grab" aria-hidden="true"><i></i></div><button class="icon-btn x" type="button" aria-label="إغلاق" data-i18n-aria="close">{svg(I['x'], '2.6')}</button>
    <div class="sheet-body qr-body"><h2 data-i18n="sg.qr.t">امسح للتثبيت</h2><p data-i18n="sg.qr.s">افتحه بكاميرا الآيفون</p><div class="qr" id="qrBox"></div></div></div>
  <main hidden><div>'''

# ---------------- news ----------------
news_body = f'''    <section class="lt"><div><h1 data-i18n="n.title">الأخبار</h1></div></section>
    <a class="nh tap sk" id="hero" href="#" aria-hidden="true"></a>
    <div class="chips" id="chips" style="margin-top:16px"></div>
    <div class="ngrid" id="grid" aria-busy="true"></div>
    <p class="empty lux" id="none" hidden data-i18n="n.none">لا أخبار الآن</p>
    <section class="sec">
      <div class="mupd lux"><span class="tile gold">{svg(I['sparkle'], '2')}</span><div><b data-i18n="n.madar">تحديثات مدار</b><p lang="ar" dir="rtl">الإصدار 2: تصميم جديد، المصادر، الأخبار، صفحة التطبيق، الوضع الفاتح، والإنجليزي.</p><small dir="ltr">2026-12-05</small></div></div>
    </section>'''

# ---------------- settings ----------------
def seg(id_, opts):
    return f'<div class="seg" id="{id_}" role="group">' + ''.join(f'<button type="button" data-v="{v}" data-i18n="{k}">{ar}</button>' for v, k, ar in opts) + '</div>'
def btncell(id_, icon, k, ar, danger=False):
    return f'<button class="cell{" danger" if danger else ""}" type="button" id="{id_}"><span class="tile">{svg(I[icon], "2")}</span><span class="t"><b data-i18n="{k}">{ar}</b></span></button>'
set_body = f'''    <section class="lt"><div><h1 data-i18n="s.title">الإعدادات</h1></div></section>
    <div id="banner"></div>
    <div class="narrow-in">
      <div class="g-h" data-i18n="s.look">المظهر</div>
      <div class="group">
        <div class="cell stack"><span class="tile">{svg(I['sun'], '2')}</span><span class="t"><b data-i18n="s.theme">الثيم</b></span>{seg('segTheme', [('dark', 's.dark', 'داكن'), ('light', 's.light', 'فاتح'), ('auto', 's.auto', 'تلقائي')])}</div>
        <div class="cell stack"><span class="tile">{svg(I['globe'], '2')}</span><span class="t"><b data-i18n="s.lang">اللغة</b></span><div class="seg" id="segLang" role="group"><button type="button" data-v="ar">العربية</button><button type="button" data-v="en">English</button></div></div>
      </div>
      <div class="g-h" data-i18n="s.signing">التوقيع</div>
      <div class="group">
        <label class="cell tg"><span class="tile">{svg(I['copy'], '2')}</span><span class="t"><b data-i18n="s.defClone">نسخة ثانية افتراضيًا</b></span><input type="checkbox" id="defClone"><i class="sw"></i></label>
        <label class="cell tg"><span class="tile">{svg(I['lock'], '2')}</span><span class="t"><b data-i18n="s.defSave">حفظ الشهادة افتراضيًا</b></span><input type="checkbox" id="defSave"><i class="sw"></i></label>
        <label class="cell tg"><span class="tile">{svg(I['sparkle'], '2')}</span><span class="t"><b data-i18n="s.defRand">معرّف عشوائي افتراضيًا</b></span><input type="checkbox" id="defRand"><i class="sw"></i></label>
      </div>
      <div class="g-h" data-i18n="s.cert">الشهادة</div>
      <div class="group">
        <div class="cell"><span class="tile gold">{svg(I['sign'], '2')}</span><span class="t"><b id="certName">…</b><small id="certSub"></small></span><button class="btn sm danger-btn" id="certDel" type="button" hidden data-i18n="sg.remove">حذف</button><a class="pill" id="certAdd" href="signing.html#card" hidden data-i18n="s.addCert">إضافة</a></div>
      </div>
      <div class="g-h" data-i18n="s.history">سجل التثبيت</div>
      <div class="group" id="hist" hidden></div>
      <div class="group" id="histEmpty"><div class="cell muted" data-i18n="s.noHistory">لا يوجد سجل بعد</div></div>
      <div class="g-h" data-i18n="s.data">البيانات</div>
      <div class="group">
        {btncell('clrRecent', 'history', 's.clrRecent', 'مسح آخر التطبيقات')}
        {btncell('clrHistory', 'trash', 's.clrHistory', 'مسح السجل')}
        {btncell('clrFavs', 'heart', 's.clrFavs', 'مسح المفضلة')}
        {btncell('clrCache', 'sparkle', 's.clrCache', 'مسح الذاكرة المؤقتة')}
      </div>
      <div class="g-h" data-i18n="s.about">عن مدار</div>
      <div class="group">
        <div class="cell" id="a2hs"><span class="tile">{svg(I['home'], '2')}</span><span class="t"><b data-i18n="s.install">أضفه للشاشة الرئيسية</b><small data-i18n="s.install.s">مشاركة ← إضافة إلى الشاشة الرئيسية</small></span></div>
        <div class="cell"><span class="tile">{svg(I['sign'], '2')}</span><span class="t"><b data-i18n="s.ver">الإصدار</b><small data-i18n="s.privacy">التوقيع على جهازك · لا نستضيف ملفات</small></span><span class="val" dir="ltr">{V}</span></div>
      </div>
    </div>'''

# ---------------- install (QR landing) ----------------
inst_body = f'''    <section class="lt"><div><h1 data-i18n="sg.install">تثبيت</h1></div></section>
    <div class="narrow-in"><div class="card lux stage" style="padding:26px 18px">
      <div class="pg done-pg"><svg class="pg-svg" viewBox="0 0 132 132" aria-hidden="true"><defs><linearGradient id="pgD" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF0D4"/><stop offset=".5" stop-color="#EEC38D"/><stop offset="1" stop-color="#C98A52"/></linearGradient></defs><rect class="full" x="3" y="3" width="126" height="126" rx="34"/></svg><span><img class="ico ok" src="icons/apple-touch-icon.png" alt=""></span></div>
      <b class="st-name" id="iName">مَدار</b>
      <a class="btn primary block" id="iBtn" href="#" hidden>{svg(I['down'], '2.2')}<span data-i18n="sg.install">تثبيت</span></a>
      <p class="hint" id="iNote"></p>
    </div></div>'''

pages = [
    ('index.html', 'lib.title', 'المكتبة', lib_body, ['js/certstore.js', 'js/catalog-load.js', 'js/appsheet.js', 'js/library.js'], 'lib'),
    ('sources.html', 'src.title', 'المصادر', src_body, ['js/sources-core.js', 'js/appsheet.js', 'js/sources.js'], 'src'),
    ('signing.html', 'sg.title', 'التوقيع', sign_body, ['js/config.js', 'js/plist.js', 'js/certstore.js', 'vendor/vercel-blob/blob-client.js', 'js/catalog-load.js', 'vendor/fflate/fflate.min.js', 'js/ipa-icon.js', 'js/signer.js'], 'sign'),
    ('news.html', 'n.title', 'الأخبار', news_body, ['js/news.js'], 'news'),
    ('settings.html', 's.title', 'الإعدادات', set_body, ['js/plist.js', 'js/certstore.js', 'js/catalog-load.js', 'js/settings.js'], 'set'),
    ('install.html', 'sg.install', 'تثبيت', inst_body, ['js/install.js'], ''),
]
for fn, tk, ta, body, js, cur in pages:
    html = page(fn, tk, ta, body, js, cur)
    if fn == 'signing.html':  # the QR sheet sits outside the scroller; close the placeholder main we opened
        html = html.replace('  <main hidden><div>\n  </div></main>\n', '')
    with open(os.path.join(ROOT, fn), 'w', encoding='utf-8') as f:
        f.write(html)
print('pages written')
