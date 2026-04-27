/* map-init.js — Inisialisasi Peta Leaflet */


window.MapCore = (function() {
    'use strict';

    let map = null;
    let basemapLayers = {};
    let currentBasemap = 'street';
    let adminLayer = null;


    /* 1. INIT MAP — buat peta dan load basemap pertama */
    function initMap() {
        const cfg = window.CONFIG.MAP;
        
        // Buat instance map
        map = L.map('map', {
            center: cfg.center,
            zoom: cfg.zoom,
            minZoom: cfg.minZoom,
            maxZoom: cfg.maxZoom,
            maxBounds: cfg.maxBounds,
            maxBoundsViscosity: 0.8,
            zoomControl: true,
            attributionControl: true
        });
        
        // Build 3 basemap tile layer
        const bm = window.CONFIG.BASEMAPS;
        basemapLayers.street = L.tileLayer(bm.street.url, {
            attribution: bm.street.attribution,
            maxZoom: bm.street.maxZoom
        });
        basemapLayers.dark = L.tileLayer(bm.dark.url, {
            attribution: bm.dark.attribution,
            maxZoom: bm.dark.maxZoom,
            subdomains: bm.dark.subdomains
        });
        basemapLayers.satellite = L.tileLayer(bm.satellite.url, {
            attribution: bm.satellite.attribution,
            maxZoom: bm.satellite.maxZoom,
            subdomains: bm.satellite.subdomains
        });
        
        // Aktifkan basemap default
        basemapLayers[currentBasemap].addTo(map);
        
        // Tambah scale bar
        L.control.scale({
            imperial: false,
            maxWidth: 140,
            position: 'bottomleft'
        }).addTo(map);
        
        console.log('[MapCore] Map initialized');
        return map;
    }


    /* 2. SWITCH BASEMAP — ganti tile layer aktif */
    function switchBasemap(name) {
        if (!basemapLayers[name] || name === currentBasemap) return;
        
        // Remove basemap lama
        map.removeLayer(basemapLayers[currentBasemap]);
        
        // Tambah basemap baru
        basemapLayers[name].addTo(map);
        currentBasemap = name;
        
        // Update UI button state
        document.querySelectorAll('.basemap-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.basemap === name);
        });
        
        console.log('[MapCore] Switched basemap to:', name);
    }


    /* 3. LOAD ADMIN BOUNDARIES */
    function loadAdminLayer() {
        const admin = window.AppData.admin;
        if (!admin || !admin.features || admin.features.length === 0) {
            console.warn('[MapCore] Admin data kosong — tidak ada yang di-render');
            return;
        }
        
        console.log(`[MapCore] Merender admin layer: ${admin.features.length} features`);
        
        adminLayer = L.geoJSON(admin, {
            style: {
                color: '#2D3B2E',           // forest green tebal
                weight: 2,                    // lebih tebal (sebelumnya 1.5)
                opacity: 0.85,                // lebih pekat (sebelumnya 0.6)
                fillColor: '#8A9A7B',
                fillOpacity: 0.06,
                dashArray: '4 4'
            },
            onEachFeature: (feature, layer) => {
                // Handle berbagai kemungkinan property name
                const nama = window.Utils.getProp(
                    feature, 
                    'KABKOT', 'kabkot', 
                    'NAMA_KAB', 'nama_kab',
                    'WADMKK', 'wadmkk',
                    'NAMOBJ', 'namobj',
                    'NAMA', 'nama', 
                    'name', 'NAME'
                ) || 'Wilayah';
                
                layer.bindTooltip(nama, {
                    sticky: true,
                    className: 'admin-tooltip',
                    direction: 'center'
                });
                
                // Hover effect
                layer.on('mouseover', () => {
                    layer.setStyle({ fillOpacity: 0.18, weight: 3 });
                });
                layer.on('mouseout', () => {
                    layer.setStyle({ fillOpacity: 0.06, weight: 2 });
                });
            }
        }).addTo(map);
        
        console.log(`[MapCore] ✓ Admin layer rendered, bounds:`, adminLayer.getBounds());
    }


    /* 4. TOGGLE ADMIN LAYER */
    function toggleAdminLayer(visible) {
        if (!adminLayer) return;
        if (visible) {
            if (!map.hasLayer(adminLayer)) map.addLayer(adminLayer);
        } else {
            if (map.hasLayer(adminLayer)) map.removeLayer(adminLayer);
        }
    }


    /* 5. FIT TO BOUNDS berdasarkan admin layer */
    function fitToAdmin() {
        if (adminLayer) {
            map.fitBounds(adminLayer.getBounds(), { padding: [40, 40] });
        }
    }


    /* 6. GET MAP INSTANCE */
    function getMap() { return map; }


    /* Public API */
    return {
        initMap,
        switchBasemap,
        loadAdminLayer,
        toggleAdminLayer,
        fitToAdmin,
        getMap
    };

})();
