/**
 * env.js - Quản lý và kiểm tra tính hợp lệ của biến môi trường (Fail-Fast)
 * Thuộc tầng Infrastructure (Hạ tầng cấu hình)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Tự động nạp .env từ thư mục gốc souce_shopHoa nếu chưa nạp
const envPath = path.resolve(__dirname, '../../../.env');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  for (const line of envContent.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx !== -1) {
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      // Bỏ dấu nháy kép hoặc đơn nếu có
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

// Fail-fast: không dùng secret mặc định vì có thể cho phép giả mạo JWT nếu thiếu cấu hình.
const JWT_SECRET = process.env.JWT_SECRET;
const DATABASE_URL = process.env.DATABASE_URL;
const PORT = Number(process.env.PORT) || 4000;
const APP_BASE_URL = process.env.APP_BASE_URL || `http://localhost:${PORT}`;
let parsedAppBaseUrl;
try {
  parsedAppBaseUrl = new URL(APP_BASE_URL);
} catch {
  throw new Error('APP_BASE_URL phải là một URL http/https hợp lệ.');
}
if (!['http:', 'https:'].includes(parsedAppBaseUrl.protocol) || parsedAppBaseUrl.username || parsedAppBaseUrl.password) {
  throw new Error('APP_BASE_URL phải dùng http/https và không chứa thông tin đăng nhập.');
}
if (process.env.NODE_ENV === 'production' && parsedAppBaseUrl.protocol !== 'https:') {
  throw new Error('APP_BASE_URL phải dùng HTTPS trong môi trường production.');
}

const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const PLACEHOLDER_RE = /^(?:CHANGE_ME|your_|replace_with_|example)/i;
const KNOWN_LEAKED_SECRETS = new Set([
  'shophoa_super_secret_jwt_key_2026_production_secure_token_random_xyz99',
  'sepay_webhook_secret_key_2026',
  'shophoa_sepay_webhook_secret_key_2026',
  'KICOQDFDEVBTMUN8B4NAMLIKVLRS4RBJDE6TFUFGMD2WEZHPLY6MBQGOLI01RCYP'
]);

const isMissingOrWeakSecret = (value, minLength = 1) => {
  const clean = String(value || '').trim();
  return !clean || clean.length < minLength || PLACEHOLDER_RE.test(clean) || KNOWN_LEAKED_SECRETS.has(clean);
};

if (!JWT_SECRET || JWT_SECRET.length < 32 || (IS_PRODUCTION && isMissingOrWeakSecret(JWT_SECRET, 32))) {
  throw new Error('JWT_SECRET phải được cấu hình riêng, không dùng khóa mẫu công khai và có tối thiểu 32 ký tự.');
}
if (!DATABASE_URL || (IS_PRODUCTION && PLACEHOLDER_RE.test(DATABASE_URL))) {
  throw new Error('DATABASE_URL chưa được cấu hình hợp lệ. Máy chủ không thể khởi chạy an toàn.');
}

const SEPAY_LIVE_ENABLED = String(process.env.SEPAY_LIVE_ENABLED || '').toLowerCase() === 'true';
const SEPAY_API_TOKEN = String(process.env.SEPAY_API_TOKEN || '').trim();
const SEPAY_WEBHOOK_API_KEY = String(process.env.SEPAY_WEBHOOK_API_KEY || '').trim();
const SEPAY_ACCOUNT_NUMBER = String(process.env.SEPAY_ACCOUNT_NUMBER || '').trim();
const SEPAY_BANK_CODE = String(process.env.SEPAY_BANK_CODE || '').trim();
const SEPAY_ACCOUNT_HOLDER = String(process.env.SEPAY_ACCOUNT_HOLDER || '').trim();

if (IS_PRODUCTION && SEPAY_LIVE_ENABLED) {
  if (
    isMissingOrWeakSecret(SEPAY_API_TOKEN, 16) ||
    isMissingOrWeakSecret(SEPAY_WEBHOOK_API_KEY, 24) ||
    isMissingOrWeakSecret(SEPAY_ACCOUNT_NUMBER, 4) ||
    isMissingOrWeakSecret(SEPAY_BANK_CODE, 2) ||
    isMissingOrWeakSecret(SEPAY_ACCOUNT_HOLDER, 2)
  ) {
    throw new Error('SEPAY_LIVE_ENABLED=true trong production nhưng thiếu hoặc còn dùng khóa/tài khoản SePay mẫu.');
  }
}

export const env = {
  PORT,
  APP_BASE_URL: parsedAppBaseUrl.origin,
  DATABASE_URL,
  JWT_SECRET,
  JWT_EXPIRES_IN: '24h',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  SEPAY_API_TOKEN,
  SEPAY_LIVE_ENABLED,
  SEPAY_WEBHOOK_API_KEY,
  SEPAY_ACCOUNT_NUMBER,
  SEPAY_BANK_CODE,
  SEPAY_ACCOUNT_HOLDER,
  PENDING_PAYMENT_TTL_MINUTES: Number(process.env.PENDING_PAYMENT_TTL_MINUTES) || 30,
  DELIVERY_STORE_LAT: Number(process.env.DELIVERY_STORE_LAT ?? 10.7744),
  DELIVERY_STORE_LNG: Number(process.env.DELIVERY_STORE_LNG ?? 106.63412),
  GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY || '',
  DELIVERY_QUOTE_TTL_HOURS: Math.max(1, Number(process.env.DELIVERY_QUOTE_TTL_HOURS) || 24),
  CORS_ORIGINS: (process.env.CORS_ORIGINS || '').split(',').map(origin => origin.trim()).filter(Boolean),
  SMTP_HOST: process.env.SMTP_HOST || '',
  SMTP_PORT: Number(process.env.SMTP_PORT) || 587,
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  MAIL_FROM: process.env.MAIL_FROM || '',
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || '',
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY || '',
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET || '',
  CRON_SECRET: String(process.env.CRON_SECRET || '').trim(),
  ALERT_WEBHOOK_URL: String(process.env.ALERT_WEBHOOK_URL || '').trim(),
  SHOP_OPEN_HOUR: Number(process.env.SHOP_OPEN_HOUR ?? 8),
  SHOP_CLOSE_HOUR: Number(process.env.SHOP_CLOSE_HOUR ?? 21),
  EXPRESS_CUTOFF_HOUR: Number(process.env.EXPRESS_CUTOFF_HOUR ?? 18),
  MAX_ORDERS_PER_DELIVERY_SLOT: Math.max(0, Number(process.env.MAX_ORDERS_PER_DELIVERY_SLOT ?? 20))
};

