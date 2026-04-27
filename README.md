# TRIPS DIY — Tourism Route & Interactive Planning System

> *Plan smarter, explore Yogyakarta.*
WebGIS interaktif untuk perencanaan wisata di Daerah Istimewa Yogyakarta. Mengintegrasikan data spasial pariwisata, akomodasi, dan transportasi dengan fitur analisis buffer, isochrone, dan rute kunjungan multi-hari berbasis spatial clustering.

## Latar Belakang
Daerah Istimewa Yogyakarta merupakan salah satu destinasi wisata utama di Indonesia, dengan kekayaan wisata yang beragam — dari pantai, gunung, dan goa hingga candi, keraton, dan museum. Setiap tahunnya, jutaan wisatawan domestik maupun mancanegara berkunjung ke provinsi ini.Meski demikian, wisatawan kerap menghadapi kendala dalam merencanakan perjalanan secara efisien. Informasi tentang lokasi wisata, akomodasi terdekat, dan aksesibilitas dari hub transportasi (bandara, stasiun, terminal) tersebar di berbagai platform yang tidak terintegrasi secara spasial. Akibatnya, wisatawan kesulitan mengetahui destinasi mana yang terdekat dari titik kedatangan, hotel mana yang paling strategis, dan rute mana yang paling efisien.TRIPS DIY hadir sebagai sistem informasi geografis berbasis web yang mengintegrasikan data spasial pariwisata DIY secara komprehensif, lengkap dengan tiga fitur analisis spasial utama untuk membantu perencanaan perjalanan.

## Tujuan
1. Membangun WebGIS interaktif yang menampilkan persebaran destinasi wisata, akomodasi, dan hub transportasi di Provinsi DIY.
2. Menyediakan fitur analisis spasial — buffer, isochrone, dan rute kunjungan berbasis clustering — untuk membantu wisatawan merencanakan perjalanan.
3. Memudahkan wisatawan menemukan destinasi wisata terdekat dari titik kedatangan (bandara, stasiun, terminal).
4. Memberikan informasi akomodasi terdekat dari lokasi wisata yang dipilih, diurutkan berdasarkan popularitas.
5. Menyediakan filter interaktif berdasarkan jenis wisata (alam/budaya) dan rating ulasan.
6. Menyediakan rekomendasi rute kunjungan multi-hari yang efisien berdasarkan pengelompokan spasial destinasi.


## Data
Proyek ini menggunakan data spasial dalam format GeoJSON yang bersumber dari MAPID GeoServer dan data yang dikumpulkan secara mandiri.

### Layer Data
| No | Layer | Tipe Geometri | Jumlah Data | Sumber |
|----|-------|---------------|-------------|--------|
| 1 | Destinasi Wisata Alam | Point | 779 titik | Manual scraping |
| 2 | Destinasi Wisata Budaya | Point | 812 titik | Manual scraping |
| 3 | Hotel & Penginapan | Point | 6.918 titik | Manual scraping |
| 4 | Terminal | Point | 59 titik | MAPID |
| 5 | Stasiun Kereta | Point | 13 titik | MAPID |
| 6 | Bandara | Point | 3 titik | MAPID |
| 7 | Halte | Point | 515 titik | MAPID |
| 8 | Batas Administrasi Kab/Kota DIY | Polygon | 5 polygon | MAPID |


### Endpoint API MAPID
Seluruh data layer diakses melalui MAPID GeoServer API dalam format GeoJSON:
- Batas Administrasi Kabupaten/Kota DIY — `layer_id=69de120c9bfe4509be11c13d`
- Pariwisata — `layer_id=69da9d499bfe4509be518fd0`
- Transportasi — `layer_id=69db2e570aa92c1c9b4efd10`
- Hotel & Penginapan — `layer_id=69db869c0aa92c1c9b5d754d`

> Karena API MAPID memiliki batas response per request, data di-fetch secara batch pagination (500 data per request) dengan progressive loading.


### Metodologi Scoring Popularitas
Setiap destinasi wisata dan akomodasi memiliki atribut `POPULARITAS` yang dihitung untuk menentukan peringkat lokasi. Skor ini digunakan untuk mengurutkan hasil pencarian hotel pada fitur buffer.

POPULARITAS = AVERAGE_RATING × ln(JUMLAH_ULASAN + 1)

Penggunaan `+1` sebagai *smoothing factor* untuk menghindari hasil nol saat jumlah ulasan rendah serta mencegah error matematis `ln(0)`. Formula ini menyeimbangkan antara kualitas (rating) dan kuantitas (jumlah ulasan) — destinasi dengan rating tinggi tapi sedikit ulasan tidak akan secara otomatis mengalahkan destinasi dengan rating sedikit lebih rendah namun terbukti populer melalui ribuan ulasan.


## Fitur Utama
TRIPS DIY mengimplementasikan empat fitur. Fitur 1 adalah dasar eksplorasi peta, sementara Fitur 2–4 merupakan fitur analisis spasial sesuai syarat wajib final project.

### 1. Filter & Eksplorasi Peta
Pengguna dapat memfilter dan mengeksplorasi data melalui sidebar panel.
- **Filter Kategori** — Pilih wisata alam, wisata budaya, atau tampilkan keduanya.
- **Filter Rating** — Atur minimum rating (misal 4.0+) untuk menampilkan hanya destinasi berkualitas.
- **Toggle Layer** — Show/hide layer wisata, hotel, atau transportasi secara independen.
- **Basemap Switcher** — Ganti tampilan peta antara Street (OpenStreetMap), Dark (CartoDB), atau Satellite (Google Hybrid).
- **Popup Informasi** — Klik titik mana saja untuk melihat detail (foto, nama, alamat, rating, deskripsi).
- **Color & Opacity Control** — Ubah warna dan transparansi layer secara real-time.
> Filter yang diatur pada fitur ini berlaku secara global dan memengaruhi fitur analisis lainnya. Jika pengguna sudah memfilter wisata alam dengan rating 4+, maka Fitur 4 (Rute Kunjungan) hanya akan memproses data yang terfilter tersebut.

### 2. Analisis Buffer — Pencarian Hotel Terdekat
Mencari hotel dan penginapan terdekat dari suatu lokasi sumber.
**Alur penggunaan:**
1. Pilih lokasi sumber: klik destinasi wisata yang ada di peta, atau klik di mana saja untuk membuat titik kustom.
2. Masukkan radius buffer dalam meter (misal 2.000 m).
3. Sistem menjalankan `turf.buffer()` untuk membuat area lingkaran geodesik dan `turf.pointsWithinPolygon()` untuk mencari hotel di dalamnya.
4. Daftar hotel ditampilkan di sidebar, diurutkan berdasarkan skor `POPULARITAS`.
5. Klik nama hotel untuk *flyTo* ke lokasi tersebut di peta.
Turf.js digunakan untuk membuat buffer geodesik yang memperhitungkan kelengkungan bumi, sehingga hasilnya akurat meskipun dalam satuan kilometer.

### 3. Analisis Isochrone — Keterjangkauan dari Hub Transportasi
Menunjukkan area yang dapat ditempuh dari suatu titik dalam waktu tertentu.

**Alur penggunaan:**
1. Pilih titik awal: hub transportasi dari dropdown (Bandara YIA, Stasiun Tugu, Terminal Giwangan, dll.) atau klik di peta untuk titik kustom.
2. Pilih moda transportasi: jalan kaki (`foot-walking`), sepeda (`cycling-regular`), atau motor/mobil (`driving-car`).
3. Atur durasi perjalanan dalam menit (sistem mengonversi ke detik saat memanggil API).
4. Sistem memanggil OpenRouteService Isochrones API; polygon isochrone ditampilkan di peta.
5. `turf.pointsWithinPolygon()` menyeleksi destinasi wisata yang berada di dalam polygon.
6. Daftar destinasi terjangkau ditampilkan di sidebar.

**Contoh API call:**
```
GET https://api.openrouteservice.org/v2/isochrones/{profile}
Parameters:
  locations:  [[lng, lat]]
  range:      [durasi_dalam_detik]   // contoh: 30 menit = 1800 detik
  range_type: time
```

| Moda | ORS Profile | Keterangan |
|------|-------------|------------|
| Jalan Kaki | `foot-walking` | Kecepatan rata-rata ±5 km/jam |
| Sepeda | `cycling-regular` | Kecepatan rata-rata ±15 km/jam |
| Motor/Mobil | `driving-car` | Mengikuti jaringan jalan, memperhitungkan lalu lintas |

Moda transportasi juga memengaruhi estimasi waktu fallback — bukan hanya routing ORS — sehingga ketiga moda menghasilkan output yang berbeda jika ORS gagal.

### 4. Analisis Rute Kunjungan Multi-Hari

Memberikan rekomendasi rute kunjungan berdasarkan jumlah hari yang tersedia. Sistem mengelompokkan destinasi menggunakan **DBSCAN spatial clustering** agar destinasi yang berdekatan dikunjungi dalam hari yang sama.

**Alur penggunaan:**
1. Pengguna menerapkan filter wisata sesuai preferensi (opsional, namun disarankan).
2. Pengguna memilih titik tengah area melalui salah satu cara:
   - **Pilih hotel/penginapan** (autocomplete) — hotel jadi titik tengah.
   - **Tandai titik kustom** di peta — klik lokasi jadi titik tengah.
   - **Tidak memilih apa-apa** — center default = Stasiun Tugu, rute mencakup se-DIY.
3. Jika memakai hotel atau titik kustom, pengguna dapat memilih ukuran box: 3×3 km (rute padat), 10×10 km (rute luas), atau custom.
4. Pengguna memasukkan jumlah hari kunjungan (1–10).
5. Sistem menjalankan DBSCAN pada data wisata yang aktif/terfilter.
6. Sistem menyesuaikan jumlah klaster agar sesuai jumlah hari (merge/split sesuai kebutuhan).
7. Untuk setiap hari, urutan kunjungan ditentukan dengan algoritma Nearest Neighbor.
8. Sistem memanggil ORS Directions API untuk mendapatkan rute jalan sebenarnya antar titik.
9. Polyline rute ditampilkan di peta dengan warna berbeda per hari (Hari 1 = biru, Hari 2 = hijau, Hari 3 = merah, dst.).
10. Daftar urutan kunjungan dan estimasi waktu tempuh ditampilkan di sidebar.


## Metodologi Analisis Spasial

### DBSCAN Clustering
DBSCAN (*Density-Based Spatial Clustering of Applications with Noise*) dipilih karena beberapa keunggulan dibanding metode clustering lain:
- Tidak perlu menentukan jumlah klaster di awal (berbeda dengan K-Means).
- Mengelompokkan berdasarkan kepadatan/kedekatan spasial, bukan centroid.
- Dapat menangani noise (destinasi terisolasi) dengan menandainya sebagai `cluster = -1`.
- Tersedia di Turf.js sebagai `turf.clustersDbscan(points, maxDistance, options)`.

> **Prinsip penting:** DBSCAN hanya dijalankan pada data yang sedang aktif/terfilter, bukan seluruh 1.591 titik wisata. Hal ini menghasilkan klaster yang lebih bermakna dan performa komputasi yang jauh lebih baik.

**Parameter DBSCAN:**
| Parameter | Nilai | Keterangan |
|-----------|-------|------------|
| `maxDistance` | Adaptif 2–10 km | Dengan box: `boxKm / 3` (min 1 km). Tanpa box: `diagonal_bbox / (jumlah_hari × 2)`, di-clamp ke range 2–8 km. |
| `minPoints` | 2 | Jumlah minimum titik untuk membentuk klaster. |

**Penanganan noise:** Titik yang tidak masuk klaster manapun dimasukkan ke klaster terdekat berdasarkan jarak Euclidean ke centroid. Titik noise tidak dibuang karena sering kali merupakan destinasi menarik yang letaknya terpencil (misalnya pantai pesisir selatan).

**Penyesuaian jumlah klaster:**
- **Jika jumlah klaster > jumlah hari (merge):** Dua klaster dengan centroid terdekat digabungkan secara iteratif hingga jumlah klaster sama dengan jumlah hari.
- **Jika jumlah klaster < jumlah hari (adaptive tuning):** Sistem menurunkan `maxDistance` secara iteratif (step −1 km, minimum 2 km) dan menjalankan ulang DBSCAN.
- **`splitClustersToTarget()`** — Jika adaptive tuning tetap kurang, klaster terbesar dipecah berdasarkan sumbu geografis terpanjang (latitude atau longitude) secara iteratif.
- **`balanceClusters()`** — Setelah merge/split, sistem mengecek apakah ada klaster berukuran > 2× rata-rata. Jika ada, klaster tersebut dipecah dan dua klaster terkecil digabung, agar tidak ada hari dengan ratusan destinasi sementara hari lain hanya beberapa.

### Nearest Neighbor untuk Urutan Kunjungan
Urutan kunjungan dalam satu hari ditentukan menggunakan algoritma Nearest Neighbor yang dimulai dari titik terdekat dengan *center efektif* — Stasiun Tugu jika tanpa titik awal, atau hotel/titik kustom jika dipilih. Titik paling utara/barat hanya menjadi fallback jika tidak ada center sama sekali.

```js
// Clustering pada data terfilter
const clustered = turf.clustersDbscan(filteredWisataPoints, maxDist, { minPoints: 2 });

// Assign noise ke klaster terdekat
// Merge / split klaster sesuai jumlah hari
// Nearest neighbor untuk urutan per hari
// Panggil ORS Directions per klaster

POST https://api.openrouteservice.org/v2/directions/{profile}/geojson
Body: { coordinates: [[lng1,lat1], [lng2,lat2], ...], instructions: true }
```

### Penanganan Error & Fallback
Sistem dirancang robust terhadap kegagalan eksternal (API down, rate limit, koneksi buruk):
- **ORS Directions fallback** — Jika API routing gagal atau rate limit tercapai, sistem menghitung estimasi durasi berdasarkan moda: jalan kaki ±5 km/jam, sepeda ±15 km/jam, motor/mobil ±40 km/jam. Sidebar menampilkan label `~estimasi` untuk membedakan dari data routing aktual.
- **Request caching** — Hasil routing di-cache di `sessionStorage` berdasarkan koordinat + moda, mencegah request berulang.
- **Request delay** — Jeda 1.200 ms antar request ke ORS untuk menghindari rate limit (free tier 40 req/menit).
- **API timeout** — Setiap request memiliki timeout 20 detik via `AbortController`. Jika lewat, *toast notification* memberikan feedback ke pengguna.
- **Loading error UI** — Jika data gagal dimuat saat startup, layar menampilkan pesan error dengan tombol *Coba Lagi* dan *Kembali*.


## Optimasi Performa

Dengan total lebih dari 8.500 titik data (1.591 wisata + 6.918 hotel + transportasi), optimasi performa menjadi aspek krusial.

### Leaflet.markercluster

Seluruh layer titik menggunakan plugin Leaflet.markercluster. Saat zoom level rendah, marker yang berdekatan dikelompokkan menjadi satu cluster icon yang menampilkan jumlah marker. Saat pengguna zoom in, cluster dipecah menjadi marker individual. Pendekatan ini secara drastis mengurangi jumlah elemen DOM yang harus di-render browser.

### Lazy Loading Layer

Layer hotel & penginapan (6.918 titik) dan layer transportasi disembunyikan secara default. Data tetap di-fetch dan disimpan di memori, namun marker baru di-render ke peta saat pengguna mengaktifkan layer melalui toggle.

### Foto Marker Thumbnail
Marker destinasi wisata menampilkan thumbnail foto kecil (menggunakan `L.divIcon`) berukuran ±40×40 px. Foto resolusi penuh baru dimuat saat popup dibuka.

### Progressive Batch Loading
Karena API MAPID memiliki batas response per request, sistem menerapkan batch pagination:
- **Ukuran batch** — 500 data per request
- **Delay antar batch** — 300 ms untuk meringankan beban server.
- **Sniff test** — Sistem otomatis mendeteksi format pagination yang bekerja (`limit+page`, `limit+offset`, `limit+skip`, atau `limit+start`) pada batch pertama tiap layer.
- **Two-phase loading:**
  - *Fase 1 (blocking, ±3–6 detik)* — Admin boundary + batch pertama semua layer. Peta langsung bisa dipakai.
  - *Fase 2 (background, non-blocking)* — Batch sisa di-fetch di latar belakang. Marker bertambah progresif tanpa memblok interaksi.


## Struktur Proyek
trips-diy/
├── index.html              # Landing page
├── map.html                # Dashboard peta (WebGIS utama)
├── assets/
│   └── images/             # Foto landmark untuk landing page
│       ├── gunungkidul.jpg
│       ├── keraton.jpg
│       ├── kulon-progo.jpg
│       ├── parangtritis.jpg
│       ├── pinus-mangunan.jpg
│       └── prambanan.jpg
├── css/
│   ├── style.css           # Variabel warna, font, reset, komponen umum
│   ├── landing.css         # Styling khusus landing page
│   └── map.css             # Styling glassmorphism dashboard peta
└── js/
    ├── app.js              # Orchestrator utama dashboard
    ├── config.js           # API keys, endpoint, konstanta global
    ├── map-init.js         # Inisialisasi Leaflet + basemap
    ├── data.js             # Fetch progresif & kelola data spasial
    ├── markers.js          # Render marker semua layer
    ├── filter.js           # Logika filter & eksplorasi
    ├── buffer.js           # Fitur 2 — Analisis Buffer
    ├── isochrone.js        # Fitur 3 — Analisis Isochrone
    ├── route.js            # Fitur 4 — Rute Kunjungan multi-hari
    ├── custom-point.js     # Manajemen titik kustom (Buffer & Isochrone)
    ├── autocomplete.js     # Komponen searchable input
    ├── landing.js          # Interaksi landing page
    └── utils.js            # Helper functions (toast, format, flyTo, dll.)
```

### Peran Tiap Modul

| File | Tanggung Jawab |
|------|----------------|
| `app.js` | Bootstrap dashboard: tunggu DOM, inisialisasi peta, fetch data, render layer, inisialisasi semua modul fitur, setup tab switching, handle URL params, hide loading overlay. |
| `config.js` | Konfigurasi global — API key, endpoint, konstanta. |
| `map-init.js` | Membuat instance Leaflet map, render polygon batas administrasi, handle basemap switcher (3 opsi). |
| `data.js` | Fetch progresif (two-phase), smart pagination detection, normalisasi GeoJSON. |
| `markers.js` | Render marker untuk semua layer; kelola `MarkerClusterGroup`; re-render saat filter berubah. |
| `filter.js` | Handle radio kategori, slider rating, toggle layer, basemap switcher, opacity, reset. |
| `buffer.js` | Pipeline buffer: input radius → `turf.buffer()` → `turf.pointsWithinPolygon()` → urutkan popularitas → render. |
| `isochrone.js` | Pipeline isochrone: pilih titik & moda → POST ORS Isochrones → render polygon → seleksi wisata di dalam. |
| `route.js` | Pipeline rute: filter box → DBSCAN → handle noise → merge/split → Nearest Neighbor → ORS Directions → render polyline per hari. |
| `custom-point.js` | Mode "tandai titik di peta" untuk Buffer & Isochrone (terpisah per mode, draggable). |
| `autocomplete.js` | Searchable input untuk Buffer (wisata), Isochrone (hub), Rute (hotel). Menggantikan `<select>` statis. |
| `landing.js` | Animasi & interaksi pada `index.html`. |
| `utils.js` | Toast, format angka/jarak/durasi, escape HTML, flyTo, DOM helpers. |

---

## Tech Stack

| Komponen | Teknologi | Keterangan |
|----------|-----------|------------|
| Framework Peta | Leaflet.js | Library peta interaktif open-source |
| Basemap | OpenStreetMap, CartoDB Dark, Google Satellite Hybrid | 3 pilihan via Basemap Switcher |
| Analisis Spasial | Turf.js | Buffer, DBSCAN clustering, point-in-polygon, distance |
| API Isochrone | OpenRouteService API | Isochrone berbasis waktu & moda transportasi |
| API Routing | ORS Directions API | Routing antar titik wisata per hari |
| Marker Clustering | Leaflet.markercluster | Optimasi rendering ribuan marker |
| Frontend | HTML, CSS, JavaScript (vanilla) | Tanpa framework tambahan |
| Data Format | GeoJSON | Format standar data spasial |
| Hosting | GitHub Pages | Static hosting |

### Mengapa OpenRouteService?
ORS dipilih karena satu API key dapat digunakan untuk dua kebutuhan sekaligus — isochrone dan routing — dengan free tier 40 requests/menit. Alternatif yang dipertimbangkan:
- **OSRM** — routing gratis tanpa API key, namun tidak menyediakan isochrone bawaan.
- **Mapbox Directions API** — limit 100.000 request/bulan, namun perlu API key terpisah untuk isochrone.


### Konfigurasi API Key

API key OpenRouteService diatur di `js/config.js`. Untuk produksi, sebaiknya ganti dengan key Anda sendiri (free tier tersedia di [openrouteservice.org](https://openrouteservice.org/dev/#/signup)).

```js
// js/config.js
const CONFIG = {
  ORS_API_KEY: 'your-openrouteservice-api-key',
  MAPID_API_KEY: '128c149c14944cfcab87cbc355a0c2a8',
  // ...
};
```


## Deployment

Project di-deploy menggunakan GitHub Pages (static hosting):

```bash
# 1. Push ke branch main
git push origin main

# 2. Aktifkan GitHub Pages di Settings → Pages
#    Source: Deploy from a branch
#    Branch: main / (root)
```

URL deployment akan mengikuti format `https://<username>.github.io/trips-diy/`.


## Lisensi & Kredit
**Dibangun oleh:** Abila Krisna Wardana — sebagai Final Project MAPID Academy 2026.

**Sumber Data:**
- MAPID GeoServer untuk batas administrasi, transportasi, dan template layer.
- Manual scraping untuk destinasi wisata dan hotel.

**Library Pihak Ketiga:**
- [Leaflet.js](https://leafletjs.com/) — BSD 2-Clause
- [Turf.js](https://turfjs.org/) — MIT
- [Leaflet.markercluster](https://github.com/Leaflet/Leaflet.markercluster) — MIT
- [OpenRouteService](https://openrouteservice.org/) — API gratis (free tier)

**Kontak:** [LinkedIn — Abila Krisna Wardana](https://www.linkedin.com/in/abila-krisna-wardana/)
