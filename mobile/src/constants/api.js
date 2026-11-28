"use strict";
/**
 * Application Network & API Configuration
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.API_ENDPOINTS = exports.API_BASE_URL = void 0;
const react_native_1 = require("react-native");
const expo_constants_1 = __importDefault(require("expo-constants"));
const getDevApiUrl = () => {
    if (process.env.EXPO_PUBLIC_API_URL) {
        return process.env.EXPO_PUBLIC_API_URL;
    }
    // Automatically extract host machine LAN IP for physical devices running via Expo Go
    const hostUri = expo_constants_1.default.expoConfig?.hostUri;
    if (hostUri) {
        const hostIp = hostUri.split(':')[0];
        if (hostIp && hostIp !== 'localhost' && hostIp !== '127.0.0.1') {
            return `http://${hostIp}:8000`;
        }
    }
    if (react_native_1.Platform.OS === 'android') {
        return 'http://10.0.2.2:8000';
    }
    return 'http://localhost:8000';
};
exports.API_BASE_URL = getDevApiUrl();
exports.API_ENDPOINTS = {
    HEALTH: `${exports.API_BASE_URL}/health`,
    API_V1_HEALTH: `${exports.API_BASE_URL}/api/v1/health`,
    SCAN: `${exports.API_BASE_URL}/api/v1/products/barcode`,
    PRODUCTS_SEARCH: `${exports.API_BASE_URL}/api/v1/products/search`,
    NUTRITION_SCORE: `${exports.API_BASE_URL}/api/v1/nutrition/score`,
    PARSE_TEXT: `${exports.API_BASE_URL}/api/v1/nutrition/parse-text`,
    OCR_IMAGE: `${exports.API_BASE_URL}/api/v1/nutrition/ocr-image`,
    AI_EXPLAIN: `${exports.API_BASE_URL}/api/v1/ai/explain`,
    AI_COMPARE: `${exports.API_BASE_URL}/api/v1/ai/compare`,
    AI_CHAT: `${exports.API_BASE_URL}/api/v1/ai/chat`,
    AUTH_REGISTER: `${exports.API_BASE_URL}/api/v1/auth/register`,
    AUTH_LOGIN: `${exports.API_BASE_URL}/api/v1/auth/login`,
    AUTH_GOOGLE: `${exports.API_BASE_URL}/api/v1/auth/google`,
    AUTH_ME: `${exports.API_BASE_URL}/api/v1/auth/me`,
    HISTORY: `${exports.API_BASE_URL}/api/v1/history`,
    NUTRITION_PROFILE: `${exports.API_BASE_URL}/api/v1/nutrition-profile`,
    NUTRITION_PROFILE_STATUS: `${exports.API_BASE_URL}/api/v1/nutrition-profile/status`,
};
