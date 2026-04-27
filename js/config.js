/* config.js — Konfigurasi Global TRIPS DIY */


window.CONFIG = {

    /* 1. API Key OpenRouteService (Dipakai untuk: Isochrone API & Directions API) */

    ORS_API_KEY: "eyJvcmciOiI1YjNjZTM1OTc4NTExMTAwMDFjZjYyNDgiLCJpZCI6ImZhMTg0MDhiZDY3ODQ0ZWJhMjhiOTAyNjEwOGRlNTc2IiwiaCI6Im11cm11cjY0In0=",
    // Kalau mau ganti, daftar dulu di https://openrouteservice.org/dev/#/signup


    /* 2. Endpoint OpenRouteService */
    ORS_ENDPOINTS: {
        isochrone: "https://api.openrouteservice.org/v2/isochrones/",
        directions: "https://api.openrouteservice.org/v2/directions/"
    },


    /* 3. Endpoint MAPID GeoServer */
    MAPID: {
        apiKey: "128c149c14944cfcab87cbc355a0c2a8",
        projectId: "69d755aa0aa92c1c9b96a68a",
        baseUrl: "https://geoserver.mapid.io/layers_new/get_layer",
        layers: {
            // Batas administrasi kabupaten/kota DIY
            admin:        "69de120c9bfe4509be11c13d",
            // Pariwisata (wisata alam + budaya)
            pariwisata:   "69da9d499bfe4509be518fd0",
            // Transportasi (terminal, halte, stasiun, bandara)
            transportasi: "69db2e570aa92c1c9b4efd10",
            // Hotel dan penginapan
            hotel:        "69db869c0aa92c1c9b5d754d"
        }
    },


    /* 4. Konfigurasi Peta Default (Center di Yogyakarta Kota, zoom level 10) */

    MAP: {
        center: [-7.795, 110.370],   // Kota Yogya
        zoom: 10,
        minZoom: 8,
        maxZoom: 19,
        // Bounds DIY agar user tidak scroll terlalu jauh
        maxBounds: [
            [-8.30, 109.90],          // SW
            [-7.30, 110.80]           // NE
        ]
    },


    /* 5. Tile Layer URLs untuk 3 basemap */
    BASEMAPS: {
        street: {
            url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
            maxZoom: 19
        },
        dark: {
            url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
            attribution: '&copy; <a href="https://carto.com/attributions">CARTO</a>',
            maxZoom: 19,
            subdomains: 'abcd'
        },
        satellite: {
            // Google Satellite Hybrid (s = satellite, y = hybrid with labels)
            // lyrs=y menampilkan citra satelit + nama jalan & tempat overlay
            url: "https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}",
            attribution: 'Imagery &copy; <a href="https://www.google.com/maps" target="_blank">Google</a>',
            maxZoom: 20,
            subdomains: ['0', '1', '2', '3']
        }
    },


    /* 6. Warna untuk Rute Per Hari */
    ROUTE_COLORS: [
        "#3B82F6",   // Hari 1 - biru
        "#10B981",   // Hari 2 - hijau
        "#EF4444",   // Hari 3 - merah
        "#F59E0B",   // Hari 4 - amber
        "#8B5CF6",   // Hari 5 - ungu
        "#EC4899",   // Hari 6 - pink
        "#14B8A6",   // Hari 7 - teal
        "#F97316",   // Hari 8 - oranye
        "#6366F1",   // Hari 9 - indigo
        "#84CC16"    // Hari 10 - lime
    ],


    /* 7. Parameter DBSCAN Default */
    DBSCAN: {
        minPoints: 2,
        // Preset maxDistance (km)
        maxDistPadat: 3,
        maxDistLuas: 10,
        // Iterative tuning: step turun per iterasi kalau klaster < hari
        stepDown: 1,
        minMaxDist: 2,
        maxMaxDist: 12
    },


    /* 8. Timeout & Rate Limit*/
    API_TIMEOUT_MS: 20000,                // 20 detik
    ROUTE_DELAY_MS: 1200,                  // jeda antar request routing (hindari rate limit)

};
