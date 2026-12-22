Fanotech Class Recorder — نسخه فایرفاکس (v1.0.0)
====================================================

این نسخه مخصوص فایرفاکس است و با نسخه کروم/اج/سایر مرورگرها متفاوت است:
  - در فایرفاکس ضبط تصویر با انتخاب تب/پنجره/صفحه (getDisplayMedia) انجام می‌شود.
  - صدا از میکروفون یا ورودی صوتی سیستم (مثلاً Stereo Mix) ضبط می‌شود؛
    فایرفاکس اجازه ضبط مستقیم صدای تب را نمی‌دهد.
  - خروجی: WebM با کدک VP8/Opus (MP4 در فایرفاکس پشتیبانی نمی‌شود).

نصب سریع از فروشگاه رسمی Mozilla (پیشنهادی):
  https://addons.mozilla.org/en-US/firefox/addon/fanotech-recorder/
  وارد صفحه افزونه شوید و روی «Add to Firefox» بزنید؛ نصب دائمی و به‌روزرسانی خودکار است.

راهنمای نصب سریع (موقت — برای توسعه و تست روی همه نسخه‌های فایرفاکس)
----------------------------------------------------
1. این فایل ZIP را از حالت فشرده خارج کنید (یا از فایل XPI استفاده کنید).
2. در نوار آدرس فایرفاکس این آدرس را باز کنید:
   about:debugging#/runtime/this-firefox
3. روی دکمه «Load Temporary Add-on…» (بارگذاری افزونه موقت) کلیک کنید.
4. فایل manifest.json را از پوشه استخراج‌شده انتخاب کنید (یا مستقیم فایل XPI را انتخاب کنید).
5. افزونه همین حالا نصب می‌شود؛ روی آیکون پازل در نوار ابزار کلیک کنید و Fanotech Class Recorder for Firefox را Pin کنید.

نکته: نصب موقت با بستن فایرفاکس از بین می‌رود. برای نصب دائمی از فروشگاه رسمی Mozilla
در لینک بالا استفاده کنید (یا از Firefox Developer Edition / Nightly / ESR با غیرفعال‌کردن
xpinstall.signatures.required استفاده کنید). راهنمای کامل در README مخزن گیت‌هاب آمده است:
https://github.com/ArmanAZ44/Fanotech-Recorder#نصب-نسخه-فایرفاکس

نکته مهم برای انتشار در فروشگاه Mozilla (addons.mozilla.org / AMO):
این بسته مخصوص کانال‌های عادی فروشگاه است و در مانیفست کلید admin_install_only ندارد.
در AMO در مرحله «How to Distribute this Version» گزینه «On this site» یا «On your own» را
انتخاب کنید تا اعتبارسنجی بدون خطا انجام شود. گزینه «An enterprise add-on» مخصوص
افزونه‌های سازمانی است و به admin_install_only = true نیاز دارد که در این بستهٔ عمومی نیست.
خطای «admin_install_only must be set to true» یعنی کانال Enterprise انتخاب شده و خطای
«The admin_install_only property is reserved» یعنی بستهٔ دارای این کلید در کانال عادی
بارگذاری شده است؛ بستهٔ عمومی باید بدون این کلید باشد.

کانال تلگرام: https://t.me/ArmanAZPC
گیت‌هاب: https://github.com/ArmanAZ44/Fanotech-Recorder
