/**
 * AlertNotifier.js - Ghi log sự kiện có cấu trúc và gửi cảnh báo nội bộ khi có bất thường tài chính/bảo mật
 * Thuộc tầng Infrastructure
 */

/**
 * Ghi log JSON chuẩn hóa và tùy chọn đẩy thông báo tới ALERT_WEBHOOK_URL (Discord/Slack/Telegram relay).
 * Không bao giờ ném lỗi làm gián đoạn luồng nghiệp vụ chính.
 * @param {{ level?: 'info'|'warn'|'error', event: string, message: string, metadata?: Object }} payload
 */
export async function emitOperationalAlert({ level = 'warn', event, message, metadata = {} }) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    message,
    metadata
  };
  const serialized = JSON.stringify(entry);
  if (level === 'error') console.error(serialized);
  else if (level === 'warn') console.warn(serialized);
  else console.info(serialized);

  const webhookUrl = String(process.env.ALERT_WEBHOOK_URL || '').trim();
  if (!webhookUrl) return;

  try {
    const parsed = new URL(webhookUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) return;

    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        content: `[${level.toUpperCase()}] ${event}: ${message}`,
        text: `[${level.toUpperCase()}] ${event}: ${message}`,
        ...entry
      })
    });
  } catch (err) {
    console.warn('[AlertNotifier] Không gửi được webhook cảnh báo:', err?.message || err);
  }
}
