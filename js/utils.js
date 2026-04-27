/* utils.js — Helper Functions Umum*/


window.Utils = (function() {
    'use strict';


    /* 1. TOAST NOTIFICATION (Pakai untuk kasih feedback ke user (sukses, error, info)) */
    let toastTimer = null;
    
    function showToast(message, type = 'info', duration = 3000) {
        const toast = document.getElementById('toast');
        if (!toast) return;
        
        // Reset class dulu
        toast.className = 'toast';
        toast.classList.add('toast-' + type);
        toast.textContent = message;
        
        // Tampilkan
        requestAnimationFrame(() => toast.classList.add('show'));
        
        // Clear timer lama
        if (toastTimer) clearTimeout(toastTimer);
        
        // Auto-hide
        toastTimer = setTimeout(() => {
            toast.classList.remove('show');
        }, duration);
    }


    /* 2. ESCAPE HTML (Amankan string yang dari data user/API sebelum di-inject ke innerHTML) */
    function escapeHtml(str) {
        if (str == null) return '';
        const div = document.createElement('div');
        div.textContent = String(str);
        return div.innerHTML;
    }


    /* 3. FORMAT ANGKA
       Contoh: 2847 → "2.847", 1200000 → "1,2 jt"
       ------------------------------------------------------------------ */
    function formatNumber(num) {
        if (num == null || isNaN(num)) return '0';
        return Number(num).toLocaleString('id-ID');
    }


    /* 4. FORMAT JARAK
       Contoh: 350 → "350m", 2400 → "2.4km"
       Input dalam meter.
       ------------------------------------------------------------------ */
    function formatDistance(meters) {
        if (meters == null || isNaN(meters)) return '-';
        if (meters < 1000) {
            return Math.round(meters) + ' m';
        }
        return (meters / 1000).toFixed(1) + ' km';
    }


    /* 5. FORMAT DURASI
       Input dalam detik.
       Contoh: 125 → "2 mnt", 3700 → "1j 2mnt"
       ------------------------------------------------------------------ */
    function formatDuration(seconds) {
        if (seconds == null || isNaN(seconds)) return '-';
        const mins = Math.round(seconds / 60);
        if (mins < 60) return mins + ' mnt';
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return h + 'j ' + (m > 0 ? m + 'mnt' : '');
    }


    /* 6. RENDER STAR RATING
       Contoh: 4.5 → "★★★★☆ 4.5"
       ------------------------------------------------------------------ */
    function renderStars(rating) {
        const r = parseFloat(rating) || 0;
        const full = Math.floor(r);
        const hasHalf = (r - full) >= 0.25 && (r - full) < 0.75;
        const fullStars = hasHalf ? full : Math.round(r);
        let stars = '';
        for (let i = 0; i < 5; i++) {
            stars += i < fullStars ? '★' : '☆';
        }
        return stars;
    }


    /* 7. HITUNG SKOR POPULARITAS
       Formula: RATING × ln(JUMLAH_ULASAN + 1)
       Pakai (+1) untuk safety dari log(0) dan log(1)=0.
       ------------------------------------------------------------------ */
    function calcPopularitas(rating, jumlahUlasan) {
        const r = parseFloat(rating) || 0;
        const n = parseInt(jumlahUlasan) || 0;
        if (r === 0 || n === 0) return 0;
        return r * Math.log(n + 1);
    }


    /* 8. FLYTO ke koordinat di peta
       Pakai untuk navigasi ke titik saat user klik di daftar hasil
       ------------------------------------------------------------------ */
    function flyToPoint(map, lat, lng, zoom = 15) {
        if (!map) return;
        map.flyTo([lat, lng], zoom, {
            duration: 1.2,
            easeLinearity: 0.4
        });
    }


    /* 9. DEBOUNCE
       Mencegah fungsi dipanggil terlalu sering (misalnya saat slider digeser)
       ------------------------------------------------------------------ */
    function debounce(fn, delay = 250) {
        let timer;
        return function(...args) {
            clearTimeout(timer);
            timer = setTimeout(() => fn.apply(this, args), delay);
        };
    }


    /* 10. GET FEATURE PROPERTY
       ------------------------------------------------------------------ */
    function getProp(feature, ...keys) {
        if (!feature || !feature.properties) return null;
        for (const key of keys) {
            const val = feature.properties[key];
            if (val !== undefined && val !== null && val !== '') {
                return val;
            }
            // Coba lowercase
            const valLower = feature.properties[key.toLowerCase()];
            if (valLower !== undefined && valLower !== null && valLower !== '') {
                return valLower;
            }
        }
        return null;
    }


    /* 11. TRUNCATE TEXT (Potong teks panjang untuk tampilan di daftar) */
    function truncate(str, len = 50) {
        if (!str) return '';
        if (str.length <= len) return str;
        return str.substring(0, len).trim() + '…';
    }


    /* 12. GET CENTROID (Hitung pusat dari array titik [[lng, lat], ...]) */
    function getCentroid(coords) {
        if (!coords || coords.length === 0) return [0, 0];
        let sumLng = 0, sumLat = 0;
        coords.forEach(c => {
            sumLng += c[0];
            sumLat += c[1];
        });
        return [sumLng / coords.length, sumLat / coords.length];
    }


    /* 13. GET BOUNDING BOX DIAGONAL (km)
       Dipakai untuk menentukan maxDistance DBSCAN adaptif
       ------------------------------------------------------------------ */
    function getBboxDiagonalKm(features) {
        if (!features || features.length === 0) return 0;
        let minLng = Infinity, minLat = Infinity;
        let maxLng = -Infinity, maxLat = -Infinity;
        
        features.forEach(f => {
            if (!f.geometry || f.geometry.type !== 'Point') return;
            const [lng, lat] = f.geometry.coordinates;
            if (lng < minLng) minLng = lng;
            if (lng > maxLng) maxLng = lng;
            if (lat < minLat) minLat = lat;
            if (lat > maxLat) maxLat = lat;
        });
        
        if (!isFinite(minLng)) return 0;
        
        // Pakai turf.distance untuk hitung diagonal (great-circle)
        const sw = turf.point([minLng, minLat]);
        const ne = turf.point([maxLng, maxLat]);
        return turf.distance(sw, ne, { units: 'kilometers' });
    }


    /* 14. SLEEP (delay antar request) */
    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }


    /* 15. UPDATE HEADER STATS
       Update angka di stat-pill di header saat jumlah marker aktif berubah
       ------------------------------------------------------------------ */
    function updateHeaderStats(wisata, hotel, transport) {
        const w = document.getElementById('stat-wisata');
        const h = document.getElementById('stat-hotel');
        const t = document.getElementById('stat-transport');
        if (w) w.textContent = formatNumber(wisata);
        if (h) h.textContent = formatNumber(hotel);
        if (t) t.textContent = formatNumber(transport);
    }


    /* 16. RENDER POPUP HTML untuk Destinasi Wisata
       Dipakai oleh markers.js
       ------------------------------------------------------------------ */
    function renderWisataPopup(feature, onBufferClick) {
        const p = feature.properties || {};
        const nama = getProp(feature, 'NAMA', 'nama', 'name') || 'Tidak diketahui';
        const tipe2 = getProp(feature, 'TIPE_2', 'tipe_2') || '';
        const tipe1 = getProp(feature, 'TIPE_1', 'tipe_1') || '';
        const foto = getProp(feature, 'FOTO', 'foto') || '';
        const rating = parseFloat(getProp(feature, 'RATING', 'rating') || 0);
        const ulasan = parseInt(getProp(feature, 'JUMLAH_ULASAN', 'jumlah_ulasan') || 0);
        const popularitas = calcPopularitas(rating, ulasan);
        const alamat = getProp(feature, 'ALAMAT', 'alamat') || '-';
        const jamBuka = getProp(feature, 'JAM_BUKA', 'jam_buka') || '-';
        const kabkot = getProp(feature, 'KABKOT', 'kabkot') || '-';
        const gmaps = getProp(feature, 'LINK_GMAPS', 'link_gmaps') || '';
        
        // Badge label
        const badge = tipe2 ? tipe2 : (tipe1 || 'Wisata');
        
        // Build foto element (fallback ke gradient kalau foto kosong/rusak)
        const fotoStyle = foto 
            ? `background-image: url('${escapeHtml(foto)}')`
            : `background: linear-gradient(135deg, var(--color-sage), var(--color-moss))`;
        
        const html = `
            <div class="popup-custom">
                <div class="popup-image" style="${fotoStyle}">
                    <span class="popup-badge">${escapeHtml(badge)}</span>
                </div>
                <div class="popup-body">
                    <h3 class="popup-title">${escapeHtml(nama)}</h3>
                    <div class="popup-rating">
                        <span class="popup-rating-stars">${renderStars(rating)}</span>
                        <span><strong>${rating.toFixed(1)}</strong></span>
                        <span class="popup-rating-count">(${formatNumber(ulasan)} ulasan)</span>
                    </div>
                    ${popularitas > 0 ? `<span class="popup-popularitas">Popularitas: ${popularitas.toFixed(2)}</span>` : ''}
                    <div class="popup-details">
                        ${alamat !== '-' ? `<div class="popup-detail-row"><span class="popup-detail-label">Alamat</span><span class="popup-detail-value">${escapeHtml(truncate(alamat, 80))}</span></div>` : ''}
                        ${jamBuka !== '-' ? `<div class="popup-detail-row"><span class="popup-detail-label">Jam Buka</span><span class="popup-detail-value">${escapeHtml(jamBuka)}</span></div>` : ''}
                        ${kabkot !== '-' ? `<div class="popup-detail-row"><span class="popup-detail-label">Wilayah</span><span class="popup-detail-value">${escapeHtml(kabkot)}</span></div>` : ''}
                    </div>
                    <div class="popup-actions">
                        ${gmaps ? `<a href="${escapeHtml(gmaps)}" target="_blank" rel="noopener" class="popup-btn popup-btn-primary">Google Maps</a>` : ''}
                        <button class="popup-btn popup-btn-secondary" data-action="buffer-from-this">Analisis Buffer</button>
                    </div>
                </div>
            </div>
        `;
        return html;
    }


    /* 17. RENDER POPUP HOTEL (lebih ringkas) */
    function renderHotelPopup(feature) {
        const p = feature.properties || {};
        const nama = getProp(feature, 'NAMA', 'nama') || 'Hotel';
        const tipe2 = getProp(feature, 'TIPE_2', 'tipe_2') || 'Penginapan';
        const rating = parseFloat(getProp(feature, 'RATING', 'rating') || 0);
        const ulasan = parseInt(getProp(feature, 'JUMLAH_ULASAN', 'jumlah_ulasan') || 0);
        const alamat = getProp(feature, 'ALAMAT', 'alamat') || '-';
        const gmaps = getProp(feature, 'LINK_GMAPS', 'link_gmaps') || '';
        
        return `
            <div class="popup-custom">
                <div class="popup-body" style="padding: 1rem;">
                    <span class="popup-badge" style="position:static;display:inline-block;margin-bottom:6px;background:var(--color-terracotta);">${escapeHtml(tipe2)}</span>
                    <h3 class="popup-title">${escapeHtml(nama)}</h3>
                    <div class="popup-rating">
                        <span class="popup-rating-stars">${renderStars(rating)}</span>
                        <span><strong>${rating.toFixed(1)}</strong></span>
                        <span class="popup-rating-count">(${formatNumber(ulasan)})</span>
                    </div>
                    <div class="popup-details">
                        ${alamat !== '-' ? `<div class="popup-detail-row"><span class="popup-detail-label">Alamat</span><span class="popup-detail-value">${escapeHtml(truncate(alamat, 80))}</span></div>` : ''}
                    </div>
                    ${gmaps ? `<div class="popup-actions"><a href="${escapeHtml(gmaps)}" target="_blank" rel="noopener" class="popup-btn popup-btn-primary">Google Maps</a></div>` : ''}
                </div>
            </div>
        `;
    }


    /* 18. RENDER POPUP TRANSPORTASI (sederhana) */
    function renderTransportPopup(feature) {
        const nama = getProp(feature, 'NAMA', 'nama') || 'Transportasi';
        const tipe2 = getProp(feature, 'TIPE_2', 'tipe_2') || '';
        const kabkot = getProp(feature, 'KABKOT', 'kabkot') || '';
        return `
            <div class="popup-custom">
                <div class="popup-body" style="padding: 1rem;">
                    ${tipe2 ? `<span class="popup-badge" style="position:static;display:inline-block;margin-bottom:6px;background:#4A6FA5;">${escapeHtml(tipe2)}</span>` : ''}
                    <h3 class="popup-title">${escapeHtml(nama)}</h3>
                    ${kabkot ? `<div class="popup-details"><div class="popup-detail-row"><span class="popup-detail-label">Wilayah</span><span class="popup-detail-value">${escapeHtml(kabkot)}</span></div></div>` : ''}
                </div>
            </div>
        `;
    }


    /* Public API */
    return {
        showToast,
        escapeHtml,
        formatNumber,
        formatDistance,
        formatDuration,
        renderStars,
        calcPopularitas,
        flyToPoint,
        debounce,
        getProp,
        truncate,
        getCentroid,
        getBboxDiagonalKm,
        sleep,
        updateHeaderStats,
        renderWisataPopup,
        renderHotelPopup,
        renderTransportPopup
    };

})();
