/* Script untuk Interaksi Landing Page (index.html) */

(function() {
    'use strict';
    
    
    /* 1. Navbar Scroll Effect (Saat user scroll mengubah background menjadi glassmorphism blur) */
    const navbar = document.getElementById('navbar');
    
    function handleNavbarScroll() {
        if (window.scrollY > 40) {
            navbar.classList.add('navbar-scrolled');
        } else {
            navbar.classList.remove('navbar-scrolled');
        }
    }
    
    // Pakai passive listener untuk performa yang lebih baik saat scroll
    window.addEventListener('scroll', handleNavbarScroll, { passive: true });
    
    // Trigger sekali saat halaman dimuat (kalau user refresh di tengah halaman)
    handleNavbarScroll();
    
    
    /* 2. Fade-in Animation dengan Intersection Observer */
    const fadeElements = document.querySelectorAll('.fade-in');
    
    // Cek apakah browser support IntersectionObserver
    if ('IntersectionObserver' in window) {
        const observerOptions = {
            root: null,                
            rootMargin: '0px 0px -80px 0px', 
            threshold: 0.1               
        };
        
        const fadeObserver = new IntersectionObserver(function(entries, observer) {
            entries.forEach(function(entry) {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    // Stop observasi setelah muncul (one-shot animation)
                    observer.unobserve(entry.target);
                }
            });
        }, observerOptions);
        
        fadeElements.forEach(function(el) {
            fadeObserver.observe(el);
        });
    } else {
        // Fallback: langsung tampilkan semua elemen jika browser lawas
        fadeElements.forEach(function(el) {
            el.classList.add('is-visible');
        });
    }
    
    
    /* 3. Smooth Scroll untuk Anchor Links */
    const anchorLinks = document.querySelectorAll('a[href^="#"]');
    
    anchorLinks.forEach(function(link) {
        link.addEventListener('click', function(e) {
            const href = this.getAttribute('href');
            
            if (href === '#' || href === '') return;
            
            const target = document.querySelector(href);
            if (!target) return;
            
            e.preventDefault();
            
            const navbarHeight = 80;
            const targetPosition = target.getBoundingClientRect().top + window.scrollY - navbarHeight;
            
            window.scrollTo({
                top: targetPosition,
                behavior: 'smooth'
            });
        });
    });
    
    
    /* 4. GitHub Link Placeholder ("#" — nanti tinggal ganti URL-nya) */
    const githubLink = document.getElementById('github-link');
    if (githubLink) {
        githubLink.addEventListener('click', function(e) {
            if (this.getAttribute('href') === '#') {
                e.preventDefault();
                // TODO: ganti dengan URL repo GitHub saat sudah live
                alert('Link GitHub akan tersedia setelah repository dipublish.\n\nSementara, silakan hubungi via LinkedIn.');
            }
        });
    }
    
})();
