/* data.js — Fetch Progresif & Kelola Data Spasial*/


// KONSTANTA PAGINATION //
const BATCH_SIZE = 500;                     // sesuai rekomendasi instruktur
const MAX_BATCHES_PER_LAYER = 20;           // guard: max 10000 data per layer
const DELAY_BETWEEN_BATCHES_MS = 300;       // jeda antar request (ringankan server)


window.AppData = {
    wisata: null,
    hotel: null,
    transportasi: null,
    admin: null,
    wisataFiltered: null,
    isLoaded: false,
    
    // State loading progresif
    isFirstBatchDone: false,   // peta sudah bisa dipakai
    isFullyLoaded: false        // semua data sudah termuat
};


window.DataLoader = (function() {
    'use strict';


    // Event listeners untuk progressive updates
    const updateCallbacks = {
        wisata: null,
        hotel: null,
        transportasi: null,
        admin: null
    };


    /* 1. BUILD URL — base atau dengan extra params */
    function buildMapidUrl(layerId, extraParams = '') {
        const c = window.CONFIG.MAPID;
        const base = `${c.baseUrl}?api_key=${c.apiKey}&layer_id=${layerId}&project_id=${c.projectId}`;
        return extraParams ? `${base}&${extraParams}` : base;
    }


    /* 2. FETCH JSON dengan timeout */
    async function fetchJson(url) {
        const controller = new AbortController();
        const timeoutId = setTimeout(
            () => controller.abort(),
            window.CONFIG.API_TIMEOUT_MS
        );
        
        try {
            const response = await fetch(url, { signal: controller.signal });
            clearTimeout(timeoutId);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return await response.json();
        } catch (err) {
            clearTimeout(timeoutId);
            throw err;
        }
    }


    /* 3. EXTRACT FEATURES dari response apapun */
    function extractFeatures(data) {
        if (!data) return [];
        if (data.type === 'FeatureCollection' && Array.isArray(data.features)) {
            return data.features;
        }
        if (Array.isArray(data)) return data;
        return [];
    }


    /* 4. DAPATKAN FEATURE SIGNATURE (untuk deteksi duplikasi) */
    function featureSignature(feature) {
        if (!feature) return '';
        const props = feature.properties ? JSON.stringify(feature.properties).substring(0, 200) : '';
        const coord = feature.geometry?.coordinates 
            ? JSON.stringify(feature.geometry.coordinates).substring(0, 50)
            : '';
        return props + '|' + coord;
    }


    /* 5. SNIFF TEST — deteksi format pagination yang bekerja
       Cara kerja:
       1. Fetch batch pertama (page=1 / offset=0) dan simpan signature feature pertama
       2. Fetch batch kedua (page=2 / offset=500) dengan format yang sama
       3. Kalau signature berbeda = pagination bekerja, commit ke format ini
       4. Kalau signature sama = server ignore pagination, coba format lain
       ------------------------------------------------------------------ */
    async function detectPaginationFormat(layerName, layerId) {
        const formats = [
            {
                name: 'limit+page',
                batch1: `limit=${BATCH_SIZE}&page=1`,
                batch2: `limit=${BATCH_SIZE}&page=2`,
                nextBatch: (batchIdx) => `limit=${BATCH_SIZE}&page=${batchIdx + 1}`
            },
            {
                name: 'limit+offset',
                batch1: `limit=${BATCH_SIZE}&offset=0`,
                batch2: `limit=${BATCH_SIZE}&offset=${BATCH_SIZE}`,
                nextBatch: (batchIdx) => `limit=${BATCH_SIZE}&offset=${batchIdx * BATCH_SIZE}`
            },
            {
                name: 'limit+skip',
                batch1: `limit=${BATCH_SIZE}&skip=0`,
                batch2: `limit=${BATCH_SIZE}&skip=${BATCH_SIZE}`,
                nextBatch: (batchIdx) => `limit=${BATCH_SIZE}&skip=${batchIdx * BATCH_SIZE}`
            },
            {
                name: 'limit+start',
                batch1: `limit=${BATCH_SIZE}&start=0`,
                batch2: `limit=${BATCH_SIZE}&start=${BATCH_SIZE}`,
                nextBatch: (batchIdx) => `limit=${BATCH_SIZE}&start=${batchIdx * BATCH_SIZE}`
            }
        ];
        
        for (const format of formats) {
            try {
                console.log(`  [${layerName}] Testing format: ${format.name}`);
                
                // Fetch batch 1
                const resp1 = await fetchJson(buildMapidUrl(layerId, format.batch1));
                const batch1Features = extractFeatures(resp1);
                
                if (batch1Features.length === 0) {
                    console.log(`  [${layerName}] ${format.name}: batch 1 kosong, skip`);
                    continue;
                }
                
                // Kalau batch 1 sudah kurang dari BATCH_SIZE, tidak perlu paginate
                // (dataset kecil, satu batch cukup)
                if (batch1Features.length < BATCH_SIZE) {
                    console.log(`  ✓ [${layerName}] ${format.name}: ${batch1Features.length} features (dataset kecil, tidak perlu paginate)`);
                    return {
                        success: true,
                        format: format,
                        firstBatch: batch1Features,
                        isSinglePage: true
                    };
                }
                
                // Fetch batch 2 untuk verifikasi pagination bekerja
                await sleep(DELAY_BETWEEN_BATCHES_MS);
                const resp2 = await fetchJson(buildMapidUrl(layerId, format.batch2));
                const batch2Features = extractFeatures(resp2);
                
                if (batch2Features.length === 0) {
                    // Mungkin hanya ada 500 data, atau pagination tidak bekerja
                    console.log(`  [${layerName}] ${format.name}: batch 2 kosong (mungkin total data tepat ${BATCH_SIZE})`);
                    return {
                        success: true,
                        format: format,
                        firstBatch: batch1Features,
                        isSinglePage: true
                    };
                }
                
                // Cek duplikasi: bandingkan feature pertama batch 1 vs batch 2
                const sig1 = featureSignature(batch1Features[0]);
                const sig2 = featureSignature(batch2Features[0]);
                
                if (sig1 === sig2) {
                    console.log(`  [${layerName}] ${format.name}: DUPLIKAT DETECTED, format tidak bekerja`);
                    continue;
                }
                
                console.log(`  ✓ [${layerName}] Format ${format.name} BEKERJA (batch1: ${batch1Features.length}, batch2: ${batch2Features.length})`);
                
                return {
                    success: true,
                    format: format,
                    firstBatch: batch1Features,
                    secondBatch: batch2Features,
                    isSinglePage: false
                };
                
            } catch (err) {
                console.log(`  [${layerName}] ${format.name} error: ${err.message}`);
            }
        }
        
        // Semua format gagal, fallback: ambil data apa adanya (default 100)
        console.warn(`  ⚠ [${layerName}] Tidak ada format pagination yang bekerja, pakai fallback default`);
        try {
            const fallbackResp = await fetchJson(buildMapidUrl(layerId));
            return {
                success: false,
                firstBatch: extractFeatures(fallbackResp),
                isSinglePage: true
            };
        } catch (err) {
            return { success: false, firstBatch: [], isSinglePage: true };
        }
    }


    /* 6. FETCH SISA BATCHES di background */
    async function fetchRemainingBatches(layerName, layerId, format, startBatchIdx, onBatch) {
        let batchIdx = startBatchIdx;
        let continueLoop = true;
        
        while (continueLoop && batchIdx < MAX_BATCHES_PER_LAYER) {
            try {
                await sleep(DELAY_BETWEEN_BATCHES_MS);
                
                const url = buildMapidUrl(layerId, format.nextBatch(batchIdx));
                const resp = await fetchJson(url);
                const features = extractFeatures(resp);
                
                if (features.length === 0) {
                    console.log(`  [${layerName}] Batch ${batchIdx + 1}: kosong, selesai`);
                    break;
                }
                
                console.log(`  [${layerName}] Batch ${batchIdx + 1}: +${features.length} features`);
                
                // Callback: append ke data
                if (onBatch) onBatch(features);
                
                // Stop kalau batch incomplete (artinya terakhir)
                if (features.length < BATCH_SIZE) {
                    console.log(`  [${layerName}] Last batch (incomplete), selesai`);
                    break;
                }
                
                batchIdx++;
            } catch (err) {
                console.warn(`  [${layerName}] Batch ${batchIdx + 1} gagal: ${err.message}`);
                break;
            }
        }
    }


    /* 7. NORMALIZE FEATURES — filter yang geometry-nya valid */
    function normalizeFeatures(features) {
        if (!Array.isArray(features)) return [];
        return features.filter(f => {
            if (!f || !f.geometry) return false;
            const g = f.geometry;
            if (!g.type || !g.coordinates) return false;
            
            if (g.type === 'Point') {
                return Array.isArray(g.coordinates) && 
                       g.coordinates.length >= 2 &&
                       !isNaN(g.coordinates[0]) &&
                       !isNaN(g.coordinates[1]);
            }
            if (g.type === 'Polygon' || g.type === 'MultiPolygon') {
                return Array.isArray(g.coordinates) && g.coordinates.length > 0;
            }
            if (g.type === 'LineString' || g.type === 'MultiLineString') {
                return Array.isArray(g.coordinates) && g.coordinates.length > 0;
            }
            return false;
        });
    }


    /* 8. APPEND BATCH ke AppData + trigger callback*/
    function appendBatchToLayer(layerName, newFeatures) {
        const cleaned = normalizeFeatures(newFeatures);
        if (cleaned.length === 0) return;
        
        const appDataKey = layerName === 'wisata' ? 'wisata'
                         : layerName === 'hotel' ? 'hotel'
                         : layerName === 'transportasi' ? 'transportasi'
                         : layerName === 'admin' ? 'admin'
                         : null;
        if (!appDataKey) return;
        
        if (!window.AppData[appDataKey]) {
            window.AppData[appDataKey] = { type: 'FeatureCollection', features: [] };
        }
        
        window.AppData[appDataKey].features.push(...cleaned);
        
        // Kalau ini wisata, update filtered juga (karena filter belum aktif di awal)
        if (layerName === 'wisata') {
            window.AppData.wisataFiltered = {
                type: 'FeatureCollection',
                features: [...window.AppData.wisata.features]
            };
        }
        
        // Trigger callback untuk update UI
        const cb = updateCallbacks[layerName];
        if (cb) cb(cleaned);
    }


    /* 9. LOAD SINGLE LAYER */
    async function loadLayerInitial(layerName, layerId) {
        console.log(`[${layerName}] Memulai load...`);
        
        const detection = await detectPaginationFormat(layerName, layerId);
        
        // Initialize layer dengan data batch pertama
        const firstClean = normalizeFeatures(detection.firstBatch);
        window.AppData[layerName === 'wisata' ? 'wisata' : layerName] = {
            type: 'FeatureCollection',
            features: firstClean
        };
        
        // Kalau ada batch 2 dari sniff test, append juga
        if (detection.secondBatch) {
            const secondClean = normalizeFeatures(detection.secondBatch);
            window.AppData[layerName === 'wisata' ? 'wisata' : layerName].features.push(...secondClean);
        }
        
        // Update wisataFiltered kalau ini layer wisata
        if (layerName === 'wisata') {
            window.AppData.wisataFiltered = {
                type: 'FeatureCollection',
                features: [...window.AppData.wisata.features]
            };
        }
        
        return detection;
    }


    /* 10. LOAD ALL DATA — fungsi utama (progressive) */
    async function loadAllData() {
        const layers = window.CONFIG.MAPID.layers;
        const subtextEl = document.getElementById('loading-subtext');
        const setSubtext = (t) => { if (subtextEl) subtextEl.textContent = t; };
        
        console.log('═══════════════════════════════════════════');
        console.log('[DataLoader] FASE 1: Loading data awal...');
        console.log('═══════════════════════════════════════════');
        
        try {
            // ============ FASE 1: Initial load ============
            
            setSubtext('Memuat batas administrasi...');
            const adminDetection = await loadLayerInitial('admin', layers.admin);
            
            setSubtext('Memuat destinasi wisata (batch 1)...');
            const wisataDetection = await loadLayerInitial('wisata', layers.pariwisata);
            
            setSubtext('Memuat transportasi (batch 1)...');
            const transportDetection = await loadLayerInitial('transportasi', layers.transportasi);
            
            setSubtext('Memuat hotel (batch 1)...');
            const hotelDetection = await loadLayerInitial('hotel', layers.hotel);
            
            // Flag: fase 1 selesai, peta sudah bisa muncul
            window.AppData.isFirstBatchDone = true;
            
            console.log('═══════════════════════════════════════════');
            console.log('[DataLoader] FASE 1 SELESAI — Peta siap dipakai');
            console.log(`  Admin:        ${window.AppData.admin.features.length}`);
            console.log(`  Wisata:       ${window.AppData.wisata.features.length}`);
            console.log(`  Transportasi: ${window.AppData.transportasi.features.length}`);
            console.log(`  Hotel:        ${window.AppData.hotel.features.length}`);
            console.log('═══════════════════════════════════════════');
            
            // Debug admin feature
            if (window.AppData.admin.features.length > 0) {
                const firstAdmin = window.AppData.admin.features[0];
                console.log('[admin] Sample inspection:');
                console.log('  geometry:', firstAdmin.geometry?.type);
                console.log('  properties:', Object.keys(firstAdmin.properties || {}));
            }
            
            // ============ FASE 2: Background continue ============
            // Jalankan fetch sisa batch tanpa await (non-blocking)
            loadRemainingInBackground(
                { name: 'wisata', id: layers.pariwisata, detection: wisataDetection, targetTotal: 1591 },
                { name: 'transportasi', id: layers.transportasi, detection: transportDetection, targetTotal: 590 },
                { name: 'hotel', id: layers.hotel, detection: hotelDetection, targetTotal: 6918 }
            );
            
            return true;
            
        } catch (err) {
            console.error('[DataLoader] FATAL ERROR:', err);
            setSubtext('Gagal memuat data. Periksa koneksi internet.');
            throw err;
        }
    }


    /* 11. FASE 2: LOAD REMAINING IN BACKGROUND */
    async function loadRemainingInBackground(...layerConfigs) {
        console.log('═══════════════════════════════════════════');
        console.log('[DataLoader] FASE 2: Background loading dimulai...');
        console.log('═══════════════════════════════════════════');
        
        for (const cfg of layerConfigs) {
            const { name, id, detection, targetTotal } = cfg;
            
            // Kalau detection hanya single page (tidak ada batch 2), skip
            if (detection.isSinglePage) {
                console.log(`[${name}] Single page detected, skip background fetch`);
                continue;
            }
            
            // Kalau detection gagal total, skip
            if (!detection.success) {
                console.log(`[${name}] Detection gagal, skip background fetch`);
                continue;
            }
            
            // Current count (sudah 2 batch dari fase 1)
            const currentCount = window.AppData[name].features.length;
            console.log(`[${name}] Continuing from ${currentCount} features...`);
            
            // Mulai dari batch ke-3 (index 2, karena 0=batch1, 1=batch2)
            await fetchRemainingBatches(
                name,
                id,
                detection.format,
                2,  // start batch index
                (newFeatures) => {
                    // Callback: append + update marker di peta
                    appendBatchToLayer(name, newFeatures);
                }
            );
            
            const finalCount = window.AppData[name].features.length;
            console.log(`[${name}] ✓ Selesai: ${finalCount} features (target: ${targetTotal})`);
            
            // Update toast progress
            if (window.Utils && window.Utils.showToast) {
                window.Utils.showToast(
                    `${name === 'wisata' ? 'Wisata' : name === 'hotel' ? 'Hotel' : 'Transportasi'}: ${finalCount} data dimuat`,
                    'info',
                    2000
                );
            }
        }
        
        window.AppData.isFullyLoaded = true;
        
        console.log('═══════════════════════════════════════════');
        console.log('[DataLoader] ✓ SEMUA DATA TERMUAT:');
        console.log(`  Admin:        ${window.AppData.admin.features.length}`);
        console.log(`  Wisata:       ${window.AppData.wisata.features.length}`);
        console.log(`  Transportasi: ${window.AppData.transportasi.features.length}`);
        console.log(`  Hotel:        ${window.AppData.hotel.features.length}`);
        console.log('═══════════════════════════════════════════');
        
        if (window.Utils && window.Utils.showToast) {
            const total = window.AppData.wisata.features.length 
                        + window.AppData.hotel.features.length 
                        + window.AppData.transportasi.features.length;
            window.Utils.showToast(
                `✓ Semua data siap (${total.toLocaleString('id-ID')} lokasi)`,
                'success',
                3000
            );
        }
    }


    /* 12. REGISTER CALLBACK — dipanggil dari app.js */
    function onLayerUpdate(layerName, callback) {
        updateCallbacks[layerName] = callback;
    }


    /* 13. HELPER: sleep */
    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }


    /* 14. FILTER WISATA (unchanged) */
    function filterWisata(kategori, minRating) {
        const wisata = window.AppData.wisata;
        if (!wisata) return null;
        
        const filtered = wisata.features.filter(f => {
            const tipe2 = (window.Utils.getProp(f, 'TIPE_2', 'tipe_2') || '').toLowerCase();
            const rating = parseFloat(window.Utils.getProp(f, 'RATING', 'rating') || 0);
            
            if (kategori === 'alam') {
                if (!tipe2.includes('alam')) return false;
            } else if (kategori === 'budaya') {
                if (!tipe2.includes('budaya')) return false;
            }
            
            if (rating < minRating) return false;
            return true;
        });
        
        window.AppData.wisataFiltered = {
            type: 'FeatureCollection',
            features: filtered
        };
        
        return window.AppData.wisataFiltered;
    }


    /* 15. GET MAIN TRANSPORT HUBS */
    function getMainTransportHubs() {
        const t = window.AppData.transportasi;
        if (!t) return [];
        const mainTypes = ['bandara', 'stasiun', 'terminal'];
        return t.features.filter(f => {
            const tipe2 = (window.Utils.getProp(f, 'TIPE_2', 'tipe_2') || '').toLowerCase();
            return mainTypes.some(mt => tipe2.includes(mt));
        });
    }


    /* 16. GET ALL DATA WISATA */
    function getTopWisataForDropdown(limit = null) {
        const w = window.AppData.wisata;
        if (!w) return [];
        
        const withScore = w.features.map(f => ({
            feature: f,
            score: window.Utils.calcPopularitas(
                window.Utils.getProp(f, 'RATING', 'rating'),
                window.Utils.getProp(f, 'JUMLAH_ULASAN', 'jumlah_ulasan')
            )
        }));
        
        withScore.sort((a, b) => b.score - a.score);
        
        // Default: kembalikan semua. Kalau dikasih limit, potong.
        const result = withScore.map(x => x.feature);
        return limit ? result.slice(0, limit) : result;
    }


    /* 17. GET ALL HOTEL */
    function getTopHotelForDropdown(limit = null) {
        const h = window.AppData.hotel;
        if (!h) return [];
        
        const withScore = h.features.map(f => ({
            feature: f,
            score: window.Utils.calcPopularitas(
                window.Utils.getProp(f, 'RATING', 'rating'),
                window.Utils.getProp(f, 'JUMLAH_ULASAN', 'jumlah_ulasan')
            )
        }));
        
        withScore.sort((a, b) => b.score - a.score);
        
        const result = withScore.map(x => x.feature);
        return limit ? result.slice(0, limit) : result;
    }


    /* Public API */
    return {
        loadAllData,
        filterWisata,
        getMainTransportHubs,
        getTopWisataForDropdown,
        getTopHotelForDropdown,
        onLayerUpdate
    };

})();
