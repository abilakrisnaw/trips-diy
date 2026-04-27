/* isochrone.js — Fitur 3: Analisis Isochrone*/


window.Isochrone = (function() {
    'use strict';


    // State aktif
    const state = {
        sourceType: null,          // 'transport' | 'custom'
        sourceFeature: null,
        sourceLatLng: null,
        sourceName: null,
        moda: 'cycling-regular',   // default sepeda
        duration: 30,              // menit
        isoLayer: null,
        resultWisata: []
    };

    // Instance autocomplete
    let autocompleteInstance = null;


    /* 1. SETUP AUTOCOMPLETE untuk hub transportasi */
    function setupAutocomplete() {
        const inputEl = document.getElementById('iso-search-input');
        const dropdownEl = document.getElementById('iso-search-results');
        const clearBtnEl = document.getElementById('iso-search-clear');
        
        if (!inputEl || !dropdownEl) {
            console.warn('[Isochrone] Input autocomplete tidak ditemukan di HTML');
            return;
        }
        
        autocompleteInstance = window.Autocomplete.create({
            inputEl,
            dropdownEl,
            clearBtnEl,
            
            // Ambil semua hub utama (bandara/stasiun/terminal, tanpa halte)
            getItems: () => window.DataLoader.getMainTransportHubs(),
            
            // Label: nama hub
            getLabel: (f) => window.Utils.getProp(f, 'NAMA', 'nama') || 'Hub',
            
            // Sub-label: tipe (bandara/stasiun/terminal) + kabupaten
            getSubLabel: (f) => {
                const tipe2 = window.Utils.getProp(f, 'TIPE_2', 'tipe_2') || '';
                const kabkot = window.Utils.getProp(f, 'KABKOT', 'kabkot') || '';
                const parts = [];
                if (tipe2) parts.push(tipe2);
                if (kabkot) parts.push(kabkot);
                return parts.join(' · ');
            },
            
            onSelect: (feature) => {
                setSourceFromFeature(feature);
            },
            
            minChars: 2,
            maxResults: 10
        });
    }


    /* 2. SET SOURCE dari feature hub */
    function setSourceFromFeature(feature) {
        if (!feature || !feature.geometry) return;
        const [lng, lat] = feature.geometry.coordinates;
        const nama = window.Utils.getProp(feature, 'NAMA', 'nama') || 'Hub';
        
        state.sourceType = 'transport';
        state.sourceFeature = feature;
        state.sourceLatLng = { lat, lng };
        state.sourceName = nama;
        
        window.CustomPoint.clearMarker('isochrone');
        
        if (autocompleteInstance) {
            autocompleteInstance.setSelected(feature);
        }
        
        updateSourceInfo();
        window.Utils.flyToPoint(window.MapCore.getMap(), lat, lng, 13);
        updateRunButton();
    }


    /* 3. SET SOURCE dari titik kustom */
    function setSourceFromCustom(lat, lng) {
        state.sourceType = 'custom';
        state.sourceFeature = null;
        state.sourceLatLng = { lat, lng };
        state.sourceName = `Titik Kustom (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        
        if (autocompleteInstance) autocompleteInstance.clear();
        
        updateSourceInfo();
        updateRunButton();
    }


    /* 4. CLEAR SOURCE & HASIL */
    function clearSource() {
        state.sourceType = null;
        state.sourceFeature = null;
        state.sourceLatLng = null;
        state.sourceName = null;
        
        window.CustomPoint.clearMarker('isochrone');
        clearIsoLayer();
        
        if (autocompleteInstance) autocompleteInstance.clear();
        
        const resultsEl = document.getElementById('iso-results');
        if (resultsEl) resultsEl.style.display = 'none';
        
        updateSourceInfo();
        updateRunButton();
    }


    /* 5. UPDATE UI helpers */
    function updateSourceInfo() {
        const infoEl = document.getElementById('iso-source-info');
        const textEl = document.getElementById('iso-source-text');
        if (!infoEl || !textEl) return;
        if (state.sourceLatLng) {
            infoEl.style.display = 'block';
            textEl.textContent = state.sourceName || '-';
        } else {
            infoEl.style.display = 'none';
        }
    }

    function updateRunButton() {
        const btn = document.getElementById('iso-run');
        if (!btn) return;
        btn.disabled = !state.sourceLatLng;
    }

    function clearIsoLayer() {
        if (state.isoLayer) {
            window.MapCore.getMap().removeLayer(state.isoLayer);
            state.isoLayer = null;
        }
    }


    /* 6. RUN ISOCHRONE — panggil OpenRouteService API */
    async function runIsochrone() {
        if (!state.sourceLatLng) {
            window.Utils.showToast('Pilih titik sumber terlebih dahulu', 'warning');
            return;
        }
        
        const apiKey = window.CONFIG.ORS_API_KEY;
        if (!apiKey || apiKey.startsWith('5b3ce3597851110001cf62483aaaaaa')) {
            window.Utils.showToast('API key OpenRouteService belum diset di config.js', 'error', 5000);
            return;
        }
        
        const map = window.MapCore.getMap();
        clearIsoLayer();
        
        const runBtn = document.getElementById('iso-run');
        const originalBtnHtml = runBtn.innerHTML;
        runBtn.disabled = true;
        runBtn.innerHTML = '<span class="loading-spinner" style="width:14px;height:14px;border-width:2px;margin:0;"></span><span>Menghitung...</span>';
        
        const { lat, lng } = state.sourceLatLng;
        const durationSec = state.duration * 60;
        
        const url = window.CONFIG.ORS_ENDPOINTS.isochrone + state.moda;
        const body = {
            locations: [[lng, lat]],
            range: [durationSec],
            range_type: 'time',
            attributes: ['area'],
            smoothing: 5
        };
        
        const controller = new AbortController();
        const timeoutId = setTimeout(
            () => controller.abort(),
            window.CONFIG.API_TIMEOUT_MS
        );
        
        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Accept': 'application/json, application/geo+json',
                    'Authorization': apiKey,
                    'Content-Type': 'application/json; charset=utf-8'
                },
                body: JSON.stringify(body),
                signal: controller.signal
            });
            clearTimeout(timeoutId);
            
            if (!response.ok) {
                if (response.status === 429) {
                    throw new Error('Rate limit OpenRouteService tercapai. Tunggu 1 menit.');
                } else if (response.status === 403 || response.status === 401) {
                    throw new Error('API key OpenRouteService invalid.');
                } else {
                    throw new Error(`HTTP ${response.status}`);
                }
            }
            
            const geojson = await response.json();
            
            if (!geojson.features || geojson.features.length === 0) {
                throw new Error('Response ORS tidak berisi polygon isochrone');
            }
            
            state.isoLayer = L.geoJSON(geojson, {
                style: {
                    color: '#4A6FA5',
                    weight: 2,
                    opacity: 0.9,
                    fillColor: '#4A6FA5',
                    fillOpacity: 0.18
                }
            }).addTo(map);
            
            const isoPoly = geojson.features[0];
            const wisataData = window.AppData.wisataFiltered;
            const within = turf.pointsWithinPolygon(wisataData, isoPoly);
            
            const sourcePoint = turf.point([lng, lat]);
            const results = within.features.map(f => {
                const dist = turf.distance(sourcePoint, f, { units: 'meters' });
                const rating = parseFloat(window.Utils.getProp(f, 'RATING', 'rating') || 0);
                return { feature: f, distance: dist, rating };
            });
            
            results.sort((a, b) => b.rating - a.rating);
            state.resultWisata = results;
            
            renderResults(results);
            
            map.fitBounds(state.isoLayer.getBounds(), { padding: [60, 60] });
            
            const areaKm2 = (isoPoly.properties?.area || 0) / 1000000;
            const areaText = areaKm2 > 0 ? ` (~${areaKm2.toFixed(1)} km²)` : '';
            
            window.Utils.showToast(
                `${results.length} destinasi terjangkau dalam ${state.duration} menit${areaText}`,
                'success',
                3000
            );
            
        } catch (err) {
            console.error('[Isochrone] Error:', err);
            if (err.name === 'AbortError') {
                window.Utils.showToast('Request timeout. Coba lagi.', 'error');
            } else {
                window.Utils.showToast(err.message || 'Gagal menghitung isochrone', 'error', 4000);
            }
        } finally {
            clearTimeout(timeoutId);
            runBtn.disabled = false;
            runBtn.innerHTML = originalBtnHtml;
        }
    }


    /* 7. RENDER RESULTS LIST */
    function renderResults(results) {
        const resultsEl = document.getElementById('iso-results');
        const countEl = document.getElementById('iso-count');
        const listEl = document.getElementById('iso-list');
        if (!resultsEl || !listEl) return;
        
        resultsEl.style.display = 'block';
        countEl.textContent = results.length;
        
        if (results.length === 0) {
            listEl.innerHTML = '<li style="padding:1rem;text-align:center;color:var(--color-text-muted);font-size:0.8125rem;">Tidak ada destinasi terjangkau dalam durasi ini.<br>Coba perpanjang durasi atau ganti moda.</li>';
            return;
        }
        
        // Batasi 30 teratas supaya sidebar tidak terlalu panjang
        const topResults = results.slice(0, 30);
        
        const html = topResults.map(r => {
            const nama = window.Utils.getProp(r.feature, 'NAMA', 'nama') || 'Destinasi';
            const tipe2 = window.Utils.getProp(r.feature, 'TIPE_2', 'tipe_2') || '';
            return `
                <li class="result-item" data-lat="${r.feature.geometry.coordinates[1]}" data-lng="${r.feature.geometry.coordinates[0]}">
                    <div class="result-item-main">
                        <div class="result-item-title">${window.Utils.escapeHtml(window.Utils.truncate(nama, 32))}</div>
                        <div class="result-item-meta">
                            <span class="result-rating">
                                <span class="result-rating-star">★</span>
                                <span>${r.rating.toFixed(1)}</span>
                            </span>
                            ${tipe2 ? `<span>·</span><span>${window.Utils.escapeHtml(tipe2)}</span>` : ''}
                        </div>
                    </div>
                    <span class="result-distance">${window.Utils.formatDistance(r.distance)}</span>
                </li>
            `;
        }).join('');
        
        const moreHint = results.length > 30 
            ? `<li style="padding:0.5rem;text-align:center;color:var(--color-text-light);font-size:0.75rem;">+ ${results.length - 30} destinasi lainnya</li>`
            : '';
        
        listEl.innerHTML = html + moreHint;
        
        listEl.querySelectorAll('.result-item').forEach((item, idx) => {
            item.addEventListener('click', () => {
                window.Markers.flyToFeature(topResults[idx].feature, true);
            });
        });
    }


    /* 8. SETUP UI */
    function setupUI() {
        // Setup autocomplete untuk search hub
        setupAutocomplete();
        
        // Tombol tandai titik di peta
        const markBtn = document.getElementById('iso-mark-btn');
        if (markBtn) {
            markBtn.addEventListener('click', () => {
                window.CustomPoint.activateMark('isochrone', ({ lat, lng }) => {
                    window.CustomPoint.placeMarker('isochrone', lat, lng, (newPos) => {
                        setSourceFromCustom(newPos.lat, newPos.lng);
                    });
                    setSourceFromCustom(lat, lng);
                    window.Utils.showToast('Titik kustom ditambahkan', 'success', 1500);
                });
            });
        }
        
        // Clear source
        const clearBtn = document.getElementById('iso-source-clear');
        if (clearBtn) clearBtn.addEventListener('click', clearSource);
        
        // Moda buttons
        document.querySelectorAll('#panel-isochrone .moda-btn[data-moda]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('#panel-isochrone .moda-btn[data-moda]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                state.moda = btn.dataset.moda;
            });
        });
        
        // Slider durasi
        const durationSlider = document.getElementById('iso-duration');
        const durationValue = document.getElementById('iso-duration-value');
        if (durationSlider && durationValue) {
            durationSlider.addEventListener('input', (e) => {
                state.duration = parseInt(e.target.value);
                durationValue.textContent = state.duration;
            });
        }
        
        // Tombol Run
        const runBtn = document.getElementById('iso-run');
        if (runBtn) runBtn.addEventListener('click', runIsochrone);
    }


    /* 9. INIT */
    function init() {
        setupUI();
        console.log('[Isochrone] initialized (versi autocomplete)');
    }


    /* INVALIDATE SEARCH CACHE — dipanggil dari app.js setelah fully loaded */
    function invalidateSearchCache() {
        if (autocompleteInstance && autocompleteInstance.invalidateCache) {
            autocompleteInstance.invalidateCache();
            console.log('[Isochrone] Search cache invalidated');
        }
    }


    /* Public API */
    return {
        init,
        runIsochrone,
        clearSource,
        invalidateSearchCache
    };

})();
