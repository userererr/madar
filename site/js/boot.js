/* Madar boot: runs in <head> before first paint. Applies the saved theme (dark / light / auto)
   and language (ar / en) so nothing flashes, and holds the UI strings for both languages.
   Numbers are always Western digits. */
(function () {
  'use strict';
  var d = document.documentElement, ls = {};
  try { ls = window.localStorage; } catch (e) {}
  function get(k, def) { try { var v = ls.getItem(k); return v == null ? def : v; } catch (e) { return def; } }
  function set(k, v) { try { ls.setItem(k, v); } catch (e) {} }

  /* ---------- theme ---------- */
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  function resolved(pref) { return pref === 'light' || (pref === 'auto' && mq && mq.matches) ? 'light' : 'dark'; }
  function applyTheme() {
    var pref = get('madar.theme', 'dark'), t = resolved(pref);
    d.setAttribute('data-theme', t);
    d.style.colorScheme = t;
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', t === 'light' ? '#f6f3ee' : '#08070a');
  }
  applyTheme();
  if (mq && mq.addEventListener) mq.addEventListener('change', applyTheme);

  /* ---------- language ---------- */
  var lang = get('madar.lang', 'ar') === 'en' ? 'en' : 'ar';
  d.lang = lang; d.dir = lang === 'en' ? 'ltr' : 'rtl';
  if (lang === 'en') d.classList.add('i18n-wait');

  var S = {
    'app': ['مَدار', 'Madar'],
    'nav.lib': ['المكتبة', 'Library'], 'nav.src': ['المصادر', 'Sources'], 'nav.sign': ['التوقيع', 'Sign'],
    'nav.news': ['الأخبار', 'News'], 'nav.set': ['الإعدادات', 'Settings'],
    'lib.title': ['المكتبة', 'Library'], 'lib.apps': ['تطبيق', 'apps'],
    'search': ['ابحث عن تطبيق', 'Search apps'], 'search.src': ['ابحث عن تطبيق', 'Search apps'],
    'sec.updates': ['تحديثات لتطبيقاتك', 'Updates for you'], 'sec.new': ['الأحدث', 'New'],
    'sec.cats': ['الأقسام', 'Categories'], 'sec.top': ['الأكثر تحميل', 'Most downloaded'], 'sec.favs': ['المفضلة', 'Favorites'], 'sec.all': ['كل التطبيقات', 'All apps'],
    'sec.results': ['النتائج', 'Results'], 'see.all': ['الكل', 'See all'],
    'empty': ['لا نتائج', 'No results'], 'cancel': ['إلغاء', 'Cancel'], 'get': ['تثبيت', 'Get'], 'update': ['تحديث', 'Update'],
    'cat.all': ['الكل', 'All'], 'cat.apps': ['التطبيقات', 'Apps'], 'cat.games': ['الألعاب', 'Games'], 'cat.fav': ['المفضلة', 'Favorites'],
    'c.الألعاب': ['الألعاب', 'Games'], 'c.تواصل': ['تواصل', 'Social'], 'c.ترفيه': ['ترفيه', 'Entertainment'],
    'c.صور وفيديو': ['صور وفيديو', 'Photo & Video'], 'c.موسيقى': ['موسيقى', 'Music'], 'c.إنتاجية': ['إنتاجية', 'Productivity'],
    'c.أدوات': ['أدوات', 'Utilities'], 'c.صحة ولياقة': ['صحة ولياقة', 'Health'], 'c.تعليم': ['تعليم', 'Education'],
    'c.سفر وملاحة': ['سفر وملاحة', 'Travel'], 'c.تسوق': ['تسوق', 'Shopping'], 'c.أخرى': ['أخرى', 'Other'],
    'guide.free': ['توقيع مجاني', 'Free signing'], 'guide.free.sub': ['بحساب Apple العادي', 'With a free Apple ID'],
    'guide.cert': ['شهادة المطوّر', 'Developer certificate'], 'guide.cert.sub': ['وقّع بشهادتك أنت', 'Sign with your own'],
    /* app sheet */
    'a.sign': ['توقيع وتثبيت', 'Sign & Install'], 'a.about': ['عن التطبيق', 'About'], 'a.tr': ['ترجمة', 'Translate'], 'a.similar': ['تطبيقات مشابهة', 'Similar apps'], 'cb.sub': ['أضف شهادة جديدة قبل ما تنتهي', 'Add a new certificate before it expires'], 'cb.subx': ['التطبيقات الموقّعة بها لن تفتح. أضف شهادة جديدة', 'Apps signed with it won’t open. Add a new one'], 'cb.go': ['الإعدادات', 'Settings'], 'a.ipa': ['تحميل IPA', 'Download IPA'], 'a.ipaT': ['الملف الأصلي غير الموقّع من مصدره', 'Original unsigned file from its source'], 'lk.busy': ['جارٍ البحث عن التطبيق…', 'Looking up the app…'], 'lk.none': ['هذا التطبيق مو موجود بمكتبة مدار', 'This app isn’t in the Madar library'], 'lk.found': ['موجود بمكتبة مدار', 'In the Madar library'], 'lk.open': ['فتح في App Store', 'Open in App Store'], 'lk.bad': ['الرابط غير صحيح', 'Invalid App Store link'], 'lk.err': ['تعذّر الوصول إلى App Store، حاول لاحقًا', 'Couldn’t reach the App Store, try again later'], 'a.orig': ['النص الأصلي', 'Show original'], 'a.trErr': ['تعذّرت الترجمة، حاول لاحقًا', 'Couldn’t translate, try again later'], 'a.trBusy': ['جارٍ الترجمة…', 'Translating…'], 'a.more': ['المزيد', 'More'],
    'a.shots': ['لقطات', 'Screenshots'], 'a.builds': ['نسخ أخرى', 'Other builds'], 'a.history': ['سجل الإصدارات', 'Version history'],
    'a.info': ['معلومات', 'Information'], 'a.version': ['الإصدار', 'Version'], 'a.size': ['الحجم', 'Size'],
    'a.ios': ['iOS', 'iOS'], 'a.cat': ['القسم', 'Category'], 'a.date': ['التاريخ', 'Updated'], 'a.dev': ['المطوّر', 'Developer'],
    'a.bundle': ['المعرّف', 'Bundle ID'], 'a.source': ['المصدر', 'Source'], 'a.share': ['مشاركة', 'Share'],
    'a.fav': ['أضف للمفضلة', 'Favorite'], 'a.unfav': ['في المفضلة', 'Favorited'], 'a.copied': ['تم النسخ', 'Copied'],
    'a.signed': ['وقّعته', 'You signed'], 'close': ['إغلاق', 'Close'],
    /* sources */
    'src.title': ['المصادر', 'Sources'], 'src.add': ['إضافة', 'Add'], 'src.url': ['رابط المصدر', 'Source URL'],
    'src.mine': ['مصادرك', 'Your sources'], 'src.none': ['أضف رابط مصدر لتبدأ', 'Add a source URL to start'],
    'src.suggest': ['مقترح', 'Suggested'], 'src.remove': ['حذف', 'Remove'], 'src.apps': ['تطبيقات المصادر', 'Source apps'],
    'src.bad': ['الرابط غير صالح', 'Invalid URL'], 'src.fail': ['تعذّر قراءة المصدر', "Couldn't read source"],
    'src.dup': ['المصدر مضاف', 'Already added'], 'src.loading': ['جارٍ التحميل…', 'Loading…'],
    'src.formats': ['AltStore · ESign · Scarlet · Feather', 'AltStore · ESign · Scarlet · Feather'],
    /* sign */
    'sg.title': ['التوقيع', 'Sign'], 'sg.ipa': ['ملف IPA', 'IPA file'], 'sg.pick': ['اضغط للاختيار', 'Tap to choose'],
    'sg.recent': ['آخر تطبيقاتك', 'Recent'], 'sg.cert': ['الشهادة', 'Certificate'], 'sg.pw': ['كلمة مرور الشهادة', 'Certificate password'],
    'sg.save': ['احفظ الشهادة على هذا الجهاز فقط', 'Save on this device only'], 'sg.saved': ['شهادة محفوظة', 'Saved certificate'], 'sg.saveBtn': ['حفظ', 'Save'], 'sg.savedOk': ['انحفظت', 'Saved'],
    'sg.onDevice': ['محفوظة على جهازك', 'Stored on this device'],
    'sg.clone': ['نسخة ثانية', 'Second copy'], 'sg.clone.sub': ['ثبّته بجنب الأصلي', 'Install beside the original'],
    'sg.adv': ['خيارات متقدمة', 'Advanced options'], 'sg.name': ['اسم التطبيق', 'App name'], 'sg.opt': ['اختياري', 'Optional'],
    'sg.ver': ['الإصدار', 'Version'], 'sg.minos': ['أقل iOS', 'Min iOS'], 'sg.ent': ['ملف plist اختياري', 'Optional plist file'], 'sg.bundle.sub': ['Bundle ID', 'Bundle ID'],
    'sg.dylib': ['حقن dylib', 'Inject dylib'], 'sg.dylib.pick': ['اختر ملف dylib', 'Choose .dylib'],
    'sg.rand': ['معرّف عشوائي', 'Random bundle ID'], 'sg.rand.sub': ['يضيف لاحقة عشوائية', 'Adds a random suffix'],
    'sg.ext': ['حذف الإضافات', 'Remove extensions'], 'sg.ext.sub': ['الويدجت والمشاركة', 'Widgets & share'],
    'sg.watch': ['حذف تطبيق الساعة', 'Remove Watch app'], 'sg.watch.sub': ['تطبيق Apple Watch', 'Apple Watch app'],
    'sg.dev': ['حذف قيد الأجهزة', 'Remove device limit'], 'sg.dev.sub': ['يشتغل على أي جهاز', 'Runs on any device'],
    'sg.files': ['تطبيق الملفات', 'Files app'], 'sg.files.sub': ['يظهر في تطبيق الملفات', 'Shows in Files'],
    'sg.sha': ['توقيع حديث فقط', 'Modern signature only'], 'sg.sha.sub': ['SHA256', 'SHA256'],
    'sg.tw': ['التويكات', 'Tweaks'], 'sg.tw.add': ['إضافة تويك', 'Add a tweak'], 'sg.tw.more': ['إضافة تويك آخر', 'Add another tweak'],
    'sg.tw.add.sub': ['dylib أو deb · يُحقن قبل التوقيع', '.dylib or .deb · injected before signing'],
    'sg.tw.rm': ['إزالة التويكات الموجودة', 'Remove existing tweaks'], 'sg.tw.rm.sub': ['يشيل أي تويك مضاف للتطبيق من قبل', 'Strips tweaks already in the app'],
    'sg.tw.lib': ['مكتبة مساندة', 'Helper library'], 'sg.tw.sub': ['محرّك التويكات', 'Tweak loader'], 'sg.tw.done': ['+{n} تويك', '+{n} tweaks'],
    'tw.substrate': ['هذا التويك يحتاج ElleKit أو CydiaSubstrate. أضف ملف ElleKit معه (deb أو libellekit.dylib) إلا إذا كان التطبيق فيه واحد.', 'This tweak needs ElleKit or CydiaSubstrate. Add ElleKit with it (.deb or libellekit.dylib) unless the app already has one.'],
    'tw.missing': ['يعتمد على ملفات غير مضافة:', 'Depends on files not added:'],
    'sg.needIpa': ['اختر ملف IPA أولًا', 'Choose an IPA first'], 'sg.needCert': ['أضف الشهادة', 'Add a certificate'], 'sg.go': ['توقيع وتثبيت', 'Sign & Install'],
    'sg.fromLib': ['من المكتبة', 'Library'], 'sg.fromSrc': ['من مصدر', 'Source'],
    'sg.remove': ['حذف', 'Remove'], 'sg.cancel': ['إلغاء', 'Cancel'], 'sg.install': ['تثبيت', 'Install'],
    'sg.dl': ['تنزيل IPA', 'Download IPA'], 'sg.again': ['توقيع آخر', 'Sign another'], 'sg.qr': ['جهاز آخر', 'Other device'],
    'sg.qr.t': ['امسح للتثبيت', 'Scan to install'], 'sg.qr.s': ['افتحه بكاميرا الآيفون', 'Open with the iPhone camera'],
    'st.download': ['تنزيل', 'Download'], 'st.read': ['قراءة', 'Read'], 'st.sign': ['توقيع', 'Sign'], 'st.pack': ['تجهيز', 'Pack'], 'st.upload': ['رفع', 'Upload'],
    'ph.download': ['جارٍ التنزيل', 'Downloading'], 'ph.read': ['جارٍ القراءة', 'Reading'], 'ph.sign': ['جارٍ التوقيع', 'Signing'],
    'ph.pack': ['جارٍ التجهيز', 'Packing'], 'ph.upload': ['جارٍ الرفع', 'Uploading'], 'ph.ready': ['جاهز', 'Ready'],
    'f.device': ['على جهازك', 'On your device'], 'f.device.s': ['التوقيع داخل المتصفح', 'Signed in your browser'],
    'f.safe': ['شهادتك بأمان', 'Certificate stays'], 'f.safe.s': ['ما تطلع من جوالك', 'Never leaves your phone'],
    'f.temp': ['رابط مؤقت', 'Temporary link'], 'f.temp.s': ['يُحذف خلال 24 ساعة', 'Deleted within 24 hours'],
    'left.exp': ['الشهادة منتهية', 'Expired'], 'left.today': ['تنتهي اليوم', 'Expires today'], 'left.2': ['باقي يومين', '2 days left'],
    'left.n': ['باقي {n} أيام', '{n} days left'], 'left.nn': ['باقي {n} يوم', '{n} days left'],
    'e.cert': ['الشهادة أو كلمة المرور غير صحيحة', 'Wrong certificate or password'], 'e.issuer': ['جهة إصدار الشهادة غير مدعومة', 'Unsupported certificate issuer'],
    'e.notipa': ['الملف ليس IPA صالحًا', 'Not a valid IPA'], 'e.zip': ['تعذّر فتح ملف IPA', "Couldn't open the IPA"],
    'e.bundle': ['بنية التطبيق غير صالحة', 'Invalid app bundle'], 'e.sign': ['تعذّر التوقيع', 'Signing failed'],
    'e.tweaktype': ['اختر ملف dylib أو deb', 'Choose a .dylib or .deb file'], 'e.tweakbad': ['الملف ليس مكتبة dylib صالحة', 'Not a valid dylib'],
    'e.tweakarch': ['التويك غير مبني لأجهزة الآيفون (arm64)', 'Tweak is not built for iPhone (arm64)'], 'e.tweakbig': ['ملف التويك كبير جدًا', 'Tweak file too large'],
    'e.tweakmany': ['تويكات كثيرة، الحد 12 ملف', 'Too many tweaks (max 12)'], 'e.deb': ['ملف deb غير صالح', 'Invalid .deb file'],
    'e.debfmt': ['ضغط ملف deb غير مدعوم', 'Unsupported .deb compression'], 'e.debnone': ['ما فيه dylib داخل ملف deb', 'No dylib inside the .deb'],
    'e.debbig': ['ملف deb كبير جدًا', '.deb file too large'], 'e.tweakpath': ['تعذّر ربط التويك بمكتباته', "Couldn't link the tweak to its libraries"],
    'e.tweakfail': ['تعذّر حقن التويك في التطبيق', "Couldn't inject the tweak"], 'e.engine': ['تعذّر تشغيل محرّك الحقن', "Couldn't start the injector"],
    'e.cors': ['تعذّر تنزيل الملف', "Couldn't download"], 'e.fetch': ['التنزيل مو متاح حالياً', 'Download unavailable'],
    'e.gone': ['الملف مو متوفر حالياً', 'File not available'], 'e.net': ['تحقق من الاتصال', 'Check your connection'],
    'e.rate': ['محاولات كثيرة، حاول بعد قليل', 'Too many tries, wait a bit'], 'e.toobig': ['الملف أكبر من الحد', 'File too large'],
    'e.memory': ['الذاكرة لا تكفي لهذا الملف', 'Not enough memory'], 'e.upload': ['تعذّر رفع الملف للتثبيت', "Couldn't upload for install"],
    'e.profile': ['ملف mobileprovision غير صالح', 'Invalid mobileprovision'], 'e.input': ['تحقق من الخيارات المتقدمة', 'Check advanced options'],
    'e.dylib': ['ملف dylib غير صالح', 'Invalid dylib'],
    'e.off': ['التثبيت المباشر غير مفعّل · نزّل الملف', 'Direct install is off · download the file'], 'e.dlInstead': ['نزّل الملف بدلًا من ذلك', 'download the file instead'],
    /* new: later, my library, developer, versions, offline, alerts, sources, icon, check */
    'a.back': ['رجوع', 'Back'], 'a.older': ['إصدارات سابقة', 'Previous versions'],
    'a.later': ['ثبّتها لاحقاً', 'Install later'], 'a.unlater': ['في «لاحقاً»', 'Saved for later'], 'later.added': ['انحفظت لـ«لاحقاً»', 'Saved for later'], 'later.removed': ['انشالت من «لاحقاً»', 'Removed'],
    'sec.later': ['ثبّتها لاحقاً', 'Install later'], 'remove': ['إزالة', 'Remove'],
    'sec.mine': ['مكتبتي', 'My library'], 'my.renewAll': ['جدّد الكل', 'Renew all'], 'my.renew': ['جدّد', 'Renew'], 'my.reup': ['ارفع الملف مرة ثانية', 'Upload file again'],
    'my.of': ['{i} من {n}', '{i} of {n}'], 'my.next': ['التالي', 'Next'], 'my.skip': ['تخطّي', 'Skip'], 'my.done': ['خلص التجديد', 'Renewal finished'], 'my.need': ['أضف شهادتك الجديدة أولاً', 'Add your new certificate first'], 'my.failed': ['تعذّر: {r}', 'Failed: {r}'],
    'off.note': ['بدون نت – آخر تحديث {d}', 'Offline – updated {d}'], 'off.need': ['يحتاج نت', 'Needs internet'],
    's.alerts': ['التنبيهات', 'Alerts'], 's.notify': ['تنبيه تحديثات المفضلة', 'Favorite updates'], 's.notify.sub': ['إشعار لما يتحدث تطبيق بالمفضلة', 'Notify when a favorite updates'],
    's.notify.a2hs': ['أضف مدار للشاشة الرئيسية أولاً', 'Add Madar to your Home Screen first'], 's.notify.no': ['جهازك ما يدعم التنبيهات', 'Not supported on this device'],
    's.notify.denied': ['التنبيهات مقفلة من إعدادات الجهاز', 'Blocked in device Settings'], 's.notify.err': ['تعذّر التفعيل، حاول مرة ثانية', "Couldn't turn on, try again"], 's.notify.on': ['انفعلت التنبيهات', 'Alerts on'],
    'src.addT': ['إضافة مصدر برابط', 'Add source by link'], 'src.check': ['تحقق', 'Check'], 'src.checking': ['جارٍ التحقق…', 'Checking…'], 'src.confirm': ['أضف المصدر', 'Add source'],
    'src.badjson': ['الرابط ما فيه مصدر تطبيقات', "This link isn't an app source"], 'src.http': ['الرابط ما يفتح، تأكد منه', "The link doesn't open"], 'src.empty': ['المصدر فاضي', 'The source is empty'],
    'sg.basic': ['الأساسي', 'Basics'], 'sg.more': ['المزيد', 'More'],
    'sg.icon': ['الأيقونة', 'Icon'], 'sg.icon.sub': ['غيّر صورة التطبيق', 'Change the app picture'], 'sg.icon.pick': ['اختيار', 'Choose'], 'e.icon': ['الصورة غير صالحة', 'Invalid image'],
    'sg.name.sub': ['يظهر تحت الأيقونة', 'Shown under the icon'], 'sg.clone.sub2': ['بجنب الأصلي', 'Beside the original'],
    'sg.check': ['فحص الملف', 'File check'], 'sg.check.sub': ['يظهر بعد قراءة الملف', 'Shown after reading the file'],
    'sg.bundle': ['معرّف التطبيق', 'App identifier'], 'sg.ver.sub': ['رقم الإصدار', 'Version number'], 'sg.minos.sub': ['أقل نظام يشتغل عليه', 'Lowest iOS it runs on'], 'sg.ent.t': ['الصلاحيات', 'Entitlements'],
    'ck.ok': ['سليم', 'Clean'], 'ck.warn': ['انتبه', 'Heads up'], 'ck.note': ['فحص سريع للملف على جهازك', 'Quick file check on your device'],
    'ck.tweak': ['أداة مضافة', 'Tweak added'], 'ck.enc': ['الملف مشفّر وما راح يشتغل', "Encrypted — it won't run"], 'ck.mis': ['ما يطابق «{n}»', "Doesn't match “{n}”"],
    'ck.ent': ['فيه صلاحيات إضافية', 'Extra entitlements'], 'ck.clean': ['ما فيه أي تعديلات مضافة', 'No added changes'],
    /* news */
    'n.title': ['الأخبار', 'News'], 'n.top': ['الأهم', 'Top story'], 'n.all': ['الكل', 'All'],
    'n.sideload': ['التثبيت الجانبي', 'Sideloading'], 'n.signing': ['التوقيع والشهادات', 'Signing & Certificates'],
    'n.jailbreak': ['الجيلبريك', 'Jailbreak'], 'n.ios': ['تحديثات iOS', 'iOS Updates'],
    'n.none': ['لا أخبار الآن', 'No news right now'], 'n.madar': ['تحديثات مدار', 'Madar updates'],
    /* settings */
    's.title': ['الإعدادات', 'Settings'], 's.look': ['المظهر', 'Appearance'], 's.theme': ['الثيم', 'Theme'],
    's.dark': ['داكن', 'Black'], 's.light': ['فاتح', 'White'], 's.auto': ['تلقائي', 'Auto'], 's.lang': ['اللغة', 'Language'],
    's.signing': ['التوقيع', 'Signing'], 's.defClone': ['نسخة ثانية افتراضيًا', 'Second copy by default'],
    's.defSave': ['حفظ الشهادة افتراضيًا', 'Save certificate by default'], 's.defRand': ['معرّف عشوائي افتراضيًا', 'Random bundle ID by default'],
    's.cert': ['الشهادة', 'Certificate'], 's.noCert': ['لا توجد شهادة محفوظة', 'No saved certificate'], 's.addCert': ['إضافة', 'Add'],
    's.history': ['سجل التثبيت', 'Install history'], 's.noHistory': ['لا يوجد سجل بعد', 'Nothing yet'],
    's.data': ['البيانات', 'Data'], 's.clrRecent': ['مسح آخر التطبيقات', 'Clear recent apps'], 's.clrHistory': ['مسح السجل', 'Clear history'],
    's.clrFavs': ['مسح المفضلة', 'Clear favorites'], 's.clrCache': ['مسح الذاكرة المؤقتة', 'Clear cache'], 's.done': ['تم', 'Done'],
    's.about': ['عن مدار', 'About'], 's.ver': ['الإصدار', 'Version'], 's.privacy': ['التوقيع على جهازك · لا نستضيف ملفات', 'Signing on your device · no hosting'],
    's.install': ['أضفه للشاشة الرئيسية', 'Add to Home Screen'], 's.install.s': ['مشاركة ← إضافة إلى الشاشة الرئيسية', 'Share → Add to Home Screen']
  };
  function T(k, vars) {
    var e = S[k], s = e ? e[lang === 'en' ? 1 : 0] : k;
    if (vars) for (var v in vars) s = s.split('{' + v + '}').join(vars[v]);
    return s;
  }
  function translate(root) {
    (root || document).querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = T(el.getAttribute('data-i18n')); });
    (root || document).querySelectorAll('[data-i18n-ph]').forEach(function (el) { el.placeholder = T(el.getAttribute('data-i18n-ph')); });
    (root || document).querySelectorAll('[data-i18n-aria]').forEach(function (el) { el.setAttribute('aria-label', T(el.getAttribute('data-i18n-aria'))); });
    if (!root) {
      var tk = d.getAttribute('data-title');
      if (tk) document.title = T('app') + ' — ' + T(tk);
    }
  }
  var NF = new Intl.NumberFormat('en-US');
  function num(n) { return NF.format(n); }
  function size(n) {
    n = Number(n) || 0;
    return n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  }
  function date(iso, opt) {
    var t = new Date(iso); if (!isFinite(t)) return '';
    try { return t.toLocaleDateString(lang === 'en' ? 'en-US' : 'ar-SA-u-ca-gregory-nu-latn', opt || { year: 'numeric', month: 'short', day: 'numeric' }); } catch (e) { return String(iso).slice(0, 10); }
  }

  window.Madar = {
    lang: lang, T: T, translate: translate, num: num, size: size, date: date,
    get: get, set: set, applyTheme: applyTheme,
    json: function (k, def) { try { var v = JSON.parse(get(k, 'null')); return v == null ? def : v; } catch (e) { return def; } },
    setJson: function (k, v) { set(k, JSON.stringify(v)); },
    setLang: function (l) { set('madar.lang', l === 'en' ? 'en' : 'ar'); location.reload(); },
    setTheme: function (t) { set('madar.theme', t); applyTheme(); }
  };
  document.addEventListener('DOMContentLoaded', function () { translate(); d.classList.remove('i18n-wait'); });
})();
