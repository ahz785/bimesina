/* ============================================================
   پنل مدیریت کاربران
   ------------------------------------------------------------
   این صفحه فقط برای کاربران دارای نقش Admin است. توکن از همان
   کلیدهای localStorage صفحهٔ حساب کاربری خوانده می‌شود.
   ============================================================ */
(function () {
    "use strict";

    const API_BASE = String(
        (window.SINA_CONFIG && window.SINA_CONFIG.apiBaseUrl) || "http://localhost:5153"
    ).replace(/\/+$/, "");

    const TOKEN_KEY = "sina.auth.token";
    const USER_KEY = "sina.auth.user";

    const storage = {
        get(key) {
            try {
                return window.localStorage.getItem(key);
            } catch {
                return null;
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

    const state = {
        token: storage.get(TOKEN_KEY),
        profile: null,
        activeTab: "users",
        users: [],
        page: 1,
        pageSize: 20,
        totalPages: 1,
        total: 0,
        search: "",
        status: "",
        requests: [],
        requestPage: 1,
        requestPageSize: 20,
        requestTotalPages: 1,
        requestTotal: 0,
        requestSearch: "",
        requestStatus: "",
        requestsLoaded: false,
        tickets: [],
        ticketStatus: "",
        ticketSearch: "",
        ticketsLoaded: false,
        ticketTotal: 0,
        ticketSearchTimer: null,
        tickTimer: null,
        searchTimer: null,
        requestSearchTimer: null,
    };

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

    function formatDate(value) {
        if (!value) return "—";
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return "—";
        try {
            return new Intl.DateTimeFormat("fa-IR", {
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
            }).format(date);
        } catch {
            return date.toLocaleDateString("fa-IR");
        }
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

    function toLocalInputValue(date) {
        const pad = (n) => String(n).padStart(2, "0");
        return (
            date.getFullYear() +
            "-" +
            pad(date.getMonth() + 1) +
            "-" +
            pad(date.getDate()) +
            "T" +
            pad(date.getHours()) +
            ":" +
            pad(date.getMinutes())
        );
    }

    function absoluteAssetUrl(path) {
        if (!path) return "";
        if (/^https?:\/\//i.test(path)) return path;
        return API_BASE + (path.startsWith("/") ? path : "/" + path);
    }

    function initialsOf(fullName) {
        const parts = String(fullName || "")
            .trim()
            .split(/\s+/)
            .filter(Boolean);
        const first = parts[0] ? parts[0][0] : "";
        const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
        return first + last || "؟";
    }

    function isAdminUser(user) {
        return (user.roles || []).some(
            (role) => String(role).toLowerCase() === "admin"
        );
    }

    /* ------------------------------------------------------------
       درخواست به API
       ------------------------------------------------------------ */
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
            return payload.errors.filter(
                (item) => typeof item === "string" && item.trim()
            );
        }
        if (payload.errors && typeof payload.errors === "object") {
            return Object.values(payload.errors)
                .flat()
                .filter((item) => typeof item === "string" && item.trim());
        }
        return [];
    }

    async function request(path, options = {}) {
        const headers = { Accept: "application/json" };
        if (state.token) headers.Authorization = "Bearer " + state.token;
        if (options.body !== undefined) {
            headers["Content-Type"] = "application/json";
        }

        let response;
        try {
            response = await fetch(API_BASE + path, {
                method: options.method || "GET",
                headers,
                body:
                    options.body === undefined
                        ? undefined
                        : JSON.stringify(options.body),
            });
        } catch {
            throw new ApiError(
                "اتصال به سرور برقرار نشد. مطمئن شوید API اجرا شده است."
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
            throw new ApiError(
                (payload && (payload.message || payload.title)) ||
                    "درخواست انجام نشد. لطفاً دوباره تلاش کنید.",
                extractErrors(payload),
                response.status
            );
        }

        return payload;
    }

    /* ------------------------------------------------------------
       عناصر صفحه
       ------------------------------------------------------------ */
    const elements = {
        gate: $("#adminGate"),
        gateTitle: $("#gateTitle"),
        gateMessage: $("#gateMessage"),
        app: $("#adminApp"),
        alert: $("#adminAlert"),
        searchInput: $("#searchInput"),
        statusFilter: $("#statusFilter"),
        pageSizeSelect: $("#pageSizeSelect"),
        tableBody: $("#usersTableBody"),
        tableEmpty: $("#tableEmpty"),
        tableLoading: $("#tableLoading"),
        pageInfo: $("#pageInfo"),
        prevPage: $("#prevPage"),
        nextPage: $("#nextPage"),
        refreshButton: $("#refreshButton"),
        logoutButton: $("#adminLogoutButton"),
        statTotal: $("#statTotal"),
        statActive: $("#statActive"),
        statInactive: $("#statInactive"),
        statExpiring: $("#statExpiring"),
        statExpired: $("#statExpired"),
        statAdmins: $("#statAdmins"),
        statRequests: $("#statRequests"),
        statNewRequests: $("#statNewRequests"),
        requestTabBadge: $("#requestTabBadge"),
        usersPanel: $("#usersPanel"),
        requestsPanel: $("#requestsPanel"),
        requestAlert: $("#requestAlert"),
        requestSearchInput: $("#requestSearchInput"),
        requestStatusFilter: $("#requestStatusFilter"),
        requestPageSizeSelect: $("#requestPageSizeSelect"),
        requestsTableBody: $("#requestsTableBody"),
        requestsEmpty: $("#requestsEmpty"),
        requestsLoading: $("#requestsLoading"),
        requestPageInfo: $("#requestPageInfo"),
        requestPrevPage: $("#requestPrevPage"),
        requestNextPage: $("#requestNextPage"),
        ticketsPanel: $("#ticketsPanel"),
        ticketAlert: $("#ticketAlert"),
        ticketSearchInput: $("#ticketSearchInput"),
        ticketStatusFilter: $("#ticketStatusFilter"),
        ticketsTableBody: $("#ticketsTableBody"),
        ticketsEmpty: $("#ticketsEmpty"),
        ticketsLoading: $("#ticketsLoading"),
        ticketTabBadge: $("#ticketTabBadge"),
        editModal: $("#editModal"),
        editForm: $("#editForm"),
        editAlert: $("#editAlert"),
        editSubtitle: $("#editModalSubtitle"),
        editUserId: $("#editUserId"),
        editFullName: $("#editFullName"),
        editPhone: $("#editPhone"),
        editEmail: $("#editEmail"),
        editNationalCode: $("#editNationalCode"),
        editAddress: $("#editAddress"),
        editPassword: $("#editPassword"),
        policyModal: $("#policyModal"),
        policyForm: $("#policyForm"),
        policyAlert: $("#policyAlert"),
        policySubtitle: $("#policyModalSubtitle"),
        policyUserId: $("#policyUserId"),
        policyDate: $("#policyDate"),
    };

    /* ------------------------------------------------------------
       پیام‌ها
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
            (item) => typeof item === "string" && item.trim()
        );
        if (list.length) {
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

    function showGate(message) {
        if (elements.gate) elements.gate.hidden = false;
        if (elements.app) elements.app.hidden = true;
        if (elements.gateMessage && message) {
            elements.gateMessage.textContent = message;
        }
    }

    function showApp() {
        if (elements.gate) elements.gate.hidden = true;
        if (elements.app) elements.app.hidden = false;
    }

    /* ------------------------------------------------------------
       شمارش معکوس
       ------------------------------------------------------------ */
    function countdownParts(expiresAt) {
        if (!expiresAt) return null;
        const target = new Date(expiresAt);
        if (Number.isNaN(target.getTime())) return null;

        const diff = target.getTime() - Date.now();
        const expired = diff <= 0;
        const abs = Math.abs(diff);

        return {
            expired,
            warning: !expired && diff <= 7 * 86400000,
            days: Math.floor(abs / 86400000),
            hours: Math.floor((abs % 86400000) / 3600000),
            minutes: Math.floor((abs % 3600000) / 60000),
            seconds: Math.floor((abs % 60000) / 1000),
        };
    }

    function shortCountdown(expiresAt) {
        const parts = countdownParts(expiresAt);
        if (!parts) {
            return { text: "تعیین نشده", className: "none" };
        }

        if (parts.expired) {
            return {
                text: parts.days > 0 ? faNumber(parts.days) + " روز پیش" : "همین حالا",
                className: "expired",
            };
        }

        return {
            text:
                faNumber(parts.days) +
                " روز و " +
                faNumber(parts.hours, 2) +
                ":" +
                faNumber(parts.minutes, 2) +
                ":" +
                faNumber(parts.seconds, 2),
            className: parts.warning ? "warning" : "",
        };
    }

    function updateRowCountdowns() {
        $$("span[data-expires]", elements.tableBody).forEach((span) => {
            const result = shortCountdown(span.dataset.expires);
            span.textContent = result.text;
            span.className = "policyCellCountdown " + result.className;
        });
    }

    /* ------------------------------------------------------------
       آمار
       ------------------------------------------------------------ */
    function fillStats(stats) {
        if (!stats) return;
        if (elements.statTotal) elements.statTotal.textContent = faNumber(stats.totalUsers);
        if (elements.statActive) elements.statActive.textContent = faNumber(stats.activeUsers);
        if (elements.statInactive) elements.statInactive.textContent = faNumber(stats.inactiveUsers);
        if (elements.statExpiring) elements.statExpiring.textContent = faNumber(stats.expiringSoonPolicies);
        if (elements.statExpired) elements.statExpired.textContent = faNumber(stats.expiredPolicies);
        if (elements.statAdmins) elements.statAdmins.textContent = faNumber(stats.adminUsers);
        if (elements.statRequests) elements.statRequests.textContent = faNumber(stats.totalRequests);
        if (elements.statNewRequests) elements.statNewRequests.textContent = faNumber(stats.newRequests);

        if (elements.requestTabBadge) {
            const newRequests = Number(stats.newRequests) || 0;
            elements.requestTabBadge.textContent = faNumber(newRequests);
            elements.requestTabBadge.hidden = newRequests === 0;
            elements.requestTabBadge.setAttribute(
                "aria-label",
                newRequests + " درخواست جدید"
            );
        }
    }

    async function loadStats() {
        try {
            const stats = await request("/api/admin/stats");
            fillStats(stats);
        } catch (error) {
            if (error.status === 401 || error.status === 403) {
                showGate("دسترسی مدیر تأیید نشد. لطفاً دوباره وارد شوید.");
            }
        }
    }

    /* ------------------------------------------------------------
       جدول کاربران
       ------------------------------------------------------------ */
    function makeCell(className = "") {
        const td = document.createElement("td");
        if (className) td.className = className;
        return td;
    }

    function createRow(user) {
        const tr = document.createElement("tr");
        if (!user.isActive) tr.classList.add("is-inactive");

        // ستون کاربر
        const userCell = makeCell();
        const wrapper = document.createElement("div");
        wrapper.className = "userCell";

        const avatar = document.createElement("div");
        avatar.className = "tableAvatar";
        if (user.avatarUrl) {
            avatar.style.backgroundImage =
                'url("' + absoluteAssetUrl(user.avatarUrl) + '")';
        } else {
            avatar.textContent = initialsOf(user.fullName);
        }

        const text = document.createElement("div");
        text.className = "userCellText";
        const name = document.createElement("span");
        name.className = "userCellName";
        name.textContent = user.fullName || "بدون نام";
        const phone = document.createElement("span");
        phone.className = "userCellPhone";
        phone.textContent = user.phoneNumber || "—";
        text.append(name, phone);
        wrapper.append(avatar, text);
        userCell.appendChild(wrapper);

        // ستون ایمیل / کد ملی
        const contactCell = makeCell();
        const contactStack = document.createElement("div");
        contactStack.className = "cellStack";
        const email = document.createElement("span");
        email.className = "cellMuted";
        email.textContent = user.email || "ایمیل ثبت نشده";
        const nationalCode = document.createElement("span");
        nationalCode.className = "cellMuted";
        nationalCode.textContent = user.nationalCode
            ? "کد ملی: " + user.nationalCode
            : "کد ملی ثبت نشده";
        contactStack.append(email, nationalCode);
        contactCell.appendChild(contactStack);

        // ستون وضعیت
        const statusCell = makeCell();
        const statusBadge = document.createElement("span");
        statusBadge.className = "statusBadge " + (user.isActive ? "active" : "inactive");
        statusBadge.textContent = user.isActive ? "فعال" : "غیرفعال";
        statusCell.appendChild(statusBadge);

        // ستون اعتبار بیمه‌نامه
        const policyCell = makeCell("policyCell");
        const policyDate = document.createElement("span");
        policyDate.className = "policyCellDate";
        policyDate.textContent = user.policyExpiresAt
            ? formatDateTime(user.policyExpiresAt)
            : "تعیین نشده";
        policyCell.appendChild(policyDate);

        if (user.policyExpiresAt) {
            const countdown = shortCountdown(user.policyExpiresAt);
            const countdownSpan = document.createElement("span");
            countdownSpan.className = "policyCellCountdown " + countdown.className;
            countdownSpan.textContent = countdown.text;
            countdownSpan.dataset.expires = user.policyExpiresAt;
            policyCell.appendChild(countdownSpan);
        } else {
            const countdownSpan = document.createElement("span");
            countdownSpan.className = "policyCellCountdown none";
            countdownSpan.textContent = "بدون تاریخ";
            policyCell.appendChild(countdownSpan);
        }

        // ستون نقش
        const roleCell = makeCell();
        const roleBadge = document.createElement("span");
        roleBadge.className = "roleBadge" + (isAdminUser(user) ? " admin" : "");
        roleBadge.textContent = isAdminUser(user) ? "مدیر" : "کاربر";
        roleCell.appendChild(roleBadge);

        // ستون عضویت
        const createdCell = makeCell("cellMuted");
        createdCell.textContent = formatDate(user.createdAt);

        // ستون عملیات
        const actionsCell = makeCell();
        const actions = document.createElement("div");
        actions.className = "rowActions";
        actions.append(
            makeActionButton("edit", "fa-pen", "ویرایش اطلاعات", user.id),
            makeActionButton("policy", "fa-shield-halved", "تنظیم اعتبار بیمه‌نامه", user.id),
            makeActionButton(
                "toggle",
                user.isActive ? "fa-user-slash" : "fa-user-check",
                user.isActive ? "غیرفعال کردن حساب" : "فعال کردن حساب",
                user.id,
                user.isActive ? "warn" : ""
            ),
            makeActionButton(
                "role",
                "fa-user-shield",
                isAdminUser(user) ? "گرفتن نقش مدیر" : "مدیر کردن کاربر",
                user.id,
                isAdminUser(user) ? "warn" : ""
            ),
            makeActionButton("delete", "fa-trash-can", "حذف کاربر", user.id, "danger")
        );
        actionsCell.appendChild(actions);

        tr.append(
            userCell,
            contactCell,
            statusCell,
            policyCell,
            roleCell,
            createdCell,
            actionsCell
        );

        return tr;
    }

    function makeActionButton(action, icon, title, userId, extraClass = "") {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "rowAction" + (extraClass ? " " + extraClass : "");
        button.dataset.action = action;
        button.dataset.id = userId;
        button.title = title;
        button.setAttribute("aria-label", title);
        const i = document.createElement("i");
        i.className = "fa-solid " + icon;
        i.setAttribute("aria-hidden", "true");
        button.appendChild(i);
        return button;
    }

    function renderUsers() {
        if (!elements.tableBody) return;

        elements.tableBody.textContent = "";

        if (!state.users.length) {
            if (elements.tableEmpty) elements.tableEmpty.hidden = false;
        } else {
            if (elements.tableEmpty) elements.tableEmpty.hidden = true;
            state.users.forEach((user) => {
                elements.tableBody.appendChild(createRow(user));
            });
        }

        const totalPages = Math.max(1, state.totalPages);
        if (elements.pageInfo) {
            elements.pageInfo.textContent =
                "صفحهٔ " +
                faNumber(state.page) +
                " از " +
                faNumber(totalPages) +
                " • " +
                faNumber(state.total) +
                " کاربر";
        }
        if (elements.prevPage) elements.prevPage.disabled = state.page <= 1;
        if (elements.nextPage) elements.nextPage.disabled = state.page >= totalPages;
    }

    async function loadUsers() {
        if (elements.tableLoading) elements.tableLoading.hidden = false;
        if (elements.tableEmpty) elements.tableEmpty.hidden = true;
        hideAlert(elements.alert);

        const params = new URLSearchParams();
        if (state.search) params.set("search", state.search);
        if (state.status) params.set("status", state.status);
        params.set("page", String(state.page));
        params.set("pageSize", String(state.pageSize));

        try {
            const data = await request("/api/admin/users?" + params.toString());
            state.users = data.items || [];
            state.total = data.total || 0;
            state.totalPages = Math.max(1, data.totalPages || 1);

            // اگر صفحهٔ فعلی بعد از فیلتر خالی شد، به صفحهٔ قبل برگرد
            if (!state.users.length && state.page > state.totalPages) {
                state.page = state.totalPages;
                return loadUsers();
            }

            renderUsers();
        } catch (error) {
            if (error.status === 401 || error.status === 403) {
                showGate("دسترسی مدیر تأیید نشد. لطفاً دوباره وارد شوید.");
                return;
            }
            state.users = [];
            renderUsers();
            showAlert(
                elements.alert,
                "error",
                error.message || "دریافت فهرست کاربران انجام نشد.",
                error.errors
            );
        } finally {
            if (elements.tableLoading) elements.tableLoading.hidden = true;
        }
    }

    /* ------------------------------------------------------------
       درخواست‌های خرید
       ------------------------------------------------------------ */
    const REQUEST_STATUS_LABELS = {
        new: "جدید",
        contacted: "در حال پیگیری",
        done: "انجام شده",
    };

    function requestStatusLabel(status) {
        return REQUEST_STATUS_LABELS[status] || status || "نامشخص";
    }

    function makeRequestAction(action, icon, title, requestId, extraClass = "") {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "rowAction" + (extraClass ? " " + extraClass : "");
        button.dataset.requestAction = action;
        button.dataset.id = String(requestId);
        button.title = title;
        button.setAttribute("aria-label", title);
        const i = document.createElement("i");
        i.className = "fa-solid " + icon;
        i.setAttribute("aria-hidden", "true");
        button.appendChild(i);
        return button;
    }

    function createRequestRow(item) {
        const tr = document.createElement("tr");

        // متقاضی
        const userCell = makeCell();
        const userStack = document.createElement("div");
        userStack.className = "cellStack";
        const name = document.createElement("span");
        name.className = "userCellName";
        name.textContent = item.fullName || "بدون نام";
        const phone = document.createElement("span");
        phone.className = "userCellPhone";
        phone.textContent = item.phoneNumber || "—";
        userStack.append(name, phone);
        userCell.appendChild(userStack);

        // نوع بیمه
        const insuranceCell = makeCell();
        const insuranceTitle = document.createElement("span");
        insuranceTitle.className = "requestInsurance";
        insuranceTitle.textContent = item.insuranceTitle || "—";
        const insuranceType = document.createElement("span");
        insuranceType.className = "requestType";
        insuranceType.textContent = item.insuranceType || "";
        insuranceCell.append(insuranceTitle, insuranceType);

        // توضیحات
        const noteCell = makeCell();
        const note = document.createElement("span");
        note.className = "requestNote" + (item.note ? "" : " empty");
        note.textContent = item.note || "بدون توضیح";
        note.title = item.note || "";
        noteCell.appendChild(note);

        // وضعیت
        const statusCell = makeCell();
        const statusBadge = document.createElement("span");
        statusBadge.className = "reqStatus " + (item.status || "new");
        statusBadge.textContent = requestStatusLabel(item.status);
        statusCell.appendChild(statusBadge);

        // تاریخ ثبت
        const dateCell = makeCell("requestDate");
        dateCell.textContent = formatDateTime(item.createdAt);

        // عملیات
        const actionsCell = makeCell();
        const actions = document.createElement("div");
        actions.className = "rowActions";

        if (item.status !== "contacted") {
            actions.appendChild(
                makeRequestAction("contacted", "fa-phone", "علامت‌گذاری به‌عنوان در حال پیگیری", item.id)
            );
        }
        if (item.status !== "done") {
            actions.appendChild(
                makeRequestAction("done", "fa-check", "علامت‌گذاری به‌عنوان انجام شده", item.id)
            );
        }
        if (item.status !== "new") {
            actions.appendChild(
                makeRequestAction("new", "fa-rotate-left", "بازگرداندن به وضعیت جدید", item.id)
            );
        }
        actions.appendChild(
            makeRequestAction("delete", "fa-trash-can", "حذف درخواست", item.id, "danger")
        );
        actionsCell.appendChild(actions);

        tr.append(userCell, insuranceCell, noteCell, statusCell, dateCell, actionsCell);
        return tr;
    }

    function renderRequests() {
        if (!elements.requestsTableBody) return;

        elements.requestsTableBody.textContent = "";

        if (!state.requests.length) {
            if (elements.requestsEmpty) elements.requestsEmpty.hidden = false;
        } else {
            if (elements.requestsEmpty) elements.requestsEmpty.hidden = true;
            state.requests.forEach((item) => {
                elements.requestsTableBody.appendChild(createRequestRow(item));
            });
        }

        const totalPages = Math.max(1, state.requestTotalPages);
        if (elements.requestPageInfo) {
            elements.requestPageInfo.textContent =
                "صفحهٔ " +
                faNumber(state.requestPage) +
                " از " +
                faNumber(totalPages) +
                " • " +
                faNumber(state.requestTotal) +
                " درخواست";
        }
        if (elements.requestPrevPage) {
            elements.requestPrevPage.disabled = state.requestPage <= 1;
        }
        if (elements.requestNextPage) {
            elements.requestNextPage.disabled = state.requestPage >= totalPages;
        }
    }

    async function loadRequests() {
        if (elements.requestsLoading) elements.requestsLoading.hidden = false;
        if (elements.requestsEmpty) elements.requestsEmpty.hidden = true;
        hideAlert(elements.requestAlert);

        const params = new URLSearchParams();
        if (state.requestSearch) params.set("search", state.requestSearch);
        if (state.requestStatus) params.set("status", state.requestStatus);
        params.set("page", String(state.requestPage));
        params.set("pageSize", String(state.requestPageSize));

        try {
            const data = await request("/api/admin/requests?" + params.toString());
            state.requests = data.items || [];
            state.requestTotal = data.total || 0;
            state.requestTotalPages = Math.max(1, data.totalPages || 1);
            state.requestsLoaded = true;

            if (!state.requests.length && state.requestPage > state.requestTotalPages) {
                state.requestPage = state.requestTotalPages;
                return loadRequests();
            }

            renderRequests();
        } catch (error) {
            if (error.status === 401 || error.status === 403) {
                showGate("دسترسی مدیر تأیید نشد. لطفاً دوباره وارد شوید.");
                return;
            }
            state.requests = [];
            renderRequests();
            showAlert(
                elements.requestAlert,
                "error",
                error.message || "دریافت درخواست‌های خرید انجام نشد.",
                error.errors
            );
        } finally {
            if (elements.requestsLoading) elements.requestsLoading.hidden = true;
        }
    }

    function replaceRequest(updated) {
        if (!updated) return;
        const index = state.requests.findIndex((item) => item.id === updated.id);
        if (index !== -1) state.requests[index] = updated;
    }

    async function handleRequestAction(event) {
        const button = event.target.closest("[data-request-action]");
        if (!button) return;

        const item = state.requests.find(
            (requestItem) => String(requestItem.id) === button.dataset.id
        );
        if (!item) return;

        switch (button.dataset.requestAction) {
            case "contacted":
                await updateRequestStatus(item, "contacted");
                return;
            case "done":
                await updateRequestStatus(item, "done");
                return;
            case "new":
                await updateRequestStatus(item, "new");
                return;
            case "delete":
                await deleteRequest(item);
                return;
            default:
        }
    }

    async function updateRequestStatus(item, status) {
        try {
            const updated = await request(
                "/api/admin/requests/" + item.id + "/status",
                { method: "PUT", body: { status } }
            );
            replaceRequest(updated);
            renderRequests();
            loadStats();
            showAlert(
                elements.requestAlert,
                "success",
                "وضعیت درخواست «" + (item.fullName || "متقاضی") + "» به " +
                    requestStatusLabel(status) + " تغییر کرد."
            );
        } catch (error) {
            handleActionError(error, "تغییر وضعیت درخواست انجام نشد.", elements.requestAlert);
        }
    }

    async function deleteRequest(item) {
        if (
            !window.confirm(
                "درخواست «" +
                    (item.fullName || "این متقاضی") +
                    "» برای همیشه حذف شود؟ این کار قابل بازگشت نیست."
            )
        ) {
            return;
        }

        try {
            await request("/api/admin/requests/" + item.id, { method: "DELETE" });
            state.requests = state.requests.filter((entry) => entry.id !== item.id);
            state.requestTotal = Math.max(0, state.requestTotal - 1);
            renderRequests();
            loadStats();
            showAlert(elements.requestAlert, "success", "درخواست خرید حذف شد.");
            if (!state.requests.length && state.requestPage > 1) {
                state.requestPage -= 1;
                loadRequests();
            }
        } catch (error) {
            handleActionError(error, "حذف درخواست انجام نشد.", elements.requestAlert);
        }
    }

    /* ------------------------------------------------------------
       تیکت‌های پشتیبانی
       ------------------------------------------------------------ */
    const TICKET_STATUS_LABELS = {
        open: "باز",
        answered: "پاسخ داده شده",
        closed: "بسته شده",
    };

    function ticketStatusLabel(status) {
        return TICKET_STATUS_LABELS[status] || status || "نامشخص";
    }

    function makeTicketAction(action, icon, title, ticketId, extraClass = "") {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "rowAction" + (extraClass ? " " + extraClass : "");
        button.dataset.ticketAction = action;
        button.dataset.id = String(ticketId);
        button.title = title;
        button.setAttribute("aria-label", title);
        const i = document.createElement("i");
        i.className = "fa-solid " + icon;
        i.setAttribute("aria-hidden", "true");
        button.appendChild(i);
        return button;
    }

    function createTicketRow(item) {
        const tr = document.createElement("tr");

        const userCell = makeCell();
        const userStack = document.createElement("div");
        userStack.className = "cellStack";
        const name = document.createElement("span");
        name.className = "userCellName";
        name.textContent = item.name || "بدون نام";
        const phone = document.createElement("span");
        phone.className = "userCellPhone";
        phone.textContent = item.phone || "—";
        userStack.append(name, phone);
        userCell.appendChild(userStack);

        const subjectCell = makeCell();
        const subject = document.createElement("span");
        subject.className = "requestInsurance";
        subject.textContent = item.subject || "بدون موضوع";
        subjectCell.appendChild(subject);

        const messageCell = makeCell();
        const message = document.createElement("span");
        message.className = "requestNote" + (item.message ? "" : " empty");
        message.textContent = item.message || "بدون پیام";
        message.title = item.message || "";
        messageCell.appendChild(message);

        const statusCell = makeCell();
        const statusBadge = document.createElement("span");
        statusBadge.className = "reqStatus " + (item.status || "open");
        statusBadge.textContent = item.statusLabel || ticketStatusLabel(item.status);
        statusCell.appendChild(statusBadge);

        const dateCell = makeCell("requestDate");
        dateCell.textContent = formatDateTime(item.createdAt);

        const actionsCell = makeCell();
        const actions = document.createElement("div");
        actions.className = "rowActions";

        if (item.status !== "answered") {
            actions.appendChild(
                makeTicketAction("answered", "fa-check", "پاسخ داده شده", item.id)
            );
        }
        if (item.status !== "closed") {
            actions.appendChild(
                makeTicketAction("closed", "fa-circle-xmark", "بستن تیکت", item.id)
            );
        }
        if (item.status !== "open") {
            actions.appendChild(
                makeTicketAction("open", "fa-rotate-left", "بازکردن تیکت", item.id)
            );
        }
        actions.appendChild(
            makeTicketAction("delete", "fa-trash-can", "حذف تیکت", item.id, "danger")
        );
        actionsCell.appendChild(actions);

        tr.append(userCell, subjectCell, messageCell, statusCell, dateCell, actionsCell);
        return tr;
    }

    function renderTickets() {
        if (!elements.ticketsTableBody) return;

        elements.ticketsTableBody.textContent = "";

        if (!state.tickets.length) {
            if (elements.ticketsEmpty) elements.ticketsEmpty.hidden = false;
        } else {
            if (elements.ticketsEmpty) elements.ticketsEmpty.hidden = true;
            state.tickets.forEach((item) => {
                elements.ticketsTableBody.appendChild(createTicketRow(item));
            });
        }

        if (elements.ticketTabBadge) {
            const open = state.tickets.filter((item) => item.status === "open").length;
            elements.ticketTabBadge.textContent = faNumber(open);
            elements.ticketTabBadge.hidden = open === 0;
        }
    }

    async function loadTickets() {
        if (elements.ticketsLoading) elements.ticketsLoading.hidden = false;
        if (elements.ticketsEmpty) elements.ticketsEmpty.hidden = true;
        hideAlert(elements.ticketAlert);

        const params = new URLSearchParams();
        if (state.ticketSearch) params.set("search", state.ticketSearch);
        if (state.ticketStatus) params.set("status", state.ticketStatus);

        try {
            const data = await request("/api/admin/support-tickets?" + params.toString());
            state.tickets = Array.isArray(data) ? data : (data && data.items) || [];
            state.ticketTotal = state.tickets.length;
            state.ticketsLoaded = true;
            renderTickets();
        } catch (error) {
            if (error.status === 401 || error.status === 403) {
                showGate("دسترسی مدیر تأیید نشد. لطفاً دوباره وارد شوید.");
                return;
            }
            state.tickets = [];
            renderTickets();
            showAlert(
                elements.ticketAlert,
                "error",
                error.message || "دریافت تیکت‌های پشتیبانی انجام نشد.",
                error.errors
            );
        } finally {
            if (elements.ticketsLoading) elements.ticketsLoading.hidden = true;
        }
    }

    async function handleTicketAction(event) {
        const button = event.target.closest("[data-ticket-action]");
        if (!button) return;

        const item = state.tickets.find(
            (ticketItem) => String(ticketItem.id) === button.dataset.id
        );
        if (!item) return;

        switch (button.dataset.ticketAction) {
            case "answered":
                await updateTicketStatus(item, "answered");
                return;
            case "closed":
                await updateTicketStatus(item, "closed");
                return;
            case "open":
                await updateTicketStatus(item, "open");
                return;
            case "delete":
                await deleteTicket(item);
                return;
            default:
        }
    }

    async function updateTicketStatus(item, status) {
        try {
            await request(
                "/api/admin/support-tickets/" + item.id + "/status",
                { method: "PUT", body: { status } }
            );
            item.status = status;
            item.statusLabel = ticketStatusLabel(status);
            renderTickets();
            showAlert(
                elements.ticketAlert,
                "success",
                "وضعیت تیکت «" + (item.name || "فرستنده") + "» به " +
                    ticketStatusLabel(status) + " تغییر کرد."
            );
        } catch (error) {
            showAlert(
                elements.ticketAlert,
                "error",
                error.message || "تغییر وضعیت تیکت انجام نشد.",
                error.errors
            );
        }
    }

    async function deleteTicket(item) {
        if (!window.confirm("تیکت «" + (item.name || "فرستنده") + "» حذف شود؟")) {
            return;
        }
        try {
            await request("/api/admin/support-tickets/" + item.id, { method: "DELETE" });
            state.tickets = state.tickets.filter(
                (ticketItem) => String(ticketItem.id) !== String(item.id)
            );
            renderTickets();
            showAlert(elements.ticketAlert, "success", "🗑️ تیکت حذف شد.");
        } catch (error) {
            showAlert(
                elements.ticketAlert,
                "error",
                error.message || "حذف تیکت انجام نشد.",
                error.errors
            );
        }
    }

    function switchTab(tab) {
        state.activeTab =
            tab === "requests" ? "requests" : tab === "tickets" ? "tickets" : "users";

        $$(".adminTab[data-tab]").forEach((button) => {
            const active = button.dataset.tab === state.activeTab;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-selected", active ? "true" : "false");
        });

        if (elements.usersPanel) {
            elements.usersPanel.hidden = state.activeTab !== "users";
        }
        if (elements.requestsPanel) {
            elements.requestsPanel.hidden = state.activeTab !== "requests";
        }
        if (elements.ticketsPanel) {
            elements.ticketsPanel.hidden = state.activeTab !== "tickets";
        }

        hideAlert(elements.alert);
        hideAlert(elements.requestAlert);
        hideAlert(elements.ticketAlert);

        if (state.activeTab === "requests" && !state.requestsLoaded) {
            loadRequests();
        }
        if (state.activeTab === "tickets" && !state.ticketsLoaded) {
            loadTickets();
        }
    }

    async function reloadAll() {
        const tasks = [loadStats()];
        tasks.push(
            state.activeTab === "requests"
                ? loadRequests()
                : state.activeTab === "tickets"
                ? loadTickets()
                : loadUsers()
        );
        await Promise.allSettled(tasks);
    }

    /* ------------------------------------------------------------
       مودال‌ها
       ------------------------------------------------------------ */
    function openModal(modal) {
        if (!modal) return;
        modal.hidden = false;
        document.body.classList.add("modalOpen");
        const firstInput = $("input:not([type=hidden]), select, textarea", modal);
        if (firstInput) window.setTimeout(() => firstInput.focus(), 60);
    }

    function closeModal(modal) {
        if (!modal) return;
        modal.hidden = true;
        if (!$$(".adminModal:not([hidden])").length) {
            document.body.classList.remove("modalOpen");
        }
    }

    function closeAllModals() {
        $$(".adminModal").forEach((modal) => {
            modal.hidden = true;
        });
        document.body.classList.remove("modalOpen");
    }

    function openEditModal(user) {
        if (!user) return;
        hideAlert(elements.editAlert);
        if (elements.editSubtitle) {
            elements.editSubtitle.textContent = user.fullName + " • " + user.phoneNumber;
        }
        if (elements.editUserId) elements.editUserId.value = user.id;
        if (elements.editFullName) elements.editFullName.value = user.fullName || "";
        if (elements.editPhone) elements.editPhone.value = user.phoneNumber || "";
        if (elements.editEmail) elements.editEmail.value = user.email || "";
        if (elements.editNationalCode) {
            elements.editNationalCode.value = user.nationalCode || "";
        }
        if (elements.editAddress) elements.editAddress.value = user.address || "";
        if (elements.editPassword) elements.editPassword.value = "";
        openModal(elements.editModal);
    }

    function openPolicyModal(user) {
        if (!user) return;
        hideAlert(elements.policyAlert);
        if (elements.policySubtitle) {
            elements.policySubtitle.textContent = user.fullName + " • " + user.phoneNumber;
        }
        if (elements.policyUserId) elements.policyUserId.value = user.id;
        if (elements.policyDate) {
            elements.policyDate.value = user.policyExpiresAt
                ? toLocalInputValue(new Date(user.policyExpiresAt))
                : "";
        }
        openModal(elements.policyModal);
    }

    /* ------------------------------------------------------------
       عملیات کاربران
       ------------------------------------------------------------ */
    function replaceUser(updated) {
        if (!updated) return;
        const index = state.users.findIndex((item) => item.id === updated.id);
        if (index !== -1) state.users[index] = updated;
    }

    async function handleRowAction(event) {
        const button = event.target.closest("[data-action]");
        if (!button) return;

        const user = state.users.find((item) => item.id === button.dataset.id);
        if (!user) return;

        switch (button.dataset.action) {
            case "edit":
                openEditModal(user);
                return;
            case "policy":
                openPolicyModal(user);
                return;
            case "toggle":
                await toggleStatus(user);
                return;
            case "role":
                await toggleRole(user);
                return;
            case "delete":
                await deleteUser(user);
                return;
            default:
        }
    }

    async function toggleStatus(user) {
        const question = user.isActive
            ? "حساب «" + user.fullName + "» غیرفعال شود؟ کاربر دیگر نمی‌تواند وارد شود."
            : "حساب «" + user.fullName + "» دوباره فعال شود؟";
        if (!window.confirm(question)) return;

        try {
            const updated = await request("/api/admin/users/" + user.id + "/status", {
                method: "PUT",
                body: { isActive: !user.isActive },
            });
            replaceUser(updated);
            renderUsers();
            loadStats();
            showAlert(
                elements.alert,
                "success",
                updated.isActive
                    ? "حساب کاربر فعال شد."
                    : "حساب کاربر غیرفعال شد."
            );
        } catch (error) {
            handleActionError(error, "تغییر وضعیت حساب انجام نشد.");
        }
    }

    async function toggleRole(user) {
        const makeAdmin = !isAdminUser(user);
        const question = makeAdmin
            ? "کاربر «" + user.fullName + "» به مدیران اضافه شود؟"
            : "نقش مدیر از «" + user.fullName + "» گرفته شود؟";
        if (!window.confirm(question)) return;

        try {
            const updated = await request("/api/admin/users/" + user.id + "/role", {
                method: "PUT",
                body: { isAdmin: makeAdmin },
            });
            replaceUser(updated);
            renderUsers();
            loadStats();
            showAlert(
                elements.alert,
                "success",
                makeAdmin ? "کاربر به مدیران اضافه شد." : "نقش مدیر از کاربر گرفته شد."
            );
        } catch (error) {
            handleActionError(error, "تغییر نقش کاربر انجام نشد.");
        }
    }

    async function deleteUser(user) {
        if (
            !window.confirm(
                "حساب «" +
                    user.fullName +
                    "» برای همیشه حذف شود؟ این کار قابل بازگشت نیست."
            )
        ) {
            return;
        }

        try {
            await request("/api/admin/users/" + user.id, { method: "DELETE" });
            state.users = state.users.filter((item) => item.id !== user.id);
            renderUsers();
            loadStats();
            showAlert(elements.alert, "success", "حساب کاربر حذف شد.");
            if (!state.users.length && state.page > 1) {
                state.page -= 1;
                loadUsers();
            }
        } catch (error) {
            handleActionError(error, "حذف کاربر انجام نشد.");
        }
    }

    function handleActionError(error, fallback, container = elements.alert) {
        if (error.status === 401 || error.status === 403) {
            showGate("دسترسی مدیر تأیید نشد. لطفاً دوباره وارد شوید.");
            return;
        }
        showAlert(container, "error", error.message || fallback, error.errors);
    }

    /* ------------------------------------------------------------
       فرم ویرایش
       ------------------------------------------------------------ */
    async function handleEditSubmit(event) {
        event.preventDefault();

        const form = elements.editForm;
        if (!form || !form.reportValidity()) return;

        const formData = new FormData(form);
        const id = String(formData.get("id") || "");
        const fullName = String(formData.get("fullName") || "").trim();
        const phoneNumber = toEnglishDigits(
            String(formData.get("phoneNumber") || "").trim()
        );
        const email = String(formData.get("email") || "").trim();
        const nationalCode = toEnglishDigits(
            String(formData.get("nationalCode") || "").trim()
        );
        const address = String(formData.get("address") || "").trim();
        const newPassword = String(formData.get("newPassword") || "");

        hideAlert(elements.editAlert);

        if (nationalCode && !/^\d{10}$/.test(nationalCode)) {
            showAlert(elements.editAlert, "error", "کد ملی باید ۱۰ رقم باشد.");
            return;
        }
        if (!/^09\d{9}$/.test(phoneNumber)) {
            showAlert(
                elements.editAlert,
                "error",
                "شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد."
            );
            return;
        }

        const button = $(".modalSubmit", form);
        setLoading(button, true);

        try {
            const updated = await request("/api/admin/users/" + id, {
                method: "PUT",
                body: {
                    fullName,
                    phoneNumber,
                    email: email || null,
                    nationalCode: nationalCode || null,
                    address: address || null,
                    newPassword: newPassword || null,
                },
            });

            replaceUser(updated);
            renderUsers();
            closeModal(elements.editModal);
            showAlert(elements.alert, "success", "اطلاعات کاربر با موفقیت ذخیره شد.");
        } catch (error) {
            if (error.status === 401 || error.status === 403) {
                closeAllModals();
                showGate("دسترسی مدیر تأیید نشد. لطفاً دوباره وارد شوید.");
                return;
            }
            showAlert(
                elements.editAlert,
                "error",
                error.message || "ذخیرهٔ اطلاعات کاربر انجام نشد.",
                error.errors
            );
        } finally {
            setLoading(button, false);
        }
    }

    /* ------------------------------------------------------------
       فرم اعتبار بیمه‌نامه
       ------------------------------------------------------------ */
    async function savePolicy(policyExpiresAt) {
        const id = String(
            (elements.policyUserId && elements.policyUserId.value) || ""
        );
        if (!id) return;

        const button = elements.policyForm
            ? $(".modalSubmit", elements.policyForm)
            : null;
        setLoading(button, true);
        hideAlert(elements.policyAlert);

        try {
            const updated = await request("/api/admin/users/" + id + "/policy", {
                method: "PUT",
                body: { policyExpiresAt },
            });

            replaceUser(updated);
            renderUsers();
            loadStats();
            closeModal(elements.policyModal);
            showAlert(
                elements.alert,
                "success",
                policyExpiresAt
                    ? "اعتبار بیمه‌نامه ثبت شد."
                    : "تاریخ اعتبار بیمه‌نامه حذف شد."
            );
        } catch (error) {
            if (error.status === 401 || error.status === 403) {
                closeAllModals();
                showGate("دسترسی مدیر تأیید نشد. لطفاً دوباره وارد شوید.");
                return;
            }
            showAlert(
                elements.policyAlert,
                "error",
                error.message || "ذخیرهٔ اعتبار بیمه‌نامه انجام نشد.",
                error.errors
            );
        } finally {
            setLoading(button, false);
        }
    }

    async function handlePolicySubmit(event) {
        event.preventDefault();

        const input = elements.policyDate;
        if (!input || !input.value) {
            showAlert(elements.policyAlert, "error", "تاریخ و ساعت انقضا را وارد کنید.");
            return;
        }

        const date = new Date(input.value);
        if (Number.isNaN(date.getTime())) {
            showAlert(elements.policyAlert, "error", "تاریخ وارد شده معتبر نیست.");
            return;
        }

        await savePolicy(date.toISOString());
    }

    /* ------------------------------------------------------------
       رویدادها
       ------------------------------------------------------------ */
    function bindEvents() {
        if (elements.tableBody) {
            elements.tableBody.addEventListener("click", handleRowAction);
        }

        if (elements.requestsTableBody) {
            elements.requestsTableBody.addEventListener("click", handleRequestAction);
        }

        if (elements.ticketsTableBody) {
            elements.ticketsTableBody.addEventListener("click", handleTicketAction);
        }

        $$(".adminTab[data-tab]").forEach((button) => {
            button.addEventListener("click", () => {
                switchTab(button.dataset.tab);
            });
        });

        if (elements.editForm) {
            elements.editForm.addEventListener("submit", handleEditSubmit);
        }
        if (elements.policyForm) {
            elements.policyForm.addEventListener("submit", handlePolicySubmit);
        }

        $$("[data-close-modal]").forEach((element) => {
            element.addEventListener("click", () => {
                const modal = document.getElementById(element.dataset.closeModal);
                closeModal(modal);
            });
        });

        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape") closeAllModals();
        });

        // جست‌وجوی زنده با تأخیر کوتاه
        if (elements.searchInput) {
            elements.searchInput.addEventListener("input", () => {
                const value = elements.searchInput.value.trim();
                window.clearTimeout(state.searchTimer);
                state.searchTimer = window.setTimeout(() => {
                    state.search = value;
                    state.page = 1;
                    loadUsers();
                }, 320);
            });
        }

        if (elements.statusFilter) {
            elements.statusFilter.addEventListener("change", () => {
                state.status = elements.statusFilter.value;
                state.page = 1;
                loadUsers();
            });
        }

        if (elements.pageSizeSelect) {
            elements.pageSizeSelect.addEventListener("change", () => {
                state.pageSize = Number(elements.pageSizeSelect.value) || 20;
                state.page = 1;
                loadUsers();
            });
        }

        if (elements.prevPage) {
            elements.prevPage.addEventListener("click", () => {
                if (state.page > 1) {
                    state.page -= 1;
                    loadUsers();
                }
            });
        }

        if (elements.nextPage) {
            elements.nextPage.addEventListener("click", () => {
                if (state.page < state.totalPages) {
                    state.page += 1;
                    loadUsers();
                }
            });
        }

        // جست‌وجو و فیلتر درخواست‌های خرید
        if (elements.requestSearchInput) {
            elements.requestSearchInput.addEventListener("input", () => {
                const value = elements.requestSearchInput.value.trim();
                window.clearTimeout(state.requestSearchTimer);
                state.requestSearchTimer = window.setTimeout(() => {
                    state.requestSearch = value;
                    state.requestPage = 1;
                    loadRequests();
                }, 320);
            });
        }

        if (elements.requestStatusFilter) {
            elements.requestStatusFilter.addEventListener("change", () => {
                state.requestStatus = elements.requestStatusFilter.value;
                state.requestPage = 1;
                loadRequests();
            });
        }

        if (elements.requestPageSizeSelect) {
            elements.requestPageSizeSelect.addEventListener("change", () => {
                state.requestPageSize =
                    Number(elements.requestPageSizeSelect.value) || 20;
                state.requestPage = 1;
                loadRequests();
            });
        }

        if (elements.requestPrevPage) {
            elements.requestPrevPage.addEventListener("click", () => {
                if (state.requestPage > 1) {
                    state.requestPage -= 1;
                    loadRequests();
                }
            });
        }

        if (elements.requestNextPage) {
            elements.requestNextPage.addEventListener("click", () => {
                if (state.requestPage < state.requestTotalPages) {
                    state.requestPage += 1;
                    loadRequests();
                }
            });
        }

        // جست‌وجو و فیلتر تیکت‌های پشتیبانی
        if (elements.ticketSearchInput) {
            elements.ticketSearchInput.addEventListener("input", () => {
                const value = elements.ticketSearchInput.value.trim();
                window.clearTimeout(state.ticketSearchTimer);
                state.ticketSearchTimer = window.setTimeout(() => {
                    state.ticketSearch = value;
                    loadTickets();
                }, 320);
            });
        }

        if (elements.ticketStatusFilter) {
            elements.ticketStatusFilter.addEventListener("change", () => {
                state.ticketStatus = elements.ticketStatusFilter.value;
                loadTickets();
            });
        }

        $$(".statCard[data-filter]").forEach((card) => {
            card.addEventListener("click", () => {
                switchTab("users");
                state.status = card.dataset.filter || "";
                state.page = 1;
                if (elements.statusFilter) {
                    elements.statusFilter.value = state.status;
                }
                loadUsers();
            });
        });

        $$(".statCard[data-request-filter]").forEach((card) => {
            card.addEventListener("click", () => {
                switchTab("requests");
                state.requestStatus = card.dataset.requestFilter || "";
                state.requestPage = 1;
                if (elements.requestStatusFilter) {
                    elements.requestStatusFilter.value = state.requestStatus;
                }
                loadRequests();
            });
        });

        if (elements.refreshButton) {
            elements.refreshButton.addEventListener("click", async () => {
                const button = elements.refreshButton;
                if (button.disabled) return;
                button.disabled = true;
                try {
                    await reloadAll();
                } finally {
                    button.disabled = false;
                }
            });
        }

        if (elements.logoutButton) {
            elements.logoutButton.addEventListener("click", () => {
                storage.remove(TOKEN_KEY);
                storage.remove(USER_KEY);
                try {
                    window.dispatchEvent(new Event("sina:auth-changed"));
                } catch {
                    /* نادیده گرفته می‌شود */
                }
                window.location.href = "account.html";
            });
        }

        // دکمه‌های سریع تاریخ اعتبار
        $$(".quickChip[data-days]").forEach((chip) => {
            chip.addEventListener("click", () => {
                const days = Number(chip.dataset.days) || 0;
                if (elements.policyDate) {
                    elements.policyDate.value = toLocalInputValue(
                        new Date(Date.now() + days * 86400000)
                    );
                }
            });
        });

        const clearChip = $(".quickChip[data-clear-policy]");
        if (clearChip) {
            clearChip.addEventListener("click", async () => {
                if (!window.confirm("تاریخ اعتبار بیمه‌نامهٔ این کاربر حذف شود؟")) {
                    return;
                }
                await savePolicy(null);
            });
        }

        // تبدیل اعداد فارسی/عربی در فیلدهای عددی مودال
        $$('#editForm input[inputmode="numeric"]').forEach((input) => {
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
        if (!elements.gate || !elements.app) return;

        bindEvents();

        if (!state.token) {
            showGate(
                "برای ورود به پنل مدیریت باید ابتدا با حساب مدیر در صفحهٔ حساب کاربری وارد شوید."
            );
            return;
        }

        try {
            const profile = await request("/api/profile");
            if (!profile || !isAdminUser(profile)) {
                showGate(
                    "حساب شما دسترسی مدیر ندارد. اگر باید دسترسی داشته باشید، با مدیر اصلی سایت هماهنگ کنید."
                );
                return;
            }

            state.profile = profile;
            showApp();
            await reloadAll();

            if (state.tickTimer) window.clearInterval(state.tickTimer);
            state.tickTimer = window.setInterval(updateRowCountdowns, 1000);
        } catch (error) {
            if (error.status === 401 || error.status === 403) {
                showGate(
                    "نشست شما منقضی شده یا حساب غیرفعال است. لطفاً دوباره با حساب مدیر وارد شوید."
                );
                return;
            }
            showGate(
                error.message ||
                    "ارتباط با سرور برقرار نشد. مطمئن شوید API اجرا شده است."
            );
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
