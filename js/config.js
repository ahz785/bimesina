/* ============================================================
   تنظیمات اتصال فرانت به API
   ------------------------------------------------------------
   آدرس API را فقط از همین‌جا تغییر دهید.
   حالت پیش‌فرض برای اجرای محلی پروژه است:
       dotnet run --project SinaInsurance.Api
       => http://localhost:5153

   اگر API را روی دامنه یا پورت دیگری اجرا کردید، مقدار PROD_API_BASE
   را به آدرس نهایی تغییر دهید. (مثلاً https://api.example.com)

   شناسهٔ Google Analytics 4 هم از همین‌جا تنظیم می‌شود. تا وقتی مقدار
   G-XXXXXXXXXX باشد، اسکریپت گوگل آنالیتیکس عمداً بارگذاری نمی‌شود.
   ============================================================ */
(function () {
  var host = window.location.hostname;
  var isLocal =
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "";

  // آدرس API در حالت Production (بعد از راه‌اندازی بکاند این را عوض کنید)
  var PROD_API_BASE = "https://api.bimetorabi.ir";

  window.SINA_CONFIG = {
    apiBaseUrl: isLocal ? "http://localhost:5153" : PROD_API_BASE,
    gaMeasurementId: "G-XXXXXXXXXX",
  };
})();
