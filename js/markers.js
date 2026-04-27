/* markers.js — Render Marker untuk Semua Layer */


window.Markers = (function() {
    'use strict';


    // Layer groups (MarkerClusterGroup untuk performa)
    let wisataCluster = null;
    let hotelCluster = null;
    let transportCluster = null;
    
    // Layer admin (polygon batas kabupaten/kota) 
    let adminLayer = null;
    
    // State layer visibility
    const visibility = {
        wisata: true,
        hotel: false,
        transport: false,
        admin: true 
    };
    
    // Marker currently selected (untuk style selected)
    let selectedMarker = null;
    
    // Opacity (0.2 - 1.0)
    let currentOpacity = 1.0;


    /* 1. BUAT CUSTOM ICON untuk Wisata (foto thumbnail circle) */
    function createWisataIcon(feature) {
        const foto = window.Utils.getProp(feature, 'FOTO', 'foto') || '';
        const tipe2 = (window.Utils.getProp(feature, 'TIPE_2', 'tipe_2') || '').toLowerCase();
        
        // Tentukan class warna border berdasarkan kategori
        let kategoriClass = 'marker-wisata-alam';
        if (tipe2.includes('budaya')) kategoriClass = 'marker-wisata-budaya';
        
        // Fallback color kalau foto tidak ada
        const bgStyle = foto 
            ? `background-image: url('${foto}');`
            : `background: linear-gradient(135deg, #8A9A7B, #5C6A4A);`;
        
        return L.divIcon({
            className: '',       // kosong supaya tidak ada default Leaflet class
            html: `<div class="marker-photo ${kategoriClass}" style="${bgStyle} opacity: ${currentOpacity};"></div>`,
            iconSize: [36, 36],
            iconAnchor: [18, 18],
            popupAnchor: [0, -18]
        });
    }


    /* 2. BUAT ICON untuk Hotel (H kecil) */
    function createHotelIcon() {
        return L.divIcon({
            className: '',
            html: `<div class="marker-hotel" style="opacity: ${currentOpacity};">H</div>`,
            iconSize: [22, 22],
            iconAnchor: [11, 11],
            popupAnchor: [0, -11]
        });
    }


    /* 3. BUAT ICON untuk Transportasi */
    function createTransportIcon(feature) {
        const tipe2 = (window.Utils.getProp(feature, 'TIPE_2', 'tipe_2') || '').toLowerCase();
        
        let iconSvg = '';
        // Pilih ikon berdasarkan tipe
        if (tipe2.includes('bandara')) {
            iconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="white"><path d="M22 16v-2l-8.5-5V3.5a1.5 1.5 0 0 0-3 0V9L2 14v2l8.5-2.5V19L8 20.5V22l4-1 4 1v-1.5L13.5 19v-5.5L22 16z"/></svg>';
        } else if (tipe2.includes('stasiun')) {
            iconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="white"><path d="M4 15.5C4 17.43 5.57 19 7.5 19L6 20.5v.5h12v-.5L16.5 19c1.93 0 3.5-1.57 3.5-3.5V5c0-3.5-3.58-4-8-4s-8 .5-8 4v10.5zm8 1.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm6-7H6V5h12v5z"/></svg>';
        } else if (tipe2.includes('terminal')) {
            iconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="white"><path d="M4 16c0 .88.39 1.67 1 2.22V20a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h8v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm9 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm1.5-6H6V6h12v5z"/></svg>';
        } else {
            // Halte atau lainnya
            iconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="white"><circle cx="12" cy="12" r="6"/></svg>';
        }
        
        return L.divIcon({
            className: '',
            html: `<div class="marker-transport" style="opacity: ${currentOpacity};">${iconSvg}</div>`,
            iconSize: [26, 26],
            iconAnchor: [13, 13],
            popupAnchor: [0, -13]
        });
    }


    /* 4. BUAT CLUSTER GROUP dengan styling custom */
    function createClusterGroup(color) {
        return L.markerClusterGroup({
            chunkedLoading: true,
            maxClusterRadius: 50,
            spiderfyOnMaxZoom: true,
            showCoverageOnHover: false,
            zoomToBoundsOnClick: true,
            iconCreateFunction: (cluster) => {
                const count = cluster.getChildCount();
                let size = 36;
                if (count > 50) size = 46;
                if (count > 200) size = 56;
                
                return L.divIcon({
                    html: `<div class="marker-cluster" style="
                        width: ${size}px; 
                        height: ${size}px; 
                        border-radius: 50%;
                        background: ${color};
                        display: flex;
                        align-items: center;
                        justify-content: center;
                    "><span style="color:white;font-weight:700;font-size:13px;">${count}</span></div>`,
                    className: '',
                    iconSize: [size, size]
                });
            }
        });
    }


    /* 5. RENDER WISATA MARKERS */
    function renderWisata(featureCollection) {
        const map = window.MapCore.getMap();
        
        // Clear cluster lama
        if (wisataCluster) {
            map.removeLayer(wisataCluster);
            wisataCluster.clearLayers();
        }
        
        wisataCluster = createClusterGroup('rgba(92, 106, 74, 0.85)');
        
        if (!featureCollection || !featureCollection.features) return;
        
        const markers = [];
        featureCollection.features.forEach(feature => {
            if (!feature.geometry || feature.geometry.type !== 'Point') return;
            
            const [lng, lat] = feature.geometry.coordinates;
            if (isNaN(lat) || isNaN(lng)) return;
            
            const marker = L.marker([lat, lng], {
                icon: createWisataIcon(feature),
                // Simpan reference ke feature untuk dipakai buffer/route
                _feature: feature
            });
            
            // Bind popup (lazy render untuk performa)
            marker.bindPopup(
                () => window.Utils.renderWisataPopup(feature),
                { maxWidth: 280, minWidth: 280, className: 'popup-wisata' }
            );
            
            // Handler klik marker
            marker.on('click', () => {
                setSelectedMarker(marker);
            });
            
            // Handler untuk tombol "Analisis Buffer" di dalam popup
            marker.on('popupopen', (e) => {
                const popupEl = e.popup.getElement();
                if (!popupEl) return;
                const bufferBtn = popupEl.querySelector('[data-action="buffer-from-this"]');
                if (bufferBtn) {
                    bufferBtn.addEventListener('click', () => {
                        // Panggil buffer module untuk set titik dari feature ini
                        if (window.Buffer && window.Buffer.setSourceFromFeature) {
                            window.Buffer.setSourceFromFeature(feature);
                            marker.closePopup();
                        }
                    });
                }
            });
            
            markers.push(marker);
        });
        
        wisataCluster.addLayers(markers);
        
        if (visibility.wisata) {
            wisataCluster.addTo(map);
        }
        
        // Update counter header
        updateHeaderStats();
    }


    /* 6. RENDER HOTEL MARKERS */
    function renderHotel() {
        const map = window.MapCore.getMap();
        const data = window.AppData.hotel;
        
        if (hotelCluster) {
            map.removeLayer(hotelCluster);
            hotelCluster.clearLayers();
        }
        
        hotelCluster = createClusterGroup('rgba(181, 100, 62, 0.85)');
        
        if (!data || !data.features) return;
        
        const hotelIcon = createHotelIcon();
        const markers = [];
        
        data.features.forEach(feature => {
            if (!feature.geometry || feature.geometry.type !== 'Point') return;
            const [lng, lat] = feature.geometry.coordinates;
            if (isNaN(lat) || isNaN(lng)) return;
            
            const marker = L.marker([lat, lng], {
                icon: hotelIcon,
                _feature: feature
            });
            
            marker.bindPopup(
                () => window.Utils.renderHotelPopup(feature),
                { maxWidth: 280, minWidth: 260 }
            );
            
            markers.push(marker);
        });
        
        hotelCluster.addLayers(markers);
        
        if (visibility.hotel) {
            hotelCluster.addTo(map);
        }
    }


    /* 7. RENDER TRANSPORTASI MARKERS */
    function renderTransport() {
        const map = window.MapCore.getMap();
        const data = window.AppData.transportasi;
        
        if (transportCluster) {
            map.removeLayer(transportCluster);
            transportCluster.clearLayers();
        }
        
        transportCluster = createClusterGroup('rgba(74, 111, 165, 0.85)');
        
        if (!data || !data.features) return;
        
        const markers = [];
        
        data.features.forEach(feature => {
            if (!feature.geometry || feature.geometry.type !== 'Point') return;
            const [lng, lat] = feature.geometry.coordinates;
            if (isNaN(lat) || isNaN(lng)) return;
            
            const marker = L.marker([lat, lng], {
                icon: createTransportIcon(feature),
                _feature: feature
            });
            
            marker.bindPopup(
                () => window.Utils.renderTransportPopup(feature),
                { maxWidth: 260, minWidth: 220 }
            );
            
            markers.push(marker);
        });
        
        transportCluster.addLayers(markers);
        
        if (visibility.transport) {
            transportCluster.addTo(map);
        }
    }


    /* 7B. RENDER ADMIN POLYGON */
    function renderAdmin() {
        const map = window.MapCore.getMap();
        const data = window.AppData.admin;
        
        // Clear lama
        if (adminLayer) {
            map.removeLayer(adminLayer);
            adminLayer = null;
        }
        
        if (!data || !data.features || data.features.length === 0) {
            console.warn('[Markers] Data admin kosong, skip render');
            return;
        }
        
        adminLayer = L.geoJSON(data, {
            style: {
                color: '#6b6b6b',
                weight: 1.5,
                opacity: 0.55,
                fillColor: '#888',
                fillOpacity: 0.035,
                dashArray: '4 3'
            },
            onEachFeature: (feature, layer) => {
                const kabkot = window.Utils.getProp(feature, 'KABKOT', 'kabkot', 'NAMA_KABKO') || '';
                const provinsi = window.Utils.getProp(feature, 'PROVINSI', 'provinsi') || '';
                
                // Tooltip saat hover
                if (kabkot) {
                    layer.bindTooltip(kabkot, {
                        sticky: true,
                        direction: 'top',
                        className: 'admin-tooltip',
                        opacity: 0.9
                    });
                }
                
                // Hover effect: sedikit lebih tegas
                layer.on('mouseover', () => {
                    layer.setStyle({
                        weight: 2.5,
                        opacity: 0.85,
                        fillOpacity: 0.08
                    });
                });
                layer.on('mouseout', () => {
                    layer.setStyle({
                        weight: 1.5,
                        opacity: 0.55,
                        fillOpacity: 0.035
                    });
                });
            }
        });
        
        if (visibility.admin) {
            adminLayer.addTo(map);
        }
        
        // Pastikan admin layer di bawah cluster marker (zIndex rendah)
        if (adminLayer.bringToBack) adminLayer.bringToBack();
        
        console.log(`[Markers] Admin layer rendered: ${data.features.length} polygon`);
    }


    /* 8. TOGGLE LAYER VISIBILITY (Support: wisata, hotel, transport, admin) */
    function toggleLayer(layerName, visible) {
        const map = window.MapCore.getMap();
        
        visibility[layerName] = visible;
        
        const layerMap = {
            wisata: wisataCluster,
            hotel: hotelCluster,
            transport: transportCluster,
            admin: adminLayer       // BATCH 2
        };
        
        const layer = layerMap[layerName];
        if (!layer) return;
        
        if (visible) {
            if (!map.hasLayer(layer)) map.addLayer(layer);
            // Admin layer harus di belakang marker lain
            if (layerName === 'admin' && layer.bringToBack) layer.bringToBack();
        } else {
            if (map.hasLayer(layer)) map.removeLayer(layer);
        }
        
        updateHeaderStats();
    }


    /* 9. SET SELECTED MARKER (visual highlight) */
    function setSelectedMarker(marker) {
        // Reset old
        if (selectedMarker && selectedMarker.getElement) {
            const el = selectedMarker.getElement();
            if (el) {
                const photo = el.querySelector('.marker-photo');
                if (photo) photo.classList.remove('marker-selected');
            }
        }
        
        selectedMarker = marker;
        
        if (marker && marker.getElement) {
            const el = marker.getElement();
            if (el) {
                const photo = el.querySelector('.marker-photo');
                if (photo) photo.classList.add('marker-selected');
            }
        }
    }


    /* 10. SET OPACITY (slider) */
    function setOpacity(value) {
        currentOpacity = value;
        // Re-apply ke semua marker dengan CSS selector
        document.querySelectorAll('.marker-photo, .marker-hotel, .marker-transport').forEach(el => {
            el.style.opacity = value;
        });
    }


    /* 11. UPDATE HEADER STATS */
    function updateHeaderStats() {
        const wisataCount = visibility.wisata && window.AppData.wisataFiltered
            ? window.AppData.wisataFiltered.features.length
            : 0;
        const hotelCount = visibility.hotel && window.AppData.hotel
            ? window.AppData.hotel.features.length
            : 0;
        const transportCount = visibility.transport && window.AppData.transportasi
            ? window.AppData.transportasi.features.length
            : 0;
        
        window.Utils.updateHeaderStats(wisataCount, hotelCount, transportCount);
    }


    /* 12. FLY TO FEATURE + OPEN POPUP */
    function flyToFeature(feature, openPopup = true) {
        if (!feature || !feature.geometry) return;
        const [lng, lat] = feature.geometry.coordinates;
        const map = window.MapCore.getMap();
        
        window.Utils.flyToPoint(map, lat, lng, 15);
        
        // Kalau buka popup, cari marker-nya di cluster
        if (openPopup) {
            setTimeout(() => {
                const allClusters = [wisataCluster, hotelCluster, transportCluster];
                for (const cluster of allClusters) {
                    if (!cluster) continue;
                    cluster.eachLayer(marker => {
                        if (marker.options._feature === feature) {
                            cluster.zoomToShowLayer(marker, () => {
                                marker.openPopup();
                            });
                        }
                    });
                }
            }, 800);
        }
    }


    /* PROGRESSIVE LOADING HELPERS (Functions untuk append marker baru ke cluster existing dan
       Dipanggil dari data.js saat batch background datang) */


    /* 13. APPEND WISATA MARKERS */
    function appendWisata(newFeatures) {
        if (!newFeatures || newFeatures.length === 0) return;
        if (!wisataCluster) {
            // Cluster belum ada, fallback render full
            window.AppData.wisataFiltered = {
                type: 'FeatureCollection',
                features: window.AppData.wisata.features
            };
            renderWisata(window.AppData.wisataFiltered);
            return;
        }
        
        const newMarkers = newFeatures.map(feature => {
            if (!feature.geometry || feature.geometry.type !== 'Point') return null;
            const [lng, lat] = feature.geometry.coordinates;
            if (isNaN(lat) || isNaN(lng)) return null;
            
            const marker = L.marker([lat, lng], {
                icon: createWisataIcon(feature),
                _feature: feature
            });
            
            marker.bindPopup(
                () => window.Utils.renderWisataPopup(feature),
                { maxWidth: 280, minWidth: 280, className: 'popup-wisata' }
            );
            
            marker.on('click', () => setSelectedMarker(marker));
            
            marker.on('popupopen', (e) => {
                const popupEl = e.popup.getElement();
                if (!popupEl) return;
                const bufferBtn = popupEl.querySelector('[data-action="buffer-from-this"]');
                if (bufferBtn) {
                    bufferBtn.addEventListener('click', () => {
                        if (window.Buffer && window.Buffer.setSourceFromFeature) {
                            window.Buffer.setSourceFromFeature(feature);
                            marker.closePopup();
                        }
                    });
                }
            });
            
            return marker;
        }).filter(m => m !== null);
        
        wisataCluster.addLayers(newMarkers);
        
        // Update wisataFiltered supaya konsisten
        window.AppData.wisataFiltered = {
            type: 'FeatureCollection',
            features: window.AppData.wisata.features
        };
        
        updateHeaderStats();
    }


    /* 14. APPEND HOTEL MARKERS */
    function appendHotel(newFeatures) {
        if (!newFeatures || newFeatures.length === 0) return;
        if (!hotelCluster) {
            renderHotel();
            return;
        }
        
        const hotelIcon = createHotelIcon();
        const newMarkers = newFeatures.map(feature => {
            if (!feature.geometry || feature.geometry.type !== 'Point') return null;
            const [lng, lat] = feature.geometry.coordinates;
            if (isNaN(lat) || isNaN(lng)) return null;
            
            const marker = L.marker([lat, lng], {
                icon: hotelIcon,
                _feature: feature
            });
            
            marker.bindPopup(
                () => window.Utils.renderHotelPopup(feature),
                { maxWidth: 280, minWidth: 260 }
            );
            
            return marker;
        }).filter(m => m !== null);
        
        hotelCluster.addLayers(newMarkers);
        updateHeaderStats();
    }


    /* 15. APPEND TRANSPORT MARKERS */
    function appendTransport(newFeatures) {
        if (!newFeatures || newFeatures.length === 0) return;
        if (!transportCluster) {
            renderTransport();
            return;
        }
        
        const newMarkers = newFeatures.map(feature => {
            if (!feature.geometry || feature.geometry.type !== 'Point') return null;
            const [lng, lat] = feature.geometry.coordinates;
            if (isNaN(lat) || isNaN(lng)) return null;
            
            const marker = L.marker([lat, lng], {
                icon: createTransportIcon(feature),
                _feature: feature
            });
            
            marker.bindPopup(
                () => window.Utils.renderTransportPopup(feature),
                { maxWidth: 260, minWidth: 220 }
            );
            
            return marker;
        }).filter(m => m !== null);
        
        transportCluster.addLayers(newMarkers);
        updateHeaderStats();
    }


    /* Public API */
    return {
        renderWisata,
        renderHotel,
        renderTransport,
        renderAdmin,               
        appendWisata,              
        appendHotel,              
        appendTransport,           
        toggleLayer,
        setOpacity,
        setSelectedMarker,
        updateHeaderStats,
        flyToFeature,
        getVisibility: () => ({ ...visibility })
    };

})();
