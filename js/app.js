/* app.js — Orchestrator Utama */


(function() {
    'use strict';


    /* 1. SETUP TAB SWITCHING (4 tab: Filter, Buffer, Isochrone, Rute) */
    function setupTabSwitching() {
        const tabs = document.querySelectorAll('.tab-btn');
        const panels = document.querySelectorAll('.tab-panel');
        
        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                const target = tab.dataset.tab;
                
                // Update tab button state
                tabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                
                // Update panel visibility
                panels.forEach(p => p.classList.remove('active'));
                const targetPanel = document.getElementById('panel-' + target);
                if (targetPanel) targetPanel.classList.add('active');
                
                // Ketika user switch tab saat mode tandai aktif, batalkan
                if (window.CustomPoint && window.CustomPoint.isMarking()) {
                    window.CustomPoint.deactivateMark();
                }
            });
        });
    }


    /* 2. SETUP LEGEND TOGGLE */
    function setupLegend() {
        const legend = document.getElementById('legend');
        const toggleBtn = document.getElementById('legend-toggle');
        if (!legend || !toggleBtn) return;
        
        toggleBtn.addEventListener('click', () => {
            legend.classList.toggle('collapsed');
        });
    }


    /* 2b. SETUP MOBILE SIDEBAR (drag handle + tap to collapse + click map to collapse) */
    function setupMobileSidebar() {
        const sidebar = document.getElementById('sidebar');
        const handle = document.getElementById('sidebar-handle');
        if (!sidebar || !handle) return;

        const MOBILE_BREAKPOINT = 768;
        const isMobile = () => window.innerWidth <= MOBILE_BREAKPOINT;

        // ---- TAP HANDLE → toggle ----
        handle.addEventListener('click', () => {
            if (!isMobile()) return;
            sidebar.classList.toggle('collapsed');
        });

        // ---- SWIPE HANDLE (turun = collapse, naik = expand) ----
        let startY = null;
        let startCollapsed = false;
        let dragMoved = false;

        handle.addEventListener('touchstart', (e) => {
            if (!isMobile()) return;
            startY = e.touches[0].clientY;
            startCollapsed = sidebar.classList.contains('collapsed');
            dragMoved = false;
        }, { passive: true });

        handle.addEventListener('touchmove', (e) => {
            if (!isMobile() || startY === null) return;
            const delta = e.touches[0].clientY - startY;
            if (Math.abs(delta) > 8) dragMoved = true;
        }, { passive: true });

        handle.addEventListener('touchend', (e) => {
            if (!isMobile() || startY === null || !dragMoved) { startY = null; return; }
            const delta = e.changedTouches[0].clientY - startY;
            const THRESHOLD = 30;
            if (delta > THRESHOLD && !startCollapsed) sidebar.classList.add('collapsed');
            else if (delta < -THRESHOLD && startCollapsed) sidebar.classList.remove('collapsed');
            startY = null;
        }, { passive: true });

        // ---- KLIK TAB SAAT COLLAPSED → expand ----
        document.querySelectorAll('.tab-btn').forEach(tab => {
            tab.addEventListener('click', () => {
                if (isMobile() && sidebar.classList.contains('collapsed')) {
                    sidebar.classList.remove('collapsed');
                }
            });
        });

        // ---- KLIK PETA → auto-collapse ----
        if (window.MapCore && typeof window.MapCore.getMap === 'function') {
            const map = window.MapCore.getMap();
            if (map && typeof map.on === 'function') {
                map.on('click', () => {
                    if (isMobile() && !sidebar.classList.contains('collapsed')) {
                        sidebar.classList.add('collapsed');
                    }
                });
            }
        }

        // ---- STATE AWAL: mulai collapsed di mobile supaya peta langsung kelihatan ----
        if (isMobile()) {
            sidebar.classList.add('collapsed');
        }

        // ---- RESPONSIVE: hapus state collapsed kalau resize ke desktop ----
        let resizeTimer;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
                if (!isMobile()) sidebar.classList.remove('collapsed');
            }, 200);
        });

        console.log('[App] Mobile sidebar collapse aktif');
    }


    /* 3. HANDLE URL PARAMS */
    function handleUrlParams() {
        const params = new URLSearchParams(window.location.search);
        const kabkot = params.get('kabkot');
        
        if (!kabkot) return;
        
        const kabkotMap = {
            'kota-yogyakarta': 'Kota Yogyakarta',
            'sleman': 'Sleman',
            'bantul': 'Bantul',
            'kulon-progo': 'Kulon Progo',
            'gunungkidul': 'Gunungkidul'
        };
        
        const targetName = kabkotMap[kabkot];
        if (!targetName) return;
        
        const admin = window.AppData.admin;
        if (!admin || !admin.features) return;
        
        const target = admin.features.find(f => {
            const nama = (window.Utils.getProp(f, 'KABKOT', 'kabkot', 'nama') || '').toLowerCase();
            return nama.includes(targetName.toLowerCase()) ||
                   targetName.toLowerCase().includes(nama);
        });
        
        if (target) {
            try {
                const bbox = turf.bbox(target);
                const map = window.MapCore.getMap();
                map.fitBounds([
                    [bbox[1], bbox[0]],
                    [bbox[3], bbox[2]]
                ], { padding: [60, 60] });
                
                setTimeout(() => {
                    window.Utils.showToast(`Menampilkan wilayah ${targetName}`, 'info', 2500);
                }, 800);
            } catch (e) {
                console.warn('[App] Could not zoom to kabkot:', e);
            }
        }
    }


    /* 4. HIDE LOADING OVERLAY */
    function hideLoadingOverlay() {
        const overlay = document.getElementById('loading-overlay');
        if (!overlay) return;
        overlay.classList.add('hidden');
        setTimeout(() => {
            overlay.style.display = 'none';
        }, 500);
    }


    /* 5. SHOW LOADING ERROR */
    function showLoadingError(message) {
        const overlay = document.getElementById('loading-overlay');
        if (!overlay) return;
        
        overlay.innerHTML = `
            <div class="loading-content">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#B5643E" stroke-width="2" style="margin-bottom:1rem;">
                    <circle cx="12" cy="12" r="10"/>
                    <line x1="12" y1="8" x2="12" y2="12"/>
                    <line x1="12" y1="16" x2="12.01" y2="16"/>
                </svg>
                <p class="loading-text">Gagal Memuat Data</p>
                <p class="loading-subtext">${window.Utils.escapeHtml(message)}</p>
                <div style="display:flex;gap:0.5rem;justify-content:center;margin-top:1.25rem;">
                    <button onclick="location.reload()" style="
                        padding: 0.625rem 1.5rem;
                        background: var(--color-forest);
                        color: var(--color-cream);
                        border: none;
                        border-radius: var(--radius-md);
                        font-family: var(--font-body);
                        font-weight: 600;
                        font-size: 0.875rem;
                        cursor: pointer;
                    ">Coba Lagi</button>
                    <a href="index.html" style="
                        padding: 0.625rem 1.5rem;
                        background: transparent;
                        color: var(--color-forest);
                        border: 1px solid var(--color-border-strong);
                        border-radius: var(--radius-md);
                        font-family: var(--font-body);
                        font-weight: 600;
                        font-size: 0.875rem;
                        text-decoration: none;
                        display: inline-block;
                    ">Kembali</a>
                </div>
            </div>
        `;
    }


    /* 6. BOOTSTRAP — main entry point */
    async function bootstrap() {
        console.log('[App] Bootstrapping TRIPS DIY Dashboard...');
        
        const subtextEl = document.getElementById('loading-subtext');
        const setSubtext = (t) => { if (subtextEl) subtextEl.textContent = t; };
        
        try {
            setSubtext('Menginisialisasi peta...');
            window.MapCore.initMap();
            
            window.DataLoader.onLayerUpdate('wisata', (newFeatures) => {
                window.Markers.appendWisata(newFeatures);
            });
            window.DataLoader.onLayerUpdate('hotel', (newFeatures) => {
                window.Markers.appendHotel(newFeatures);
            });
            window.DataLoader.onLayerUpdate('transportasi', (newFeatures) => {
                window.Markers.appendTransport(newFeatures);
            });
            
            setSubtext('Mengambil data dari MAPID GeoServer...');
            await window.DataLoader.loadAllData();
            
            setSubtext('Merender batas wilayah...');
            window.MapCore.loadAdminLayer();
            window.MapCore.fitToAdmin();
            
            setSubtext('Merender destinasi wisata...');
            window.Markers.renderWisata(window.AppData.wisataFiltered);
            
            setSubtext('Merender hotel & penginapan...');
            window.Markers.renderHotel();
            
            setSubtext('Merender hub transportasi...');
            window.Markers.renderTransport();
            
            setSubtext('Menyiapkan kontrol...');
            window.Filter.init();
            window.Buffer.init();
            window.Isochrone.init();
            window.Route.init();
            
            setupTabSwitching();
            setupLegend();
            setupMobileSidebar();   // ← BARIS BARU
            
            window.Markers.updateHeaderStats();
            
            handleUrlParams();
            
            setTimeout(hideLoadingOverlay, 400);
            
            console.log('[App] Bootstrap selesai ✓');
            
            setTimeout(() => {
                const currentTotal = window.AppData.wisata.features.length;
                window.Utils.showToast(
                    `Peta siap! ${currentTotal} destinasi awal termuat, data lainnya memuat di background...`,
                    'info',
                    3000
                );
            }, 900);
            
            const checkFullyLoaded = setInterval(() => {
                if (window.AppData.isFullyLoaded) {
                    clearInterval(checkFullyLoaded);
                    console.log('[App] Semua data termuat, invalidate cache autocomplete...');
                    
                    if (window.Buffer && window.Buffer.invalidateSearchCache) {
                        window.Buffer.invalidateSearchCache();
                    }
                    if (window.Isochrone && window.Isochrone.invalidateSearchCache) {
                        window.Isochrone.invalidateSearchCache();
                    }
                    if (window.Route && window.Route.invalidateSearchCache) {
                        window.Route.invalidateSearchCache();
                    }
                }
            }, 2000);
            
        } catch (err) {
            console.error('[App] Bootstrap error:', err);
            showLoadingError(err.message || 'Terjadi kesalahan saat memuat aplikasi');
        }
    }


    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootstrap);
    } else {
        bootstrap();
    }

})();
