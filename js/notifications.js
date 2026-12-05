/* ============================================================
   اعلان‌های مرورگر (Chrome Notifications)
   ------------------------------------------------------------
   از کاربر اجازه می‌گیرد تا سایت بتواند اعلان بفرستد. درخواست
   اجازه بعد از اولین تعامل کاربر (کلیک/لمس) انجام می‌شود تا
   مرورگرهای مختلف آن را راحت‌تر بپذیرند. نتیجه در localStorage
   ذخیره می‌شود تا دوباره پیاپی پرسیده نشود.
   ============================================================ */
(function () {
    "use strict";

    const ASKED_KEY = "sina.notify.asked";

    function storageGet(key) {
        try {
            return window.localStorage.getItem(key);
        } catch {
            return null;
        }
    }

    function storageSet(key, value) {
        try {
            window.localStorage.setItem(key, value);
        } catch {
            /* نادیده گرفته می‌شود */
        }
    }

    function notify(title, body) {
        if (!("Notification" in window) || Notification.permission !== "granted") {
            return;
        }
        try {
            new Notification(title, {
                body: body,
                icon: "images/favicon.svg",
                badge: "images/favicon.svg",
            });
        } catch {
            /* بعضی مرورگرها بدون Service Worker اعلان نمی‌سازند */
        }
    }

    function askPermission() {
        if (!("Notification" in window)) return;
        if (Notification.permission !== "default") return;
        if (storageGet(ASKED_KEY)) return;

        storageSet(ASKED_KEY, "1");
        Notification.requestPermission()
            .then((permission) => {
                if (permission === "granted") {
                    notify(
                        "🔔 اعلان‌های بیمه سینا فعال شد",
                        "از این پس خبرها و پیام‌های مهم را اینجا می‌بینید."
                    );
                }
            })
            .catch(() => {
                /* اگر کاربر رد کرد یا مرورگر پشتیبانی نکرد، کاری لازم نیست */
            });
    }

    // بعد از اولین تعامل کاربر اجازه را می‌خواهیم
    if ("Notification" in window) {
        const once = () => {
            askPermission();
            window.removeEventListener("pointerdown", once);
            window.removeEventListener("keydown", once);
        };
        window.addEventListener("pointerdown", once, { once: true, passive: true });
        window.addEventListener("keydown", once, { once: true });
    }

    // بعد از ورود موفق، یک اعلان خوش‌آمد
    window.addEventListener("sina:auth-changed", () => {
        const raw = storageGet("sina.auth.user");
        if (!raw) return;
        let name = "";
        try {
            name = (JSON.parse(raw) || {}).fullName || "";
        } catch {
            name = "";
        }
        notify(
            "👤 خوش آمدید" + (name ? " " + name : ""),
            "ورود شما با موفقیت انجام شد. ✅"
        );
    });
})();