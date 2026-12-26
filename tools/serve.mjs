/*
 * سرور محلی ساده برای اجرای فرانت سایت
 * اجرا:
 *     node tools/serve.mjs
 * سپس در مرورگر باز کنید:
 *     http://localhost:5500/
 *
 * برای تغییر پورت:
 *     $env:PORT=5501; node tools/serve.mjs
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.PORT || 5500);

const contentTypes = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".txt": "text/plain; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
};

const server = http.createServer((request, response) => {
    const urlPath = decodeURIComponent(
        new URL(request.url, "http://localhost").pathname
    );

    let filePath = path.join(root, urlPath);
    if (urlPath.endsWith("/")) {
        filePath = path.join(filePath, "index.html");
    }

    // جلوگیری از دسترسی به فایل‌های بیرون از پوشهٔ سایت
    if (!filePath.startsWith(root + path.sep) && filePath !== root) {
        response.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Forbidden");
        return;
    }

    fs.readFile(filePath, (error, data) => {
        if (error) {
            response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
            response.end("Not found");
            return;
        }

        response.writeHead(200, {
            "Content-Type":
                contentTypes[path.extname(filePath).toLowerCase()] ||
                "application/octet-stream",
            "Cache-Control": "no-store",
        });
        response.end(data);
    });
});

server.listen(port, () => {
    console.log(`Sina Insurance frontend: http://localhost:${port}/`);
    console.log(`Account page: http://localhost:${port}/account.html`);
    console.log("Press Ctrl+C to stop.");
});
