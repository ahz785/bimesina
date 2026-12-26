// script.js ــ همه جاوااسکریپت سایت تو یه فایل (هر بخش فقط یه بار نوشته شده)

/* ============================================================
   ۰) تم روشن/شب: پیش‌فرض روشن است و انتخاب کاربر در localStorage می‌ماند
   ============================================================ */
(function () {
    "use strict";

    const KEY = "sina-theme";
    const root = document.documentElement;
    const normalize = (value) => (value === "dark" ? "dark" : "light");

    function currentTheme() {
        return normalize(root.dataset.theme);
    }

    function paint(theme) {
        const dark = theme === "dark";
        root.dataset.theme = theme;

        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute("content", dark ? "#08101f" : "#f4f8fc");

        document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
            const label = dark ? "تغییر به حالت روشن" : "تغییر به حالت شب";
            btn.setAttribute("aria-label", label);
            btn.setAttribute("aria-checked", dark ? "true" : "false");
            btn.setAttribute("aria-pressed", dark ? "true" : "false");
            btn.dataset.tip = dark ? "حالت روشن" : "حالت شب";
        });
    }

    function apply(theme, save) {
        const next = normalize(theme);
        paint(next);
        if (save) {
            try {
                window.localStorage.setItem(KEY, next);
            } catch {
                /* نادیده گرفته می‌شود */
            }
        }
    }

    // با کلیک روی دکمهٔ تم (حتی بعد از تزریق هدر توسط include.js)
    document.addEventListener("click", (event) => {
        if (!event.target || !event.target.closest) return;
        const btn = event.target.closest("[data-theme-toggle]");
        if (!btn) return;
        apply(currentTheme() === "dark" ? "light" : "dark", true);
    });

    // هماهنگ‌سازی دکمه‌ها بعد از بارگذاری هدر و بین تب‌های باز
    window.addEventListener("sina:header-loaded", () => paint(currentTheme()));
    window.addEventListener("storage", (event) => {
        if (event.key === KEY) apply(event.newValue, false);
    });

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => paint(currentTheme()));
    } else {
        paint(currentTheme());
    }
})();

/* ============================================================
   ۱) اسکرول: شیشه‌ای شدن ناوبار + دکمه بازگشت به بالا + حلقه پیشرفت
   ============================================================ */
(function () {
    // محیط دایره حلقه = 2 * π * 19 (باید با stroke-dasharray تو CSS برابر باشه)
    const RING_LENGTH = 119.4;

    // هدر، ناوبار و فوتر رو include.js میریزه تو صفحه و ممکنه دیرتر از این اسکریپت برسن.
    // برای همین هر بار که المنت پیدا نشد (یا از صفحه رفت) دوباره دنبالش میگردیم
    let nav = null, header = null, backBtn = null, ring = null;
    let ticking = false;

    const find = (current, selector) =>
        current && current.isConnected ? current : document.querySelector(selector);

    function update() {
        ticking = false;

        nav = find(nav, "#mainNav");
        header = find(header, ".siteHeader");
        backBtn = find(backBtn, ".backToTopBtn");
        ring = find(ring, ".progress-ring-fill");

        const y = window.scrollY;

        // ناوبار: وقتی هدر بالا رفت و ناوبار به بالای صفحه چسبید، شیشه‌اش تیره‌تر میشه
        if (nav) nav.classList.toggle("scrolled", y > (header ? header.offsetHeight : 8));

        // دکمه بازگشت به بالا: بعد از ۲۰۰ پیکسل اسکرول ظاهر میشه
        if (backBtn) backBtn.classList.toggle("visible", y > 200);

        // حلقه دور دکمه: هر چی بیشتر اسکرول کنی بیشتر پر میشه
        if (ring) {
            const max = document.documentElement.scrollHeight - document.documentElement.clientHeight;
            const progress = max > 0 ? Math.min(Math.max(y / max, 0), 1) : 0;
            ring.style.strokeDashoffset = RING_LENGTH * (1 - progress);
        }
    }

    // چند بار پشت سر هم اسکرول بشه هم، تو هر فریم فقط یه بار آپدیت میکنیم
    function onScroll() {
        if (!ticking) {
            ticking = true;
            requestAnimationFrame(update);
        }
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("load", update);
    document.addEventListener("DOMContentLoaded", update);
})();

/* ============================================================
   ۲) پس‌زمینه زنده: هاله‌ها با موس جابه‌جا میشن و یه نور نرم دنبال نشانگر میاد
   (ظاهرشون تو style.css بخش «پس‌زمینه زنده» تنظیم شده)
   ============================================================ */
document.addEventListener("DOMContentLoaded", () => {
    // هاله‌ها همیشه ساخته میشن (جای ثابتشون همون ظاهر قبلیه)،
    // ولی حرکت فقط روی دستگاه موس‌دار و وقتی کاربر «کاهش انیمیشن» رو روشن نکرده فعاله
    const fx = document.createElement("div");
    fx.className = "bgFx";
    fx.setAttribute("aria-hidden", "true");
    fx.innerHTML =
        '<span class="bgBeam beamA"></span>' +
        '<span class="bgBeam beamB"></span>' +
        '<span class="bgBlob blobA"></span>' +
        '<span class="bgBlob blobB"></span>' +
        '<span class="bgBlob blobC"></span>' +
        '<span class="bgGlow"></span>';
    document.body.appendChild(fx);

    const hasMouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!hasMouse || reduceMotion) return;

    let tx = 0, ty = 0, cx = 0, cy = 0;     // جابه‌جایی هاله‌ها: هدف / فعلی (بین -0.5 و 0.5)
    let tgx = 0, tgy = 0, gx = 0, gy = 0;   // مکان نور نرم به پیکسل: هدف / فعلی
    let started = false, raf = 0, last = 0;

    function frame(now) {
        // dt باعث میشه سرعت حرکت رو مانیتور ۶۰ و ۱۴۴ هرتز یکسان باشه
        const dt = Math.min(now - (last || now), 50);
        last = now;
        const slow = 1 - Math.pow(0.94, dt / 16.67);   // نرمی حرکت هاله‌ها (عدد بزرگ‌تر = کندتر)
        const fast = 1 - Math.pow(0.85, dt / 16.67);   // نرمی دنبال کردن نشانگر

        cx += (tx - cx) * slow;
        cy += (ty - cy) * slow;
        gx += (tgx - gx) * fast;
        gy += (tgy - gy) * fast;

        fx.style.setProperty("--cx", cx.toFixed(4));
        fx.style.setProperty("--cy", cy.toFixed(4));
        fx.style.setProperty("--gx", gx.toFixed(1) + "px");
        fx.style.setProperty("--gy", gy.toFixed(1) + "px");

        // وقتی همه چیز به هدف رسید، حلقه انیمیشن خاموش میشه (موس بی‌حرکت = مصرف صفر)
        const settled =
            Math.abs(tx - cx) < 0.0004 && Math.abs(ty - cy) < 0.0004 &&
            Math.abs(tgx - gx) < 0.3 && Math.abs(tgy - gy) < 0.3;
        if (settled) {
            raf = 0;
            last = 0;
        } else {
            raf = requestAnimationFrame(frame);
        }
    }

    window.addEventListener("mousemove", (e) => {
        tx = e.clientX / window.innerWidth - 0.5;
        ty = e.clientY / window.innerHeight - 0.5;
        tgx = e.clientX;
        tgy = e.clientY;

        // اولین حرکت: نور از همون‌جا شروع میشه، نه اینکه از گوشه صفحه بپره سمت موس
        if (!started) {
            gx = tgx;
            gy = tgy;
            started = true;
        }

        fx.classList.add("active");
        if (!raf) raf = requestAnimationFrame(frame);
    }, { passive: true });

    // موس از پنجره بیرون رفت: نور محو میشه
    document.documentElement.addEventListener("mouseleave", () => fx.classList.remove("active"));
});

/* ============================================================
   ۲ب) افکت موس و کلیک: ذرات معلق، موج کلیک و درخشش دکمه‌ها
   (سبک و بدون کتابخانه؛ در حالت کاهش انیمیشن یا لمس خاموش است)
   ============================================================ */
(function () {
    "use strict";

    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const root = document.documentElement;
    const body = document.body;
    const HOT = "a,button,input,textarea,select,label,summary,[role='button'],.insBoxItem";
    const SPOT = ".hero-btn,.sl-btn,.backToTopBtn";

    // درخشش نرم روی دکمه‌ها که دنبال نشانگر موس می‌آید
    if (fine && !reduce) {
        document.addEventListener("pointermove", (e) => {
            const target = e.target && e.target.closest ? e.target.closest(SPOT) : null;
            if (!target) return;
            const r = target.getBoundingClientRect();
            target.style.setProperty("--mx", (e.clientX - r.left).toFixed(1) + "px");
            target.style.setProperty("--my", (e.clientY - r.top).toFixed(1) + "px");
        }, { passive: true });
    }

    if (reduce) return;

    const cv = document.createElement("canvas");
    cv.className = "fxDust";
    cv.setAttribute("aria-hidden", "true");
    body.appendChild(cv);
    const ctx = cv.getContext("2d");
    if (!ctx) {
        cv.remove();
        return;
    }

    let dpr = 1, W = 0, H = 0;
    const size = () => {
        dpr = Math.min(1.5, window.devicePixelRatio || 1);
        W = window.innerWidth;
        H = window.innerHeight;
        cv.width = Math.floor(W * dpr);
        cv.height = Math.floor(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    window.addEventListener("resize", size, { passive: true });

    // رنگ‌ها از متغیرهای CSS خوانده می‌شوند تا با تم روشن/شب هماهنگ بمانند
    const readColors = () => {
        const cs = getComputedStyle(root);
        const pick = (name, fallback) => cs.getPropertyValue(name).trim() || fallback;
        return {
            dots: [
                pick("--fx-1", "29, 143, 214"),
                pick("--fx-2", "13, 138, 146"),
                pick("--fx-3", "96, 165, 250"),
            ],
            ring: pick("--fx-ring", "29, 143, 214"),
        };
    };
    let palette = readColors();
    if ("MutationObserver" in window) {
        new MutationObserver(() => { palette = readColors(); }).observe(root, {
            attributes: true,
            attributeFilter: ["data-theme"],
        });
    }

    const parts = [];
    const rings = [];
    const MAX_PARTS = 90;
    let raf = 0, last = 0, px = 0, py = 0, lastSpawn = 0, started = false;

    const addPart = (x, y, vx, vy, opts) => {
        if (parts.length >= MAX_PARTS) return;
        parts.push({
            x, y, vx, vy,
            r: opts.r,
            life: opts.life,
            c: opts.c,
            star: !!opts.star,
        });
    };

    const drawPart = (p) => {
        const a = Math.max(0, p.life) ** 1.6;
        const color = palette.dots[p.c % palette.dots.length];
        ctx.fillStyle = "rgb(" + color + ")";
        ctx.globalAlpha = a * 0.07;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 3.4, 0, 6.2832);
        ctx.fill();
        ctx.globalAlpha = a * 0.42;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, 6.2832);
        ctx.fill();
        if (p.star) {
            ctx.globalAlpha = a * 0.34;
            ctx.strokeStyle = "rgb(" + color + ")";
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(p.x - p.r * 3, p.y);
            ctx.lineTo(p.x + p.r * 3, p.y);
            ctx.moveTo(p.x, p.y - p.r * 3);
            ctx.lineTo(p.x, p.y + p.r * 3);
            ctx.stroke();
        }
    };

    const frame = (now) => {
        raf = 0;
        const dt = last ? Math.min(2.5, (now - last) / 16.667) : 1;
        last = now;
        ctx.clearRect(0, 0, W, H);

        for (let i = parts.length - 1; i >= 0; i--) {
            const p = parts[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vx *= Math.pow(0.965, dt);
            p.vy = p.vy * Math.pow(0.965, dt) + 0.012 * dt;
            p.life -= 0.017 * dt;
            if (p.life <= 0 || p.x < -50 || p.x > W + 50 || p.y > H + 60) {
                parts.splice(i, 1);
                continue;
            }
            drawPart(p);
        }

        ctx.globalAlpha = 1;
        for (let i = rings.length - 1; i >= 0; i--) {
            const g = rings[i];
            g.life -= 0.03 * dt;
            if (g.life <= 0) {
                rings.splice(i, 1);
                continue;
            }
            const t = 1 - g.life;
            const radius = g.r0 + (g.r1 - g.r0) * (1 - (1 - t) ** 3);
            ctx.globalAlpha = g.life ** 1.5 * 0.5;
            ctx.strokeStyle = "rgb(" + palette.ring + ")";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(g.x, g.y, radius, 0, 6.2832);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;

        if (parts.length || rings.length || now - last < 300) {
            raf = requestAnimationFrame(frame);
        } else {
            last = 0;
        }
    };

    const kick = () => {
        if (!raf && document.visibilityState !== "hidden") {
            raf = requestAnimationFrame(frame);
        }
    };

    // دنبالهٔ ذرات ریز پشت موس (فقط موس/قلم)
    window.addEventListener("pointermove", (e) => {
        if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;
        const x = e.clientX, y = e.clientY;
        if (!started) {
            started = true;
            px = x;
            py = y;
            body.classList.add("fx-ready");
        }
        const dx = x - px, dy = y - py;
        const dist = Math.hypot(dx, dy);
        const now = performance.now();
        if (now - lastSpawn > 42 && dist > 2) {
            lastSpawn = now;
            const n = dist > 36 ? 2 : 1;
            for (let k = 0; k < n; k++) {
                const t = (k + 1) / n;
                addPart(
                    px + dx * t,
                    py + dy * t,
                    -dx * 0.085 + (Math.random() - 0.5) * 0.5,
                    -dy * 0.085 + (Math.random() - 0.5) * 0.5 - 0.08,
                    {
                        r: 0.6 + Math.random() * 1.1,
                        life: 0.7 + Math.random() * 0.3,
                        c: (Math.random() * 3) | 0,
                        star: Math.random() < 0.12,
                    }
                );
            }
            kick();
        }
        px = x;
        py = y;

        // روی عناصر تعاملی، هالهٔ پشت صفحه کمی روشن‌تر می‌شود
        const hot = !!(e.target && e.target.closest && e.target.closest(HOT));
        body.classList.toggle("cursor-hot", hot);
    }, { passive: true });

    // کلیک/لمس: حلقهٔ موج + پاشش ذرات
    window.addEventListener("pointerdown", (e) => {
        if (typeof e.button === "number" && e.button !== 0) return;
        const x = e.clientX, y = e.clientY;
        if (!started) {
            started = true;
            body.classList.add("fx-ready");
        }
        rings.push({ x, y, r0: 5, r1: 44, life: 1 });
        if (rings.length > 6) rings.shift();
        const count = 12;
        for (let k = 0; k < count; k++) {
            const ang = (Math.PI * 2 * k) / count + Math.random() * 0.5;
            const sp = 1.1 + Math.random() * 2.4;
            addPart(x, y, Math.cos(ang) * sp, Math.sin(ang) * sp - 0.3, {
                r: 0.8 + Math.random() * 1.3,
                life: 0.75 + Math.random() * 0.35,
                c: (Math.random() * 3) | 0,
                star: k % 3 === 0,
            });
        }
        kick();
    }, { passive: true });

    window.addEventListener("blur", () => body.classList.remove("cursor-hot"));
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") {
            if (raf) cancelAnimationFrame(raf);
            raf = 0;
            last = 0;
        }
    });
})();

/* ============================================================
   ۳) اسلایدر ساده و بدون کتابخونه برای اسلایدر بالا و لوگوها (جایگزین Blaze)

   ویژگی‌ها:
   - لوپ بی‌نهایت، با فلش، نقطه‌ها، کیبورد و کشیدن با موس/انگشت
   - درست برای صفحه راست‌به‌چپ (RTL)
   - autoplay که بعد از کشیدن و ول کردن موس دوباره ادامه پیدا میکنه
   - تعداد اسلاید همزمان (per-view) ریسپانسیو

   تنظیمات رو با data-attribute روی تگ .sl میدی:
     data-autoplay="2400"      فاصله بین اسلایدها (میلی‌ثانیه). ندی = autoplay خاموش
     data-duration="850"       مدت انیمیشن جابه‌جایی (میلی‌ثانیه)
     data-gap="12"             فاصله بین اسلایدها (پیکسل)
     data-per-view="1"         چند اسلاید همزمان دیده بشه (موبایل)
     data-per-view-700="2"     از عرض ۷۰۰ به بالا
     data-per-view-1000="3"    از عرض ۱۰۰۰ به بالا
     data-pause-on-hover="true"  (اختیاری) با رفتن موس روی اسلایدر، autoplay مکث کنه

   نکته: برای لوپ تمیز با چند اسلاید همزمان، تعداد اسلایدها باید حداقل ۳ تا و بیشتر از per-view باشه.
   اسلایدر دو اسلایدی هم (مثل اسلایدر اصلی بعد از حذف دو اسلاید) پشتیبانی میشه.
   ============================================================ */
(function () {
    "use strict";

    // باقیمانده‌ی درست حتی برای عددهای منفی
    const mod = (a, n) => ((a % n) + n) % n;

    class Slider {
        constructor(root) {
            this.root = root;
            this.viewport = root.querySelector(".sl-viewport");
            this.slides = Array.from(this.viewport.children).filter((el) =>
                el.classList.contains("sl-slide")
            );
            this.n = this.slides.length;

            // ----- تنظیمات از data-attribute -----
            const d = root.dataset;
            this.gap = Number(d.gap || 12);
            this.duration = Number(d.duration || 600);
            this.interval = Number(d.autoplay || 0);
            this.pauseOnHover = d.pauseOnHover === "true";
            this.pvBase = Number(d.perView || 1);
            // data-per-view-700 تو dataset اسم perView700 نمیگیره (خط تیره قبل از عدد میمونه)، پس مستقیم از attribute میخونیم
            this.pv700 = Number(root.getAttribute("data-per-view-700") || 0);
            this.pv1000 = Number(root.getAttribute("data-per-view-1000") || 0);

            // ----- جهت صفحه: تو RTL اسلاید بعدی از سمت چپ میاد -----
            const cssDir = getComputedStyle(root).direction;
            this.rtl = (cssDir || "ltr") === "rtl";
            this.dir = this.rtl ? -1 : 1;

            // ----- وضعیت -----
            this.index = 0;        // شماره اسلاید اول (بدون محدودیت، با mod استفاده میشه)
            this._prevIndex = 0;
            this.dx = 0;           // جابه‌جایی لحظه‌ای موقع کشیدن (پیکسل)
            this.queue = 0;        // قدم‌های منتظر (اگه چند بار پشت سر هم کلیک شد)
            this.busy = false;     // وسط انیمیشنیم؟
            this.dragging = false; // داریم میکشیم؟
            this.pressed = false;  // موس/انگشت پایینه؟
            this.hover = false;
            this.inView = true;    // اسلایدر تو صفحه دیده میشه؟
            this.timer = null;
            this.pv = 1;
            this.slideW = 0;
            this.step = 0;
            this.dots = [];

            // کاربری که «کاهش انیمیشن» رو تو سیستمش روشن کرده، autoplay نمیخواد
            if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                this.interval = 0;
            }

            this.loadAllImages();
            this.buildDots();
            this.bindButtons();
            this.bindKeys();
            this.bindDrag();
            this.bindGuards();

            this.ro = new ResizeObserver(() => this.layout());
            this.ro.observe(this.viewport);
            this.layout();

            root.classList.add("is-ready");
            this.scheduleAutoplay();
        }

        // ---------- عکس‌های loading="lazy" ----------
        // اسلایدهای بیرون از قاب هیچ‌وقت «دیده نمیشن» و مرورگر عکسشون رو لود نمیکنه، پس موقع اومدن یه لحظه خالی میمونن.
        // بعد از لود شدن صفحه، همه رو آروم و بدون اینکه صفحه کند بشه لود میکنیم
        loadAllImages() {
            const eager = () =>
                this.slides.forEach((s) =>
                    s.querySelectorAll('img[loading="lazy"]').forEach((img) => (img.loading = "eager"))
                );
            if (document.readyState === "complete") eager();
            else window.addEventListener("load", eager, { once: true });
        }

        // ---------- چند اسلاید همزمان؟ ----------
        perViewNow() {
            // با دو اسلاید (اسلایدر اصلی) همیشه یکی‌یکی نمایش میدیم
            if (this.n <= 2) return 1;
            const w = window.innerWidth;
            let pv = this.pvBase;
            if (w >= 700 && this.pv700) pv = this.pv700;
            if (w >= 1000 && this.pv1000) pv = this.pv1000;
            // اسلایدها باید حداقل ۲ تا بیشتر از per-view باشن تا لوپ تمیز بمونه
            return Math.max(1, Math.min(pv, this.n - 2));
        }

        // ---------- محاسبه عرض اسلایدها ----------
        layout() {
            const w = this.viewport.clientWidth;
            if (!w) return;
            this.pv = this.perViewNow();
            this.slideW = (w - this.gap * (this.pv - 1)) / this.pv;
            this.step = this.slideW + this.gap;
            this.slides.forEach((s) => (s.style.width = this.slideW + "px"));
            this.render(false);
        }

        // ---------- چیدن اسلایدها ----------
        // هر اسلاید یه موقعیت نسبی (rel) داره: 0 = اولین اسلاید دیده‌شده، -1 = اونی که پشت صحنه سمت شروع منتظره
        render(animate, duration) {
            if (this.n === 2) {
                this.renderTwo(animate, duration);
                return;
            }
            const dur = duration || this.duration;
            const cur = mod(this.index, this.n);
            const shift = this.index - this._prevIndex; // چند قدم جابه‌جا شدیم

            this.slides.forEach((slide, k) => {
                const rel = mod(k - this.index + 1, this.n) - 1;

                // اسلایدی که از یه سر به اون سر میپره (لوپ) نباید انیمیشن بگیره
                const wrapped =
                    slide._rel !== undefined && Math.abs(rel - slide._rel + shift) > 0.5;
                slide._rel = rel;

                const x = this.dir * rel * this.step + this.dx;
                slide.style.transition =
                    animate && !wrapped
                        ? "transform " + dur + "ms cubic-bezier(0.22, 0.61, 0.36, 1)"
                        : "none";
                slide.style.transform = "translate3d(" + x + "px, 0, 0)";

                const visible = rel >= 0 && rel < this.pv;
                slide.classList.toggle("is-active", visible);
                slide.setAttribute("aria-hidden", visible ? "false" : "true");
                slide.toggleAttribute("inert", !visible); // لینک‌های اسلایدهای مخفی با Tab فوکوس نشن
            });

            this._prevIndex = this.index;
            this.dots.forEach((dot, i) => {
                dot.classList.toggle("is-active", i === cur);
                if (i === cur) dot.setAttribute("aria-current", "true");
                else dot.removeAttribute("aria-current");
            });
        }

        // ---------- چیدن اسلایدها وقتی فقط ۲ اسلاید داریم ----------
        // فرمول حلقه‌ای بالا برای n=2 جای کافی برای «اسلاید بعدی» ندارد، پس:
        // اسلاید فعال در مرکز (rel=0) و اسلاید دیگر پشت صحنه در سمت بعدی (rel=+1) پارک می‌شود.
        // هنگام رفتن به بعدی/قبلی، اسلاید بعدی از سمت درست وارد و اسلاید فعلی از سمت مخالف خارج می‌شود.
        renderTwo(animate, duration) {
            const dur = duration || this.duration;
            const dir = this.dir;
            const cur = mod(this.index, 2);
            const shift = this.index - this._prevIndex;
            const moveDir = shift > 0 ? 1 : shift < 0 ? -1 : 0;

            // موقع کشیدن، اسلاید پشت‌صحنه در سمتی قرار می‌گیرد که کاربر به سمتش می‌کشد
            let parkRel = 1;
            if (!animate && this.dx * dir > 0) parkRel = -1;

            const setX = (slide, rel, withDx) => {
                const x = dir * rel * this.step + (withDx ? this.dx : 0);
                slide.style.transform = "translate3d(" + x + "px, 0, 0)";
            };

            const targets = [0, 0];
            targets[cur] = 0;
            targets[1 - cur] = moveDir !== 0 ? -moveDir : parkRel;

            // اگر اسلایدِ تازه‌فعال‌شده سمت اشتباه پارک شده، قبل از انیمیشن بی‌صدا به نقطه شروع می‌پرد
            if (animate && moveDir !== 0) {
                const incoming = this.slides[cur];
                if (incoming._relTwo !== moveDir) {
                    incoming.style.transition = "none";
                    setX(incoming, moveDir, false);
                    incoming._relTwo = moveDir;
                    void incoming.offsetWidth; // ثبت پرش قبل از شروع انیمیشن
                }
            }

            this.slides.forEach((slide, k) => {
                const rel = targets[k];
                const active = k === cur;
                // برگشت از کشیدن: فقط اسلاید فعال انیمیشن برگشت دارد؛ اسلاید پشت‌صحنه بی‌صدا پارک می‌شود
                const useTransition = animate && !(moveDir === 0 && !active);
                slide.style.transition = useTransition
                    ? "transform " + dur + "ms cubic-bezier(0.22, 0.61, 0.36, 1)"
                    : "none";
                setX(slide, rel, !animate);
                slide._relTwo = rel;
                slide.classList.toggle("is-active", active);
                slide.setAttribute("aria-hidden", active ? "false" : "true");
                slide.toggleAttribute("inert", !active);
            });

            this._prevIndex = this.index;
            this.dots.forEach((dot, i) => {
                dot.classList.toggle("is-active", i === cur);
                if (i === cur) dot.setAttribute("aria-current", "true");
                else dot.removeAttribute("aria-current");
            });
        }

        // ---------- رفتن به اسلاید قبلی/بعدی (delta = ±۱ یا بیشتر) ----------
        go(delta) {
            if (!delta) return;
            clearTimeout(this.timer);
            this.queue += delta;
            if (!this.busy) this.run();
        }

        run() {
            if (this.queue === 0) {
                this.busy = false;
                this.scheduleAutoplay();
                return;
            }
            this.busy = true;
            const dir = Math.sign(this.queue);
            this.queue -= dir;
            // اگه چند قدم مونده، قدم‌های وسط سریع‌تر برن
            const dur = this.queue !== 0 ? Math.round(this.duration * 0.45) : this.duration;
            this.index += dir;
            this.render(true, dur);
            setTimeout(() => this.run(), dur);
        }

        // رفتن مستقیم به یه اسلاید (برای نقطه‌ها): کوتاه‌ترین مسیر
        goTo(k) {
            const cur = mod(this.index, this.n);
            let d = k - cur;
            if (d > this.n / 2) d -= this.n;
            if (d < -this.n / 2) d += this.n;
            this.go(d);
        }

        // ---------- autoplay ----------
        scheduleAutoplay() {
            clearTimeout(this.timer);
            if (!this.interval) return;
            this.timer = setTimeout(() => {
                const blocked =
                    this.pressed ||
                    this.dragging ||
                    this.busy ||
                    document.hidden ||
                    !this.inView ||
                    (this.pauseOnHover && this.hover);
                // اگه الان نمیشه، بعداً دوباره امتحان میکنه (برای همین بعد از ول کردن موس ادامه پیدا میکنه)
                if (blocked) this.scheduleAutoplay();
                else this.go(1);
            }, this.interval);
        }

        // ---------- نقطه‌های پایین ----------
        buildDots() {
            const wrap = this.root.querySelector(".sl-dots");
            if (!wrap) return;
            for (let i = 0; i < this.n; i++) {
                const b = document.createElement("button");
                b.type = "button";
                b.className = "sl-dot";
                b.setAttribute("aria-label", "اسلاید " + (i + 1));
                b.addEventListener("click", () => this.goTo(i));
                wrap.appendChild(b);
                this.dots.push(b);
            }
        }

        // ---------- فلش‌ها ----------
        bindButtons() {
            const prev = this.root.querySelector(".sl-prev");
            const next = this.root.querySelector(".sl-next");
            if (prev) prev.addEventListener("click", () => this.go(-1));
            if (next) next.addEventListener("click", () => this.go(1));
        }

        // ---------- کیبورد (وقتی روی اسلایدر فوکوسه) ----------
        bindKeys() {
            this.root.setAttribute("tabindex", "0");
            this.root.addEventListener("keydown", (e) => {
                if (e.key === "ArrowLeft") this.go(this.rtl ? 1 : -1);
                if (e.key === "ArrowRight") this.go(this.rtl ? -1 : 1);
            });
        }

        // ---------- کشیدن با موس و انگشت ----------
        bindDrag() {
            const vp = this.viewport;
            let startX = 0;
            let startY = 0;
            let pid = null;
            let moved = false;

            vp.addEventListener("pointerdown", (e) => {
                if (e.pointerType === "mouse" && e.button !== 0) return;
                if (this.busy) return;
                pid = e.pointerId;
                startX = e.clientX;
                startY = e.clientY;
                moved = false;
                this.pressed = true;
            });

            vp.addEventListener("pointermove", (e) => {
                if (pid !== e.pointerId) return;
                const dx = e.clientX - startX;
                const dy = e.clientY - startY;

                if (!this.dragging) {
                    // تا وقتی حرکت افقی جدی نشده، کشیدن حساب نمیشه (کلیک روی لینک‌ها سالم می‌مونه)
                    if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) return;
                    this.dragging = true;
                    moved = true;
                    try { vp.setPointerCapture(pid); } catch (err) { /* مهم نیست */ }
                    vp.classList.add("is-dragging");
                }
                this.dx = Math.max(-this.step, Math.min(this.step, dx));
                this.render(false);
            });

            // ولش کردن رو از روی window میگیریم، نه فقط خود اسلایدر.
            // اگه موس رو نگه داشتی و بیرون از اسلایدر (یا بیرون پنجره) ول کردی هم autoplay قفل نمیشه
            const end = (e) => {
                if (pid !== e.pointerId) return;
                pid = null;
                this.pressed = false;

                if (this.dragging) {
                    const dx = this.dx;
                    this.dragging = false;
                    vp.classList.remove("is-dragging");
                    try { vp.releasePointerCapture(e.pointerId); } catch (err) { /* مهم نیست */ }
                    this.dx = 0;

                    const threshold = Math.min(80, this.step * 0.2);
                    if (dx * this.dir > threshold) this.go(-1);        // قبلی
                    else if (dx * this.dir < -threshold) this.go(1);   // بعدی
                    else this.render(true, 300);                       // برگرد سر جات
                }
                this.scheduleAutoplay(); // ← اینجا autoplay دوباره راه میفته
            };
            window.addEventListener("pointerup", end);
            window.addEventListener("pointercancel", end);

            // بعد از کشیدن، کلیک اتفاقی روی لینک نباید باز بشه
            vp.addEventListener(
                "click",
                (e) => {
                    if (moved) {
                        e.preventDefault();
                        e.stopPropagation();
                        moved = false;
                    }
                },
                true
            );
            vp.addEventListener("dragstart", (e) => e.preventDefault());
        }

        // ---------- شرط‌های مکث autoplay ----------
        bindGuards() {
            this.root.addEventListener("mouseenter", () => (this.hover = true));
            this.root.addEventListener("mouseleave", () => (this.hover = false));
            // وقتی اسلایدر از صفحه بیرونه (یا تب پنهانه) autoplay مکث میکنه تا CPU الکی خرج نشه
            if ("IntersectionObserver" in window) {
                new IntersectionObserver(
                    (entries) => (this.inView = entries[0].isIntersecting),
                    { threshold: 0.2 }
                ).observe(this.root);
            }
        }
    }

    function init() {
        document.querySelectorAll(".sl").forEach((root) => {
            if (root._slider) return;
            const vp = root.querySelector(".sl-viewport");
            if (!vp) return;
            const count = Array.from(vp.children).filter((el) => el.classList.contains("sl-slide")).length;
            if (count < 2) return; // حداقل ۲ اسلاید لازمه؛ حالت ۲ اسلایدی در renderTwo پشتیبانی می‌شود
            root._slider = new Slider(root);
        });
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
})();

/* ============================================================
   ۴) فرم «ارسال پیام سریع» صفحه تماس با ما
   مسیر اصلی واتساپ است؛ اگر باز نشد، تلگرام/ایتا/پیامک/کپی متن
   به‌عنوان جایگزین نمایش داده می‌شوند. بدون JS هم فرم action دارد.
   ============================================================ */
(function () {
    "use strict";

    // شماره واتساپ دفتر با کد کشور (بدون + و بدون صفر اول)
    const WHATSAPP_NUMBER = "989184449208";
    const PHONE = "+989184449208";

    function legacyCopy(text) {
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.top = "-1000px";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        let ok = false;
        try {
            ok = document.execCommand("copy");
        } catch (error) {
            ok = false;
        }
        area.remove();
        return ok;
    }

    function copyText(text) {
        if (navigator.clipboard && window.isSecureContext) {
            return navigator.clipboard.writeText(text).then(
                () => true,
                () => legacyCopy(text)
            );
        }
        return Promise.resolve(legacyCopy(text));
    }

    function initContactForm() {
        const form = document.getElementById("contactForm");
        if (!form || form.dataset.ready) return;
        form.dataset.ready = "1";

        const fallback = document.getElementById("contactFallback");
        const status = document.getElementById("contactStatus");
        const telegram = document.getElementById("contactTelegram");
        const sms = document.getElementById("contactSms");
        const copyBtn = document.getElementById("contactCopy");
        let lastMessage = "";

        function showFallback(text) {
            if (fallback) {
                fallback.hidden = false;
                const firstLink = fallback.querySelector("a, button");
                if (firstLink) firstLink.focus({ preventScroll: true });
            }

            if (telegram) {
                telegram.href =
                    "https://t.me/share/url?url=" +
                    encodeURIComponent(location.href) +
                    "&text=" +
                    encodeURIComponent(text);
            }
            if (sms) {
                sms.href = "sms:" + PHONE + "?body=" + encodeURIComponent(text);
            }
            if (status) {
                status.textContent =
                    "اگر واتساپ باز نشد، متن پیام را کپی کنید و در یکی از پیام‌رسان‌ها بفرستید:";
            }
        }

        form.addEventListener("submit", (event) => {
            event.preventDefault();

            // اعتبارسنجی خود مرورگر (فیلدهای required و نوع tel)
            if (!form.checkValidity()) {
                form.reportValidity();
                return;
            }

            const data = new FormData(form);
            const value = (name) => (data.get(name) || "").toString().trim();

            const lines = [
                "سلام، از صفحهٔ تماس سایت بیمه سینا پیام می‌فرستم:",
                "نام: " + value("name"),
                "شماره تماس: " + value("phone"),
            ];

            const subject = value("subject");
            if (subject) lines.push("موضوع: " + subject);

            lines.push("پیام: " + value("message"));
            lastMessage = lines.join("\n");

            const url =
                "https://wa.me/" + WHATSAPP_NUMBER +
                "?text=" + encodeURIComponent(lastMessage);

            // اگر مرورگر پنجرهٔ جدید را ببندد، کاربر همچنان جایگزین‌ها را می‌بیند
            window.open(url, "_blank", "noopener");
            showFallback(lastMessage);
        });

        if (copyBtn) {
            copyBtn.addEventListener("click", () => {
                if (!lastMessage) return;
                copyText(lastMessage).then((ok) => {
                    if (!status) return;
                    status.textContent = ok
                        ? "متن پیام کپی شد. حالا در پیام‌رسان موردنظر بچسبانید و ارسال کنید."
                        : "کپی خودکار انجام نشد؛ لطفاً متن را دستی انتخاب و کپی کنید.";
                });
            });
        }
    }

    // صفحه ممکنه هنوز لود نشده باشه؛ هر جا آماده بود فرم رو وصل می‌کنیم
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initContactForm);
    } else {
        initContactForm();
    }
})();

/* ============================================================
   ۵) منوی موبایل + باز و بسته شدن زیرمنوها با کلیک/لمس/کیبورد
   ============================================================ */
(function () {
    "use strict";

    const getNav = () => document.getElementById("mainNav");

    function closeSubMenus(keepItem) {
        const nav = getNav();
        if (!nav) return;

        nav.querySelectorAll(".navItem.sub-open").forEach((item) => {
            if (item === keepItem) return;
            item.classList.remove("sub-open");
            const link = item.querySelector(":scope > .navLink[aria-haspopup]");
            if (link) link.setAttribute("aria-expanded", "false");
            const subToggle = item.querySelector(":scope > .navSubToggle");
            if (subToggle) subToggle.setAttribute("aria-expanded", "false");
        });
    }

    function closeMenu() {
        const nav = getNav();
        if (!nav) return;

        nav.classList.remove("menu-open");

        const toggle = nav.querySelector(".navToggle");
        if (toggle) toggle.setAttribute("aria-expanded", "false");
        document.body.classList.remove("mobileMenuOpen");

        closeSubMenus();
        nav.querySelectorAll(".navItem > .navLink[aria-haspopup]").forEach((link) => {
            link.setAttribute("aria-expanded", "false");
        });
        nav.querySelectorAll(".navSubToggle").forEach((subToggle) => {
            subToggle.setAttribute("aria-expanded", "false");
        });
    }

    document.addEventListener("click", (event) => {
        const nav = getNav();
        if (!nav || !event.target.closest) return;

        // دکمه همبرگری
        const toggle = event.target.closest(".navToggle");
        if (toggle && nav.contains(toggle)) {
            const open = !nav.classList.contains("menu-open");
            if (open) {
                nav.classList.add("menu-open");
                toggle.setAttribute("aria-expanded", "true");
                document.body.classList.add("mobileMenuOpen");
            } else {
                closeMenu();
            }
            return;
        }

        const subToggle = event.target.closest(".navSubToggle");
        if (subToggle && nav.contains(subToggle)) {
            const item = subToggle.closest(".navItem");
            const open = item.classList.toggle("sub-open");
            closeSubMenus(open ? item : null);
            subToggle.setAttribute("aria-expanded", open ? "true" : "false");
            return;
        }

        // لینک والدِ زیرمنو (href="#") با کلیک یا لمس باز/بسته می‌شود
        const parentLink = event.target.closest("#mainNav .navItem > .navLink[href='#']");
        if (parentLink && nav.contains(parentLink)) {
            event.preventDefault();
            const item = parentLink.parentElement;
            const open = item.classList.toggle("sub-open");
            closeSubMenus(open ? item : null);
            parentLink.setAttribute("aria-expanded", open ? "true" : "false");
            return;
        }

        // بعد از انتخاب یک لینک واقعی، منوی موبایل بسته شود
        if (event.target.closest("#mainNav .navItems a:not([href='#'])")) {
            closeMenu();
        }
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") closeMenu();
    });

    window.addEventListener("resize", closeMenu);
})();
