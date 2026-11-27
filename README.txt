AURELIA FINE JEWELS — animated scroll website (static, no build step)
=====================================================================
Open with any static server (e.g. `npx http-server .`). Opening index.html
directly from disk also works in most browsers.

STRUCTURE
  index.html                 markup for every section
  assets/css/style.css       design tokens at the top (:root colours, fonts)
  assets/js/app.js           CHAPTERS + PRODUCTS arrays at the top, then engines
  assets/seq/hero/{d,m}/     155 WebP frames: shop exterior -> doors -> inside
  assets/seq/craft/{d,m}/    356 WebP frames: gold bar -> filigree -> stones ->
                             bust -> keepsake box -> sealed box (5 chapters)
  assets/img/                product photos, bride, storefront, kada (transparent)

PERFORMANCE (why it is smooth)
  * No video is scrubbed. All scroll films are WebP image sequences drawn on
    <canvas>, so there is no seeking/decoding stutter in either direction.
  * Desktop frames are 1440w; phones get a separate centre-cropped 648x1080 (hero) /
    720x900 (craft) set ("m" folders). On phones the craft film sits above
    the text panel (split layout), so text never covers the jewel.
  * Coarse-to-fine loading: every 16th frame first, then 8th, 4th, 2nd, 1st.
    The preloader waits only for the hero's first pass (~1 MB).
  * The craft film is lazy: it starts loading ~1.5 screens before it is reached.
  * Frames near the playhead are pre-decoded (img.decode()) so draws never block.
  * Canvas DPR is capped at 1.5. No backdrop-filter sits over moving canvases.
  * Data-saver / 2G visitors get every other frame only.
  * Honors prefers-reduced-motion.

EDITING
  * Scroll length of a film: data-vh on its <section> (hero 260, craft 560).
  * Chapter copy + live gauges: CHAPTERS in app.js.
  * Products: PRODUCTS in app.js (img, price in INR, cat = bridal|festive).
  * Kada sizes/prices: the buttons in #sizes (data-p price, data-w weight).

WOOCOMMERCE PORT
  * Page template = index.html body; enqueue style.css and app.js; copy assets
    into the theme and prefix paths with get_theme_file_uri().
  * Map PRODUCTS to WC products; in addToBag() POST to /wc/store/v1/cart/add-item.
  * The visit form can post to Contact Form 7 / WPForms or admin-ajax.

LIBRARIES (CDN): GSAP 3.12.5 + ScrollTrigger, Lenis 1.1.13, Google Fonts
(Cormorant Garamond, Manrope). Imagery is AI-generated for this template.
