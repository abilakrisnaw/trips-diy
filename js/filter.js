/* filter.js — Logika Filter & Eksplorasi */


window.Filter = (function() {
    'use strict';


    // State filter aktif
    const state = {
        kategori: 'semua',
        minRating: 0,
        opacity: 1.0
    };


    /* 1. APPLY FILTER */
    function applyFilter() {
        window.DataLoader.filterWisata(state.kategori, state.minRating);
        window.Markers.renderWisata(window.AppData.wisataFiltered);
        
        // Feedback ke user
        const count = window.AppData.wisataFiltered.features.length;
        const total = window.AppData.wisata.features.length;
        
        if (count === 0) {
            window.Utils.showToast('Tidak ada destinasi yang cocok dengan filter', 'warning');
        } else if (count < total) {
            window.Utils.showToast(`Menampilkan ${count} dari ${total} destinasi`, 'info', 2000);
        }
    }


    // Debounced version supaya slider tidak trigger terus-menerus
    const applyFilterDebounced = window.Utils.debounce(applyFilter, 300);


    /* 2. SETUP RADIO KATEGORI */
    function setupKategoriRadio() {
        document.querySelectorAll('input[name="kategori"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                state.kategori = e.target.value;
                applyFilter();
            });
        });
    }


    /* 3. SETUP SLIDER RATING*/
    function setupRatingSlider() {
        const slider = document.getElementById('rating-slider');
        const valueEl = document.getElementById('rating-value');
        if (!slider || !valueEl) return;
        
        slider.addEventListener('input', (e) => {
            const val = parseFloat(e.target.value);
            state.minRating = val;
            valueEl.textContent = val.toFixed(1) + '+';
            applyFilterDebounced();
        });
    }


    /* 4. SETUP TOGGLE LAYERS */
    function setupToggleLayers() {
        const toggles = [
            { id: 'toggle-wisata', layer: 'wisata' },
            { id: 'toggle-hotel', layer: 'hotel' },
            { id: 'toggle-transport', layer: 'transport' }
        ];
        
        toggles.forEach(({ id, layer }) => {
            const input = document.getElementById(id);
            if (!input) return;
            input.addEventListener('change', (e) => {
                window.Markers.toggleLayer(layer, e.target.checked);
            });
        });
        
        // Admin layer terpisah (di MapCore, bukan Markers)
        const adminToggle = document.getElementById('toggle-admin');
        if (adminToggle) {
            adminToggle.addEventListener('change', (e) => {
                window.MapCore.toggleAdminLayer(e.target.checked);
            });
        }
    }


    /* 5. SETUP BASEMAP SWITCHER */
    function setupBasemapSwitcher() {
        document.querySelectorAll('.basemap-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const name = btn.dataset.basemap;
                window.MapCore.switchBasemap(name);
            });
        });
    }


    /* 6. SETUP OPACITY SLIDER */
    function setupOpacitySlider() {
        const slider = document.getElementById('opacity-slider');
        const valueEl = document.getElementById('opacity-value');
        if (!slider || !valueEl) return;
        
        slider.addEventListener('input', (e) => {
            const pct = parseInt(e.target.value);
            const val = pct / 100;
            state.opacity = val;
            valueEl.textContent = pct + '%';
            window.Markers.setOpacity(val);
        });
    }


    /* 7. SETUP RESET BUTTON */
    function setupResetButton() {
        const btn = document.getElementById('btn-reset-filter');
        if (!btn) return;
        
        btn.addEventListener('click', () => {
            // Reset state
            state.kategori = 'semua';
            state.minRating = 0;
            state.opacity = 1.0;
            
            // Reset UI
            document.querySelector('input[name="kategori"][value="semua"]').checked = true;
            document.getElementById('rating-slider').value = 0;
            document.getElementById('rating-value').textContent = '0.0+';
            document.getElementById('opacity-slider').value = 100;
            document.getElementById('opacity-value').textContent = '100%';
            
            // Reset toggles ke default (wisata only)
            document.getElementById('toggle-wisata').checked = true;
            document.getElementById('toggle-hotel').checked = false;
            document.getElementById('toggle-transport').checked = false;
            document.getElementById('toggle-admin').checked = true;
            
            window.Markers.toggleLayer('wisata', true);
            window.Markers.toggleLayer('hotel', false);
            window.Markers.toggleLayer('transport', false);
            window.MapCore.toggleAdminLayer(true);
            window.Markers.setOpacity(1.0);
            
            applyFilter();
            window.Utils.showToast('Filter direset', 'success', 1500);
        });
    }


    /* 8. INIT — pasang semua event listener */
    function init() {
        setupKategoriRadio();
        setupRatingSlider();
        setupToggleLayers();
        setupBasemapSwitcher();
        setupOpacitySlider();
        setupResetButton();
        console.log('[Filter] initialized');
    }


    /* Public API */
    return {
        init,
        getState: () => ({ ...state })
    };

})();
