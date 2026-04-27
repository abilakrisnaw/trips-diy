/* custom-point.js (Manajemen Titik Kustom)
   - Setiap mode (buffer, isochrone) punya TITIK KUSTOM TERPISAH.
     Artinya kalau user bikin titik di Buffer lalu pindah ke Isochrone,
     titik Buffer tetap ada (tidak hilang) tapi tidak dipakai Isochrone.
   - Satu mode hanya boleh punya 1 titik kustom aktif.
*/


window.CustomPoint = (function() {
    'use strict';


    // Marker aktif per mode
    const markers = {
        buffer: null,
        isochrone: null,
        route: null          // untuk titik awal perjalanan di Tab Rute
    };
    
    // State mode marking
    let isMarking = false;
    let currentMarkingMode = null;      // 'buffer' atau 'isochrone'
    let currentCallback = null;
    let mapClickHandler = null;
    let keydownHandler = null;


    /* 1. CREATE CUSTOM MARKER ICON */
    function createCustomIcon() {
        return L.divIcon({
            className: '',
            html: `<div class="marker-custom">+</div>`,
            iconSize: [28, 28],
            iconAnchor: [14, 14]
        });
    }


    /* 2. ACTIVATE MARKING MODE */
    function activateMark(modeName, onMarkCallback) {
        // Kalau sedang marking di mode lain, deactivate dulu
        if (isMarking) {
            deactivateMark();
        }
        
        isMarking = true;
        currentMarkingMode = modeName;
        currentCallback = onMarkCallback;
        
        const map = window.MapCore.getMap();
        
        // Ubah cursor jadi crosshair
        document.getElementById('map').classList.add('map-marking-mode');
        
        // Tampilkan hint toast
        const hint = document.getElementById('crosshair-hint');
        if (hint) hint.classList.add('show');
        
        // Highlight tombol "Tandai Titik di Peta" di mode yang aktif
        const markBtn = document.getElementById(modeName + '-mark-btn');
        if (markBtn) markBtn.classList.add('active');
        
        // Set click handler (one-shot — setelah klik, mode deactivate)
        mapClickHandler = (e) => {
            const { lat, lng } = e.latlng;
            // Jalankan callback
            if (currentCallback) currentCallback({ lat, lng });
            deactivateMark();
        };
        map.on('click', mapClickHandler);
        
        // ESC untuk batal
        keydownHandler = (e) => {
            if (e.key === 'Escape') {
                deactivateMark();
                window.Utils.showToast('Mode tandai dibatalkan', 'info', 1500);
            }
        };
        document.addEventListener('keydown', keydownHandler);
    }


    /* 3. DEACTIVATE MARKING MODE */
    function deactivateMark() {
        if (!isMarking) return;
        
        const map = window.MapCore.getMap();
        
        // Remove click handler
        if (mapClickHandler) {
            map.off('click', mapClickHandler);
            mapClickHandler = null;
        }
        
        // Remove ESC handler
        if (keydownHandler) {
            document.removeEventListener('keydown', keydownHandler);
            keydownHandler = null;
        }
        
        // Restore cursor
        document.getElementById('map').classList.remove('map-marking-mode');
        
        // Hide hint
        const hint = document.getElementById('crosshair-hint');
        if (hint) hint.classList.remove('show');
        
        // Un-highlight all mark buttons
        document.querySelectorAll('.btn-mark').forEach(btn => btn.classList.remove('active'));
        
        isMarking = false;
        currentMarkingMode = null;
        currentCallback = null;
    }


    /* 4. PLACE MARKER (Dipanggil oleh Buffer/Isochrone setelah user klik di peta)*/
    function placeMarker(modeName, lat, lng, onDragCallback) {
        const map = window.MapCore.getMap();
        
        // Hapus marker lama di mode yang sama
        if (markers[modeName]) {
            map.removeLayer(markers[modeName]);
            markers[modeName] = null;
        }
        
        // Buat marker baru yang bisa di-drag
        const marker = L.marker([lat, lng], {
            icon: createCustomIcon(),
            draggable: true,
            autoPan: true,
            title: 'Geser untuk pindah posisi'
        });
        
        // Handler drag end — update analisis
        marker.on('dragend', (e) => {
            const pos = e.target.getLatLng();
            if (onDragCallback) onDragCallback({ lat: pos.lat, lng: pos.lng });
        });
        
        marker.addTo(map);
        markers[modeName] = marker;
        
        return marker;
    }


    /* 5. CLEAR MARKER untuk mode tertentu */
    function clearMarker(modeName) {
        const map = window.MapCore.getMap();
        if (markers[modeName]) {
            map.removeLayer(markers[modeName]);
            markers[modeName] = null;
        }
    }


    /* 6. GET MARKER untuk mode tertentu */
    function getMarker(modeName) {
        return markers[modeName];
    }


    /* 7. GET Latitude Longitude untuk mode tertentu */
    function getLatLng(modeName) {
        const m = markers[modeName];
        if (!m) return null;
        const ll = m.getLatLng();
        return { lat: ll.lat, lng: ll.lng };
    }


    /* Public API */
    return {
        activateMark,
        deactivateMark,
        placeMarker,
        clearMarker,
        getMarker,
        getLatLng,
        isMarking: () => isMarking
    };

})();
