/**
 * tests/e2e/storefront-browse-search.test.js
 * Kiểm thử trình duyệt thật (Playwright Chromium Headless) cho toàn bộ quy trình
 * lướt xem, tìm kiếm, lọc đa tiêu chí, sắp xếp, phân trang, chống DOM XSS,
 * xem chi tiết sản phẩm & giao diện Mobile Drawer/Backdrop của shopHoa.
 *
 * Chạy cô lập bằng Express fixture server trên loopback ephemeral port (0 ghi vào TiDB/MySQL thật).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { chromium } from 'playwright';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

const FIXTURE_CATEGORIES = [
  { id: '1', name: 'Bó Hoa Kẽm Nhung', slug: 'hoa-kem-nhung' },
  { id: '2', name: 'Bó Hoa Sinh Nhật', slug: 'bo-hoa-sinh-nhat' },
  { id: '3', name: 'Giỏ & Hộp Hoa', slug: 'gio-hop-hoa' },
  { id: '4', name: 'Hoa Để Bàn Mini', slug: 'hoa-de-ban-mini' },
  { id: '5', name: 'Lẵng Hoa Khai Trương', slug: 'hoa-khai-truong' }
];

const FIXTURE_PRODUCTS = [
  {
    id: 'PROD-BEST',
    categoryId: '1',
    category_id: '1',
    categoryName: 'Bó Hoa Kẽm Nhung',
    categorySlug: 'hoa-kem-nhung',
    name: 'Bó Hoa Hồng Nhung Đỏ Quyến Rũ',
    price: 380000,
    originalPrice: 450000,
    stock: 15,
    soldCount: 25,
    image: './images/350k.webp',
    description: 'Bó hoa hồng kẽm nhung đỏ thắm sang trọng tặng người thương',
    badge: '',
    color: 'do',
    flowerType: 'hoa-hong',
    occasion: 'ky-niem',
    material: 'kem-nhung',
    rating: 4.9,
    reviewCount: 12,
    isActive: true,
    createdAt: '2026-09-10T08:00:00.000Z'
  },
  {
    id: 'PROD-ML99NEW',
    categoryId: '2',
    category_id: '2',
    categoryName: 'Bó Hoa Sinh Nhật',
    categorySlug: 'bo-hoa-sinh-nhat',
    name: 'Bó Hoa Tulip Pastel Mới Ra Mắt',
    price: 350000,
    originalPrice: 350000,
    stock: 12,
    soldCount: 1,
    image: './images/350.webp',
    description: 'Mẫu tulip kẽm nhung mới nhất uốn thủ công sắc hồng pastel dịu nhẹ',
    badge: 'Mới',
    color: 'hong',
    flowerType: 'tulip',
    occasion: 'sinh-nhat',
    material: 'kem-nhung',
    rating: 5,
    reviewCount: 2,
    isActive: true,
    createdAt: '2026-12-01T10:00:00.000Z'
  },
  {
    id: 'PROD-003',
    categoryId: '5',
    category_id: '5',
    categoryName: 'Lẵng Hoa Khai Trương',
    categorySlug: 'hoa-khai-truong',
    name: 'Bó Hoa Hướng Dương Rực Rỡ 20/11',
    price: 420000,
    originalPrice: 520000,
    stock: 10,
    soldCount: 14,
    image: './images/450k.webp',
    description: 'Hướng dương kẽm nhung vàng tươi rạng rỡ tri ân thầy cô và khai trương',
    badge: 'Bán chạy',
    color: 'vang',
    flowerType: 'huong-duong',
    occasion: '20-11',
    material: 'kem-nhung',
    rating: 4.8,
    reviewCount: 7,
    isActive: true,
    createdAt: '2026-10-05T08:00:00.000Z'
  },
  {
    id: 'PROD-004',
    categoryId: '3',
    category_id: '3',
    categoryName: 'Giỏ & Hộp Hoa',
    categorySlug: 'gio-hop-hoa',
    name: 'Giỏ Hoa Đa Sắc Bloom Of Spring',
    price: 490000,
    originalPrice: 600000,
    stock: 8,
    soldCount: 9,
    image: './images/bloom-of-spring.webp',
    description: 'Giỏ hoa kết hợp nhiều màu sắc rực rỡ tặng sinh nhật',
    badge: 'Bán chạy',
    color: 'ket-hop', // Giả lập giá trị cũ từ DB trước chuẩn hóa hoặc để test chuẩn hóa ở client/rules
    flowerType: 'khac',
    occasion: 'sinh-nhat',
    material: 'kem-nhung',
    rating: 4.7,
    reviewCount: 5,
    isActive: true,
    createdAt: '2026-10-12T08:00:00.000Z'
  },
  {
    id: 'PROD-005',
    categoryId: '4',
    category_id: '4',
    categoryName: 'Hoa Để Bàn Mini',
    categorySlug: 'hoa-de-ban-mini',
    name: 'Cành Hoa Tulip Cam Mini Để Bàn',
    price: 45000,
    originalPrice: 60000,
    stock: 30,
    soldCount: 18,
    image: './images/300.webp',
    description: 'Cành tulip mini giấy nhún thủ công nhỏ xinh trang trí góc học tập',
    badge: '',
    color: 'cam',
    flowerType: 'tulip',
    occasion: 'de-ban',
    material: 'giay-nhun',
    rating: 4.6,
    reviewCount: 4,
    isActive: true,
    createdAt: '2026-10-15T08:00:00.000Z'
  },
  {
    id: 'PROD-006',
    categoryId: '1',
    category_id: '1',
    categoryName: 'Bó Hoa Kẽm Nhung',
    categorySlug: 'hoa-kem-nhung',
    name: 'Bó Hoa Baby Xanh Biển Thanh Khiết',
    price: 550000,
    originalPrice: 550000,
    stock: 6,
    soldCount: 6,
    image: './images/baby-xanh-bien.webp',
    description: 'Bó hoa baby sắc xanh lam dịu mắt thích hợp tặng bạn bè',
    badge: 'Handmade',
    color: 'xanh',
    flowerType: 'baby-lavender',
    occasion: 'sinh-nhat',
    material: 'kem-nhung',
    rating: 5,
    reviewCount: 3,
    isActive: true,
    createdAt: '2026-10-18T08:00:00.000Z'
  },
  {
    id: 'PROD-007',
    categoryId: '2',
    category_id: '2',
    categoryName: 'Bó Hoa Sinh Nhật',
    categorySlug: 'bo-hoa-sinh-nhat',
    name: 'Bó Hoa Cúc Họa Mi Trắng Tinh Khôi',
    price: 290000,
    originalPrice: 360000,
    stock: 14,
    soldCount: 4,
    image: './images/500k.webp',
    description: 'Bó cúc họa mi trắng len móc thủ công tinh tế nhẹ nhàng',
    badge: '',
    color: 'trang',
    flowerType: 'hoa-ly-cuc',
    occasion: 'sinh-nhat',
    material: 'len',
    rating: 4.9,
    reviewCount: 6,
    isActive: true,
    createdAt: '2026-10-20T08:00:00.000Z'
  },
  {
    id: 'PROD-008',
    categoryId: '1',
    category_id: '1',
    categoryName: 'Bó Hoa Kẽm Nhung',
    categorySlug: 'hoa-kem-nhung',
    name: 'Bó Hoa Lavender Tím Son Sắt',
    price: 399000,
    originalPrice: 499000,
    stock: 9,
    soldCount: 5,
    image: './images/399.webp',
    description: 'Oải hương tím lãng mạn tượng trưng cho tình yêu thủy chung',
    badge: '',
    color: 'tim',
    flowerType: 'baby-lavender',
    occasion: 'ky-niem',
    material: 'kem-nhung',
    rating: 4.8,
    reviewCount: 4,
    isActive: true,
    createdAt: '2026-10-22T08:00:00.000Z'
  },
  {
    id: 'PROD-009',
    categoryId: '3',
    category_id: '3',
    categoryName: 'Giỏ & Hộp Hoa',
    categorySlug: 'gio-hop-hoa',
    name: 'Hộp Hoa Mẫu Đơn Hồng Ngọt Ngào',
    price: 600000,
    originalPrice: 750000,
    stock: 5,
    soldCount: 3,
    image: './images/600k.webp',
    description: 'Hộp quà mẫu đơn hồng sang trọng dành tặng mẹ và người yêu',
    badge: '',
    color: 'hong',
    flowerType: 'mau-don',
    occasion: 'sinh-nhat',
    material: 'kem-nhung',
    rating: 5,
    reviewCount: 8,
    isActive: true,
    createdAt: '2026-10-25T08:00:00.000Z'
  },
  {
    id: 'PROD-010',
    categoryId: '5',
    category_id: '5',
    categoryName: 'Lẵng Hoa Khai Trương',
    categorySlug: 'hoa-khai-truong',
    name: 'Lẵng Hoa Khai Trương Tài Lộc Sunset',
    price: 580000,
    originalPrice: 680000,
    stock: 4,
    soldCount: 2,
    image: './images/550k.webp',
    description: 'Lẵng hoa hướng dương phối sắc cam vàng mừng khai trương hồng phát',
    badge: '',
    color: 'cam',
    flowerType: 'huong-duong',
    occasion: 'khai-truong',
    material: 'kem-nhung',
    rating: 4.7,
    reviewCount: 2,
    isActive: true,
    createdAt: '2026-10-28T08:00:00.000Z'
  },
  {
    id: 'PROD-011',
    categoryId: '4',
    category_id: '4',
    categoryName: 'Hoa Để Bàn Mini',
    categorySlug: 'hoa-de-ban-mini',
    name: 'Chậu Hoa Tulip Vàng Để Bàn',
    price: 180000,
    originalPrice: 180000,
    stock: 20,
    soldCount: 7,
    image: './images/499.webp',
    description: 'Chậu hoa tulip vàng nhỏ gọn xinh xắn trang trí bàn làm việc',
    badge: '',
    color: 'vang',
    flowerType: 'tulip',
    occasion: 'de-ban',
    material: 'kem-nhung',
    rating: 4.5,
    reviewCount: 1,
    isActive: true,
    createdAt: '2026-11-01T08:00:00.000Z'
  },
  {
    id: 'PROD-012',
    categoryId: '2',
    category_id: '2',
    categoryName: 'Bó Hoa Sinh Nhật',
    categorySlug: 'bo-hoa-sinh-nhat',
    name: 'Bó Hoa Hồng Cam Hoàng Hôn',
    price: 410000,
    originalPrice: 410000,
    stock: 11,
    soldCount: 11,
    image: './images/501.webp',
    description: 'Bó hoa hồng tone cam ấm áp cho ngày sinh nhật đáng nhớ',
    badge: '',
    color: 'cam',
    flowerType: 'hoa-hong',
    occasion: 'sinh-nhat',
    material: 'kem-nhung',
    rating: 4.9,
    reviewCount: 5,
    isActive: true,
    createdAt: '2026-11-05T08:00:00.000Z'
  }
];

function createFixtureApp() {
  const app = express();
  app.use(express.json({ limit: '150kb' }));

  app.use('/images', (req, res, next) => {
    if (req.path.match(/\.(png|jpg|jpeg)$/i)) {
      const webpFilename = req.path.replace(/\.(png|jpg|jpeg)$/i, '.webp');
      const webpPath = path.join(PUBLIC_DIR, 'images', webpFilename);
      if (fs.existsSync(webpPath)) {
        res.setHeader('Content-Type', 'image/webp');
        return res.sendFile(webpPath);
      }
    }
    return next();
  });

  app.use(express.static(PUBLIC_DIR));

  app.get('/api/categories', (_req, res) => res.json(FIXTURE_CATEGORIES));
  app.get('/api/products', (_req, res) => res.json(FIXTURE_PRODUCTS));
  app.get('/api/products/:id', (req, res) => {
    const found = FIXTURE_PRODUCTS.find(p => String(p.id) === String(req.params.id));
    if (!found) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } });
    return res.json(found);
  });
  app.get('/api/banners', (_req, res) => res.json([
    {
      id: 'BAN-1',
      title: 'Bộ Sưu Tập Hoa Kẽm Nhung 2026',
      image_url: './images/350.webp',
      link_url: '#products',
      display_order: 1,
      is_active: true,
      theme: 'default',
      tag: 'Thủ Công Tinh Xảo',
      desc: 'Từng cành hoa kẽm nhung uốn nắn thủ công 100%, giữ trọn vẻ đẹp bền lâu.',
      ctaText: 'Khám Phá Các Mẫu Hoa'
    }
  ]));
  app.get('/api/promotions', (_req, res) => res.json([
    {
      id: 'VOUCH-1',
      code: 'HOAXUAN20',
      name: 'Ưu đãi Khách Mới',
      discountType: 'fixed',
      discountValue: 20000,
      minOrder: 200000,
      scope: 'all',
      active: true
    }
  ]));
  app.get('/api/addons', (_req, res) => res.json([]));
  app.get('/api/reviews', (_req, res) => res.json([]));
  app.get('/api/reviews/check-eligibility', (_req, res) => res.json({ eligible: false }));
  app.get('/api/wishlist', (_req, res) => res.json([]));
  app.get('/api/notifications', (_req, res) => res.json([]));
  app.get('/api/auth/me', (_req, res) => res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Guest' } }));
  app.get('/api/sepay/config', (_req, res) => res.json({
    simulationOnly: true,
    bankCode: 'LOCAL-MOCK',
    accountNumber: '',
    accountHolder: ''
  }));

  return app;
}

test('E2E Storefront Browser: Lướt xem, tìm kiếm có dấu/không dấu, lọc đa tiêu chí, sắp xếp, phân trang, XSS guard & Mobile UI', async () => {
  const testApp = createFixtureApp();
  let server;
  let browser;

  try {
    await new Promise((resolve) => {
      server = testApp.listen(0, '127.0.0.1', resolve);
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    const pageErrors = [];
    const sameOriginFailures = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      const url = res.url();
      if (url.startsWith(baseUrl) && res.status() >= 400 && !url.includes('/api/auth/me')) {
        sameOriginFailures.push(`${res.status()} ${url}`);
      }
    });

    // =========================================================================
    // KỊCH BẢN 1: LƯỚT TRANG CHỦ, ẢNH TẢI ĐẦY ĐỦ, BÁN CHẠY / MỚI NHẤT & PHÂN TRANG
    // =========================================================================
    await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#productList .product-card');

    assert.equal(await page.locator('#productCount').textContent(), '12', 'Tổng sản phẩm hiển thị 12 mẫu');
    assert.equal(await page.locator('#productList .product-card').count(), 8, 'Trang 1 hiển thị 8 sản phẩm');

    // Cuộn tới lưới sản phẩm để kích hoạt loading="lazy" và kiểm tra toàn bộ ảnh tải hợp lệ
    await page.locator('#productList').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => {
      const imgs = [...document.querySelectorAll('#productList .product-card img')];
      return imgs.length > 0 && imgs.every(img => img.complete && img.naturalWidth > 0);
    }, { timeout: 5000 });
    const brokenImages = await page.evaluate(() => {
      return [...document.querySelectorAll('#productList .product-card img')]
        .filter(img => !img.complete || img.naturalWidth === 0)
        .map(img => img.getAttribute('src'));
    });
    assert.deepEqual(brokenImages, [], 'Tất cả ảnh sản phẩm trang 1 phải tải thành công');

    // Best Sellers đầu tiên phải là PROD-BEST (soldCount=25), New Arrivals đầu tiên phải là PROD-ML99NEW (createdAt mới nhất)
    const firstBestId = await page.locator('#bestSellersList .product-card').first().getAttribute('data-id');
    const firstNewId = await page.locator('#newArrivalsList .product-card').first().getAttribute('data-id');
    assert.equal(firstBestId, 'PROD-BEST', 'Bán chạy nhất đầu tiên phải là PROD-BEST (soldCount=25)');
    assert.equal(firstNewId, 'PROD-ML99NEW', 'Mới nhất đầu tiên phải là PROD-ML99NEW (createdAt mới nhất)');

    // Chuyển trang 2 -> 4 sản phẩm còn lại
    await page.locator('#catalogPagination button[data-page="2"]').click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#productList .product-card').count(), 4, 'Trang 2 hiển thị đúng 4 sản phẩm còn lại');

    // Bấm "Xem tất cả hoa ->" ở mục Bán chạy -> tự động đặt sort = bestseller và về trang 1
    await page.locator('#bestSellersSection .section-link-more').click();
    await page.waitForTimeout(150);
    assert.equal(await page.locator('#catalogSortSelect').inputValue(), 'bestseller');
    assert.equal(await page.locator('#productList .product-card').first().getAttribute('data-id'), 'PROD-BEST');

    // =========================================================================
    // KỊCH BẢN 2: TÌM KIẾM KHÔNG DẤU, CÓ DẤU, NÚT SEARCH, NÚT XÓA & ACTIVE TAGS
    // =========================================================================
    await page.fill('#searchInput', 'huong duong');
    await page.waitForTimeout(300); // Chờ debounce 180ms + render
    assert.equal(await page.locator('#productCount').textContent(), '2', 'Tìm "huong duong" không dấu phải khớp 2 mẫu');
    assert.equal(await page.locator('#searchClearBtn').evaluate(el => el.classList.contains('hidden')), false, 'Nút xóa nhanh phải hiện khi có từ khóa');
    assert.match(await page.locator('#activeFilterTagsList').textContent(), /Từ khóa: "huong duong"/);

    // Xóa bằng nút X trong ô tìm kiếm
    await page.locator('#searchClearBtn').click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#productCount').textContent(), '12', 'Sau khi xóa từ khóa phải khôi phục đủ 12 sản phẩm');

    // Gõ từ khóa có dấu và bấm nút kính lúp #searchBtn
    await page.fill('#searchInput', 'Mẫu Đơn');
    await page.locator('#searchBtn').click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#productCount').textContent(), '1', 'Tìm "Mẫu Đơn" có dấu phải khớp đúng 1 sản phẩm');
    assert.equal(await page.locator('#productList .product-card').first().getAttribute('data-id'), 'PROD-009');
    assert.ok(page.url().includes('search='), 'URL đồng bộ tham số ?search=');

    // Xóa từ khóa bằng tag filter
    await page.locator('#activeFilterTagsList .tag-remove[data-clear="search"]').click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#productCount').textContent(), '12');

    // =========================================================================
    // KỊCH BẢN 3: BỘ LỌC HEADER GIÁ, SIDEBAR CHẤT LIỆU/MÀU SẮC (ket-hop <-> da-sac) & DANH MỤC
    // =========================================================================
    await page.selectOption('#headerPriceFilter', 'under-50');
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#productCount').textContent(), '1', 'Mức giá < 50k phải lọc đúng 1 mẫu 45k');
    assert.equal(await page.locator('input[name="sidebarPrice"][value="under-50"]').isChecked(), true, 'Sidebar price đồng bộ theo Header');

    // Chọn "Tất cả mức giá" trên Sidebar -> Header Select phải về 'all' (không bị trống trắng)
    await page.locator('label.filter-check-label:has(input[name="sidebarPrice"][value="all"])').click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#headerPriceFilter').inputValue(), 'all', 'Select giá Header phải quay về "all" thay vì chuỗi rỗng');

    // Lọc màu Đa Sắc (da-sac) -> phải tìm thấy sản phẩm DB màu ket-hop (PROD-004)
    await page.locator('.sidebar-color-btn[data-color="da-sac"]').click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#productList .product-card').first().getAttribute('data-id'), 'PROD-004', 'Lọc da-sac phải khớp sản phẩm màu ket-hop');

    // Lọc chất liệu Giấy nhún rồi Reset -> radio phải quay về "all" (không tick giả "kem-nhung")
    await page.locator('label.filter-check-label:has(input[name="sidebarMaterial"][value="giay-nhun"])').click();
    await page.waitForTimeout(100);
    await page.locator('#btnSidebarReset').click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('input[name="sidebarMaterial"][value="all"]').isChecked(), true, 'Sau reset, radio Chất liệu phải chọn "all"');
    assert.equal(await page.locator('input[name="sidebarMaterial"][value="kem-nhung"]').isChecked(), false, 'Không được tick giả vào "kem-nhung"');

    // Lọc Danh mục "Giỏ & Hộp Hoa" (value="3") trực tiếp từ Sidebar
    await page.locator('label.filter-check-label:has(input[name="sidebarCategory"][value="3"])').click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#productCount').textContent(), '2', 'Danh mục 3 (Giỏ & Hộp Hoa) phải lọc đúng 2 sản phẩm');

    // =========================================================================
    // KỊCH BẢN 4: CHỐNG REFLECTED DOM XSS QUA URL PARAMS & DEEP-LINK PHÂN TRANG
    // =========================================================================
    const xssPayload = '<img src=x onerror="window.__xssTriggered=1">';
    await page.goto(`${baseUrl}/index.html?color=${encodeURIComponent(xssPayload)}&search=${encodeURIComponent('<svg onload="window.__xssTriggered=2">')}#products`, {
      waitUntil: 'domcontentloaded'
    });
    await page.waitForSelector('#activeFilterTagsList .active-filter-tag');

    const xssFlag = await page.evaluate(() => window.__xssTriggered);
    assert.equal(xssFlag, undefined, 'Tuyệt đối không cho payload XSS từ URL thực thi');
    const injectedNodes = await page.locator('#activeFilterTagsList img, #activeFilterTagsList svg, #activeFilterTagsList script').count();
    assert.equal(injectedNodes, 0, 'Không được sinh DOM HTML tag từ URL query parameter');

    // Kiểm tra ?page=2 được giữ nguyên sau tải trang
    await page.goto(`${baseUrl}/index.html?page=2#products`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#catalogPagination button[data-page="2"].active');
    assert.equal(await page.locator('#productList .product-card').count(), 4, 'Deep-link ?page=2 phải giữ nguyên trang 2');

    // =========================================================================
    // KỊCH BẢN 5: CHI TIẾT SẢN PHẨM + BREADCRUMB + MOBILE VIEWPORT & BACKDROP
    // =========================================================================
    await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#productList .product-card');
    await page.locator('#productList .product-card[data-id="PROD-009"] a.product-img-link').click();
    await page.waitForURL(/\/detail\.html\?id=PROD-009/);
    await page.waitForSelector('.detail-title');

    assert.match(await page.locator('.detail-title').textContent(), /Mẫu Đơn Hồng/);
    const bcHref = await page.locator('#breadcrumbCategory').getAttribute('href');
    assert.ok(bcHref && bcHref.includes('category=3'), 'Breadcrumb danh mục phải trỏ đúng về ?category=3#products');

    // Chuyển sang Mobile Viewport (390x844) kiểm tra bố cục, Filter Backdrop & Drawer Search
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#breadcrumbCategory').click();
    await page.waitForURL(/\/index\.html\?category=3/);
    await page.waitForSelector('#productList .product-card');

    const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert.equal(hasHorizontalOverflow, false, 'Giao diện mobile 390px không được tràn chiều ngang');

    // Mở Bộ lọc Mobile và kiểm tra #sidebarBackdrop.open hiển thị
    await page.locator('#btnOpenMobileFilter').click();
    await page.waitForFunction(() => {
      const el = document.querySelector('#sidebarBackdrop');
      return el && el.classList.contains('open') && window.getComputedStyle(el).opacity === '1';
    }, { timeout: 2000 });
    const backdropState = await page.evaluate(() => {
      const el = document.querySelector('#sidebarBackdrop');
      const style = window.getComputedStyle(el);
      return { hasOpen: el.classList.contains('open'), visibility: style.visibility, opacity: style.opacity };
    });
    assert.equal(backdropState.hasOpen, true);
    assert.equal(backdropState.visibility, 'visible', 'Backdrop bộ lọc mobile phải visible khi mở');
    assert.equal(backdropState.opacity, '1', 'Backdrop bộ lọc mobile phải có opacity = 1');

    // Đóng bộ lọc mobile qua nút X
    await page.locator('#btnCloseSidebar').click();
    await page.waitForTimeout(150);
    assert.equal(await page.locator('#catalogSidebar').evaluate(el => el.classList.contains('open')), false);

    // Tìm kiếm qua Mobile Hamburger Drawer
    await page.locator('#mobileHamburgerBtn').click();
    await page.waitForTimeout(150);
    await page.fill('#drawerSearchInput', 'tulip');
    await page.locator('#drawerSearchBtn').click();
    await page.waitForTimeout(200);

    // Xác nhận sau khi reset category về '0' từ URL ?category=3 + search 'tulip', nút xóa search đã hiện
    assert.equal(await page.locator('#searchClearBtn').evaluate(el => el.classList.contains('hidden')), false);
    assert.equal(await page.locator('#mobileBottomNav').isVisible(), true, 'Thanh điều hướng đáy Mobile phải hiển thị');

    assert.deepEqual(pageErrors, [], `Không được phát sinh JS runtime errors: ${pageErrors.join(' | ')}`);
    assert.deepEqual(sameOriginFailures, [], `Không được phát sinh lỗi HTTP nội bộ: ${sameOriginFailures.join(' | ')}`);
  } finally {
    if (browser) await browser.close();
    if (server) await new Promise((resolve) => server.close(resolve));
  }
});
