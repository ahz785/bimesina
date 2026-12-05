/* ============================================================
   درخواست خرید بیمه
   ------------------------------------------------------------
   روی صفحات انواع بیمه (خودرو، مسئولیت، آتش‌سوزی، مهندسی، عمر،
   حوادث و باربری) یک دکمه به بالای صفحه اضافه می‌کند. کاربر شمارهٔ
   تماس را وارد می‌کند؛ اگر وارد نشده باشد به صفحهٔ ورود می‌رود و
   بعد از ورود، درخواست به‌صورت خودکار ثبت می‌شود.
   ============================================================ */
(function () {
    "use strict";

    const API_BASE = String(
        (window.SINA_CONFIG && window.SINA_CONFIG.apiBaseUrl) || "http://localhost:5153"
    ).replace(/\/+$/, "");

    const TOKEN_KEY = "sina.auth.token";
    const USER_KEY = "sina.auth.user";
    const PENDING_KEY = "sina.pendingInsuranceRequest";
    const PENDING_TTL = 30 * 60 * 1000; // ۳۰ دقیقه

    const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
    const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

    const sessionStore = {
        get(key) {
            try {
                return window.sessionStorage.getItem(key);
            } catch {
                return null;
            }
        },
        set(key, value) {
            try {
                window.sessionStorage.setItem(key, value);
            } catch {
                /* نادیده گرفته می‌شود */
            }
        },
        remove(key) {
            try {
                window.sessionStorage.removeItem(key);
            } catch {
                /* نادیده گرفته می‌شود */
            }
        },
    };

    function localGet(key) {
        try {
            return window.localStorage.getItem(key);
        } catch {
            return null;
        }
    }

    function toEnglishDigits(value) {
        return String(value ?? "").replace(/[۰-۹٠-٩]/g, (character) => {
            const persianIndex = PERSIAN_DIGITS.indexOf(character);
            if (persianIndex !== -1) return String(persianIndex);
            return String(ARABIC_DIGITS.indexOf(character));
        });
    }

    function normalizePhone(value) {
        const digits = toEnglishDigits(value).replace(/[\s-]/g, "").trim();
        return /^09\d{9}$/.test(digits) ? digits : "";
    }

    function readUser() {
        const raw = localGet(USER_KEY);
        if (!raw) return null;
        try {
            return JSON.parse(raw);
        } catch {
            return null;
        }
    }

    function currentToken() {
        return localGet(TOKEN_KEY) || "";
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

    /* ------------------------------------------------------------
       تشخیص نوع بیمه از آدرس صفحه
       ------------------------------------------------------------ */
    /*
     * نقشهٔ نام فایل صفحات «فلت» (ساختار جدید سایت: همهٔ صفحات در ریشه) به
     * نوع بیمه در API. مقادیر دقیقاً همان چیزی است که ساختار قبلی
     * pages/<دسته>/<فایل>.html تولید می‌کرد تا داده‌های قبلی سازگار بمانند.
     */
    const FLAT_TYPES = {
        "accident.html": "accident",
        "cargo.html": "cargo",
        "body.html": "vehicle/body",
        "third-party.html": "vehicle/third-party",
        "fire-industrial.html": "fire/fire-industrial",
        "fire-nonindustrial.html": "fire/fire-nonindustrial",
        "fire-residential.html": "fire/fire-residential",
        "fire-warehouse.html": "fire/fire-warehouse",
        "contractual-liability.html": "liability/contractual-liability",
        "employer-liability.html": "liability/employer-liability",
        "general-liability.html": "liability/general-liability",
        "managers-liability.html": "liability/managers-liability",
        "professional-liability.html": "liability/professional-liability",
        "engineering-building-quality.html": "engineering/engineering-building-quality",
        "engineering-contractors-risk.html": "engineering/engineering-contractors-risk",
        "engineering-electronic.html": "engineering/engineering-electronic",
        "engineering-installation-risk.html": "engineering/engineering-installation-risk",
        "life-housewives.html": "life/life-housewives",
        "life-pension.html": "life/life-pension",
        "life-savings.html": "life/life-savings",
    };

    function detectInsurance() {
        const pathname = window.location.pathname;

        // ساختار قدیمی: /pages/<دسته>/<فایل>.html
        const category = pathname.match(
            /\/pages\/(vehicle|liability|fire|engineering|life)\/([^/]+)\.html$/i
        );
        const simple = pathname.match(/\/pages\/(accident|cargo)\.html$/i);

        let type = "";

        if (category) {
            type = category[1].toLowerCase() + "/" + category[2].toLowerCase();
        } else if (simple) {
            type = simple[1].toLowerCase();
        } else {
            // ساختار جدید: صفحه‌های فلت در ریشهٔ سایت (مثل body.html)
            const fileName = pathname.split("/").pop().toLowerCase();
            type = FLAT_TYPES[fileName] || "";
        }

        if (!type) return null;

        const heading = document.querySelector("h1");
        let title = (heading ? heading.textContent : document.title.split("|")[0]) || "";
        title = title
            .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, " ")
            .replace(/\s+/g, " ")
            .trim();

        return {
            type,
            title: title || "بیمه",
            path: pathname,
        };
    }

    /* ------------------------------------------------------------
       مودال
       ------------------------------------------------------------ */
    let modal = null;
    let form = null;
    let phoneInput = null;
    let noteInput = null;
    let alertBox = null;
    let titleEl = null;
    let leadEl = null;
    let submitButton = null;
    let submitLabel = null;
    let authHint = null;
    let successBox = null;
    let activeInsurance = null;
    let lastFocused = null;

    const $ = (selector, root = document) => root.querySelector(selector);

    function assetRoot() {
        const header = document.getElementById("header");
        return (header && header.dataset.root) || "";
    }

    function ensureModal() {
        if (modal) return;

        modal = document.createElement("div");
        modal.className = "irModal";
        modal.id = "insuranceRequestModal";
        modal.setAttribute("role", "dialog");
        modal.setAttribute("aria-modal", "true");
        modal.setAttribute("aria-labelledby", "irTitle");
        modal.hidden = true;
        modal.innerHTML =
            '<div class="irBackdrop" data-ir-close></div>' +
            '<div class="irCard">' +
            '  <div class="irHead">' +
            '    <h2 id="irTitle">درخواست خرید بیمه</h2>' +
            '    <button type="button" class="irClose" data-ir-close aria-label="بستن">' +
            '      <i class="fa-solid fa-xmark" aria-hidden="true"></i>' +
            "    </button>" +
            "  </div>" +
            '  <p id="irLead" class="irLead"></p>' +
            '  <div id="irAlert" class="formAlert" role="alert" hidden></div>' +
            '  <form id="irForm" class="irForm" novalidate>' +
            '    <label for="irPhone" class="irLabel">شمارهٔ تماس</label>' +
            '    <input type="tel" id="irPhone" class="form-control" inputmode="numeric" dir="ltr" maxlength="11" placeholder="09123456789" required />' +
            '    <label for="irNote" class="irLabel">توضیحات (اختیاری)</label>' +
            '    <textarea id="irNote" class="form-control" rows="3" maxlength="1000" placeholder="مثلاً نوع خودرو یا زمان مناسب تماس"></textarea>' +
            '    <p id="irAuthHint" class="irHint"></p>' +
            '    <div class="irActions">' +
            '      <button type="button" class="irCancel" data-ir-close>انصراف</button>' +
            '      <button type="submit" class="irSubmit">' +
            '        <span class="irSubmitLabel">ثبت درخواست</span>' +
            '        <i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>' +
            "      </button>" +
            "    </div>" +
            "  </form>" +
            '  <div id="irSuccess" class="irSuccess" hidden>' +
            '    <i class="fa-solid fa-circle-check" aria-hidden="true"></i>' +
            "    <h3>✅ درخواست شما ثبت شد</h3>" +
            "    <p>همکاران ما به‌زودی برای هماهنگی خرید با شما تماس می‌گیرند.</p>" +
            '    <button type="button" class="irCancel" data-ir-close>بستن</button>' +
            "  </div>" +
            "</div>";

        document.body.appendChild(modal);

        form = $("#irForm", modal);
        phoneInput = $("#irPhone", modal);
        noteInput = $("#irNote", modal);
        alertBox = $("#irAlert", modal);
        titleEl = $("#irTitle", modal);
        leadEl = $("#irLead", modal);
        submitButton = $(".irSubmit", modal);
        submitLabel = $(".irSubmitLabel", modal);
        authHint = $("#irAuthHint", modal);
        successBox = $("#irSuccess", modal);

        modal.querySelectorAll("[data-ir-close]").forEach((element) => {
            element.addEventListener("click", closeModal);
        });

        form.addEventListener("submit", handleSubmit);

        // تبدیل خودکار اعداد فارسی/عربی
        phoneInput.addEventListener("input", () => {
            const normalized = toEnglishDigits(phoneInput.value).replace(/\D/g, "");
            if (phoneInput.value !== normalized) {
                phoneInput.value = normalized;
            }
        });

        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && !modal.hidden) {
                closeModal();
            }
        });
    }

    function openModal(insurance, prefill = null) {
        ensureModal();
        activeInsurance = insurance;

        const user = readUser();
        const loggedIn = Boolean(tokenIsValid(currentToken()) && user);

        titleEl.textContent = "درخواست خرید " + insurance.title;
        leadEl.textContent =
            "شمارهٔ تماس خود را وارد کنید؛ همکاران ما برای هماهنگی و مشاورهٔ خرید با شما تماس می‌گیرند.";

        form.hidden = false;
        successBox.hidden = true;
        hideAlert();

        phoneInput.value =
            (prefill && prefill.phone) || (user && user.phoneNumber) || "";
        noteInput.value = (prefill && prefill.note) || "";

        if (loggedIn) {
            authHint.textContent =
                "درخواست با حساب " + (user.fullName || "شما") + " ثبت می‌شود.";
            submitLabel.textContent = "ثبت درخواست";
        } else {
            authHint.textContent =
                "برای ثبت درخواست ابتدا وارد حساب کاربری می‌شوید؛ بعد از ورود، درخواست خودکار ارسال می‌شود.";
            submitLabel.textContent = "ورود و ثبت درخواست";
        }

        lastFocused = document.activeElement;
        modal.hidden = false;
        document.body.classList.add("irModalOpen");

        window.setTimeout(() => {
            if (!phoneInput.value) {
                phoneInput.focus();
            } else {
                noteInput.focus();
            }
        }, 60);
    }

    function closeModal() {
        if (!modal) return;
        modal.hidden = true;
        document.body.classList.remove("irModalOpen");
        if (lastFocused && typeof lastFocused.focus === "function") {
            lastFocused.focus();
        }
    }

    function showAlert(message) {
        if (!alertBox) return;
        alertBox.hidden = false;
        alertBox.className = "formAlert error";
        alertBox.textContent = message;
    }

    function hideAlert() {
        if (!alertBox) return;
        alertBox.hidden = true;
        alertBox.className = "formAlert";
        alertBox.textContent = "";
    }

    function setBusy(busy) {
        if (!submitButton) return;
        submitButton.disabled = busy;
        submitButton.classList.toggle("is-loading", busy);
    }

    function showSuccess() {
        if (!form || !successBox) return;
        form.hidden = true;
        successBox.hidden = false;
    }

    function showToast(message) {
        const toast = document.createElement("div");
        toast.className = "irToast";
        toast.setAttribute("role", "status");
        toast.textContent = message;
        document.body.appendChild(toast);
        window.setTimeout(() => toast.classList.add("is-visible"), 30);
        window.setTimeout(() => {
            toast.classList.remove("is-visible");
            window.setTimeout(() => toast.remove(), 300);
        }, 6000);
    }

    /* ------------------------------------------------------------
       درخواست معلق (بعد از ورود مجدد)
       ------------------------------------------------------------ */
    function storePending(payload) {
        sessionStore.set(
            PENDING_KEY,
            JSON.stringify(Object.assign({ savedAt: Date.now() }, payload))
        );
    }

    function readPending() {
        const raw = sessionStore.get(PENDING_KEY);
        if (!raw) return null;
        try {
            return JSON.parse(raw);
        } catch {
            return null;
        }
    }

    function clearPending() {
        sessionStore.remove(PENDING_KEY);
    }

    function redirectToLogin() {
        try {
            const loginUrl = new URL(
                assetRoot() + "account.html",
                window.location.href
            );
            loginUrl.searchParams.set("redirect", window.location.href);
            window.location.assign(loginUrl.href);
        } catch {
            window.location.href = assetRoot() + "account.html";
        }
    }

    /* ------------------------------------------------------------
       ارسال درخواست
       ------------------------------------------------------------ */
    async function submitRequest(payload, options = {}) {
        const token = currentToken();
        if (!tokenIsValid(token)) {
            storePending(payload);
            redirectToLogin();
            return;
        }

        setBusy(true);
        hideAlert();

        try {
            const response = await fetch(API_BASE + "/api/insurance-requests", {
                method: "POST",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                    Authorization: "Bearer " + token,
                },
                body: JSON.stringify({
                    insuranceType: payload.type,
                    insuranceTitle: payload.title,
                    phoneNumber: payload.phone,
                    note: payload.note || null,
                }),
            });

            let data = null;
            try {
                data = await response.json();
            } catch {
                data = null;
            }

            if (!response.ok) {
                if (response.status === 401) {
                    storePending(payload);
                    redirectToLogin();
                    return;
                }
                throw new Error(
                    (data && data.message) || "ثبت درخواست انجام نشد. دوباره تلاش کنید."
                );
            }

            clearPending();

            if (options.auto) {
                showToast("✅ درخواست خرید شما با موفقیت ثبت شد.");
            } else {
                showSuccess();
            }
        } catch (error) {
            const message =
                error && error.message
                    ? error.message
                    : "ارتباط با سرور برقرار نشد. دوباره تلاش کنید.";
            if (options.auto) {
                showToast(message);
            } else {
                showAlert(message);
            }
        } finally {
            setBusy(false);
        }
    }

    function handleSubmit(event) {
        event.preventDefault();
        if (!activeInsurance) return;

        const phone = normalizePhone(phoneInput.value);
        if (!phone) {
            showAlert("شمارهٔ تماس باید با ۰۹ شروع شود و ۱۱ رقم باشد.");
            phoneInput.focus();
            return;
        }

        const payload = {
            type: activeInsurance.type,
            title: activeInsurance.title,
            path: activeInsurance.path,
            phone,
            note: noteInput.value.trim(),
        };

        if (!tokenIsValid(currentToken())) {
            storePending(payload);
            redirectToLogin();
            return;
        }

        submitRequest(payload);
    }

    /* ------------------------------------------------------------
       راه‌اندازی
       ------------------------------------------------------------ */
    function addRequestButton(insurance) {
        // بعضی صفحات دو ناحیهٔ دکمه دارند (بالای صفحه و انتهای محتوا)؛
        // روی هر دو دکمهٔ درخواست اضافه می‌شود.
        document.querySelectorAll(".pageActions").forEach((actions) => {
            if (actions.querySelector(".requestBuyBtn")) return;

            const button = document.createElement("button");
            button.type = "button";
            button.className = "hero-btn requestBuyBtn";
            button.innerHTML =
                '<i class="fa-solid fa-cart-shopping" aria-hidden="true"></i> 🛒 ثبت درخواست خرید';
            button.addEventListener("click", () => openModal(insurance));
            actions.appendChild(button);
        });
    }

    function maybeSubmitPending(insurance) {
        const pending = readPending();
        if (!pending) return;

        if (Date.now() - Number(pending.savedAt || 0) > PENDING_TTL) {
            clearPending();
            return;
        }

        // فقط در همان صفحه‌ای که درخواست شروع شده ادامه می‌دهیم.
        if (pending.path !== window.location.pathname) return;

        if (!tokenIsValid(currentToken())) {
            // کاربر هنوز وارد نشده؛ مودال را با اطلاعات قبلی باز می‌کنیم.
            openModal(insurance, pending);
            return;
        }

        submitRequest(
            {
                type: pending.type,
                title: pending.title,
                path: pending.path,
                phone: pending.phone,
                note: pending.note || "",
            },
            { auto: true }
        );
    }

    function init() {
        const insurance = detectInsurance();
        if (!insurance) return;

        addRequestButton(insurance);
        ensureModal();
        maybeSubmitPending(insurance);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
