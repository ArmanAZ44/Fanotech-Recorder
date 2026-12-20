Fanotech Class Recorder — نسخه فایرفاکس (v1.0.0)
====================================================

این نسخه مخصوص فایرفاکس است و با نسخه کروم/اج/سایر مرورگرها متفاوت است:
  - در فایرفاکس ضبط تصویر با انتخاب تب/پنجره/صفحه (getDisplayMedia) انجام می‌شود.
  - صدا از میکروفون یا ورودی صوتی سیستم (مثلاً Stereo Mix) ضبط می‌شود؛
    فایرفاکس اجازه ضبط مستقیم صدای تب را نمی‌دهد.
  - خروجی: WebM با کدک VP8/Opus (MP4 در فایرفاکس پشتیبانی نمی‌شود).

راهنمای نصب سریع (موقت — روی همه نسخه‌های فایرفاکس)
----------------------------------------------------
1. این فایل ZIP را از حالت فشرده خارج کنید (یا از فایل XPI استفاده کنید).
2. در نوار آدرس فایرفاکس این آدرس را باز کنید:
   about:debugging#/runtime/this-firefox
3. روی دکمه «Load Temporary Add-on…» (بارگذاری افزونه موقت) کلیک کنید.
4. فایل manifest.json را از پوشه استخراج‌شده انتخاب کنید (یا مستقیم فایل XPI را انتخاب کنید).
5. افزونه همین حالا نصب می‌شود؛ روی آیکون پازل در نوار ابزار کلیک کنید و Fanotech Recorder را Pin کنید.

نکته: نصب موقت با بستن فایرفاکس از بین می‌رود. برای نصب دائمی، افزونه باید توسط Mozilla امضا شود
(انتشار در addons.mozilla.org) یا از Firefox Developer Edition / Nightly / ESR با غیرفعال‌کردن
xpinstall.signatures.required استفاده کنید. راهنمای کامل در README مخزن گیت‌هاب آمده است:
https://github.com/ArmanAZ44/Fanotech-Recorder#نصب-نسخه-فایرفاکس

نکته مهم برای انتشار در فروشگاه Mozilla (addons.mozilla.org / AMO):
این بسته در مانیفست کلید browser_specific_settings.gecko.admin_install_only = true دارد؛
بنابراین در AMO در مرحله «How to Distribute this Version» گزینه «An enterprise add-on» را
انتخاب کنید تا اعتبارسنجی کانال Enterprise بدون خطای admin_install_only انجام شود.
فایل امضاشده در این کانال فقط از طریق سیاست‌های سازمانی فایرفاکس (Firefox for Enterprise
Policies) نصب دائمی می‌شود؛ نصب موقت با about:debugging همچنان کار می‌کند.
برای انتشار عمومی در کانال‌های «On this site» یا «On your own» باید نسخه بدون این کلید ساخته شود.

کانال تلگرام: https://t.me/ArmanAZPC
گیت‌هاب: https://github.com/ArmanAZ44/Fanotech-Recorder
