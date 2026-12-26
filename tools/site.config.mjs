/*
 * تنها منبع تنظیمات مشترک سایت (آدرس پایه، اطلاعات تماس، تصاویر و تگ‌های مشترک <head>).
 * بعد از هر تغییر، این دستور را اجرا کنید تا همهٔ صفحات هم‌زمان به‌روز شوند:
 *     node tools/seo-enhance.mjs
 */

/* آدرس نهایی سایت (GitHub Pages). اگر دامنهٔ اختصاصی وصل شد، فقط همین مقدار را عوض کنید. */
export const BASE = "https://ahz785.github.io/bimesina/";

export const SITE_NAME = "بیمه سینا ۶۵۶۹";
export const AGENCY_NAME = "بیمه سینا — نمایندگی ۶۵۶۹ همدان";
export const PHONE = "+989184449208";
export const PHONE2 = "+988132530154";
export const THEME_COLOR = "#f4f8fc";

/* نسخهٔ دارایی‌های استاتیک (CSS/JS) برای شکستن کش مرورگر.
   با هر تغییر مهم در style.css / script.js / js‌ها این مقدار را تغییر دهید. */
export const ASSET_VERSION = "20261226-6";

export const OG_IMAGE = `${BASE}images/og-cover.webp`;
export const LOGO = `${BASE}images/favicon.svg`;
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

export const SOCIAL = [
  "https://t.me/bimeh_torabi",
  "https://www.instagram.com/bimesina_torabi/",
  "https://eitaa.com/bimesina_torabi",
  "https://ble.ir/join/Aifqw2B5j4",
  "https://www.linkedin.com/in/sodabe-torabi-8057b22b3/",
];

/*
 * تگ‌های مشترک همهٔ صفحات. فقط اینجا ویرایش شود؛ seo-enhance.mjs این بلوک را
 * در همهٔ فایل‌های HTML جایگزین می‌کند (prefix برای صفحات زیرپوشه‌ای «../» است).
 */
export function commonHead(prefix = "") {
  return `<!-- common-head:start | generated from site.config.mjs -->
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="theme-color" content="${THEME_COLOR}" />
<script>
  (function () {
    try {
      var saved = localStorage.getItem("sina-theme");
      document.documentElement.dataset.theme = saved === "dark" ? "dark" : "light";
    } catch (e) {
      document.documentElement.dataset.theme = "light";
    }
  })();
</script>
<link rel="preload" href="${prefix}fonts/estedad.woff2" as="font" type="font/woff2" crossorigin />
<link rel="icon" type="image/x-icon" href="${prefix}images/favicon.ico" />
<link rel="stylesheet" href="${prefix}assets/fontawesome-free-7.2.0-web/css/all.min.css?v=${ASSET_VERSION}" />
<link rel="stylesheet" href="${prefix}css/reset.css?v=${ASSET_VERSION}" />
<link rel="stylesheet" href="${prefix}css/bootstrap/bootstrap.min.css?v=${ASSET_VERSION}" />
<link rel="stylesheet" media="screen and (max-width: 576px)" href="${prefix}css/col.css?v=${ASSET_VERSION}" />
<link rel="stylesheet" href="${prefix}style.css?v=${ASSET_VERSION}" />
<link rel="stylesheet" href="${prefix}css/insurance-request.css?v=${ASSET_VERSION}" />
<!-- تنظیمات اتصال به API (window.SINA_CONFIG) باید قبل از include.js بارگذاری شود -->
<script src="${prefix}js/config.js?v=${ASSET_VERSION}"></script>
<script src="${prefix}js/include.js?v=${ASSET_VERSION}"></script>
<script src="${prefix}script.js?v=${ASSET_VERSION}" defer></script>
<!-- سامانهٔ درخواست خرید بیمه (فقط در صفحات محصول فعال می‌شود) -->
<script src="${prefix}js/insurance-request.js?v=${ASSET_VERSION}" defer></script>
<!-- Umami Analytics — بدون کوکی و سازگار با حریم خصوصی -->
<script defer src="https://cloud.umami.is/script.js" data-website-id="cb48014e-8b2d-471c-a2b6-0fe7001da689"></script>
<!-- common-head:end -->`;
}
