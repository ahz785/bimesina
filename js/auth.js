/**
 * Sina Insurance - Auth & Profile System
 * اتصال کامل به بک‌اند SinaInsurance.Api
 */

(function () {
    "use strict";

    const API_BASE_URL = window.SINA_API_URL || "http://localhost:5000";
    const TOKEN_KEY = "sina_auth_token";
    const USER_KEY = "sina_user_data";

    function getToken() { return localStorage.getItem(TOKEN_KEY); }
    function getUser() {
        const data = localStorage.getItem(USER_KEY);
        try { return data ? JSON.parse(data) : null; } catch (e) { return null; }
    }
    function setAuth(token, user) {
        localStorage.setItem(TOKEN_KEY, token);
        localStorage.setItem(USER_KEY, JSON.stringify(user));
        updateHeaderUI();
    }
    function clearAuth() {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        updateHeaderUI();
    }

    // PART_2_HOOK
})();
