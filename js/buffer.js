/* buffer.js — Fitur 2: Analisis Buffer (Pencarian Hotel Terdekat) */


window.Buffer = (function() {
    'use strict';


    // State aktif
    const state = {
        sourceType: null,      // 'wisata' | 'custom'
        sourceFeature: null,
        sourceLatLng: null,
        sourceName: null,
        radius: 2000,
        bufferLayer: null,
        resultHotels: []
    };

    // Instance autocomplete (di-init saat setupUI)
    let autocompleteInstance = null;


    /* 1. SETUP AUTOCOMPLETE untuk pencarian wisata */
    function setupAutocomplete() {
        const inputEl = document.getElementById('buffer-search-input');
        const dropdownEl = document.getElementById('buffer-search-results');
        const clearBtnEl = document.getElementById('buffer-search-clear');
        
        if (!inputEl || !dropdownEl) {
            console.warn('[Buffer] Input autocomplete tidak ditemukan di HTML');
            return;
        }
        
        autocompleteInstance = window.Autocomplete.create({
            inputEl,
            dropdownEl,
            clearBtnEl,
            
            // Ambil SEMUA wisata (bukan top 100). Sudah pre-sorted by popularitas.
            getItems: () => window.DataLoader.getTopWisataForDropdown(),
            
            // Label: nama wisata
            getLabel: (f) => window.Utils.getProp(f, 'NAMA', 'nama') || 'Unknown',
            
            // Sub-label: rating + kategori + kabupaten
            getSubLabel: (f) => {
                const rating = parseFloat(window.Utils.getProp(f, 'RATING', 'rating') || 0);
                const tipe2 = window.Utils.getProp(f, 'TIPE_2', 'tipe_2') || '';
                const kabkot = window.Utils.getProp(f, 'KABKOT', 'kabkot') || '';
                const parts = [];
                if (rating > 0) parts.push(`★ ${rating.toFixed(1)}`);
                if (tipe2) parts.push(tipe2);
                if (kabkot) parts.push(kabkot);
                return parts.join(' · ');
            },
            
            // Pilih → set sebagai titik sumber buffer
            onSelect: (feature) => {
                setSourceFromFeature(feature);
            },
            
            minChars: 2,
            maxResults: 10
        });
    }


    /* 2. SET SOURCE FROM FEATURE (Dipanggil saat user pilih dari autocomplete ATAU popup "Analisis Buffer" */
    function setSourceFromFeature(feature) {
        if (!feature || !feature.geometry) return;
        
        const [lng, lat] = feature.geometry.coordinates;
        const nama = window.Utils.getProp(feature, 'NAMA', 'nama') || 'Destinasi';
        
        state.sourceType = 'wisata';
        state.sourceFeature = feature;
        state.sourceLatLng = { lat, lng };
        state.sourceName = nama;
        
        // Clear titik kustom kalau ada
        window.CustomPoint.clearMarker('buffer');
        
        // Sync autocomplete kalau fungsi ini dipanggil dari luar (misal: popup wisata)
        if (autocompleteInstance) {
            autocompleteInstance.setSelected(feature);
        }
        
        updateSourceInfo();
        
        // Switch ke tab Buffer
        const bufferTab = document.querySelector('[data-tab="buffer"]');
        if (bufferTab) bufferTab.click();
        
        // FlyTo lokasi
        window.Utils.flyToPoint(window.MapCore.getMap(), lat, lng, 14);
        
        updateRunButton();
    }


    /* 3. SET SOURCE FROM CUSTOM POINT */
    function setSourceFromCustom(lat, lng) {
        state.sourceType = 'custom';
        state.sourceFeature = null;
        state.sourceLatLng = { lat, lng };
        state.sourceName = `Titik Kustom (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        
        // Reset autocomplete
        if (autocompleteInstance) autocompleteInstance.clear();
        
        updateSourceInfo();
        updateRunButton();
    }


    /* 4. CLEAR SOURCE */
    function clearSource() {
        state.sourceType = null;
        state.sourceFeature = null;
        state.sourceLatLng = null;
        state.sourceName = null;
        
        window.CustomPoint.clearMarker('buffer');
        clearBufferLayer();
        
        // Reset autocomplete
        if (autocompleteInstance) autocompleteInstance.clear();
        
        // Hide results
        const resultsEl = document.getElementById('buffer-results');
        if (resultsEl) resultsEl.style.display = 'none';
        
        updateSourceInfo();
        updateRunButton();
    }


    /* 5. UPDATE SOURCE INFO di UI */
    function updateSourceInfo() {
        const infoEl = document.getElementById('buffer-source-info');
        const textEl = document.getElementById('buffer-source-text');
        if (!infoEl || !textEl) return;
        
        if (state.sourceLatLng) {
            infoEl.style.display = 'block';
            textEl.textContent = state.sourceName || '-';
        } else {
            infoEl.style.display = 'none';
        }
    }


    /* 6. UPDATE RUN BUTTON STATE */
    function updateRunButton() {
        const btn = document.getElementById('buffer-run');
        if (!btn) return;
        btn.disabled = !state.sourceLatLng;
    }


    /* 7. CLEAR BUFFER LAYER */
    function clearBufferLayer() {
        if (state.bufferLayer) {
            window.MapCore.getMap().removeLayer(state.bufferLayer);
            state.bufferLayer = null;
        }
    }


    /* 8. RUN BUFFER ANALYSIS (tidak berubah)*/
    function runBuffer() {
        if (!state.sourceLatLng) {
            window.Utils.showToast('Pilih titik sumber terlebih dahulu', 'warning');
            return;
        }
        
        const map = window.MapCore.getMap();
        const hotelData = window.AppData.hotel;
        
        if (!hotelData || !hotelData.features) {
            window.Utils.showToast('Data hotel belum dimuat', 'error');
            return;
        }
        
        clearBufferLayer();
        
        const { lat, lng } = state.sourceLatLng;
        const radiusKm = state.radius / 1000;
        
        // 1. Titik sumber sebagai turf.point
        const sourcePoint = turf.point([lng, lat]);
        
        // 2. Buffer geodesik
        let bufferPoly;
        try {
            bufferPoly = turf.buffer(sourcePoint, radiusKm, { units: 'kilometers' });
        } catch (err) {
            console.error('[Buffer] turf.buffer error:', err);
            window.Utils.showToast('Gagal membuat buffer', 'error');
            return;
        }
        
        // 3. Render polygon buffer di peta
        state.bufferLayer = L.geoJSON(bufferPoly, {
            style: {
                color: '#B5643E',
                weight: 2,
                opacity: 0.9,
                fillColor: '#B5643E',
                fillOpacity: 0.12,
                dashArray: '6 4'
            }
        }).addTo(map);
        
        // 4. Cari hotel di dalam buffer
        const hotelsWithin = turf.pointsWithinPolygon(hotelData, bufferPoly);
        
        // 5. Hitung jarak & popularitas, urutkan
        const results = hotelsWithin.features.map(f => {
            const [hLng, hLat] = f.geometry.coordinates;
            const dist = turf.distance(sourcePoint, f, { units: 'meters' });
            const rating = parseFloat(window.Utils.getProp(f, 'RATING', 'rating') || 0);
            const ulasan = parseInt(window.Utils.getProp(f, 'JUMLAH_ULASAN', 'jumlah_ulasan') || 0);
            const popularitas = window.Utils.calcPopularitas(rating, ulasan);
            return { feature: f, distance: dist, rating, ulasan, popularitas };
        });
        
        results.sort((a, b) => b.popularitas - a.popularitas);
        state.resultHotels = results;
        
        renderResults(results);
        
        map.fitBounds(state.bufferLayer.getBounds(), { padding: [60, 60] });
        
        // Auto-enable hotel layer supaya visual match
        const hotelToggle = document.getElementById('toggle-hotel');
        if (hotelToggle && !hotelToggle.checked) {
            hotelToggle.checked = true;
            window.Markers.toggleLayer('hotel', true);
        }
        
        window.Utils.showToast(`${results.length} hotel ditemukan dalam radius ${state.radius}m`, 'success', 2500);
    }


    /* 9. RENDER RESULTS LIST */
    function renderResults(results) {
        const resultsEl = document.getElementById('buffer-results');
        const countEl = document.getElementById('buffer-count');
        const listEl = document.getElementById('buffer-list');
        if (!resultsEl || !listEl) return;
        
        resultsEl.style.display = 'block';
        countEl.textContent = results.length;
        
        if (results.length === 0) {
            listEl.innerHTML = '<li style="padding:1rem;text-align:center;color:var(--color-text-muted);font-size:0.8125rem;">Tidak ada hotel dalam radius ini.<br>Coba perbesar radius.</li>';
            return;
        }
        
        const html = results.map(r => {
            const nama = window.Utils.getProp(r.feature, 'NAMA', 'nama') || 'Hotel';
            return `
                <li class="result-item" data-lat="${r.feature.geometry.coordinates[1]}" data-lng="${r.feature.geometry.coordinates[0]}">
                    <div class="result-item-main">
                        <div class="result-item-title">${window.Utils.escapeHtml(window.Utils.truncate(nama, 30))}</div>
                        <div class="result-item-meta">
                            <span class="result-rating">
                                <span class="result-rating-star">★</span>
                                <span>${r.rating.toFixed(1)}</span>
                            </span>
                            <span>·</span>
                            <span>Popularitas: ${r.popularitas.toFixed(1)}</span>
                        </div>
                    </div>
                    <span class="result-distance">${window.Utils.formatDistance(r.distance)}</span>
                </li>
            `;
        }).join('');
        
        listEl.innerHTML = html;
        
        listEl.querySelectorAll('.result-item').forEach((item, idx) => {
            item.addEventListener('click', () => {
                window.Markers.flyToFeature(results[idx].feature, true);
            });
        });
    }


    /* 10. SETUP UI EVENT LISTENERS */
    function setupUI() {
        // Setup autocomplete untuk search wisata
        setupAutocomplete();
        
        // Tombol tandai titik di peta
        const markBtn = document.getElementById('buffer-mark-btn');
        if (markBtn) {
            markBtn.addEventListener('click', () => {
                window.CustomPoint.activateMark('buffer', ({ lat, lng }) => {
                    window.CustomPoint.placeMarker('buffer', lat, lng, (newPos) => {
                        setSourceFromCustom(newPos.lat, newPos.lng);
                    });
                    setSourceFromCustom(lat, lng);
                    window.Utils.showToast('Titik kustom ditambahkan', 'success', 1500);
                });
            });
        }
        
        // Tombol clear source (chip close)
        const clearBtn = document.getElementById('buffer-source-clear');
        if (clearBtn) clearBtn.addEventListener('click', clearSource);
        
        // Slider radius
        const radiusSlider = document.getElementById('buffer-radius');
        const radiusValue = document.getElementById('buffer-radius-value');
        if (radiusSlider && radiusValue) {
            radiusSlider.addEventListener('input', (e) => {
                state.radius = parseInt(e.target.value);
                radiusValue.textContent = state.radius;
            });
        }
        
        // Tombol Run
        const runBtn = document.getElementById('buffer-run');
        if (runBtn) runBtn.addEventListener('click', runBuffer);
    }


    /* 11. INIT */
    function init() {
        setupUI();
        console.log('[Buffer] initialized (versi autocomplete)');
    }


    /* INVALIDATE SEARCH CACHE — dipanggil dari app.js setelah fully loaded */
    function invalidateSearchCache() {
        if (autocompleteInstance && autocompleteInstance.invalidateCache) {
            autocompleteInstance.invalidateCache();
            console.log('[Buffer] Search cache invalidated');
        }
    }


    /* Public API */
    return {
        init,
        setSourceFromFeature,
        runBuffer,
        clearSource,
        invalidateSearchCache
    };

})();
