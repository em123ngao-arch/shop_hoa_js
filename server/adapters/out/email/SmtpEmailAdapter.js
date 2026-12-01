import nodemailer from 'nodemailer';
import { EmailSenderPort } from '../../../ports/out/EmailSenderPort.js';

/** Adapter Nodemailer gửi email khôi phục; log chỉ chứa mã lỗi, không chứa PII hoặc token. */
export class SmtpEmailAdapter extends EmailSenderPort {
  constructor(config = {}) {
    super();
    this.from = config.mailFrom || '';
    const isConfigured = Boolean(config.smtpHost && config.smtpUser && config.smtpPass && this.from);
    this.transporter = isConfigured
      ? nodemailer.createTransport({
          host: config.smtpHost,
          port: Number(config.smtpPort) || 587,
          secure: Number(config.smtpPort) === 465,
          auth: { user: config.smtpUser, pass: config.smtpPass },
          connectionTimeout: 10000,
          greetingTimeout: 10000,
          socketTimeout: 15000
        })
      : null;

    if (!this.transporter) {
      console.warn('[EmailService] SMTP chưa được cấu hình; email xác thực sẽ không được gửi.');
    }
  }

  async sendPasswordResetEmail({ email, resetUrl, expiresAt }) {
    if (!this.transporter) return { sent: false };
    try {
      const expiryLabel = new Date(expiresAt).toLocaleString('vi-VN');
      await this.transporter.sendMail({
        from: this.from,
        to: email,
        subject: 'Đặt lại mật khẩu Tiệm Hoa Kẽm Nhung',
        text: `Bạn vừa yêu cầu đặt lại mật khẩu. Mở liên kết an toàn này trong 30 phút: ${resetUrl}\nNếu bạn không yêu cầu, hãy bỏ qua email này.`,
        html: `<p>Bạn vừa yêu cầu đặt lại mật khẩu.</p><p><a href="${escapeAttribute(resetUrl)}">Đặt lại mật khẩu</a></p><p>Liên kết hết hạn lúc ${escapeHtml(expiryLabel)}.</p><p>Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>`
      });
      return { sent: true };
    } catch (error) {
      console.error('[EmailService] SMTP send failed:', error.code || 'SMTP_ERROR');
      return { sent: false };
    }
  }

  async sendPasswordChangedEmail({ email }) {
    if (!this.transporter) return { sent: false };
    try {
      await this.transporter.sendMail({
        from: this.from,
        to: email,
        subject: 'Mật khẩu tài khoản vừa được thay đổi',
        text: 'Mật khẩu tài khoản Tiệm Hoa Kẽm Nhung vừa được thay đổi. Nếu không phải bạn, hãy liên hệ bộ phận hỗ trợ.'
      });
      return { sent: true };
    } catch (error) {
      console.error('[EmailService] Security notice send failed:', error.code || 'SMTP_ERROR');
      return { sent: false };
    }
  }

  async sendOrderConfirmationEmail({ email, order }) {
    if (!this.transporter || !email || !order) return { sent: false };
    try {
      const code = escapeHtml(order.orderCode || order.order_code || order.id);
      const total = Number(order.totalAmount || 0).toLocaleString('vi-VN');
      const deliveryDate = escapeHtml(order.deliveryDate || 'Trong ngày');
      const deliverySlot = escapeHtml(order.deliverySlot || '');
      await this.transporter.sendMail({
        from: this.from,
        to: email,
        subject: `Xác nhận tiếp nhận đơn hàng #${order.orderCode || order.id} - Tiệm Hoa Kẽm Nhung`,
        text: `Cảm ơn bạn đã đặt hoa tại Tiệm Hoa Kẽm Nhung. Mã đơn: #${order.orderCode || order.id}. Tổng thanh toán: ${total}đ. Lịch giao: ${order.deliveryDate || ''} ${order.deliverySlot || ''}.`,
        html: `<p>Xin chào <strong>${escapeHtml(order.customerName || 'Quý khách')}</strong>,</p>
          <p>Tiệm Hoa Kẽm Nhung đã tiếp nhận đơn hàng <strong>#${code}</strong> của bạn.</p>
          <ul>
            <li><strong>Tổng giá trị đơn:</strong> ${total}₫</li>
            <li><strong>Lịch hẹn giao:</strong> ${deliveryDate} ${deliverySlot ? `(${deliverySlot})` : ''}</li>
            <li><strong>Địa chỉ giao:</strong> ${escapeHtml(order.shippingAddress || '')}</li>
          </ul>
          <p>Vui lòng hoàn tất chuyển khoản VietQR đúng mã thanh toán để tiệm tiến hành chuẩn bị hoa.</p>`
      });
      return { sent: true };
    } catch (error) {
      console.error('[EmailService] Order confirmation send failed:', error.code || 'SMTP_ERROR');
      return { sent: false };
    }
  }

  async sendPaymentReceivedEmail({ email, order, amount }) {
    if (!this.transporter || !email || !order) return { sent: false };
    try {
      const code = escapeHtml(order.orderCode || order.order_code || order.id);
      const paidText = Number(amount || 0).toLocaleString('vi-VN');
      const remaining = Number(order.amountToCollectAtDelivery || 0);
      await this.transporter.sendMail({
        from: this.from,
        to: email,
        subject: `Đã nhận thanh toán đơn #${order.orderCode || order.id} - Tiệm Hoa Kẽm Nhung`,
        text: `Tiệm đã nhận được ${paidText}đ cho đơn #${order.orderCode || order.id}.${remaining > 0 ? ` Phần còn lại thu khi giao: ${remaining.toLocaleString('vi-VN')}đ.` : ''}`,
        html: `<p>Tiệm Hoa Kẽm Nhung xác nhận đã nhận khoản thanh toán <strong>${paidText}₫</strong> cho đơn hàng <strong>#${code}</strong>.</p>
          ${remaining > 0 ? `<p>Phần còn lại cần thanh toán khi giao hoa: <strong>${remaining.toLocaleString('vi-VN')}₫</strong>.</p>` : '<p>Đơn hàng đã thanh toán đủ 100%.</p>'}
          <p>Cảm ơn bạn đã tin tưởng Tiệm Hoa Kẽm Nhung!</p>`
      });
      return { sent: true };
    } catch (error) {
      console.error('[EmailService] Payment receipt send failed:', error.code || 'SMTP_ERROR');
      return { sent: false };
    }
  }

  async sendOrderStatusEmail({ email, order, status }) {
    if (!this.transporter || !email || !order) return { sent: false };
    const statusLabels = {
      confirmed: 'Đã xác nhận & đang chuẩn bị hoa',
      shipping: 'Đơn hàng đang trên đường giao',
      completed: 'Đã giao hoa thành công',
      cancelled: 'Đơn hàng đã được hủy'
    };
    const label = statusLabels[status];
    if (!label) return { sent: false };
    try {
      const code = escapeHtml(order.orderCode || order.order_code || order.id);
      await this.transporter.sendMail({
        from: this.from,
        to: email,
        subject: `Cập nhật đơn #${order.orderCode || order.id}: ${label}`,
        text: `Đơn hàng #${order.orderCode || order.id} hiện ở trạng thái: ${label}.`,
        html: `<p>Đơn hàng <strong>#${code}</strong> của bạn vừa được cập nhật trạng thái: <strong>${escapeHtml(label)}</strong>.</p>
          <p>Bạn có thể theo dõi chi tiết tiến độ trực tiếp trên mục Tra cứu đơn hàng của website.</p>`
      });
      return { sent: true };
    } catch (error) {
      console.error('[EmailService] Order status notice failed:', error.code || 'SMTP_ERROR');
      return { sent: false };
    }
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function escapeAttribute(value) {
  return escapeHtml(value);
}
