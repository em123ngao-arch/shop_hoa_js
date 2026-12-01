import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { PaymentController } from '../../server/adapters/in/web/PaymentController.js';
import { PrismaCatalogRepository } from '../../server/adapters/out/persistence/PrismaCatalogRepository.js';
import { AdminUserController } from '../../server/adapters/in/web/AdminUserController.js';
import { JwtTokenAdapter } from '../../server/adapters/out/security/JwtTokenAdapter.js';
import { roleGuard } from '../../server/adapters/in/web/middlewares/roleGuard.js';
import { OrderService } from '../../server/application/OrderService.js';
import { DeliveryService } from '../../server/application/DeliveryService.js';
import app from '../../server.js';

function createMockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; }
  };
  return res;
}

test('Phase 0: PaymentController fail-closed khi thiếu cấu hình ngân hàng & webhook key', async () => {
  const origNodeEnv = process.env.NODE_ENV;
  const origBank = process.env.SEPAY_BANK_CODE;
  const origAcc = process.env.SEPAY_ACCOUNT_NUMBER;
  const origHolder = process.env.SEPAY_ACCOUNT_HOLDER;
  const origLive = process.env.SEPAY_LIVE_ENABLED;
  const origWebhookKey = process.env.SEPAY_WEBHOOK_API_KEY;

  try {
    // 1. Non-prod với liveEnabled = false trả LOCAL-MOCK
    process.env.NODE_ENV = 'development';
    process.env.SEPAY_LIVE_ENABLED = 'false';
    const devCtrl = new PaymentController({}, '', false);
    const devRes = createMockRes();
    devCtrl.getConfig({}, devRes);
    assert.equal(devRes.statusCode, 200);
    assert.equal(devRes.body.simulationOnly, true);
    assert.equal(devRes.body.bankCode, 'LOCAL-MOCK');

    // 2. Prod với liveEnabled = false -> 503
    process.env.NODE_ENV = 'production';
    const prodOffCtrl = new PaymentController({}, '', false);
    const prodOffRes = createMockRes();
    prodOffCtrl.getConfig({}, prodOffRes);
    assert.equal(prodOffRes.statusCode, 503);
    assert.equal(prodOffRes.body.error.code, 'PAYMENT_UNAVAILABLE');

    // 3. Prod với liveEnabled = true nhưng thiếu SEPAY_BANK_CODE -> 503 (không dùng fallback cứng)
    delete process.env.SEPAY_BANK_CODE;
    delete process.env.SEPAY_ACCOUNT_NUMBER;
    delete process.env.SEPAY_ACCOUNT_HOLDER;
    const prodMissingCtrl = new PaymentController({}, '', true);
    const prodMissingRes = createMockRes();
    prodMissingCtrl.getConfig({}, prodMissingRes);
    assert.equal(prodMissingRes.statusCode, 503);
    assert.equal(prodMissingRes.body.error.code, 'PAYMENT_UNAVAILABLE');

    // 4. Webhook không có secret -> 503 (không dùng secret mặc định 2026)
    delete process.env.SEPAY_WEBHOOK_API_KEY;
    const noWebhookKeyCtrl = new PaymentController({}, '', true);
    const webhookRes = createMockRes();
    await noWebhookKeyCtrl.webhook({ get: () => 'Apikey sepay_webhook_secret_key_2026', body: {} }, webhookRes);
    assert.equal(webhookRes.statusCode, 503);

    // 5. Simulate payment bị chặn 403 khi liveEnabled = true
    process.env.NODE_ENV = 'development';
    const simLiveRes = createMockRes();
    await prodMissingCtrl.simulatePayment({ params: { orderId: 'ORD-1' } }, simLiveRes);
    assert.equal(simLiveRes.statusCode, 403);

    // 6. Webhook với secret đúng nhưng header sai trả 401
    const liveWebhookCtrl = new PaymentController({}, 'real-webhook-secret-value-at-least-24', true);
    const badAuthRes = createMockRes();
    await liveWebhookCtrl.webhook({ get: () => 'Apikey wrong-secret', body: {} }, badAuthRes);
    assert.equal(badAuthRes.statusCode, 401);
  } finally {
    if (origNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = origNodeEnv;
    if (origBank === undefined) delete process.env.SEPAY_BANK_CODE; else process.env.SEPAY_BANK_CODE = origBank;
    if (origAcc === undefined) delete process.env.SEPAY_ACCOUNT_NUMBER; else process.env.SEPAY_ACCOUNT_NUMBER = origAcc;
    if (origHolder === undefined) delete process.env.SEPAY_ACCOUNT_HOLDER; else process.env.SEPAY_ACCOUNT_HOLDER = origHolder;
    if (origLive === undefined) delete process.env.SEPAY_LIVE_ENABLED; else process.env.SEPAY_LIVE_ENABLED = origLive;
    if (origWebhookKey === undefined) delete process.env.SEPAY_WEBHOOK_API_KEY; else process.env.SEPAY_WEBHOOK_API_KEY = origWebhookKey;
  }
});

test('Phase 1: PrismaCatalogRepository không dùng $queryRawUnsafe & chặn XSS/SQLi/Voucher sai', async () => {
  let rawUnsafeCalled = false;
  let parameterizedCalled = false;
  const mockPrisma = {
    products: {
      findUnique: async () => { throw Object.assign(new Error('Unknown column color'), { code: 'P2022' }); }
    },
    vouchers: {
      findUnique: async () => null
    },
    $queryRawUnsafe: async () => { rawUnsafeCalled = true; return []; },
    $queryRaw: async () => { parameterizedCalled = true; return []; }
  };

  const repo = new PrismaCatalogRepository(mockPrisma);
  const found = await repo.findProductById("PROD-001' OR '1'='1");
  assert.equal(found, null);
  assert.equal(rawUnsafeCalled, false, 'Tuyệt đối không được gọi $queryRawUnsafe');
  assert.equal(parameterizedCalled, true, 'Phải dùng $queryRaw tham số hóa an toàn');

  // Chặn link_url javascript: trong banner
  await assert.rejects(
    repo.createBanner({ title: 'Test', link: 'javascript:alert(1)' }),
    /Đường dẫn liên kết banner không hợp lệ/
  );

  // Chặn voucher > 100% hoặc <= 0 hoặc ngược ngày
  await assert.rejects(
    repo.createVoucher({ code: 'BAD101', name: 'Lỗi', discountType: 'percent', discountValue: 120 }),
    /100%/
  );
  await assert.rejects(
    repo.createVoucher({ code: 'BADDATE', name: 'Lỗi ngày', discountType: 'fixed', discountValue: 10000, startDate: '2026-12-10', endDate: '2026-12-01' }),
    /Ngày kết thúc voucher/
  );
});

test('Phase 1: AdminUserController chặn xóa Admin cuối cùng, xóa user có lịch sử & email sai', async () => {
  const mockPrisma = {
    users: {
      findUnique: async () => null
    },
    $transaction: async (fn) => fn({
      users: {
        findUnique: async ({ where }) => where.id === 'ADMIN-LAST'
          ? { id: 'ADMIN-LAST', role: 'admin', is_active: true }
          : { id: 'CUST-HIST', role: 'customer', is_active: true },
        count: async () => 1
      },
      orders: { count: async () => 2 },
      reviews: { count: async () => 0 },
      delivery_quote_requests: { count: async () => 0 }
    })
  };

  const ctrl = new AdminUserController(mockPrisma, { hash: async (p) => p });

  const badEmailRes = createMockRes();
  await ctrl.createUser({ body: { name: 'A', email: 'not-valid', password: 'Password123', role: 'staff' } }, badEmailRes);
  assert.equal(badEmailRes.statusCode, 400);

  const lastAdminRes = createMockRes();
  await ctrl.deleteUser({ params: { id: 'ADMIN-LAST' }, user: { id: 'OTHER-ADMIN' } }, lastAdminRes);
  assert.equal(lastAdminRes.statusCode, 409);
  assert.equal(lastAdminRes.body.error.code, 'LAST_ACTIVE_ADMIN');

  const histUserRes = createMockRes();
  await ctrl.deleteUser({ params: { id: 'CUST-HIST' }, user: { id: 'OTHER-ADMIN' } }, histUserRes);
  assert.equal(histUserRes.statusCode, 409);
  assert.equal(histUserRes.body.error.code, 'USER_HAS_HISTORY');
});

test('Phase 1: JwtTokenAdapter & roleGuard bảo vệ phân quyền chặt chẽ', () => {
  const jwtAdapter = new JwtTokenAdapter('super-secret-key-for-unit-test-only-32chars');
  const token = jwtAdapter.generate({ id: 'U1', role: 'staff' });
  const decoded = jwtAdapter.verify(token);
  assert.equal(decoded.id, 'U1');

  // Token alg=none bị từ chối
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify({ id: 'U1', role: 'admin' })).toString('base64url');
  assert.throws(() => jwtAdapter.verify(`${headerB64}.${payloadB64}.`), /Token xác thực không hợp lệ/);

  // roleGuard('admin') chặn staff 403
  const guard = roleGuard('admin');
  const res = createMockRes();
  let nextCalled = false;
  guard({ user: { id: 'U2', role: 'staff' } }, res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
});

test('Phase 2: Express HTTP Security Headers, Payload Limit 150KB, JSON error & Cron Guard', async () => {
  let srv;
  await new Promise((resolve) => {
    srv = app.listen(0, '127.0.0.1', resolve);
  });
  const port = srv.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Security Headers & no x-powered-by on storefront
    const homeRes = await fetch(`${baseUrl}/policies.html`);
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.headers.get('x-powered-by'), null);
    assert.equal(homeRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(homeRes.headers.get('x-frame-options'), 'DENY');
    assert.ok(homeRes.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"));

    // 2. robots.txt exists
    const robotsRes = await fetch(`${baseUrl}/robots.txt`);
    assert.equal(robotsRes.status, 200);
    const robotsText = await robotsRes.text();
    assert.ok(robotsText.includes('Disallow: /admin.html'));

    // 3. Payload limit > 150KB bị chặn 413 trên tuyến không phải upload ảnh
    const hugeBody = JSON.stringify({ message: 'A'.repeat(220 * 1024) });
    const tooLargeRes = await fetch(`${baseUrl}/api/orders/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: hugeBody
    });
    assert.equal(tooLargeRes.status, 413);

    // 4. Malformed JSON trả 400 sạch không lộ stack trace
    const badJsonRes = await fetch(`${baseUrl}/api/orders/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"orderCode":'
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonBody = await badJsonRes.json();
    assert.equal(badJsonBody.error?.code, 'INVALID_JSON');

    // 5. Internal cron endpoint không có secret trả 503 hoặc sai secret trả 401
    const cronRes = await fetch(`${baseUrl}/api/internal/run-expiry`, { method: 'POST' });
    assert.ok([401, 503].includes(cronRes.status));

    // 6. POST /api/chat rỗng bị chặn 400
    const emptyChatRes = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '   ' })
    });
    assert.equal(emptyChatRes.status, 400);
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});

test('Phase 3: Kiểm tra sức chứa khung giờ & chính sách giao hàng đồng bộ giữa Frontend/Backend', async () => {
  const service = new OrderService(
    {
      countActiveOrdersInSlot: async () => 20
    },
    new DeliveryService(),
    24,
    null,
    null,
    { openHour: 8, closeHour: 21, expressCutoffHour: 18, maxOrdersPerSlot: 20 }
  );
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  await assert.rejects(
    service.createOrder({
      orderData: {
        deliveryDate: tomorrow,
        deliverySlot: 'Sáng (08:00 - 12:00)',
        items: [{ productId: 'PROD-001', quantity: 1 }]
      },
      userId: null
    }),
    /kín lịch/
  );

  // Kiểm tra không còn href="#" chết trong index.html & detail.html và không còn chuỗi FreeShip/COD sai trong chatbot.js
  const rootDir = path.resolve(process.cwd());
  const indexHtml = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf8');
  const detailHtml = fs.readFileSync(path.join(rootDir, 'public/detail.html'), 'utf8');
  const chatbotJs = fs.readFileSync(path.join(rootDir, 'public/js/chatbot.js'), 'utf8');
  assert.equal(indexHtml.includes('href="#"'), false, 'index.html không còn dead link href="#"');
  assert.equal(detailHtml.includes('href="#"'), false, 'detail.html không còn dead link href="#"');
  assert.equal(chatbotJs.includes('FreeShip đơn từ 350k'), false, 'chatbot.js không còn quảng cáo sai FreeShip 350k');
  assert.equal(chatbotJs.includes('thanh toán tiền (COD)'), false, 'chatbot.js không còn quảng cáo sai COD 0đ');

  const ordersHtml = fs.readFileSync(path.join(rootDir, 'public/orders.html'), 'utf8');
  assert.equal(detailHtml.includes('cho đơn từ 350k'), false, 'detail.html không còn banner cũ 350k');
  assert.equal(ordersHtml.includes('cho đơn từ 350k'), false, 'orders.html không còn banner cũ 350k');
});

test('Phase 4.1: Kiểm tra soldCount, chuẩn hóa màu ket-hop -> da-sac, XSS Active Filter Tags & đồng bộ UI lọc', async () => {
  const repo = new PrismaCatalogRepository({
    products: {
      findMany: async () => [
        { id: 'P-1', name: 'Hoa A', price: 100000, original_price: 120000, cost_price: 50000, stock: 5, image_url: './images/300.webp', description: 'M', color: 'ket-hop', category_id: '1', is_active: true, created_at: new Date(), categories: { name: 'Hoa Kẽm', slug: 'hoa-kem' }, reviews: [] }
      ]
    },
    order_items: {
      groupBy: async () => [{ product_id: 'P-1', _sum: { quantity: 9 } }]
    }
  });
  const list = await repo.findProducts();
  assert.equal(list[0].soldCount, 9);
  assert.equal(list[0].color, 'da-sac');

  const rootDir = path.resolve(process.cwd());
  const indexHtml = fs.readFileSync(path.join(rootDir, 'public/index.html'), 'utf8');
  const responsiveCss = fs.readFileSync(path.join(rootDir, 'public/css/responsive.css'), 'utf8');
  const mainJs = fs.readFileSync(path.join(rootDir, 'public/js/main.js'), 'utf8');

  assert.ok(responsiveCss.includes('.sidebar-backdrop.open'), 'Backdrop lọc mobile phải hỗ trợ class .open');
  assert.ok(indexHtml.includes('name="sidebarMaterial" value="all" checked'), 'Chất liệu mặc định phải chọn Tất cả (all)');
  assert.ok(indexHtml.includes('id="sidebarCategoryOptions"'), 'Sidebar cần có hộp lọc danh mục');
  assert.ok(indexHtml.includes('id="searchClearBtn"'), 'Ô tìm kiếm cần có nút xóa nhanh từ khóa');
  assert.ok(mainJs.includes('escapeHTML(item.label)'), 'Tag lọc URL phải thoát HTML chống DOM XSS');
  assert.ok(!mainJs.includes("currentPriceRange === 'all' ? ''"), 'Select mức giá Header không gán chuỗi rỗng gây trắng chữ');
});
