(() => {
  'use strict';

  const SUPABASE_URL = 'https://kjqujzgszyaoqowkcmgp.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_D1Uln8aCJW-otpXlI7eC5g_ZV4uMC0P';
  const CACHE_KEY = 'sou9na_bridge_reviews_v1';

  const client =
    window.supabaseClient ||
    (window.supabase && typeof window.supabase.createClient === 'function'
      ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
      : null);

  const cleanText = (val, maxLen = 400) =>
    String(val ?? '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim()
      .slice(0, maxLen);

  const clampRating = (raw) => {
    const n = Number(raw);
    if (!Number.isFinite(n)) return 5;
    return Math.min(5, Math.max(1, Math.round(n)));
  };

  async function loadPublishedReviews(listingId = null) {
    if (!client) return JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');

    let query = client
      .from('reviews')
      .select('id, listing_id, reviewer_name, rating, comment, status, created_at')
      .eq('status', 'published')
      .order('created_at', { ascending: false });

    if (listingId) {
      query = query.eq('listing_id', listingId);
    }

    const { data, error } = await query;
    if (error) return JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');

    const rows = Array.isArray(data) ? data : [];
    if (!listingId) {
      localStorage.setItem(CACHE_KEY, JSON.stringify(rows));
    }
    return rows;
  }

  async function submitPendingReview(input) {
    const payload = {
      listing_id: input.listing_id ? cleanText(input.listing_id, 80) : null,
      reviewer_name: cleanText(input.reviewer_name, 80) || 'مشتري',
      rating: clampRating(input.rating),
      comment: cleanText(input.comment, 800),
      status: 'pending'
    };

    if (!payload.comment) {
      return { ok: false, error: 'اكتب تعليقاً أو تقييماً أولاً.' };
    }
    if (!client) return { ok: false, error: 'تعذر تهيئة عميل Supabase.' };

    const { error } = await client.from('reviews').insert([payload]);
    if (error) return { ok: false, error: 'فشل إرسال التقييم للمراجعة.' };
    return { ok: true, message: 'تم إرسال التقييم للمراجعة.' };
  }

  function renderSafeReviews(container, items) {
    if (!container) return;
    container.textContent = '';

    if (!items.length) {
      const p = document.createElement('p');
      p.textContent = 'لا توجد تقييمات منشورة حالياً.';
      container.appendChild(p);
      return;
    }

    for (const row of items) {
      const card = document.createElement('article');
      card.className = 'sou9na-review-card';

      const stars = '★'.repeat(clampRating(row.rating)) + '☆'.repeat(5 - clampRating(row.rating));
      const head = document.createElement('strong');
      head.textContent = `${cleanText(row.reviewer_name, 80) || 'مشتري'} • ${stars}`;

      const body = document.createElement('p');
      body.textContent = cleanText(row.comment, 800);

      card.append(head, body);
      container.appendChild(card);
    }
  }

  window.Sou9naReviewsBridge = {
    loadPublishedReviews,
    submitPendingReview,
    renderSafeReviews
  };

  document.addEventListener('DOMContentLoaded', async () => {
    const target =
      document.querySelector('[data-sou9na-reviews]') ||
      document.getElementById('reviews-bridge') ||
      null;
    if (!target) return;
    renderSafeReviews(target, await loadPublishedReviews());
  });
})();

