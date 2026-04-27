/* route.js — Fitur 4: Rute Kunjungan Multi-Hari */


window.Route = (function() {
    'use strict';


    // KONSTANTA
    
    // Stasiun Tugu Jogja — center default kalau user tidak pilih titik tengah
    const DEFAULT_CENTER = {
        lat: -7.7889,
        lng: 110.3636,
        name: 'Stasiun Tugu (default)'
    };


    // STATE
    
    const state = {
        // Parameter utama
        days: 3,
        moda: 'driving-car',
        
        // Titik tengah area (opsional)
        // Kalau null → pakai DEFAULT_CENTER, box tidak diaplikasikan
        centerPoint: null,          // { lat, lng, name } atau null
        centerSourceType: null,     // 'hotel' | 'custom' | null
        
        // Ukuran box
        // 'off' = tidak pakai box (se-Jogja). Aktif cuma kalau centerPoint ada.
        boxSize: 'off',             // '3' | '10' | 'custom' | 'off'
        customBoxKm: 5,             // untuk pilihan 'custom'
        
        // Layer di peta
        boxPreviewLayer: null,      // preview kotak putus-putus
        routeLayers: [],            // polyline per hari + numbered markers
        
        // Hasil
        resultDays: []
    };


    /* SECTION A: BOX AREA — PREVIEW & FILTER */


    /* A1. COMPUTE BOX BOUNDS
       Dari center + ukuran (km), hitung [south, west, north, east]
       dalam koordinat geografis.
       
       Rumus: 1 derajat latitude ≈ 111 km (konstan)
              1 derajat longitude ≈ 111 × cos(lat) km (variatif)
       Box ini "square in kilometers", bukan square in degrees.
       ------------------------------------------------------------------ */
    function computeBoxBounds(center, sizeKm) {
        const halfKm = sizeKm / 2;
        const latDelta = halfKm / 111;
        const lngDelta = halfKm / (111 * Math.cos(center.lat * Math.PI / 180));
        
        return {
            south: center.lat - latDelta,
            north: center.lat + latDelta,
            west: center.lng - lngDelta,
            east: center.lng + lngDelta
        };
    }


    /* A2. GET EFFECTIVE BOX SIZE (km)
       Terjemahkan state.boxSize ke angka km.
       Return null kalau 'off' (tidak pakai box).
       ------------------------------------------------------------------ */
    function getEffectiveBoxKm() {
        if (state.boxSize === 'off') return null;
        if (state.boxSize === '3') return 3;
        if (state.boxSize === '10') return 10;
        if (state.boxSize === 'custom') return state.customBoxKm;
        return null;
    }


    /* A3. RENDER BOX PREVIEW di peta
       Kotak putus-putus, muncul saat user pilih ukuran.
       ------------------------------------------------------------------ */
    function renderBoxPreview() {
        clearBoxPreview();
        
        // Hanya tampil kalau ada center DAN ukuran box aktif
        if (!state.centerPoint || state.boxSize === 'off') return;
        
        const sizeKm = getEffectiveBoxKm();
        if (!sizeKm) return;
        
        const bounds = computeBoxBounds(state.centerPoint, sizeKm);
        const map = window.MapCore.getMap();
        
        state.boxPreviewLayer = L.rectangle(
            [[bounds.south, bounds.west], [bounds.north, bounds.east]],
            {
                color: '#B5643E',
                weight: 2,
                opacity: 0.8,
                fillColor: '#B5643E',
                fillOpacity: 0.08,
                dashArray: '8 6'
            }
        ).addTo(map);
        
        // Fit bounds supaya user lihat keseluruhan box
        map.flyToBounds(state.boxPreviewLayer.getBounds(), {
            padding: [40, 40],
            duration: 0.8
        });
    }


    /* A4. CLEAR BOX PREVIEW
       ------------------------------------------------------------------ */
    function clearBoxPreview() {
        if (state.boxPreviewLayer) {
            const map = window.MapCore.getMap();
            if (map.hasLayer(state.boxPreviewLayer)) {
                map.removeLayer(state.boxPreviewLayer);
            }
            state.boxPreviewLayer = null;
        }
    }


    /* A5. FILTER FEATURES DALAM BOX
       ------------------------------------------------------------------ */
    function filterFeaturesInBox(features, center, sizeKm) {
        if (!sizeKm) return features.slice();
        
        const bounds = computeBoxBounds(center, sizeKm);
        
        return features.filter(f => {
            if (!f.geometry || f.geometry.type !== 'Point') return false;
            const [lng, lat] = f.geometry.coordinates;
            return lat >= bounds.south && lat <= bounds.north &&
                   lng >= bounds.west && lng <= bounds.east;
        });
    }


    /* SECTION B: ALGORITMA CLUSTERING */


    /* B1. RUN DBSCAN ADAPTIF
       Mulai dengan maxDist awal. Kalau cluster < days, turunkan iteratif.
       maxDist awal sekarang dihitung dari ukuran box supaya scale-nya
       masuk akal. Box 3km → maxDist 1km. Box 10km → maxDist 3km. Box off → 5km.
       ------------------------------------------------------------------ */
    function runAdaptiveDBSCAN(features, targetDays, boxKm) {
        const cfg = window.CONFIG.DBSCAN;
        const fc = turf.featureCollection(features);
        
        let maxDist;
        if (boxKm) {
            // Pakai box → maxDist proporsional dengan ukuran box
            maxDist = Math.max(1, boxKm / 3);
        } else {
            // Se-Jogja → hitung dari spread data dan target hari
            const diagonal = window.Utils.getBboxDiagonalKm(features);
            maxDist = Math.max(cfg.minMaxDist, diagonal / (targetDays * 2));
            // Clamp ke range yang masuk akal (2-8 km)
            maxDist = Math.min(8, Math.max(2, maxDist));
            console.log(`[Route] Se-Jogja mode: diagonal=${diagonal.toFixed(1)}km, initial maxDist=${maxDist.toFixed(2)}km`);
        }
        
        let attempts = 0;
        const maxAttempts = 10;
        let result = null;
        
        while (attempts < maxAttempts) {
            const clustered = turf.clustersDbscan(fc, maxDist, {
                minPoints: cfg.minPoints,
                units: 'kilometers',
                mutate: false
            });
            
            const clusterIds = new Set();
            clustered.features.forEach(f => {
                const cid = f.properties?.cluster;
                if (cid !== undefined && cid !== null) {
                    clusterIds.add(cid);
                }
            });
            
            const numClusters = clusterIds.size;
            console.log(`[Route] DBSCAN maxDist=${maxDist.toFixed(2)}km → ${numClusters} klaster (target: ${targetDays})`);
            
            result = { clustered, numClusters, maxDist };
            
            if (numClusters >= targetDays) break;
            if (maxDist <= cfg.minMaxDist) break;
            maxDist = Math.max(cfg.minMaxDist, maxDist - cfg.stepDown);
            attempts++;
        }
        
        return result;
    }


    /* B2. GROUP FEATURES by cluster ID
       ------------------------------------------------------------------ */
    function groupByCluster(clusteredFC) {
        const groups = new Map();
        const noise = [];
        
        clusteredFC.features.forEach(f => {
            const cid = f.properties?.cluster;
            if (cid === undefined || cid === null) {
                noise.push(f);
            } else {
                if (!groups.has(cid)) groups.set(cid, []);
                groups.get(cid).push(f);
            }
        });
        
        return { groups, noise };
    }


    /* B3. ASSIGN NOISE ke cluster terdekat
       ------------------------------------------------------------------ */
    function assignNoiseToNearestCluster(groups, noisePoints) {
        if (noisePoints.length === 0) return groups;
        
        const centroids = new Map();
        groups.forEach((features, cid) => {
            const coords = features.map(f => f.geometry.coordinates);
            const center = window.Utils.getCentroid(coords);
            centroids.set(cid, turf.point(center));
        });
        
        noisePoints.forEach(noiseFeat => {
            let minDist = Infinity;
            let nearestCid = null;
            
            centroids.forEach((centPt, cid) => {
                const d = turf.distance(noiseFeat, centPt, { units: 'kilometers' });
                if (d < minDist) {
                    minDist = d;
                    nearestCid = cid;
                }
            });
            
            if (nearestCid !== null) {
                noiseFeat.properties.cluster = nearestCid;
                groups.get(nearestCid).push(noiseFeat);
            }
        });
        
        return groups;
    }


    /* B4. MERGE SMALLEST CLUSTERS
       Kalau cluster > days, merge dua yang centroid-nya terdekat.
       ------------------------------------------------------------------ */
    function mergeClustersToTarget(groups, targetDays) {
        while (groups.size > targetDays) {
            const centroids = [];
            groups.forEach((features, cid) => {
                const coords = features.map(f => f.geometry.coordinates);
                centroids.push({
                    cid,
                    size: features.length,
                    centroid: window.Utils.getCentroid(coords)
                });
            });
            
            let minDist = Infinity;
            let mergeA = null, mergeB = null;
            
            for (let i = 0; i < centroids.length; i++) {
                for (let j = i + 1; j < centroids.length; j++) {
                    const ptA = turf.point(centroids[i].centroid);
                    const ptB = turf.point(centroids[j].centroid);
                    const d = turf.distance(ptA, ptB, { units: 'kilometers' });
                    if (d < minDist) {
                        minDist = d;
                        mergeA = centroids[i].cid;
                        mergeB = centroids[j].cid;
                    }
                }
            }
            
            if (mergeA !== null && mergeB !== null) {
                const featA = groups.get(mergeA);
                const featB = groups.get(mergeB);
                featB.forEach(f => f.properties.cluster = mergeA);
                groups.set(mergeA, [...featA, ...featB]);
                groups.delete(mergeB);
            } else {
                break;
            }
        }
        
        return groups;
    }


    /* B4b. SPLIT CLUSTER TERBESAR (BARU)
       Kalau cluster < targetDays, split cluster terbesar
       jadi 2 bagian berdasarkan sumbu geografis terpanjang (lat atau lng).
       ------------------------------------------------------------------ */
    function splitClustersToTarget(groups, targetDays) {
        let nextId = 0;
        groups.forEach((_, cid) => { nextId = Math.max(nextId, cid + 1); });
        
        while (groups.size < targetDays) {
            // Cari cluster terbesar (minimal 2 fitur untuk bisa di-split)
            let largestCid = null;
            let largestSize = 0;
            
            groups.forEach((features, cid) => {
                if (features.length > largestSize) {
                    largestSize = features.length;
                    largestCid = cid;
                }
            });
            
            // Tidak bisa split kalau cluster terbesar cuma 1 fitur
            if (largestSize < 2) {
                console.warn('[Route] Tidak bisa split lagi — semua cluster hanya punya 1 fitur');
                break;
            }
            
            const feats = groups.get(largestCid);
            
            // Tentukan sumbu terpanjang (latitude atau longitude)
            let minLat = Infinity, maxLat = -Infinity;
            let minLng = Infinity, maxLng = -Infinity;
            feats.forEach(f => {
                const [lng, lat] = f.geometry.coordinates;
                if (lat < minLat) minLat = lat;
                if (lat > maxLat) maxLat = lat;
                if (lng < minLng) minLng = lng;
                if (lng > maxLng) maxLng = lng;
            });
            
            const latRange = maxLat - minLat;
            const lngRange = maxLng - minLng;
            const splitByLat = latRange >= lngRange;
            
            // Sort fitur berdasarkan sumbu terpanjang, lalu bagi 2
            const sorted = [...feats].sort((a, b) => {
                const [aLng, aLat] = a.geometry.coordinates;
                const [bLng, bLat] = b.geometry.coordinates;
                return splitByLat ? aLat - bLat : aLng - bLng;
            });
            
            const mid = Math.ceil(sorted.length / 2);
            const groupA = sorted.slice(0, mid);
            const groupB = sorted.slice(mid);
            
            // Update groups
            groupA.forEach(f => f.properties.cluster = largestCid);
            groupB.forEach(f => f.properties.cluster = nextId);
            
            groups.set(largestCid, groupA);
            groups.set(nextId, groupB);
            nextId++;
            
            console.log(`[Route] Split cluster ${largestCid} (${feats.length} fitur) → ${groupA.length} + ${groupB.length}`);
        }
        
        return groups;
    }


    /* B4c. BALANCE CLUSTERS
       1. Hitung rata-rata ukuran cluster
       2. Kalau cluster terbesar > 2× rata-rata:
          a. Split cluster terbesar jadi 2 (pakai splitClustersToTarget)
          b. Merge 2 cluster terkecil jadi 1 (supaya total tetap targetDays)
       3. Ulangi sampai seimbang atau max 10 iterasi
       ------------------------------------------------------------------ */
    function balanceClusters(groups, targetDays) {
        const maxIterations = 10;
        
        for (let iter = 0; iter < maxIterations; iter++) {
            // Hitung rata-rata ukuran cluster
            let totalFeatures = 0;
            groups.forEach(feats => { totalFeatures += feats.length; });
            const avgSize = totalFeatures / groups.size;
            
            // Cari cluster terbesar
            let largestCid = null;
            let largestSize = 0;
            groups.forEach((feats, cid) => {
                if (feats.length > largestSize) {
                    largestSize = feats.length;
                    largestCid = cid;
                }
            });
            
            // Sudah seimbang kalau cluster terbesar <= 2× rata-rata
            // atau cluster terbesar cuma 3 fitur (tidak bisa split lagi secara bermakna)
            if (largestSize <= avgSize * 2 || largestSize <= 3) {
                console.log(`[Route] Clusters balanced (avg=${avgSize.toFixed(0)}, max=${largestSize})`);
                break;
            }
            
            console.log(`[Route] Balancing: cluster ${largestCid} punya ${largestSize} fitur (avg=${avgSize.toFixed(0)}), perlu dipecah`);
            
            // Split cluster terbesar → jadi 2
            // (reuse logic dari splitClustersToTarget, tapi manual 1 iterasi)
            const feats = groups.get(largestCid);
            
            // Tentukan sumbu terpanjang
            let minLat = Infinity, maxLat = -Infinity;
            let minLng = Infinity, maxLng = -Infinity;
            feats.forEach(f => {
                const [lng, lat] = f.geometry.coordinates;
                if (lat < minLat) minLat = lat;
                if (lat > maxLat) maxLat = lat;
                if (lng < minLng) minLng = lng;
                if (lng > maxLng) maxLng = lng;
            });
            
            const splitByLat = (maxLat - minLat) >= (maxLng - minLng);
            const sorted = [...feats].sort((a, b) => {
                const [aLng, aLat] = a.geometry.coordinates;
                const [bLng, bLat] = b.geometry.coordinates;
                return splitByLat ? aLat - bLat : aLng - bLng;
            });
            
            const mid = Math.ceil(sorted.length / 2);
            const groupA = sorted.slice(0, mid);
            const groupB = sorted.slice(mid);
            
            // ID baru untuk cluster baru
            let newId = 0;
            groups.forEach((_, cid) => { newId = Math.max(newId, cid + 1); });
            
            groupA.forEach(f => f.properties.cluster = largestCid);
            groupB.forEach(f => f.properties.cluster = newId);
            groups.set(largestCid, groupA);
            groups.set(newId, groupB);
            
            console.log(`[Route] Split: ${largestSize} → ${groupA.length} + ${groupB.length}`);
            
            // Sekarang ada 1 cluster lebih banyak dari target.
            // Merge 2 cluster TERKECIL yang centroid-nya terdekat.
            if (groups.size > targetDays) {
                groups = mergeClustersToTarget(groups, targetDays);
            }
        }
        
        return groups;
    }


    /* B5. NEAREST NEIGHBOR ordering
       Urutkan feature dalam satu cluster pakai greedy nearest neighbor.
       Kalau customStart diberi, titik pertama = terdekat dari customStart.
       ------------------------------------------------------------------ */
    function nearestNeighborSort(features, customStart = null) {
        if (features.length <= 1) return features.slice();
        
        let startIdx = 0;
        
        if (customStart) {
            const startPt = turf.point([customStart.lng, customStart.lat]);
            let minDist = Infinity;
            for (let i = 0; i < features.length; i++) {
                const d = turf.distance(startPt, features[i], { units: 'kilometers' });
                if (d < minDist) {
                    minDist = d;
                    startIdx = i;
                }
            }
        } else {
            // Default: paling utara, tie-break paling barat
            for (let i = 1; i < features.length; i++) {
                const [currLng, currLat] = features[i].geometry.coordinates;
                const [bestLng, bestLat] = features[startIdx].geometry.coordinates;
                if (currLat > bestLat || (currLat === bestLat && currLng < bestLng)) {
                    startIdx = i;
                }
            }
        }
        
        const visited = new Set([startIdx]);
        const ordered = [features[startIdx]];
        
        while (ordered.length < features.length) {
            const last = ordered[ordered.length - 1];
            let nearestIdx = -1;
            let minDist = Infinity;
            
            for (let i = 0; i < features.length; i++) {
                if (visited.has(i)) continue;
                const d = turf.distance(last, features[i], { units: 'kilometers' });
                if (d < minDist) {
                    minDist = d;
                    nearestIdx = i;
                }
            }
            
            if (nearestIdx === -1) break;
            visited.add(nearestIdx);
            ordered.push(features[nearestIdx]);
        }
        
        return ordered;
    }


    /* B6. ASSIGN CLUSTERS TO DAYS
       Urutkan cluster berdasarkan kedekatan dengan center.
       Hari 1 = cluster terdekat dari center, dst.
       ------------------------------------------------------------------ */
    function assignClustersToDays(groups, center) {
        const clusterList = [];
        groups.forEach((features, cid) => {
            const coords = features.map(f => f.geometry.coordinates);
            const centroid = window.Utils.getCentroid(coords);
            clusterList.push({ cid, features, centroid });
        });
        
        // Greedy: mulai dari center, cluster terdekat → lanjut ke cluster terdekat berikutnya
        const ordered = [];
        const remaining = [...clusterList];
        let currentPoint = [center.lng, center.lat];
        
        while (remaining.length > 0) {
            const startPt = turf.point(currentPoint);
            let minDist = Infinity;
            let nearestIdx = 0;
            
            for (let i = 0; i < remaining.length; i++) {
                const centroidPt = turf.point(remaining[i].centroid);
                const d = turf.distance(startPt, centroidPt, { units: 'kilometers' });
                if (d < minDist) {
                    minDist = d;
                    nearestIdx = i;
                }
            }
            
            const picked = remaining.splice(nearestIdx, 1)[0];
            ordered.push(picked);
            currentPoint = picked.centroid;
        }
        
        return ordered;
    }


    /* SECTION C: OPENROUTESERVICE DIRECTIONS API */


    function cacheKey(coords, moda) {
        const str = coords.map(c => `${c[0].toFixed(4)},${c[1].toFixed(4)}`).join('|');
        return `route:${moda}:${str}`;
    }


    async function getDirections(coords, moda) {
        // Cek cache
        const key = cacheKey(coords, moda);
        try {
            const cached = sessionStorage.getItem(key);
            if (cached) {
                console.log('[Route] Cache hit:', key.substring(0, 40));
                return JSON.parse(cached);
            }
        } catch (e) { /* ignore */ }
        
        const apiKey = window.CONFIG.ORS_API_KEY;
        if (!apiKey || apiKey.startsWith('5b3ce3597851110001cf62483aaaaaa')) {
            throw new Error('API_KEY_MISSING');
        }
        
        const url = window.CONFIG.ORS_ENDPOINTS.directions + moda + '/geojson';
        const body = { coordinates: coords };
        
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
                if (response.status === 429) throw new Error('RATE_LIMIT');
                if (response.status === 403 || response.status === 401) throw new Error('API_KEY_INVALID');
                throw new Error(`HTTP_${response.status}`);
            }
            
            const data = await response.json();
            if (!data.features || data.features.length === 0) {
                throw new Error('NO_ROUTE');
            }
            
            const feat = data.features[0];
            const result = {
                geometry: feat.geometry,
                distance: feat.properties?.summary?.distance || 0,
                duration: feat.properties?.summary?.duration || 0
            };
            
            try {
                sessionStorage.setItem(key, JSON.stringify(result));
            } catch (e) { /* quota exceeded, ignore */ }
            
            return result;
            
        } catch (err) {
            clearTimeout(timeoutId);
            throw err;
        }
    }


    /* C3. FALLBACK: garis lurus (kalau ORS gagal)
       Menghitung estimasi durasi berdasarkan moda.
       Kecepatan rata-rata per moda:
         - foot-walking: ~5 km/jam
         - cycling-regular: ~15 km/jam
         - driving-car: ~40 km/jam (memperhitungkan jalanan kota)
       ------------------------------------------------------------------ */
    
    // Kecepatan estimasi (meter per detik) per moda
    const FALLBACK_SPEED = {
        'foot-walking': 5000 / 3600,       // ~1.39 m/s
        'cycling-regular': 15000 / 3600,   // ~4.17 m/s
        'driving-car': 40000 / 3600        // ~11.11 m/s
    };
    
    function buildStraightLineGeometry(coords, moda) {
        let totalDist = 0;
        for (let i = 0; i < coords.length - 1; i++) {
            const d = turf.distance(
                turf.point(coords[i]),
                turf.point(coords[i+1]),
                { units: 'meters' }
            );
            totalDist += d;
        }
        
        // Estimasi durasi berdasarkan kecepatan moda
        const speed = FALLBACK_SPEED[moda] || FALLBACK_SPEED['driving-car'];
        const estimatedDuration = totalDist / speed;  // dalam detik
        
        return {
            geometry: {
                type: 'LineString',
                coordinates: coords
            },
            distance: totalDist,
            duration: estimatedDuration,
            isFallback: true
        };
    }


    /* SECTION D: ORCHESTRATOR — runRoute() & clearRoute() */


    /* D1. CLEAR SEMUA POLYLINE RUTE */
    function clearRouteLayers() {
        const map = window.MapCore.getMap();
        state.routeLayers.forEach(layer => {
            if (map.hasLayer(layer)) map.removeLayer(layer);
        });
        state.routeLayers = [];
    }


    /* D2. RUN ROUTE — fungsi utama */
    async function runRoute() {
        const wisata = window.AppData.wisataFiltered;
        if (!wisata || !wisata.features || wisata.features.length === 0) {
            window.Utils.showToast('Tidak ada destinasi wisata. Periksa filter.', 'warning');
            return;
        }
        
        const effectiveCenter = state.centerPoint || DEFAULT_CENTER;
        const usingCustomCenter = !!state.centerPoint;
        const boxKm = usingCustomCenter ? getEffectiveBoxKm() : null;
        
        console.log('[Route] Center:', effectiveCenter.name, `(${effectiveCenter.lat.toFixed(4)}, ${effectiveCenter.lng.toFixed(4)})`);
        console.log('[Route] Box:', boxKm ? `${boxKm}×${boxKm} km` : 'OFF (se-Jogja)');
        
        // === STEP 1: Filter wisata dalam box (kalau box aktif) ===
        const features = filterFeaturesInBox(wisata.features, effectiveCenter, boxKm);
        const targetDays = state.days;
        
        console.log(`[Route] Wisata dalam area: ${features.length} dari ${wisata.features.length}`);
        
        // === STEP 2: Validasi ===
        if (features.length === 0) {
            window.Utils.showToast(
                boxKm 
                    ? `Tidak ada destinasi wisata dalam kotak ${boxKm}×${boxKm} km. Coba perbesar kotak atau geser titik tengah.`
                    : 'Tidak ada destinasi wisata. Periksa filter.',
                'warning',
                4500
            );
            return;
        }
        
        if (features.length < targetDays) {
            window.Utils.showToast(
                `Hanya ada ${features.length} destinasi dalam area — tidak cukup untuk ${targetDays} hari. Perbesar kotak atau kurangi jumlah hari.`,
                'warning',
                4500
            );
            return;
        }
        
        if (features.length < targetDays * 3) {
            const perDay = (features.length / targetDays).toFixed(1);
            window.Utils.showToast(
                `Rata-rata hanya ${perDay} destinasi per hari. Hasil mungkin kurang optimal.`,
                'info',
                3000
            );
        }
        
        const runBtn = document.getElementById('route-run');
        const originalBtnHtml = runBtn.innerHTML;
        runBtn.disabled = true;
        runBtn.innerHTML = '<span class="loading-spinner" style="width:14px;height:14px;border-width:2px;margin:0;"></span><span>Menyusun rute...</span>';
        
        // Hapus rute lama + preview box lama
        clearRouteLayers();
        clearBoxPreview();
        
        try {
            // === STEP 3: DBSCAN ===
            const dbscanResult = runAdaptiveDBSCAN(features, targetDays, boxKm);
            if (!dbscanResult) {
                throw new Error('DBSCAN gagal dijalankan');
            }
            
            // === STEP 4: Group features, assign noise ===
            let { groups, noise } = groupByCluster(dbscanResult.clustered);
            
            if (groups.size === 0) {
                throw new Error('Tidak ada klaster terbentuk. Coba ubah ukuran kotak atau jumlah hari.');
            }
            
            if (noise.length > 0) {
                console.log(`[Route] Assigning ${noise.length} noise points to nearest clusters`);
                groups = assignNoiseToNearestCluster(groups, noise);
            }
            
            // === STEP 5: Adjust cluster count ke target hari ===
            if (groups.size > targetDays) {
                console.log(`[Route] Merging clusters from ${groups.size} → ${targetDays}`);
                groups = mergeClustersToTarget(groups, targetDays);
            }
            
            if (groups.size < targetDays) {
                console.log(`[Route] Splitting clusters from ${groups.size} → ${targetDays}`);
                groups = splitClustersToTarget(groups, targetDays);
                
                // Kalau masih kurang setelah split (semua cluster cuma 1 fitur)
                if (groups.size < targetDays) {
                    const actualDays = groups.size;
                    window.Utils.showToast(
                        `Hanya bisa membuat ${actualDays} klaster (destinasi terlalu sedikit untuk ${targetDays} hari). Rute dibagi ${actualDays} hari.`,
                        'info',
                        3500
                    );
                }
            }
            
            // === STEP 5b: Balance cluster supaya ukurannya merata ===
            groups = balanceClusters(groups, groups.size);
            
            // === STEP 6: Assign clusters ke hari (urutkan by kedekatan dari center) ===
            const dayClusters = assignClustersToDays(groups, effectiveCenter);
            
            // === STEP 7: Untuk tiap hari → NN ordering + ORS Directions ===
            const finalDays = [];
            let apiKeyMissingShown = false;
            
            for (let i = 0; i < dayClusters.length; i++) {
                const dayNum = i + 1;
                const { features: dayFeatures } = dayClusters[i];
                

                const ordered = nearestNeighborSort(dayFeatures, effectiveCenter);
        
                let coords = ordered.map(f => f.geometry.coordinates);
                if (usingCustomCenter) {
                    coords = [[effectiveCenter.lng, effectiveCenter.lat], ...coords];
                }
                
                let routeData;
                
                if (coords.length < 2) {
                    routeData = {
                        geometry: { type: 'LineString', coordinates: [coords[0], coords[0]] },
                        distance: 0,
                        duration: 0,
                        isSinglePoint: true
                    };
                } else {
                    try {
                        routeData = await getDirections(coords, state.moda);
                    } catch (err) {
                        console.warn(`[Route] Day ${dayNum} directions failed:`, err.message);
                        
                        if (err.message === 'API_KEY_MISSING' && !apiKeyMissingShown) {
                            window.Utils.showToast('API key ORS belum diset. Rute ditampilkan sebagai garis lurus.', 'warning', 4000);
                            apiKeyMissingShown = true;
                        } else if (err.message === 'RATE_LIMIT') {
                            window.Utils.showToast('Rate limit ORS tercapai. Beberapa rute pakai garis lurus.', 'warning', 4000);
                        }
                        
                        routeData = buildStraightLineGeometry(coords, state.moda);
                    }
                    
                    // Jeda antar request
                    if (i < dayClusters.length - 1) {
                        await window.Utils.sleep(window.CONFIG.ROUTE_DELAY_MS);
                    }
                }
                
                finalDays.push({
                    dayNum,
                    orderedFeatures: ordered,
                    routeData,
                    color: window.CONFIG.ROUTE_COLORS[(dayNum - 1) % window.CONFIG.ROUTE_COLORS.length],
                    hasStart: usingCustomCenter
                });
            }
            
            state.resultDays = finalDays;
            
            // === STEP 8: Render ===
            renderRouteLayers(finalDays);
            renderRouteResults(finalDays);
            fitToAllRoutes();
            
            // Toast sukses
            const totalStops = finalDays.reduce((sum, d) => sum + d.orderedFeatures.length, 0);
            const areaInfo = boxKm ? ` · area ${boxKm}×${boxKm} km` : ' · se-Jogja';
            window.Utils.showToast(
                `Rute ${finalDays.length} hari tersusun (${totalStops} destinasi${areaInfo})`,
                'success',
                2500
            );
            
        } catch (err) {
            console.error('[Route] Error:', err);
            window.Utils.showToast(err.message || 'Gagal menyusun rute', 'error', 4000);
        } finally {
            runBtn.disabled = false;
            runBtn.innerHTML = originalBtnHtml;
        }
    }


    /* SECTION E: RENDERING */


    function renderRouteLayers(days) {
        const map = window.MapCore.getMap();
        
        days.forEach(day => {
            if (day.routeData.isSinglePoint) return;
            
            const polyline = L.geoJSON(day.routeData.geometry, {
                style: {
                    color: day.color,
                    weight: 4,
                    opacity: 0.85,
                    dashArray: day.routeData.isFallback ? '8 6' : null
                }
            });
            
            polyline.addTo(map);
            state.routeLayers.push(polyline);
            
            // Numbered markers di setiap stop
            day.orderedFeatures.forEach((feat, idx) => {
                const [lng, lat] = feat.geometry.coordinates;
                const stopNum = idx + 1;
                
                const numIcon = L.divIcon({
                    className: '',
                    html: `<div style="
                        width: 28px; height: 28px;
                        background: ${day.color};
                        color: white;
                        border: 3px solid white;
                        border-radius: 50%;
                        display: flex; align-items: center; justify-content: center;
                        font-weight: 700;
                        font-size: 12px;
                        box-shadow: 0 2px 6px rgba(0,0,0,0.3);
                    ">${stopNum}</div>`,
                    iconSize: [28, 28],
                    iconAnchor: [14, 14]
                });
                
                const marker = L.marker([lat, lng], { icon: numIcon, zIndexOffset: 1000 });
                const nama = window.Utils.getProp(feat, 'NAMA', 'nama') || 'Destinasi';
                marker.bindTooltip(`Hari ${day.dayNum} · Stop ${stopNum}: ${nama}`, {
                    direction: 'top',
                    offset: [0, -14]
                });
                marker.addTo(map);
                state.routeLayers.push(marker);
            });
        });
    }


    function renderRouteResults(days) {
        const resultsEl = document.getElementById('route-results');
        const countEl = document.getElementById('route-count');
        const summaryEl = document.getElementById('route-summary');
        const daysListEl = document.getElementById('route-days-list');
        if (!resultsEl || !summaryEl || !daysListEl) return;
        
        resultsEl.style.display = 'block';
        countEl.textContent = days.length + ' Hari';
        
        // Tombol Hapus Rute juga jadi visible (lihat renderClearButton di bawah)
        const clearBtn = document.getElementById('route-clear-btn');
        if (clearBtn) clearBtn.style.display = 'flex';
        
        const totalStops = days.reduce((sum, d) => sum + d.orderedFeatures.length, 0);
        const totalDist = days.reduce((sum, d) => sum + (d.routeData.distance || 0), 0);
        const totalDur = days.reduce((sum, d) => sum + (d.routeData.duration || 0), 0);
        const hasFallback = days.some(d => d.routeData.isFallback);
        
        summaryEl.innerHTML = `
            <div class="route-summary-item">
                <span class="route-summary-label">Stop</span>
                <span class="route-summary-value">${totalStops}</span>
            </div>
            <div class="route-summary-item">
                <span class="route-summary-label">Jarak</span>
                <span class="route-summary-value">${hasFallback ? '~' : ''}${window.Utils.formatDistance(totalDist)}</span>
            </div>
            <div class="route-summary-item">
                <span class="route-summary-label">Waktu</span>
                <span class="route-summary-value">${totalDur > 0 ? (hasFallback ? '~' : '') + window.Utils.formatDuration(totalDur) : '-'}</span>
            </div>
        `;
        
        daysListEl.innerHTML = days.map(day => {
            // Kalau pakai custom center, tampilkan START di atas
            const startHtml = day.hasStart && state.centerPoint ? `
                <li class="route-stop" style="opacity:0.85;">
                    <span class="route-stop-num" style="background: ${day.color}; border: 2px dashed white;">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3">
                            <path d="M12 2v8m0 0l-3-3m3 3l3-3"/>
                        </svg>
                    </span>
                    <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-style:italic;color:var(--color-text-muted);font-size:0.75rem;">
                        ${window.Utils.escapeHtml(window.Utils.truncate(state.centerPoint.name, 30))}
                    </span>
                    <span style="font-size:0.625rem;color:var(--color-text-light);letter-spacing:0.05em;text-transform:uppercase;font-weight:600;">START</span>
                </li>
            ` : '';
            
            const stopsHtml = day.orderedFeatures.map((feat, idx) => {
                const nama = window.Utils.getProp(feat, 'NAMA', 'nama') || 'Destinasi';
                const rating = parseFloat(window.Utils.getProp(feat, 'RATING', 'rating') || 0);
                return `
                    <li class="route-stop" data-day="${day.dayNum}" data-stop="${idx}">
                        <span class="route-stop-num" style="background: ${day.color};">${idx + 1}</span>
                        <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                            ${window.Utils.escapeHtml(window.Utils.truncate(nama, 32))}
                        </span>
                        <span style="font-size:0.6875rem;color:#f59e0b;">★ ${rating.toFixed(1)}</span>
                    </li>
                `;
            }).join('');
            
            const dist = day.routeData.distance || 0;
            const dur = day.routeData.duration || 0;
            const fallbackHint = day.routeData.isFallback 
                ? '<span style="font-size:0.625rem;color:#B5643E;font-style:italic;"> · ~estimasi</span>' 
                : '';
            
            return `
                <div class="route-day" style="--day-color: ${day.color};">
                    <div class="route-day-header">
                        <span class="route-day-title">Hari ${day.dayNum}</span>
                        <span class="route-day-stats">
                            ${day.orderedFeatures.length} stop · ${window.Utils.formatDistance(dist)}${dur > 0 ? ' · ' + window.Utils.formatDuration(dur) : ''}${fallbackHint}
                        </span>
                    </div>
                    <ul class="route-stops">
                        ${startHtml}
                        ${stopsHtml}
                    </ul>
                </div>
            `;
        }).join('');
        
        // Click handler: klik stop → flyTo destinasi
        daysListEl.querySelectorAll('.route-stop').forEach(el => {
            el.addEventListener('click', () => {
                const dayIdx = parseInt(el.dataset.day) - 1;
                const stopIdx = parseInt(el.dataset.stop);
                const feat = days[dayIdx]?.orderedFeatures[stopIdx];
                if (feat) window.Markers.flyToFeature(feat, true);
            });
        });
    }


    function fitToAllRoutes() {
        if (state.routeLayers.length === 0) return;
        const map = window.MapCore.getMap();
        
        const group = L.featureGroup(state.routeLayers.filter(l => l.getBounds));
        try {
            const bounds = group.getBounds();
            if (bounds.isValid()) {
                map.fitBounds(bounds, { padding: [50, 50] });
            }
        } catch (e) {
            console.warn('[Route] Could not fit bounds:', e);
        }
    }


    /* CLEAR ROUTE — dipanggil dari tombol "Hapus Rute"
       Hapus polyline rute + tombol hapus + hasil sidebar.
       Preview box kembali muncul kalau user masih punya center + box aktif.
       ------------------------------------------------------------------ */
    function clearRoute() {
        clearRouteLayers();
        state.resultDays = [];
        
        const resultsEl = document.getElementById('route-results');
        if (resultsEl) resultsEl.style.display = 'none';
        
        const clearBtn = document.getElementById('route-clear-btn');
        if (clearBtn) clearBtn.style.display = 'none';
        
        // Tampilkan ulang preview box kalau konfigurasi masih valid
        renderBoxPreview();
        
        window.Utils.showToast('Rute dihapus', 'info', 1500);
    }


    /* SECTION F: UI — TITIK TENGAH & BOX SIZE */


    // Instance autocomplete untuk search hotel (center point Rute)
    let hotelAutocompleteInstance = null;


    /* F1. SETUP AUTOCOMPLETE HOTEL
       User bisa search dari SEMUAhotel
       ------------------------------------------------------------------ */
    function setupHotelAutocomplete() {
        const inputEl = document.getElementById('route-center-input');
        const dropdownEl = document.getElementById('route-center-results');
        const clearBtnEl = document.getElementById('route-center-input-clear');
        
        if (!inputEl || !dropdownEl) {
            console.warn('[Route] Input autocomplete hotel tidak ditemukan di HTML');
            return;
        }
        
        hotelAutocompleteInstance = window.Autocomplete.create({
            inputEl,
            dropdownEl,
            clearBtnEl,
            
            // Ambil SEMUA hotel (6918), sudah sorted by popularitas
            getItems: () => window.DataLoader.getTopHotelForDropdown(),
            
            getLabel: (f) => window.Utils.getProp(f, 'NAMA', 'nama') || 'Hotel',
            
            getSubLabel: (f) => {
                const tipe2 = window.Utils.getProp(f, 'TIPE_2', 'tipe_2') || '';
                const rating = parseFloat(window.Utils.getProp(f, 'RATING', 'rating') || 0);
                const kabkot = window.Utils.getProp(f, 'KABKOT', 'kabkot') || '';
                const parts = [];
                if (tipe2) parts.push(tipe2);
                if (rating > 0) parts.push(`★ ${rating.toFixed(1)}`);
                if (kabkot) parts.push(kabkot);
                return parts.join(' · ');
            },
            
            onSelect: (feature) => {
                setCenterFromHotel(feature);
            },
            
            minChars: 2,
            maxResults: 10
        });
    }


    /* F2. SET CENTER DARI HOTEL */
    function setCenterFromHotel(feature) {
        if (!feature || !feature.geometry) return;
        const [lng, lat] = feature.geometry.coordinates;
        const nama = window.Utils.getProp(feature, 'NAMA', 'nama') || 'Hotel';
        
        state.centerPoint = { lat, lng, name: nama };
        state.centerSourceType = 'hotel';
        
        // Clear titik kustom kalau ada
        window.CustomPoint.clearMarker('route');
        
        // Sync autocomplete (kalau dipanggil dari luar, e.g. popup)
        if (hotelAutocompleteInstance) {
            hotelAutocompleteInstance.setSelected(feature);
        }
        
        // Place marker (draggable)
        window.CustomPoint.placeMarker('route', lat, lng, (newPos) => {
            state.centerPoint = { 
                lat: newPos.lat, 
                lng: newPos.lng, 
                name: nama + ' (disesuaikan)' 
            };
            updateCenterInfo();
            renderBoxPreview();  // re-render box kalau marker digeser
        });
        
        updateCenterInfo();
        updateBoxSectionVisibility();
        renderBoxPreview();
        
        window.Utils.flyToPoint(window.MapCore.getMap(), lat, lng, 14);
        window.Utils.showToast(`Titik tengah: ${window.Utils.truncate(nama, 40)}`, 'success', 2000);
    }


    /* F3. SET CENTER DARI TITIK KUSTOM */
    function setCenterFromCustom(lat, lng) {
        state.centerPoint = { 
            lat, 
            lng, 
            name: `Titik Kustom (${lat.toFixed(4)}, ${lng.toFixed(4)})` 
        };
        state.centerSourceType = 'custom';
        
        // Reset autocomplete hotel
        if (hotelAutocompleteInstance) hotelAutocompleteInstance.clear();
        
        updateCenterInfo();
        updateBoxSectionVisibility();
        renderBoxPreview();
    }


    /* F4. CLEAR CENTER
       Kembali ke mode "se-Jogja" (default Stasiun Tugu).
       ------------------------------------------------------------------ */
    function clearCenter() {
        state.centerPoint = null;
        state.centerSourceType = null;
        
        window.CustomPoint.clearMarker('route');
        clearBoxPreview();
        
        // Reset autocomplete hotel
        if (hotelAutocompleteInstance) hotelAutocompleteInstance.clear();
        
        updateCenterInfo();
        updateBoxSectionVisibility();
    }


    /* F5. UPDATE UI: info titik tengah
       ------------------------------------------------------------------ */
    function updateCenterInfo() {
        const infoEl = document.getElementById('route-center-info');
        const textEl = document.getElementById('route-center-text');
        if (!infoEl || !textEl) return;
        
        if (state.centerPoint) {
            infoEl.style.display = 'block';
            textEl.textContent = state.centerPoint.name || '-';
        } else {
            infoEl.style.display = 'none';
        }
    }


    /* F6. UPDATE UI: visibility section ukuran box
       Section ukuran box hanya muncul kalau ada titik tengah.
       ------------------------------------------------------------------ */
    function updateBoxSectionVisibility() {
        const boxSection = document.getElementById('route-box-section');
        const hintNoCenter = document.getElementById('route-no-center-hint');
        
        if (state.centerPoint) {
            if (boxSection) boxSection.style.display = 'block';
            if (hintNoCenter) hintNoCenter.style.display = 'none';
            
            // PERBAIKAN: Sinkronkan state.boxSize dengan radio yang sedang checked.
            // Tanpa ini, state tetap 'off' meskipun radio '3' sudah checked di HTML,
            // sehingga box filtering tidak pernah dijalankan.
            const checkedRadio = document.querySelector('input[name="route-box-size"]:checked');
            if (checkedRadio && state.boxSize === 'off') {
                state.boxSize = checkedRadio.value;
            }
        } else {
            if (boxSection) boxSection.style.display = 'none';
            if (hintNoCenter) hintNoCenter.style.display = 'block';
            // Reset box size ke off supaya clean state
            state.boxSize = 'off';
        }
    }


    /* F7. SETUP UI EVENT LISTENERS
       ------------------------------------------------------------------ */
    function setupUI() {
        // === Slider jumlah hari ===
        const daysSlider = document.getElementById('route-days');
        const daysValue = document.getElementById('route-days-value');
        if (daysSlider && daysValue) {
            daysSlider.addEventListener('input', (e) => {
                state.days = parseInt(e.target.value);
                daysValue.textContent = state.days;
            });
        }
        
        // === Moda routing ===
        document.querySelectorAll('#panel-route .moda-btn[data-moda-route]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('#panel-route .moda-btn[data-moda-route]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                state.moda = btn.dataset.modaRoute;
            });
        });
        
        
        // === Tombol tandai titik tengah di peta ===
        const markBtn = document.getElementById('route-center-mark-btn');
        if (markBtn) {
            markBtn.addEventListener('click', () => {
                window.CustomPoint.activateMark('route', ({ lat, lng }) => {
                    window.CustomPoint.placeMarker('route', lat, lng, (newPos) => {
                        setCenterFromCustom(newPos.lat, newPos.lng);
                        renderBoxPreview();
                    });
                    setCenterFromCustom(lat, lng);
                    window.Utils.showToast('Titik tengah ditambahkan', 'success', 1500);
                });
            });
        }
        
        // === Tombol clear titik tengah ===
        const clearCenterBtn = document.getElementById('route-center-clear');
        if (clearCenterBtn) {
            clearCenterBtn.addEventListener('click', clearCenter);
        }
        
        // === Radio ukuran box (3x3, 10x10, custom) ===
        document.querySelectorAll('input[name="route-box-size"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                state.boxSize = e.target.value;
                
                // Show/hide input custom
                const customInput = document.getElementById('route-box-custom-wrapper');
                if (customInput) {
                    customInput.style.display = e.target.value === 'custom' ? 'flex' : 'none';
                }
                
                // Show/hide hint per pilihan
                const hintEl = document.getElementById('route-box-hint');
                if (hintEl) {
                    if (e.target.value === '3') hintEl.textContent = 'Rute padat: wisata dalam kotak 3×3 km dari titik tengah.';
                    else if (e.target.value === '10') hintEl.textContent = 'Rute luas: wisata dalam kotak 10×10 km dari titik tengah.';
                    else if (e.target.value === 'custom') hintEl.textContent = `Rute kustom: wisata dalam kotak ${state.customBoxKm}×${state.customBoxKm} km.`;
                    else hintEl.textContent = 'Tanpa kotak: semua wisata se-Jogja diproses.';
                }
                
                renderBoxPreview();
            });
        });
        
        // === Input angka untuk box custom ===
        const customInput = document.getElementById('route-box-custom-input');
        if (customInput) {
            customInput.addEventListener('input', (e) => {
                const val = parseFloat(e.target.value);
                if (!isNaN(val) && val > 0 && val <= 50) {
                    state.customBoxKm = val;
                    if (state.boxSize === 'custom') {
                        renderBoxPreview();
                        const hintEl = document.getElementById('route-box-hint');
                        if (hintEl) hintEl.textContent = `Rute kustom: wisata dalam kotak ${val}×${val} km.`;
                    }
                }
            });
        }
        
        // === Tombol Run ===
        const runBtn = document.getElementById('route-run');
        if (runBtn) runBtn.addEventListener('click', runRoute);
        
        // === Tombol Hapus Rute (BARU) ===
        const clearRouteBtn = document.getElementById('route-clear-btn');
        if (clearRouteBtn) clearRouteBtn.addEventListener('click', clearRoute);
    }


    /* INIT
       ------------------------------------------------------------------ */
    function init() {
        setupHotelAutocomplete();
        setupUI();
        updateBoxSectionVisibility();  // pastikan section box hidden di awal
        console.log('[Route] initialized (versi box-area)');
    }


    /* INVALIDATE SEARCH CACHE — dipanggil dari app.js setelah fully loaded
       Pencarian hotel berikutnya akan ambil data mentah (6918 hotel).
       ------------------------------------------------------------------ */
    function invalidateSearchCache() {
        if (hotelAutocompleteInstance && hotelAutocompleteInstance.invalidateCache) {
            hotelAutocompleteInstance.invalidateCache();
            console.log('[Route] Search cache invalidated');
        }
    }


    /* Public API */
    return {
        init,
        runRoute,
        clearRoute,
        clearCenter,
        invalidateSearchCache,
        // Kompatibilitas dengan kode lama (kalau ada yang call clearStart)
        clearStart: clearCenter
    };

})();
