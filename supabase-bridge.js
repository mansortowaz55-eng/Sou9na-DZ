(() => {
  'use strict';

  const SUPABASE_URL = 'https://kjqujzgszyaoqowkcmgp.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_D1Uln8aCJW-otpXlI7eC5g_ZV4uMC0P';
  const CACHE_KEY = 'sou9na_bridge_listings_v1';

  const client =
    window.supabaseClient ||
    (window.supabase && typeof window.supabase.createClient === 'function'
      ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
      : null);

  const cleanText = (val, maxLen = 300) =>
    String(val ?? '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim()
      .slice(0, maxLen);

  const safePhone = (raw) => String(raw ?? '').replace(/[^\d+]/g, '').slice(0, 20);

  const parsePrice = (raw) => {
    const n = Number(String(raw ?? '').replace(/[^\d.]/g, ''));
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };

  function safeUrl(raw) {
    const val = cleanText(raw, 500);
    if (!val) return 'logo.jpg';
    try {
      const u = new URL(val, window.location.origin);
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    } catch (_) {}
    return 'logo.jpg';
  }

  async function loadPublishedListings() {
    if (!client) return JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');

    const { data, error } = await client
      .from('listings')
      .select(
        'id, title, category, wilaya, price, phone, description, status, is_vip, seller_name, image_url, address, created_at'
      )
      .eq('status', 'published')
      .order('is_vip', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) return JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');

    const rows = Array.isArray(data) ? data : [];
    localStorage.setItem(CACHE_KEY, JSON.stringify(rows));
    return rows;
  }

  async function submitPendingListing(input) {
    const payload = {
      title: cleanText(input.title, 120),
      category: cleanText(input.category, 60),
      wilaya: cleanText(input.wilaya, 40),
      price: parsePrice(input.price),
      phone: safePhone(input.phone),
      description: cleanText(input.description, 1500),
      seller_name: cleanText(input.seller_name, 80),
      image_url: safeUrl(input.image_url),
      address: cleanText(input.address, 160),
      rip: cleanText(input.rip, 40) || null,
      status: 'pending',
      is_vip: false
    };

    if (!payload.title || !payload.phone) {
      return { ok: false, error: 'العنوان ورقم الهاتف مطلوبان.' };
    }
    if (!client) return { ok: false, error: 'تعذر تهيئة عميل Supabase.' };

    const { error } = await client.from('listings').insert([payload]);
    if (error) return { ok: false, error: 'فشل إرسال الإعلان للمراجعة.' };
    return { ok: true, message: 'تم إرسال الإعلان للمراجعة.' };
  }

  function renderSafeCards(container, items) {
    if (!container) return;
    container.textContent = '';

    if (!items.length) {
      const p = document.createElement('p');
      p.textContent = 'لا توجد إعلانات منشورة حالياً.';
      container.appendChild(p);
      return;
    }

    for (const row of items) {
      const card = document.createElement('article');
      card.className = 'sou9na-bridge-card';

      const img = document.createElement('img');
      img.src = safeUrl(row.image_url);
      img.alt = cleanText(row.title, 120);
      img.loading = 'lazy';

      const title = document.createElement('h3');
      title.textContent = cleanText(row.title, 120);

      const meta = document.createElement('p');
      const priceText = `${Number(row.price || 0).toLocaleString('ar-DZ')} دج`;
      meta.textContent = [cleanText(row.wilaya, 40), cleanText(row.category, 60), priceText]
        .filter(Boolean)
        .join(' • ');

      const desc = document.createElement('p');
      desc.textContent = cleanText(row.description, 400);

      card.append(img, title, meta);
      if (row.seller_name) {
        const seller = document.createElement('p');
        seller.textContent = `البائع: ${cleanText(row.seller_name, 80)}`;
        card.appendChild(seller);
      }
      card.appendChild(desc);
      container.appendChild(card);
    }
  }

  window.Sou9naBridge = { loadPublishedListings, submitPendingListing, renderSafeCards };

  document.addEventListener('DOMContentLoaded', async () => {
    const target =
      document.querySelector('[data-sou9na-listings]') ||
      document.getElementById('listings-bridge') ||
      null;
    if (!target) return;
    renderSafeCards(target, await loadPublishedListings());
  });
})();

