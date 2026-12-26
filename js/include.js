document.addEventListener("DOMContentLoaded", () => {
    const headerEl = document.getElementById("header");
    const footerEl = document.getElementById("footer");
    // در صفحات زیرپوشه‌ای (مثل magazine) با data-root="../" مشخص می‌شود
    // (یعنی مقدار بازگشت به ریشهٔ سایت؛ برای magazine می‌شود "../")
    const root = (headerEl && headerEl.dataset.root) || (footerEl && footerEl.dataset.root) || "";

    const TOKEN_KEY = "sina.auth.token";
    const USER_KEY = "sina.auth.user";

    // مسیرهای نسبی داخل هدر/فوتر تزریق‌شده را نسبت به ریشهٔ سایت اصلاح می‌کند
    const fixPaths = (container) => {
        if (!root) return;
        container.querySelectorAll("[href], [src]").forEach((el) => {
            ["href", "src"].forEach((attr) => {
                const value = el.getAttribute(attr);
                if (!value || /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#)/i.test(value)) return;
                el.setAttribute(attr, root + value);
            });
        });
    };

    // نسخهٔ اجزای تزریقی (هدر/فوتر) برای حالت جایگزینِ fetch؛ هم‌زمان با
    // ASSET_VERSION در tools/site.config.mjs به‌روز شود.
    const PART_VERSION = "20261226-6";

    // هدر و فوتر به‌صورت استاتیک داخل صفحات قرار گرفته‌اند (tools/inline-partials.mjs)
    // تا بدون تأخیر و بدون پرش نمایش داده شوند. فقط اگر صفحه‌ای هنوز محتوای
    // درون‌خطی نداشته باشد، مثل قبل با fetch بارگذاری می‌شود.
    const loadPart = (target, file) => {
        if (!target) return;

        if (target.childElementCount > 0) {
            if (target === headerEl) {
                applyAuthState();
                window.dispatchEvent(new CustomEvent("sina:header-loaded"));
            }
            return;
        }

        fetch(root + file + "?v=" + PART_VERSION)
            .then((res) => {
                if (!res.ok) throw new Error("HTTP " + res.status);
                return res.text();
            })
            .then((html) => {
                target.innerHTML = html;
                fixPaths(target);
                if (target === headerEl) {
                    applyAuthState();
                    window.dispatchEvent(new CustomEvent("sina:header-loaded"));
                }
            })
            .catch((err) => console.error("خطا در بارگذاری " + file + ":", err));
    };

    /* ------------------------------------------------------------
       نمایش نام و آواتار کاربر در ناوباری (به‌جای دکمهٔ حساب کاربری)
       ------------------------------------------------------------ */
    function readStoredUser() {
        try {
            const raw = window.localStorage.getItem(USER_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    }

    function tokenIsValid(token) {
        if (!token) return false;
        try {
            const parts = token.split(".");
            if (parts.length < 2) return false;
            const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
            const padded = payload + "=".repeat((4 - (payload.length % 4)) % 4);
            const decoded = window.atob(padded);
            const match = /"exp"\s*:\s*(\d+)/.exec(decoded);
            return !match || Number(match[1]) * 1000 > Date.now();
        } catch {
            return true;
        }
    }

    function initialsOf(fullName) {
        const parts = String(fullName || "")
            .trim()
            .split(/\s+/)
            .filter(Boolean);
        const first = parts[0] ? parts[0][0] : "";
        const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
        return first + last || "ک";
    }

    function shortName(fullName) {
        const parts = String(fullName || "")
            .trim()
            .split(/\s+/)
            .filter(Boolean);
        if (!parts.length) return "حساب من";
        return parts.slice(0, 2).join(" ");
    }

    function assetUrl(path) {
        if (!path) return "";
        if (/^https?:\/\//i.test(path)) return path;
        const base = String(
            (window.SINA_CONFIG && window.SINA_CONFIG.apiBaseUrl) || ""
        ).replace(/\/+$/, "");
        return base + (path.startsWith("/") ? path : "/" + path);
    }

    function applyAuthState() {
        const link = document.getElementById("accountNavLink");
        if (!link) return;

        const token = (() => {
            try {
                return window.localStorage.getItem(TOKEN_KEY);
            } catch {
                return null;
            }
        })();
        const user = tokenIsValid(token) ? readStoredUser() : null;
        const avatar = document.getElementById("accountNavAvatar");
        const text = document.getElementById("accountNavText");
        const icon = document.getElementById("accountNavIcon");
        const container = link.closest(".navLogin");

        if (user) {
            const name = user.fullName || "کاربر بیمه سینا";
            if (text) text.textContent = shortName(name);
            if (avatar) {
                if (user.avatarUrl) {
                    avatar.textContent = "";
                    avatar.style.backgroundImage =
                        'url("' + assetUrl(user.avatarUrl) + '")';
                    avatar.classList.add("has-image");
                } else {
                    avatar.style.backgroundImage = "";
                    avatar.textContent = initialsOf(name);
                    avatar.classList.remove("has-image");
                }
                avatar.hidden = false;
            }
            if (icon) icon.hidden = true;
            if (container) container.classList.add("is-logged-in");
            link.setAttribute("aria-label", "حساب کاربری " + name);
            link.setAttribute("title", name);
        } else {
            if (text) text.textContent = "حساب کاربری";
            if (avatar) {
                avatar.hidden = true;
                avatar.textContent = "";
                avatar.style.backgroundImage = "";
                avatar.classList.remove("has-image");
            }
            if (icon) icon.hidden = false;
            if (container) container.classList.remove("is-logged-in");
            link.setAttribute("aria-label", "ورود، ثبت‌نام و پروفایل شخصی");
            link.removeAttribute("title");
        }
    }

    loadPart(headerEl, "header.html");
    loadPart(footerEl, "footer.html");

    // حساب کاربری بعد از ورود/خروج یا تغییر آواتار (بدون رفرش صفحه) به‌روز می‌شود.
    window.addEventListener("sina:auth-changed", applyAuthState);
    window.addEventListener("storage", (event) => {
        if (event.key === USER_KEY || event.key === TOKEN_KEY) {
            applyAuthState();
        }
    });
});
