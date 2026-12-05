/* ============================================================
   Google Analytics 4
   ------------------------------------------------------------
   شناسهٔ اندازه‌گیری در js/config.js (کلید gaMeasurementId) است.
   تا وقتی مقدار واقعی جایگزین نشود، هیچ درخواستی به گوگل فرستاده
   نمی‌شود؛ بنابراین در محیط توسعه و تست، خطای شبکه ایجاد نمی‌کند.
   ============================================================ */
(function () {
  "use strict";

  const config = window.SINA_CONFIG || {};
  const measurementId = String(config.gaMeasurementId || "").trim();

  // شناسهٔ معتبر GA4 با G- شروع می‌شود. مقدار جایگزین نادیده گرفته می‌شود.
  if (
    !/^G-[A-Z0-9]{6,}$/i.test(measurementId) ||
    measurementId.toUpperCase() === "G-XXXXXXXXXX"
  ) {
    return;
  }

  window.dataLayer = window.dataLayer || [];
  function gtag() {
    window.dataLayer.push(arguments);
  }
  window.gtag = gtag;

  const script = document.createElement("script");
  script.async = true;
  script.src =
    "https://www.googletagmanager.com/gtag/js?id=" +
    encodeURIComponent(measurementId);
  document.head.appendChild(script);

  gtag("js", new Date());
  gtag("config", measurementId, { anonymize_ip: true });
})();
