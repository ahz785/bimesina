/*
 * هدر و فوتر را به‌صورت استاتیک داخل همهٔ صفحات HTML قرار می‌دهد تا بدون
 * درخواست شبکه و بدون تأخیر (FOUC) نمایش داده شوند.
 *
 * بعد از هر تغییر در header.html یا footer.html این دستور را اجرا کنید:
 *     node tools/inline-partials.mjs
 *
 * برای صفحات زیرپوشه‌ای (magazine) مسیرهای نسبی به‌صورت خودکار با ../ اصلاح می‌شوند.
 * برای هر صفحه دو نشانگر <!-- header:start --> ... <!-- header:end --> و
 * <!-- footer:start --> ... <!-- footer:end --> ساخته می‌شود و اجرای دوباره
 * همان بخش‌ها را به‌روز می‌کند (idempotent).
 */

import fs from "node:fs";

const headerTpl = fs.readFileSync("header.html", "utf8").trim();
const footerTpl = fs.readFileSync("footer.html", "utf8").trim();

const pages = fs
  .readdirSync(".")
  .filter((f) => f.endsWith(".html") && f !== "header.html" && f !== "footer.html");
pages.push(
  ...fs
    .readdirSync("magazine")
    .filter((f) => f.endsWith(".html"))
    .map((f) => `magazine/${f}`)
);

const isExternal = (value) => /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#)/i.test(value);

function prefixRelativeUrls(html, prefix) {
  if (!prefix) return html;
  return html.replace(/\b(href|src)="([^"]+)"/g, (match, attr, value) => {
    if (isExternal(value)) return match;
    return `${attr}="${prefix}${value}"`;
  });
}

const wrap = (name, html) =>
  `<!-- ${name}:start -->\n${html}\n<!-- ${name}:end -->`;

function syncBlock(html, name, fallbackTag, block) {
  const marked = new RegExp(
    `<!-- ${name}:start -->[\\s\\S]*?<!-- ${name}:end -->`,
    "i"
  );
  if (marked.test(html)) return html.replace(marked, block);

  const placeholder = new RegExp(
    `<div\\s+id=["']${fallbackTag}["'][^>]*>\\s*</div>`,
    "i"
  );
  if (placeholder.test(html)) return html.replace(placeholder, block);
  return html;
}

let changed = 0;
const missing = [];

for (const rel of pages) {
  const prefix = rel.startsWith("magazine/") ? "../" : "";
  const headerBlock = wrap("header", prefixRelativeUrls(headerTpl, prefix));
  const footerBlock = wrap("footer", prefixRelativeUrls(footerTpl, prefix));

  const original = fs.readFileSync(rel, "utf8");
  let html = original;
  const hadHeader = /<!-- header:start -->|<div\s+id=["']header["']/i.test(html);
  const hadFooter = /<!-- footer:start -->|<div\s+id=["']footer["']/i.test(html);
  html = syncBlock(html, "header", "header", headerBlock);
  html = syncBlock(html, "footer", "footer", footerBlock);

  if (html !== original) {
    fs.writeFileSync(rel, html, "utf8");
    changed++;
  }
  if (!hadHeader || !hadFooter) missing.push(rel);
}

console.log(`partials inlined in ${changed} of ${pages.length} pages`);
if (missing.length) console.log("pages without placeholder:", missing.join(", "));
