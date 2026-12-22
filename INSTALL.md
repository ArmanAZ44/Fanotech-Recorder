# آموزش نصب Fanotech Class Recorder — نسخه ۱٫۰٫۰

این راهنما نصب هر دو نسخهٔ افزونه را گام‌به‌گام توضیح می‌دهد:

- **نسخه کروم / اج / بریو / اپرا** (بستهٔ `fanotech-recorder-chrome-edge-v1.0.0.zip`)
- **نسخه فایرفاکس** (نصب مستقیم از [فروشگاه Firefox Add-ons (AMO)](https://addons.mozilla.org/en-US/firefox/addon/fanotech-recorder/)؛ یا فایل `fanotech-recorder-firefox-v1.0.0.xpi` / `fanotech-recorder-firefox-v1.0.0.zip` برای نصب دستی)

فایل‌های نصبی از بخش [Releases](https://github.com/ArmanAZ44/Fanotech-Recorder/releases/latest) و نسخهٔ فایرفاکس از [صفحهٔ AMO](https://addons.mozilla.org/en-US/firefox/addon/fanotech-recorder/) قابل دریافت هستند. اگر مشکلی در نصب داشتید، در [کانال تلگرام](https://t.me/ArmanAZPC) یا بخش [Issues](https://github.com/ArmanAZ44/Fanotech-Recorder/issues) مطرح کنید.

---

## ۱) نصب روی کروم، اج، بریو یا اپرا

### پیش‌نیاز

- Google Chrome یا Microsoft Edge نسخه **۱۱۶ به بالا** (بریو و اپرا نسخه‌های جدید هم پشتیبانی می‌شوند).
- فایل ZIP نسخه کروم/اج از صفحه Releases.

### مراحل

1. فایل **`fanotech-recorder-chrome-edge-v1.0.0.zip`** را دانلود کنید.
2. فایل ZIP را از حالت فشرده خارج کنید (راست‌کلیک → Extract All). پوشه‌ای با نام `fanotech-recorder-chrome-edge-v1.0.0` ساخته می‌شود که فایل `manifest.json` داخل آن است.
   > پوشه را بعد از نصب حذف یا جابه‌جا نکنید؛ کروم افزونه را از همان پوشه بارگذاری می‌کند.
3. در مرورگر، نوار آدرس را انتخاب کنید و بروید به:
   - کروم: `chrome://extensions`
   - اج: `edge://extensions`
   - بریو: `brave://extensions`
   - اپرا: `opera://extensions`
4. کلید **Developer mode** (حالت توسعه‌دهنده) را در گوشهٔ صفحه روشن کنید.
5. روی **Load unpacked** (بارگذاری افزونهٔ بازشده) کلیک کنید.
6. پوشهٔ `fanotech-recorder-chrome-edge-v1.0.0` (پوشه‌ای که `manifest.json` در آن است) را انتخاب کنید.
7. افزونه نصب می‌شود و صفحهٔ تنظیمات با پیام «افزونه با موفقیت نصب شد» باز می‌شود.
8. روی آیکون پازل کنار نوار آدرس کلیک کنید و کنار **Fanotech Class Recorder** روی آیکون Pin (سنجاق) بزنید تا همیشه روی نوار ابزار دیده شود.

### بررسی نصب

- در `chrome://extensions` باید کارت **Fanotech Class Recorder** با نسخهٔ **1.0.0** دیده شود.
- با باز کردن پاپ‌آپ، در پایین آن ساعت و تاریخ شمسی ایران و دکمه‌های **کانال تلگرام** و **گیت‌هاب** نمایش داده می‌شود.

### به‌روزرسانی نسخه کروم/اج

1. نسخهٔ جدید ZIP را دانلود و در همان مسیر قبلی جایگزین (Extract) کنید.
2. در `chrome://extensions` روی آیکون **Reload** (چرخش) کارت افزونه کلیک کنید.

### رفع اشکال نسخه کروم/اج

| مشکل | راه‌حل |
|---|---|
| خطای «Manifest file is missing or unreadable» | پوشهٔ اشتباهی انتخاب شده است؛ پوشه‌ای را انتخاب کنید که مستقیماً `manifest.json` در آن باشد. |
| دکمهٔ Load unpacked دیده نمی‌شود | کلید **Developer mode** را روشن کنید. |
| در Edge پیام «Allow extensions from other stores» می‌آید | این پیام مشکلی ایجاد نمی‌کند؛ کافی است اجازه دهید افزونه‌های خارج از فروشگاه بارگذاری شوند. |
| افزونه بعد از بستن مرورگر غیرفعال می‌شود | در تنظیمات افزونه‌ها گزینهٔ مربوط به بارگذاری افزونه‌های توسعه‌دهنده را فعال نگه دارید یا از همان پوشه دوباره Load unpacked کنید. |
| دکمهٔ شروع ضبط غیرفعال است | صفحه‌های داخلی مرورگر (`chrome://`، `edge://`) و فروشگاه‌ها قابل ضبط نیستند؛ صفحهٔ کلاس را در یک تب معمولی باز کنید. |
| خطای «این تب همین حالا در حال ضبط است» | یک ضبط دیگر در حال اجراست؛ ابتدا آن را متوقف و ذخیره کنید. |

---

## ۲) نصب روی فایرفاکس

نسخهٔ فایرفاکس **جدا از نسخه کروم** است و موتور ضبط مخصوص خودش را دارد (پنجرهٔ ضبط + انتخاب تب). حداقل نسخه: **Firefox 140** به بالا (Firefox for Android 142 به بالا). این افزونه در [فروشگاه Firefox Add-ons (AMO)](https://addons.mozilla.org/en-US/firefox/addon/fanotech-recorder/) منتشر شده است.

### روش الف — نصب مستقیم از فروشگاه Firefox Add-ons (AMO) — پیشنهادی

1. وارد صفحهٔ افزونه در فروشگاه شوید: [addons.mozilla.org/en-US/firefox/addon/fanotech-recorder](https://addons.mozilla.org/en-US/firefox/addon/fanotech-recorder/)
2. روی دکمهٔ **Add to Firefox** (افزودن به فایرفاکس) کلیک کنید و درخواست دسترسی‌ها را تأیید کنید.
3. افزونه به‌صورت **دائمی** نصب می‌شود و به‌روزرسانی‌های بعدی هم از فروشگاه دریافت می‌شوند.
4. روی آیکون پازل در نوار ابزار کلیک کنید و کنار **Fanotech Class Recorder for Firefox** روی Pin (سنجاق) بزنید.
5. صفحهٔ تنظیمات با پیام خوش‌آمدگویی باز می‌شود؛ نسخهٔ نمایش‌داده‌شده در پایین صفحه `v1.0.0` است.

### روش ب — نصب موقت از فایل XPI (برای توسعه و تست)

1. فایل **`fanotech-recorder-firefox-v1.0.0.xpi`** (یا `fanotech-recorder-firefox-v1.0.0.zip`) را دانلود کنید.
2. در نوار آدرس فایرفاکس این آدرس را باز کنید:
   ```text
   about:debugging#/runtime/this-firefox
   ```
3. روی دکمهٔ **Load Temporary Add-on…** (بارگذاری افزونهٔ موقت) کلیک کنید.
4. فایل `fanotech-recorder-firefox-v1.0.0.xpi` را انتخاب کنید.
   - اگر از فایل ZIP استفاده می‌کنید، ابتدا آن را استخراج کنید و در پنجرهٔ باز شده فایل `manifest.json` را انتخاب کنید.
5. افزونه بلافاصله نصب می‌شود. روی آیکون پازل در نوار ابزار کلیک کنید و **Fanotech Class Recorder for Firefox** را Pin کنید.
6. صفحهٔ تنظیمات با پیام خوش‌آمدگویی باز می‌شود؛ نسخهٔ نمایش‌داده‌شده در پایین صفحه `v1.0.0` است.

> **توجه:** نصب موقت تا زمانی که فایرفاکس باز است باقی می‌ماند. با بستن کامل فایرفاکس، افزونه حذف می‌شود؛ برای نصب دائمی از **روش الف (فروشگاه AMO)** استفاده کنید.

### روش ج — نصب دستی خارج از فروشگاه

فایرفاکس نسخهٔ عادی فقط افزونه‌های **امضاشده توسط Mozilla** را به‌صورت دائمی نصب می‌کند. اگر نمی‌خواهید از فروشگاه AMO نصب کنید، دو راه دارید:

**راه ۱ — استفاده از Firefox Developer Edition / Nightly / ESR (بدون نیاز به امضای Mozilla):**

1. یکی از نسخه‌های Firefox Developer Edition، Nightly یا ESR را نصب کنید.
2. در نوار آدرس `about:config` را باز کنید و بررسی کنید که مقدار `xpinstall.signatures.required` برابر `false` باشد (در این نسخه‌ها معمولاً از قبل `false` است؛ در غیر این صورت روی آن دوبار کلیک کنید تا `false` شود).
3. فایل `fanotech-recorder-firefox-v1.0.0.xpi` را باز کنید یا از منوی فایرفاکس به `about:addons` → دکمهٔ چرخ‌دنده → **Install Add-on From File…** بروید و فایل XPI را انتخاب کنید.
4. افزونه به‌صورت دائمی نصب می‌شود و بعد از بستن و باز کردن فایرفاکس باقی می‌ماند.

**راه ۲ — فروشگاه رسمی Mozilla (AMO):**

افزونه هم‌اکنون در [فروشگاه Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/fanotech-recorder/) منتشر شده است و برای نصب دائمی روی فایرفاکس عادی کافی است از همان صفحه **Add to Firefox** را بزنید. مراحل زیر فقط برای انتشار **نسخه‌های بعدی** توسط توسعه‌دهنده است:

1. وارد [Developer Hub](https://addons.mozilla.org/developers/) شوید و **Submit a New Add-on** را بزنید (برای نسخه‌های بعدی: **Upload New Version**).
2. در مرحلهٔ **How to Distribute this Version** یکی از این دو گزینه را انتخاب کنید:
   - **On this site (listed):** افزونه به‌صورت عمومی در فروشگاه AMO نمایش داده می‌شود و بعد از بررسی Mozilla در دسترس همه قرار می‌گیرد (پیشنهادی برای این افزونه).
   - **On your own (unlisted):** Mozilla فقط فایل XPI را امضا می‌کند و آن را از Developer Hub دانلود می‌کنید تا خودتان توزیع کنید (بدون نمایش عمومی در فروشگاه).
3. فایل `fanotech-recorder-firefox-v1.0.0.xpi` (یا `fanotech-recorder-firefox-v1.0.0.zip`) را بارگذاری کنید و مراحل را تا پایان ادامه دهید. حداقل نسخهٔ Firefox در مانیفست `140.0` (و Firefox for Android برابر `142.0`) است و در AMO قابل انتخاب است.

> **مهم — دربارهٔ خطاهای `admin_install_only` در AMO:**
> این بسته برای انتشار عمومی در فروشگاه است و کلید `admin_install_only` عمداً در مانیفست آن نیست. در AMO در مرحلهٔ **How to Distribute this Version** گزینهٔ **On this site (listed)** یا **On your own (unlisted)** را انتخاب کنید؛ اعتبارسنجی هر دو کانال با مانیفست فعلی بدون خطا انجام می‌شود.
> - اگر خطای `"/browser_specific_settings/gecko/admin_install_only" property must be set to "true"` / `The "admin_install_only" property must be set to "true" in an enterprise add-on` دیدید، یعنی گزینهٔ **An enterprise add-on** (یا در صفحهٔ Validate گزینهٔ Enterprise) انتخاب شده است؛ آن کانال مخصوص افزونه‌های سازمانی است و به `admin_install_only: true` نیاز دارد که در این بسته نیست.
> - اگر خطای `The "admin_install_only" property is reserved and can only be used in enterprise add-ons` دیدید، یعنی بستهٔ قدیمی‌تری که `admin_install_only: true` داشت بارگذاری شده است؛ بستهٔ به‌روزشده را دوباره دانلود کنید (این کلید فقط در بستهٔ مخصوص Enterprise باید باشد و در کانال‌های عادی فروشگاه مجاز نیست).
> مانیفست این بسته کلیدهای لازم فروشگاه شامل `id`، `strict_min_version` (`140.0` برای دسکتاپ و `142.0` برای اندروید در `gecko_android`) و `data_collection_permissions.required: ["none"]` را دارد؛ برای انتشار سازمانی باید یک بستهٔ جداگانه با `admin_install_only: true` ساخته شود.

### بررسی نصب نسخه فایرفاکس

- در نصب از فروشگاه، در `about:addons` کارت **Fanotech Class Recorder for Firefox** با نسخهٔ **1.0.0** دیده می‌شود؛ در نصب موقت، همین کارت در `about:debugging#/runtime/this-firefox` نمایش داده می‌شود.
- در پاپ‌آپ، گزینهٔ **MP4 غیرفعال** است (خروجی فایرفاکس WebM با VP8/Opus است) و در پایین آن ساعت و تاریخ شمسی ایران و دکمه‌های تلگرام و گیت‌هاب نمایش داده می‌شود.
- با زدن «شروع ضبط کلاس»، پنجرهٔ ضبط باز می‌شود و پس از انتخاب تب کلاس، ضبط آغاز می‌شود.

### رفع اشکال نسخه فایرفاکس

| مشکل | راه‌حل |
|---|---|
| افزونه بعد از بستن فایرفاکس ناپدید می‌شود | نصب موقت است؛ از روش الف (نصب مستقیم از [فروشگاه AMO](https://addons.mozilla.org/en-US/firefox/addon/fanotech-recorder/)) استفاده کنید یا مراحل روش ب را دوباره انجام دهید. |
| خطای «could not be installed because it appears to be corrupt» | فایل XPI را دوباره دانلود کنید یا از حالت ZIP استفاده کنید (استخراج و انتخاب `manifest.json`). |
| پنجرهٔ انتخاب تصویر باز نمی‌شود | مطمئن شوید در پنجرهٔ ضبط روی «شروع ضبط (انتخاب تصویر)» کلیک می‌کنید و پنجرهٔ ضبط باز است. |
| صدا ضبط نمی‌شود | در پنجرهٔ ضبط گزینهٔ «ضبط صدا» روشن باشد و در تنظیمات صوتی ویندوز، دستگاه ورودی (میکروفون یا **Stereo Mix**) فعال باشد؛ در اولین بار فایرفاکس اجازهٔ دسترسی به میکروفون را می‌پرسد. |
| فایل فقط تصویر دارد | گزینهٔ «ضبط صدا» خاموش بوده یا دسترسی میکروفون داده نشده است؛ در پنجرهٔ ضبط پیام مربوطه نمایش داده می‌شود. |
| با بستن پنجرهٔ ضبط، ضبط از بین می‌رود | پنجرهٔ ضبط را نبندید؛ فایرفاکس قبل از بستن هشدار می‌دهد. برای پایان از «توقف و ذخیره» استفاده کنید. |
| خطای «Could not start …» هنگام شروع | ممکن است دستگاه صوتی در حال استفادهٔ برنامهٔ دیگری باشد؛ گزینهٔ «ضبط صدا» را خاموش کنید و دوباره امتحان کنید. |
| خطای «admin_install_only must be set to true in an enterprise add-on» هنگام ثبت در AMO | گزینهٔ **An enterprise add-on** انتخاب شده است؛ برای فروشگاه عمومی گزینهٔ **On this site** یا **On your own** را انتخاب کنید. |
| خطای «The admin_install_only property is reserved» هنگام ثبت در AMO | بستهٔ قدیمی دارای `admin_install_only: true` بارگذاری شده است؛ بستهٔ به‌روزشدهٔ نسخه ۱٫۰٫۰ را دوباره دانلود کنید (این بسته برای کانال‌های عادی فروشگاه است و این کلید را ندارد). |

---

## ۳) ساخت از سورس (برای توسعه‌دهندگان)

پیش‌نیاز: [Node.js](https://nodejs.org) نسخه ۱۸ به بالا (تست شده با ۲۲).

```bash
git clone https://github.com/ArmanAZ44/Fanotech-Recorder.git
cd Fanotech-Recorder
node scripts/build.mjs
```

خروجی‌ها:

| فایل | کاربرد |
|---|---|
| `dist/fanotech-recorder-chrome-edge-v1.0.0.zip` | نسخه کروم / اج / بریو / اپرا |
| `dist/fanotech-recorder-firefox-v1.0.0.zip` | نسخه فایرفاکس (ZIP) |
| `dist/fanotech-recorder-firefox-v1.0.0.xpi` | نسخه فایرفاکس (فایل نصب XPI) |
| `dist/chromium/` و `dist/firefox/` | پوشه‌های بازشده برای Load unpacked / Load Temporary Add-on |

اجرای تست‌های خودکار:

```bash
node --test
```

تست‌های واقعی در مرورگر (اختیاری): نسخه کروم/اج را با `Load unpacked` روی پوشه `dist/chromium` و نسخه فایرفاکس را با `Load Temporary Add-on` روی `dist/firefox/manifest.json` بارگذاری کنید. برای تست بدون کلاس واقعی هم می‌توانید در پوشهٔ پروژه دستور زیر را اجرا کنید و `http://localhost:8765/demo/demo-class.html` را باز کنید:

```bash
python -m http.server 8765
```

---

## ۴) پیوندها

- **فروشگاه Firefox Add-ons (AMO):** [addons.mozilla.org/en-US/firefox/addon/fanotech-recorder](https://addons.mozilla.org/en-US/firefox/addon/fanotech-recorder/)
- **کانال تلگرام:** [t.me/ArmanAZPC](https://t.me/ArmanAZPC)
- **گیت‌هاب:** [github.com/ArmanAZ44/Fanotech-Recorder](https://github.com/ArmanAZ44/Fanotech-Recorder)
- **نسخه‌های نصبی:** [Releases](https://github.com/ArmanAZ44/Fanotech-Recorder/releases/latest)
- **گزارش مشکل:** [Issues](https://github.com/ArmanAZ44/Fanotech-Recorder/issues)
