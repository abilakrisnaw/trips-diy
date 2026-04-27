/* autocomplete.js — Module Searchable Input */


window.Autocomplete = (function() {
    'use strict';


    /* Normalize string untuk case-insensitive + accent-insensitive search */
    function normalize(str) {
        if (!str) return '';
        return String(str)
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim();
    }


    /* Highlight bagian teks yang match query*/
    function highlight(label, query) {
        if (!query) return escapeHtml(label);
        const labelNorm = normalize(label);
        const queryNorm = normalize(query);
        const idx = labelNorm.indexOf(queryNorm);
        if (idx === -1) return escapeHtml(label);
        
        const before = label.substring(0, idx);
        const match = label.substring(idx, idx + query.length);
        const after = label.substring(idx + query.length);
        return escapeHtml(before) + '<mark>' + escapeHtml(match) + '</mark>' + escapeHtml(after);
    }


    function escapeHtml(str) {
        if (str == null) return '';
        const div = document.createElement('div');
        div.textContent = String(str);
        return div.innerHTML;
    }


    /* CREATE — factory function untuk bikin 1 instance autocomplete */
    function create(config) {
        const {
            inputEl,
            dropdownEl,
            clearBtnEl = null,
            getItems,
            getLabel,
            getSubLabel = null,
            onSelect,
            minChars = 2,
            maxResults = 8
        } = config;
        
        if (!inputEl || !dropdownEl || !getItems || !getLabel || !onSelect) {
            console.error('[Autocomplete] Config kurang. Butuh: inputEl, dropdownEl, getItems, getLabel, onSelect');
            return null;
        }
        
        // State internal instance ini
        let cachedItems = null;      // array item, di-cache pertama kali dibutuhkan
        let filteredItems = [];      // hasil filter saat ini
        let activeIdx = -1;          // index highlighted untuk keyboard nav
        let selectedFeature = null;  // feature yang sedang terpilih
        
        
        /* -------- RENDER DROPDOWN -------- */
        function renderDropdown(query) {
            if (filteredItems.length === 0) {
                dropdownEl.innerHTML = `
                    <div class="ac-empty">
                        Tidak ada hasil untuk "${escapeHtml(query)}"
                    </div>
                `;
                dropdownEl.style.display = 'block';
                return;
            }
            
            const html = filteredItems.map((item, idx) => {
                const label = getLabel(item.feature);
                const sub = getSubLabel ? getSubLabel(item.feature) : '';
                const activeClass = idx === activeIdx ? ' ac-item-active' : '';
                
                return `
                    <div class="ac-item${activeClass}" data-idx="${idx}">
                        <div class="ac-item-label">${highlight(label, query)}</div>
                        ${sub ? `<div class="ac-item-sub">${escapeHtml(sub)}</div>` : ''}
                    </div>
                `;
            }).join('');
            
            dropdownEl.innerHTML = html;
            dropdownEl.style.display = 'block';
            
            // Pasang click handler
            dropdownEl.querySelectorAll('.ac-item').forEach(el => {
                el.addEventListener('click', () => {
                    const idx = parseInt(el.dataset.idx);
                    selectItem(idx);
                });
                el.addEventListener('mouseenter', () => {
                    activeIdx = parseInt(el.dataset.idx);
                    updateActiveStyle();
                });
            });
        }
        
        
        /* -------- UPDATE active class tanpa re-render full -------- */
        function updateActiveStyle() {
            dropdownEl.querySelectorAll('.ac-item').forEach((el, i) => {
                if (i === activeIdx) {
                    el.classList.add('ac-item-active');
                    el.scrollIntoView({ block: 'nearest' });
                } else {
                    el.classList.remove('ac-item-active');
                }
            });
        }
        
        
        /* -------- HIDE dropdown -------- */
        function hideDropdown() {
            dropdownEl.style.display = 'none';
            activeIdx = -1;
        }
        
        
        /* -------- SEARCH — filter items by query -------- */
        function search(query) {
            // Lazy load items (cache supaya nggak panggil getItems berkali-kali)
            if (cachedItems === null) {
                cachedItems = getItems() || [];
                console.log(`[Autocomplete] Cached ${cachedItems.length} items untuk pencarian`);
            }
            
            const qNorm = normalize(query);
            if (qNorm.length < minChars) {
                hideDropdown();
                return;
            }
            
            // Filter: label mengandung query
            const matched = [];
            for (let i = 0; i < cachedItems.length; i++) {
                const feature = cachedItems[i];
                const label = getLabel(feature);
                if (normalize(label).includes(qNorm)) {
                    matched.push({ feature, label });
                    if (matched.length >= maxResults) break;
                }
            }
            
            filteredItems = matched;
            activeIdx = matched.length > 0 ? 0 : -1;
            renderDropdown(query);
        }
        
        
        /* -------- SELECT item — trigger callback + tutup dropdown -------- */
        function selectItem(idx) {
            if (idx < 0 || idx >= filteredItems.length) return;
            const picked = filteredItems[idx];
            selectedFeature = picked.feature;
            
            // Update input text dengan label full
            inputEl.value = getLabel(picked.feature);
            
            // Show clear button
            if (clearBtnEl) clearBtnEl.style.display = 'flex';
            
            hideDropdown();
            onSelect(picked.feature);
        }
        
        
        /* -------- CLEAR input -------- */
        function clear() {
            inputEl.value = '';
            selectedFeature = null;
            hideDropdown();
            if (clearBtnEl) clearBtnEl.style.display = 'none';
        }
        
        
        /* -------- INVALIDATE CACHE — paksa reload items -------- */
        // Berguna kalau data di-update secara progressive (batch loading)
        function invalidateCache() {
            cachedItems = null;
        }
        
        
        /* -------- EVENT LISTENERS -------- */
        
        // Ketik di input → search (debounced)
        let searchTimer = null;
        inputEl.addEventListener('input', (e) => {
            const val = e.target.value;
            if (clearBtnEl) {
                clearBtnEl.style.display = val ? 'flex' : 'none';
            }
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => search(val), 120);
        });
        
        // Focus input → kalau sudah ada teks, tampilkan hasil
        inputEl.addEventListener('focus', () => {
            const val = inputEl.value;
            if (val.length >= minChars) search(val);
        });
        
        // Keyboard navigation
        inputEl.addEventListener('keydown', (e) => {
            if (dropdownEl.style.display === 'none') return;
            
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (filteredItems.length === 0) return;
                activeIdx = (activeIdx + 1) % filteredItems.length;
                updateActiveStyle();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (filteredItems.length === 0) return;
                activeIdx = activeIdx <= 0 ? filteredItems.length - 1 : activeIdx - 1;
                updateActiveStyle();
            } else if (e.key === 'Enter') {
                e.preventDefault();
                if (activeIdx >= 0) selectItem(activeIdx);
            } else if (e.key === 'Escape') {
                hideDropdown();
                inputEl.blur();
            }
        });
        
        // Klik di luar → tutup dropdown
        document.addEventListener('click', (e) => {
            if (!inputEl.contains(e.target) && !dropdownEl.contains(e.target)) {
                hideDropdown();
            }
        });
        
        // Tombol clear
        if (clearBtnEl) {
            clearBtnEl.addEventListener('click', (e) => {
                e.stopPropagation();
                clear();
                inputEl.focus();
            });
            // Hidden by default
            clearBtnEl.style.display = 'none';
        }
        
        
        /* -------- Public API instance -------- */
        return {
            clear,
            invalidateCache,
            // Untuk kasus di mana kode lain perlu set feature secara programatik
            // (misal: dari popup "Analisis Buffer")
            setSelected: (feature) => {
                selectedFeature = feature;
                if (feature) {
                    inputEl.value = getLabel(feature);
                    if (clearBtnEl) clearBtnEl.style.display = 'flex';
                }
            },
            getSelected: () => selectedFeature
        };
    }
    
    
    /* Public API module */
    return {
        create
    };

})();
