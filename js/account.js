/* ============================================================
   حساب کاربری: ثبت‌نام، ورود، پروفایل شخصی و تغییر رمز
   ------------------------------------------------------------
   این فایل فقط در account.html استفاده می‌شود و با API پروژه
   (SinaInsurance.Api) صحبت می‌کند. توکن JWT در localStorage
   نگهداری می‌شود تا بعد از بستن مرورگر هم کاربر وارد بماند.
   ============================================================ */
(function () {
    "use strict";

    const API_BASE = String(
        (window.SINA_CONFIG && window.SINA_CONFIG.apiBaseUrl) || "http://localhost:5153"
    ).replace(/\/+$/, "");

    const TOKEN_KEY = "sina.auth.token";
    const USER_KEY = "sina.auth.user";

    /* ------------------------------------------------------------
       ذخیره‌سازی امن localStorage (اگر مرورگر اجازه ندهد خطا ندهد)
       ------------------------------------------------------------ */
    const storage = {
        get(key) {
            try {
                return window.localStorage.getItem(key);
            } catch {
                return null;
            }
        },
        set(key, value) {
            try {
                window.localStorage.setItem(key, value);
            } catch {
                /* حالت خصوصی مرورگر؛ ورود فقط تا همین صفحه دوام دارد */
            }
        },
        remove(key) {
            try {
                window.localStorage.removeItem(key);
            } catch {
                /* نادیده گرفته می‌شود */
            }
        },
    };

    const session = {
        token: storage.get(TOKEN_KEY),
        user: readStoredUser(),
    };

    function readStoredUser() {
        const raw = storage.get(USER_KEY);
        if (!raw) return null;
        try {
            return JSON.parse(raw);
        } catch {
            return null;
        }
    }

    /* بعد از ورود/خروج، هدر سایت (نام و آواتار کاربر) را بدون رفرش به‌روز می‌کند. */
    function notifyAuthChanged() {
        try {
            window.dispatchEvent(new Event("sina:auth-changed"));
        } catch {
            /* نادیده گرفته می‌شود */
        }
    }

    /* ------------------------------------------------------------
       بازگشت به صفحهٔ قبلی پس از ورود (مثلاً ثبت درخواست خرید)
       ------------------------------------------------------------ */
    let redirectTarget = "";

    function resolveRedirectTarget() {
        let raw = "";
        try {
            raw = new URLSearchParams(window.location.search).get("redirect") || "";
        } catch {
            return "";
        }
        if (!raw) return "";

        try {
            const url = new URL(raw, window.location.href);
            if (url.origin !== window.location.origin) return "";
            if (/\/account\.html?$/i.test(url.pathname)) return "";
            if (url.href === window.location.href) return "";
            return url.href;
        } catch {
            return "";
        }
    }

    function redirectIfNeeded() {
        if (!redirectTarget || !session.token) return;
        const target = redirectTarget;
        redirectTarget = "";
        window.setTimeout(() => {
            window.location.assign(target);
        }, 300);
    }

    /* ------------------------------------------------------------
       ابزارهای کوچک
       ------------------------------------------------------------ */
    const $ = (selector, root = document) => root.querySelector(selector);
    const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

    const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
    const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

    function toEnglishDigits(value) {
        return String(value ?? "").replace(/[۰-۹٠-٩]/g, (character) => {
            const persianIndex = PERSIAN_DIGITS.indexOf(character);
            if (persianIndex !== -1) return String(persianIndex);
            return String(ARABIC_DIGITS.indexOf(character));
        });
    }

    function formatDate(value) {
        if (!value) return "—";
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return "—";
        try {
            return new Intl.DateTimeFormat("fa-IR", {
                year: "numeric",
                month: "long",
                day: "numeric",
            }).format(date);
        } catch {
            return date.toLocaleDateString("fa-IR");
        }
    }

    function initialsOf(fullName) {
        const parts = String(fullName || "")
            .trim()
            .split(/\s+/)
            .filter(Boolean);
        const first = parts[0] ? parts[0][0] : "";
        const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
        return (first + last) || "؟";
    }

    function faNumber(value, pad = 0) {
        const number = Number(value);
        const safe = Number.isFinite(number) ? number : 0;
        try {
            return safe.toLocaleString("fa-IR", {
                useGrouping: false,
                minimumIntegerDigits: pad > 0 ? pad : 1,
            });
        } catch {
            return String(safe).padStart(pad > 0 ? pad : 1, "0");
        }
    }

    function assetUrl(path) {
        if (!path) return "";
        if (/^https?:\/\//i.test(path)) return path;
        return API_BASE + (path.startsWith("/") ? path : "/" + path);
    }

    function formatDateTime(value) {
        if (!value) return "—";
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return "—";
        try {
            return new Intl.DateTimeFormat("fa-IR", {
                dateStyle: "medium",
                timeStyle: "short",
            }).format(date);
        } catch {
            return date.toLocaleString("fa-IR");
        }
    }

    /* ------------------------------------------------------------
       شمارش معکوس اعتبار بیمه‌نامه
       ------------------------------------------------------------ */
    let policyTimer = null;
    let policyTarget = null;

    function stopPolicyTimer() {
        if (policyTimer) {
            window.clearInterval(policyTimer);
            policyTimer = null;
        }
        policyTarget = null;
    }

    function updatePolicyCountdown() {
        if (!elements.policyCountdown || !policyTarget) return;

        const diff = policyTarget.getTime() - Date.now();
        const expired = diff <= 0;
        const abs = Math.abs(diff);

        const days = Math.floor(abs / 86400000);
        const hours = Math.floor((abs % 86400000) / 3600000);
        const minutes = Math.floor((abs % 3600000) / 60000);
        const seconds = Math.floor((abs % 60000) / 1000);

        if (elements.policyCard) {
            elements.policyCard.classList.toggle("is-expired", expired);
            elements.policyCard.classList.toggle(
                "is-warning",
                !expired && diff <= 7 * 86400000
            );
        }

        if (expired) {
            elements.policyCountdown.innerHTML =
                '<span class="countdownState">منقضی شده</span>' +
                '<span class="countdownSub">' +
                faNumber(days) +
                " روز و " +
                faNumber(hours) +
                " ساعت پیش</span>";
            if (elements.policyMeterFill) {
                elements.policyMeterFill.style.width = "0%";
            }
            return;
        }

        elements.policyCountdown.innerHTML =
            '<span class="countdownValue" dir="ltr">' +
            faNumber(days) +
            ":" +
            faNumber(hours, 2) +
            ":" +
            faNumber(minutes, 2) +
            ":" +
            faNumber(seconds, 2) +
            "</span>" +
            '<span class="countdownSub" dir="ltr">روز : ساعت : دقیقه : ثانیه</span>';

        if (elements.policyMeterFill) {
            const year = 365 * 86400000;
            const percent = Math.min(100, Math.max(0, (diff / year) * 100));
            elements.policyMeterFill.style.width = percent.toFixed(1) + "%";
        }
    }

    function renderPolicy(policyExpiresAt) {
        stopPolicyTimer();

        if (!elements.policyCard) return;

        if (!policyExpiresAt) {
            elements.policyCard.hidden = true;
            return;
        }

        const date = new Date(policyExpiresAt);
        if (Number.isNaN(date.getTime())) {
            elements.policyCard.hidden = true;
            return;
        }

        policyTarget = date;
        elements.policyCard.hidden = false;
        if (elements.policyExpiryDate) {
            elements.policyExpiryDate.textContent = "تا " + formatDateTime(policyExpiresAt);
        }

        updatePolicyCountdown();
        policyTimer = window.setInterval(updatePolicyCountdown, 1000);
    }

    class ApiError extends Error {
        constructor(message, errors = [], status = 0) {
            super(message);
            this.name = "ApiError";
            this.errors = errors;
            this.status = status;
        }
    }

    function extractErrors(payload) {
        if (!payload) return [];
        if (Array.isArray(payload.errors)) {
            return payload.errors.filter((item) => typeof item === "string" && item.trim());
        }
        if (payload.errors && typeof payload.errors === "object") {
            return Object.values(payload.errors)
                .flat()
                .filter((item) => typeof item === "string" && item.trim());
        }
        return [];
    }

    async function request(path, options = {}) {
        const method = options.method || "GET";
        const useAuth = options.auth !== false;
        const isFormData = options.body instanceof FormData;
        const headers = { Accept: "application/json" };

        if (session.token && useAuth) {
            headers.Authorization = "Bearer " + session.token;
        }
        if (options.body !== undefined && !isFormData) {
            headers["Content-Type"] = "application/json";
        }

        let response;
        try {
            response = await fetch(API_BASE + path, {
                method,
                headers,
                body:
                    options.body === undefined
                        ? undefined
                        : isFormData
                          ? options.body
                          : JSON.stringify(options.body),
            });
        } catch {
            throw new ApiError(
                "اتصال به سرور برقرار نشد. مطمئن شوید API پروژه اجرا شده است.",
                [],
                0
            );
        }

        const raw = await response.text();
        let payload = null;
        if (raw) {
            try {
                payload = JSON.parse(raw);
            } catch {
                payload = null;
            }
        }

        if (!response.ok) {
            const message =
                (payload && (payload.message || payload.title)) ||
                (response.status === 401
                    ? "شماره موبایل یا رمز عبور اشتباه است."
                    : "درخواست انجام نشد. لطفاً دوباره تلاش کنید.");
            throw new ApiError(message, extractErrors(payload), response.status);
        }

        return payload;
    }

    /* ------------------------------------------------------------
       مدیریت نشست
       ------------------------------------------------------------ */
    function saveSession(payload) {
        session.token = payload.token || "";
        session.user = payload.user || null;

        if (session.token) storage.set(TOKEN_KEY, session.token);
        if (session.user) storage.set(USER_KEY, JSON.stringify(session.user));
        notifyAuthChanged();
    }

    function saveUser(user) {
        session.user = user;
        if (user) storage.set(USER_KEY, JSON.stringify(user));
        notifyAuthChanged();
    }

    function clearSession() {
        session.token = null;
        session.user = null;
        storage.remove(TOKEN_KEY);
        storage.remove(USER_KEY);
        notifyAuthChanged();
    }

    /* ------------------------------------------------------------
       نمایش پیام‌ها
       ------------------------------------------------------------ */
    function showAlert(container, type, message, errors = []) {
        if (!container) return;

        container.hidden = false;
        container.className = "formAlert " + type;
        container.textContent = "";

        const paragraph = document.createElement("p");
        paragraph.textContent = message;
        container.appendChild(paragraph);

        const list = (errors || []).filter(
            (item) => typeof item === "string" && item.trim() !== ""
        );
        if (list.length > 0) {
            const ul = document.createElement("ul");
            list.forEach((item) => {
                const li = document.createElement("li");
                li.textContent = item;
                ul.appendChild(li);
            });
            container.appendChild(ul);
        }
    }

    function hideAlert(container) {
        if (!container) return;
        container.hidden = true;
        container.textContent = "";
        container.className = "formAlert";
    }

    function setLoading(button, loading) {
        if (!button) return;
        button.disabled = loading;
        button.classList.toggle("is-loading", loading);
    }

    /* ------------------------------------------------------------
       عناصر صفحه
       ------------------------------------------------------------ */
    const elements = {
        authSection: $("#authSection"),
        profileSection: $("#profileSection"),
        authAlert: $("#authAlert"),
        profileAlert: $("#profileAlert"),
        passwordAlert: $("#passwordAlert"),
        loginForm: $("#loginPanel"),
        registerForm: $("#registerPanel"),
        forgotPanel: $("#forgotPanel"),
        resetPanel: $("#resetPanel"),
        forgotForm: $("#forgotForm"),
        resetForm: $("#resetForm"),
        forgotAlert: $("#forgotAlert"),
        resetAlert: $("#resetAlert"),
        forgotIdentifier: $("#forgotIdentifier"),
        resetIdentifier: $("#resetIdentifier"),
        resetToken: $("#resetToken"),
        profileForm: $("#profileForm"),
        passwordForm: $("#passwordForm"),
        logoutButton: $("#logoutButton"),
        authTabs: $$(".authTab[data-auth-tab]"),
        profileAvatar: $("#profileAvatar"),
        profileName: $("#profileTitle"),
        profileRole: $("#profileRole"),
        profilePhone: $("#profilePhone"),
        profileEmail: $("#profileEmail"),
        profileCreatedAt: $("#profileCreatedAt"),
        avatarInput: $("#avatarInput"),
        avatarRemoveButton: $("#avatarRemoveButton"),
        avatarAlert: $("#avatarAlert"),
        adminPanelLink: $("#adminPanelLink"),
        policyCard: $("#policyCard"),
        policyExpiryDate: $("#policyExpiryDate"),
        policyCountdown: $("#policyCountdown"),
        policyMeterFill: $("#policyMeterFill"),
        profileFullName: $("#profileFullName"),
        profilePhoneInput: $("#profilePhoneInput"),
        profileEmailInput: $("#profileEmailInput"),
        profileNationalCode: $("#profileNationalCode"),
        profileAddress: $("#profileAddress"),
        loginPhone: $("#loginPhone"),
        loginPassword: $("#loginPassword"),
        registerFullName: $("#registerFullName"),
        registerPhone: $("#registerPhone"),
        registerEmail: $("#registerEmail"),
        registerPassword: $("#registerPassword"),
        registerConfirmPassword: $("#registerConfirmPassword"),
        registerNationalCode: $("#registerNationalCode"),
        currentPassword: $("#currentPassword"),
        newPassword: $("#newPassword"),
        confirmNewPassword: $("#confirmNewPassword"),
    };

    /* ------------------------------------------------------------
       تب‌های ورود / ثبت‌نام
       ------------------------------------------------------------ */
    function showAuthPanel(panel) {
        const isLogin = panel === "login";
        const isRegister = panel === "register";
        const isForgot = panel === "forgot";
        const isReset = panel === "reset";

        const activeTab = isRegister ? "register" : "login";
        elements.authTabs.forEach((button) => {
            const active = button.dataset.authTab === activeTab;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-selected", active ? "true" : "false");
        });

        if (elements.loginForm) elements.loginForm.hidden = !isLogin;
        if (elements.registerForm) elements.registerForm.hidden = !isRegister;
        if (elements.forgotPanel) elements.forgotPanel.hidden = !isForgot;
        if (elements.resetPanel) elements.resetPanel.hidden = !isReset;

        hideAlert(elements.authAlert);
        hideAlert(elements.forgotAlert);
        hideAlert(elements.resetAlert);
    }

    function setAuthTab(tab, focus = false) {
        showAuthPanel(tab === "register" ? "register" : "login");

        if (focus) {
            const firstInput = tab === "register"
                ? elements.registerFullName
                : elements.loginPhone;
            if (firstInput) firstInput.focus();
        }
    }

    function showAuth(tab) {
        stopPolicyTimer();
        if (elements.authSection) elements.authSection.hidden = false;
        if (elements.profileSection) elements.profileSection.hidden = true;
        showAuthPanel(tab || "login");
    }

    function showForgot() {
        showAuth("login");
        showAuthPanel("forgot");
        if (elements.forgotIdentifier) elements.forgotIdentifier.focus();
    }

    function showReset(identifier, token) {
        showAuth("login");
        showAuthPanel("reset");
        if (elements.resetIdentifier) elements.resetIdentifier.value = identifier || "";
        if (elements.resetToken) elements.resetToken.value = token || "";
        if (elements.resetIdentifier) elements.resetIdentifier.focus();
    }

    /* اگر کاربر از لینک ایمیل بازنشانی آمده باشد، پنل بازنشانی را باز می‌کند. */
    function applyResetHash() {
        const hash = window.location.hash || "";
        if (!hash) return false;
        const params = new URLSearchParams(hash.replace(/^#/, ""));
        const token = params.get("token");
        if (params.get("reset") !== "1" && !token) return false;
        showReset(params.get("id") || "", token || "");
        return true;
    }

    /* ------------------------------------------------------------
       نمایش پروفایل
       ------------------------------------------------------------ */
    function fillProfile(user) {
        if (!user) return;

        const roles = Array.isArray(user.roles) ? user.roles : [];
        const isAdmin = roles.some(
            (role) => String(role).toLowerCase() === "admin"
        );

        if (elements.profileAvatar) {
            const avatarUrl = assetUrl(user.avatarUrl);
            if (avatarUrl) {
                elements.profileAvatar.style.backgroundImage = 'url("' + avatarUrl + '")';
                elements.profileAvatar.textContent = "";
                elements.profileAvatar.classList.add("hasImage");
            } else {
                elements.profileAvatar.style.backgroundImage = "";
                elements.profileAvatar.textContent = initialsOf(user.fullName);
                elements.profileAvatar.classList.remove("hasImage");
            }
        }

        if (elements.avatarRemoveButton) {
            elements.avatarRemoveButton.hidden = !user.avatarUrl;
        }

        if (elements.profileName) {
            elements.profileName.textContent = user.fullName || "پروفایل من";
        }
        if (elements.profileRole) {
            elements.profileRole.textContent = isAdmin ? "مدیر سیستم" : "کاربر بیمه سینا";
        }
        if (elements.adminPanelLink) {
            elements.adminPanelLink.hidden = !isAdmin;
        }
        if (elements.profilePhone) {
            elements.profilePhone.textContent = user.phoneNumber || "—";
        }
        if (elements.profileEmail) {
            elements.profileEmail.textContent = user.email || "ثبت نشده";
        }
        if (elements.profileCreatedAt) {
            elements.profileCreatedAt.textContent = formatDate(user.createdAt);
        }

        if (elements.profileFullName) elements.profileFullName.value = user.fullName || "";
        if (elements.profilePhoneInput) elements.profilePhoneInput.value = user.phoneNumber || "";
        if (elements.profileEmailInput) elements.profileEmailInput.value = user.email || "";
        if (elements.profileNationalCode) {
            elements.profileNationalCode.value = user.nationalCode || "";
        }
        if (elements.profileAddress) elements.profileAddress.value = user.address || "";

        renderPolicy(user.policyExpiresAt);
    }

    function showProfile(user, successMessage, scrollToProfile = true) {
        if (elements.authSection) elements.authSection.hidden = true;
        if (elements.profileSection) elements.profileSection.hidden = false;

        fillProfile(user);
        hideAlert(elements.authAlert);
        hideAlert(elements.passwordAlert);

        if (successMessage) {
            showAlert(elements.profileAlert, "success", successMessage);
        } else {
            hideAlert(elements.profileAlert);
        }

        if (scrollToProfile && elements.profileSection) {
            elements.profileSection.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    }

    function handleSessionExpired() {
        clearSession();
        showAuth("login");
        showAlert(
            elements.authAlert,
            "info",
            "نشست شما منقضی شده است. لطفاً دوباره وارد شوید."
        );
    }

    /* ------------------------------------------------------------
       اعتبارسنجی و ارسال فرم‌ها
       ------------------------------------------------------------ */
    function readField(formData, name) {
        return String(formData.get(name) || "").trim();
    }

    async function handleRegister(event) {
        event.preventDefault();

        const form = elements.registerForm;
        if (!form || !form.reportValidity()) return;

        const formData = new FormData(form);
        const fullName = readField(formData, "fullName");
        const phoneNumber = toEnglishDigits(readField(formData, "phoneNumber"));
        const email = readField(formData, "email");
        const password = String(formData.get("password") || "");
        const confirmPassword = String(formData.get("confirmPassword") || "");
        const nationalCode = toEnglishDigits(readField(formData, "nationalCode"));

        hideAlert(elements.authAlert);

        if (!/^09\d{9}$/.test(phoneNumber)) {
            showAlert(
                elements.authAlert,
                "error",
                "شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد."
            );
            return;
        }
        if (password !== confirmPassword) {
            showAlert(
                elements.authAlert,
                "error",
                "رمز عبور و تکرار آن یکسان نیستند."
            );
            return;
        }
        if (nationalCode && !/^\d{10}$/.test(nationalCode)) {
            showAlert(elements.authAlert, "error", "کد ملی باید ۱۰ رقم باشد.");
            return;
        }

        const button = $(".accountSubmit", form);
        setLoading(button, true);

        try {
            const payload = await request("/api/auth/register", {
                method: "POST",
                auth: false,
                body: {
                    fullName,
                    phoneNumber,
                    email,
                    password,
                    confirmPassword,
                    nationalCode: nationalCode || null,
                },
            });

            saveSession(payload);
            form.reset();
            showProfile(
                payload.user,
                "ثبت‌نام با موفقیت انجام شد. به حساب کاربری خود خوش آمدید."
            );
            redirectIfNeeded();
        } catch (error) {
            showAlert(
                elements.authAlert,
                "error",
                error.message || "ثبت‌نام انجام نشد.",
                error.errors
            );
        } finally {
            setLoading(button, false);
        }
    }

    async function handleLogin(event) {
        event.preventDefault();

        const form = elements.loginForm;
        if (!form || !form.reportValidity()) return;

        const formData = new FormData(form);
        const identifier = toEnglishDigits(readField(formData, "phoneNumber")).trim();
        const password = String(formData.get("password") || "");

        hideAlert(elements.authAlert);

        // اگر فقط رقم وارد شده باشد، باید شماره موبایل معتبر باشد؛
        // در غیر این صورت آن را نام کاربری (مثل s.torabi) در نظر می‌گیریم.
        if (/^\d+$/.test(identifier)) {
            if (!/^09\d{9}$/.test(identifier)) {
                showAlert(
                    elements.authAlert,
                    "error",
                    "شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد."
                );
                return;
            }
        } else if (identifier.length < 3) {
            showAlert(
                elements.authAlert,
                "error",
                "نام کاربری یا شماره موبایل را درست وارد کنید."
            );
            return;
        }

        const button = $(".accountSubmit", form);
        setLoading(button, true);

        try {
            const payload = await request("/api/auth/login", {
                method: "POST",
                auth: false,
                body: { phoneNumber: identifier, password },
            });

            saveSession(payload);
            form.reset();
            showProfile(
                payload.user,
                "خوش آمدید! اطلاعات پروفایل شما بارگذاری شد."
            );
            redirectIfNeeded();
        } catch (error) {
            showAlert(
                elements.authAlert,
                "error",
                error.message || "ورود انجام نشد.",
                error.errors
            );
        } finally {
            setLoading(button, false);
        }
    }

    async function handleProfileUpdate(event) {
        event.preventDefault();

        const form = elements.profileForm;
        if (!form || !form.reportValidity()) return;

        const formData = new FormData(form);
        const fullName = readField(formData, "fullName");
        const email = readField(formData, "email");
        const nationalCode = toEnglishDigits(readField(formData, "nationalCode"));
        const address = readField(formData, "address");

        hideAlert(elements.profileAlert);

        if (nationalCode && !/^\d{10}$/.test(nationalCode)) {
            showAlert(elements.profileAlert, "error", "کد ملی باید ۱۰ رقم باشد.");
            return;
        }

        const button = $(".accountSubmit", form);
        setLoading(button, true);

        try {
            const updated = await request("/api/profile", {
                method: "PUT",
                body: {
                    fullName,
                    email,
                    nationalCode: nationalCode || null,
                    address: address || null,
                },
            });

            saveUser(updated);
            fillProfile(updated);
            showAlert(
                elements.profileAlert,
                "success",
                "اطلاعات پروفایل با موفقیت ذخیره شد."
            );
        } catch (error) {
            if (error.status === 401) {
                handleSessionExpired();
                return;
            }
            showAlert(
                elements.profileAlert,
                "error",
                error.message || "ذخیرهٔ اطلاعات انجام نشد.",
                error.errors
            );
        } finally {
            setLoading(button, false);
        }
    }

    async function handleAvatarSelected(event) {
        const input = event.target;
        const file = input.files && input.files[0];

        if (!file) return;

        hideAlert(elements.avatarAlert);

        const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
        if (!allowedTypes.includes(file.type)) {
            showAlert(
                elements.avatarAlert,
                "error",
                "فقط عکس با فرمت JPG، PNG، WEBP یا GIF مجاز است."
            );
            input.value = "";
            return;
        }

        if (file.size > 2 * 1024 * 1024) {
            showAlert(elements.avatarAlert, "error", "حجم عکس نباید بیشتر از ۲ مگابایت باشد.");
            input.value = "";
            return;
        }

        const formData = new FormData();
        formData.append("file", file);

        try {
            const updated = await request("/api/profile/avatar", {
                method: "POST",
                body: formData,
            });

            saveUser(updated);
            fillProfile(updated);
            showAlert(
                elements.avatarAlert,
                "success",
                "عکس پروفایل با موفقیت به‌روزرسانی شد."
            );
        } catch (error) {
            if (error.status === 401) {
                handleSessionExpired();
                return;
            }
            showAlert(
                elements.avatarAlert,
                "error",
                error.message || "بارگذاری عکس انجام نشد.",
                error.errors
            );
        } finally {
            input.value = "";
        }
    }

    async function handleAvatarRemove() {
        if (!window.confirm("عکس پروفایل حذف شود؟")) return;

        hideAlert(elements.avatarAlert);

        try {
            const updated = await request("/api/profile/avatar", {
                method: "DELETE",
            });

            saveUser(updated);
            fillProfile(updated);
            showAlert(elements.avatarAlert, "success", "عکس پروفایل حذف شد.");
        } catch (error) {
            if (error.status === 401) {
                handleSessionExpired();
                return;
            }
            showAlert(
                elements.avatarAlert,
                "error",
                error.message || "حذف عکس انجام نشد.",
                error.errors
            );
        }
    }

    async function handlePasswordChange(event) {
        event.preventDefault();

        const form = elements.passwordForm;
        if (!form || !form.reportValidity()) return;

        const formData = new FormData(form);
        const currentPassword = String(formData.get("currentPassword") || "");
        const newPassword = String(formData.get("newPassword") || "");
        const confirmNewPassword = String(formData.get("confirmNewPassword") || "");

        hideAlert(elements.passwordAlert);

        if (newPassword !== confirmNewPassword) {
            showAlert(
                elements.passwordAlert,
                "error",
                "رمز عبور جدید و تکرار آن یکسان نیستند."
            );
            return;
        }

        const button = $(".accountSubmit", form);
        setLoading(button, true);

        try {
            await request("/api/auth/change-password", {
                method: "POST",
                body: {
                    currentPassword,
                    newPassword,
                    confirmNewPassword,
                },
            });

            form.reset();
            showAlert(
                elements.passwordAlert,
                "success",
                "رمز عبور با موفقیت تغییر کرد."
            );
        } catch (error) {
            if (error.status === 401) {
                handleSessionExpired();
                return;
            }
            showAlert(
                elements.passwordAlert,
                "error",
                error.message || "تغییر رمز عبور انجام نشد.",
                error.errors
            );
        } finally {
            setLoading(button, false);
        }
    }

    /* ------------------------------------------------------------
       فراموشی و بازنشانی رمز عبور
       ------------------------------------------------------------ */
    async function handleForgot(event) {
        event.preventDefault();

        const form = elements.forgotForm;
        if (!form || !form.reportValidity()) return;

        const identifier = toEnglishDigits(readField(new FormData(form), "identifier"));
        hideAlert(elements.forgotAlert);

        if (!identifier) {
            showAlert(elements.forgotAlert, "error", "📩 شماره موبایل یا ایمیل را وارد کنید.");
            return;
        }

        const button = $(".accountSubmit", form);
        setLoading(button, true);

        try {
            const data = await request("/api/auth/forgot-password", {
                method: "POST",
                auth: false,
                body: { identifier },
            });

            // در حالت توسعه توکن در پاسخ می‌آید؛ مستقیم به پنل بازنشانی می‌رویم.
            if (data && data.resetToken) {
                showReset(identifier, data.resetToken);
                showAlert(
                    elements.resetAlert,
                    "info",
                    "🧪 در حالت توسعه، توکن به‌صورت خودکار پر شد؛ رمز جدید را وارد کنید."
                );
            } else {
                showAlert(
                    elements.forgotAlert,
                    "success",
                    (data && data.message) || "📧 لینک بازنشانی رمز ارسال شد."
                );
            }
        } catch (error) {
            showAlert(
                elements.forgotAlert,
                "error",
                error.message || "ارسال لینک بازنشانی انجام نشد.",
                error.errors
            );
        } finally {
            setLoading(button, false);
        }
    }

    async function handleReset(event) {
        event.preventDefault();

        const form = elements.resetForm;
        if (!form || !form.reportValidity()) return;

        const formData = new FormData(form);
        const identifier = toEnglishDigits(readField(formData, "identifier"));
        const token = String(formData.get("token") || "").trim();
        const newPassword = String(formData.get("newPassword") || "");
        const confirmNewPassword = String(formData.get("confirmNewPassword") || "");

        hideAlert(elements.resetAlert);

        if (!token) {
            showAlert(elements.resetAlert, "error", "🔑 توکن بازنشانی را وارد کنید.");
            return;
        }
        if (newPassword !== confirmNewPassword) {
            showAlert(elements.resetAlert, "error", "رمز عبور جدید و تکرار آن یکسان نیستند.");
            return;
        }

        const button = $(".accountSubmit", form);
        setLoading(button, true);

        try {
            await request("/api/auth/reset-password", {
                method: "POST",
                auth: false,
                body: { identifier, token, newPassword, confirmNewPassword },
            });

            form.reset();
            showAuth("login");
            showAlert(
                elements.authAlert,
                "success",
                "✅ رمز عبور با موفقیت تغییر کرد. اکنون با رمز جدید وارد شوید."
            );
        } catch (error) {
            showAlert(
                elements.resetAlert,
                "error",
                error.message || "بازنشانی رمز عبور انجام نشد.",
                error.errors
            );
        } finally {
            setLoading(button, false);
        }
    }

    /* ------------------------------------------------------------
       اتصال رویدادها
       ------------------------------------------------------------ */
    function bindEvents() {
        $$("[data-auth-tab]").forEach((button) => {
            button.addEventListener("click", () => {
                setAuthTab(button.dataset.authTab, true);
            });
        });

        $$("[data-auth-forgot]").forEach((button) => {
            button.addEventListener("click", showForgot);
        });
        $$("[data-auth-back]").forEach((button) => {
            button.addEventListener("click", () => showAuth("login"));
        });
        if (elements.forgotForm) {
            elements.forgotForm.addEventListener("submit", handleForgot);
        }
        if (elements.resetForm) {
            elements.resetForm.addEventListener("submit", handleReset);
        }

        if (elements.loginForm) {
            elements.loginForm.addEventListener("submit", handleLogin);
        }
        if (elements.registerForm) {
            elements.registerForm.addEventListener("submit", handleRegister);
        }
        if (elements.profileForm) {
            elements.profileForm.addEventListener("submit", handleProfileUpdate);
        }
        if (elements.avatarInput) {
            elements.avatarInput.addEventListener("change", handleAvatarSelected);
        }
        if (elements.avatarRemoveButton) {
            elements.avatarRemoveButton.addEventListener("click", handleAvatarRemove);
        }
        if (elements.passwordForm) {
            elements.passwordForm.addEventListener("submit", handlePasswordChange);
        }

        if (elements.logoutButton) {
            elements.logoutButton.addEventListener("click", () => {
                clearSession();
                showAuth("login");
                showAlert(
                    elements.authAlert,
                    "info",
                    "از حساب کاربری خود خارج شدید."
                );
            });
        }

        // دکمه‌های چشم: نمایش یا مخفی کردن رمز
        $$("[data-toggle-password]").forEach((button) => {
            button.addEventListener("click", () => {
                const input = document.getElementById(button.dataset.togglePassword);
                if (!input) return;

                const shouldShow = input.type === "password";
                input.type = shouldShow ? "text" : "password";
                button.setAttribute(
                    "aria-label",
                    shouldShow ? "مخفی کردن رمز عبور" : "نمایش رمز عبور"
                );

                const icon = $("i", button);
                if (icon) {
                    icon.className = shouldShow
                        ? "fa-solid fa-eye-slash"
                        : "fa-solid fa-eye";
                }
            });
        });

        // فیلدهای عددی: تبدیل خودکار اعداد فارسی/عربی به انگلیسی
        $$('input[inputmode="numeric"]').forEach((input) => {
            input.addEventListener("input", () => {
                const normalized = toEnglishDigits(input.value).replace(/\D/g, "");
                if (input.value !== normalized) {
                    input.value = normalized;
                }
            });
        });
    }

    /* ------------------------------------------------------------
       راه‌اندازی
       ------------------------------------------------------------ */
    async function init() {
        // اگر این فایل اشتباهاً در صفحه‌ای بدون فرم حساب بارگذاری شد، کاری نکن
        if (!elements.authSection) return;

        bindEvents();

        const initialTab = window.location.hash === "#register" ? "register" : "login";
        redirectTarget = resolveRedirectTarget();

        // اگر از لینک ایمیل بازنشانی آمده‌ایم، همان پنل بازنشانی باز شود.
        if (applyResetHash()) return;

        if (!session.token) {
            showAuth(initialTab);
            if (redirectTarget) {
                showAlert(
                    elements.authAlert,
                    "info",
                    "برای ادامه، وارد حساب کاربری خود شوید."
                );
            }
            return;
        }

        // اگر اطلاعات ذخیره‌شده داریم، فوراً نشان می‌دهیم و در پس‌زمینه تازه‌سازی می‌کنیم
        if (session.user) {
            showProfile(session.user, null, false);
        }

        try {
            const profile = await request("/api/profile");
            saveUser(profile);
            showProfile(profile, null, false);
            redirectIfNeeded();
        } catch (error) {
            if (error.status === 401 || error.status === 404) {
                clearSession();
                showAuth("login");
                showAlert(
                    elements.authAlert,
                    "info",
                    "نشست شما منقضی شده است. لطفاً دوباره وارد شوید."
                );
            } else if (!session.user) {
                showAuth("login");
                showAlert(
                    elements.authAlert,
                    "error",
                    error.message || "دریافت اطلاعات پروفایل انجام نشد.",
                    error.errors
                );
            } else {
                // API در دسترس نیست؛ اطلاعات ذخیره‌شدهٔ قبلی را با یک هشدار نشان می‌دهیم
                showAlert(
                    elements.profileAlert,
                    "error",
                    "ارتباط با سرور برقرار نشد؛ اطلاعات ذخیره‌شدهٔ همین دستگاه نمایش داده می‌شود."
                );
            }
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
