# MOSPRO local performance review

Open the [local production build](http://127.0.0.1:4321/). Motion and full graphics are enabled on phones and desktops. The speaker controls effects and the music note controls the soundtrack. Both default to on. Each remembers its own mute choice across visits. On browsers that require a gesture for audio, the first eligible tap, click or keypress unlocks playback.

## Before and after

Installed Google Chrome 158 ran three cold and three normal return visits for each build on the same Mac. The phone viewport was 390 × 844 CSS pixels with a 2.75× pixel ratio, 4× CPU slowdown, 10 Mbps download, 5 Mbps upload and 80 ms latency. Each cold run had a fresh profile context. Each return visit navigated away and reopened the homepage using the same cache. The figures are medians.

| Homepage measurement | Original | Optimized |
| --- | ---: | ---: |
| Bytes transferred through the first full 3D frame, cold | 7,113,625 | 3,148,676 |
| First content painted, cold | 324 ms | 316 ms |
| Largest visible element painted, cold | 736 ms | 588 ms |
| First full 3D mosquito frame, cold | 6,046 ms | 2,805 ms |
| First full 3D mosquito frame, return visit | 669 ms | 337 ms |
| Bytes transferred through the first full 3D frame, return visit | 4,359 | 329 |

The cold 3D times ranged from 2,795 to 2,842 ms. All three runs met the 3,500 ms and 4,000,000-byte targets. The initial mosquito artwork was the largest painted element. The separate 3D measurement began at navigation and ended when the full model completed its first draw. Other chapters download their media as visitors approach them.

## Device caching and updates

Media, fonts, scripts, styles and scene data have content-derived URLs and a one-year immutable cache lifetime. HTML revalidates so returning visitors see current prices, copy and asset references. Chrome satisfied all 19 asset requests from cache during the benchmark return visit. Only the HTML validation response crossed the network. A separate test quit and relaunched Chrome with the same profile. All 18 requested versioned resources in that run transferred zero bytes and the saved mute choice survived. Browsers control available storage and may evict cached files.

An isolated release test changed a product image and demonstration rate while a product tab stayed open. After the release switched, that tab successfully downloaded and displayed the original full-size photograph for the first time. New and reloaded tabs showed the updated estimate, and the new tab displayed the replacement photo. An unchanged video kept its URL. The production preview also passed conditional requests, byte-range seeking and missing-resource checks.

## Graphics, images and interaction

- The intensive scenes initialize close to the viewport. A direct link to the footer skipped the 3D model download. Scrolling back to the hero started the full renderer. A resting mosquito at its perch stopped submitting duplicate draws.
- The full 5,224,848-byte model is transferred losslessly. In this Chrome version the gzip packet was 2,598,223 bytes. The Brotli packet for compatible browsers was 1,713,612 bytes. Both decoded to the original bytes. Prepared bindings matched the original six-leg rig, and the original wingbeat plays during flight.
- Responsive images use the displayed size, crop and device density. A 1× phone transferred 131,926 bytes for both bedroom photographs together, down from 351,142. Higher-density phones received the originals when needed. Product and gallery zoom open the full-size source.
- The bedroom frames stayed aligned. At the same chapter positions on desktop and a high-density phone, the before-and-after screenshots of the bedroom slider and net lab matched pixel for pixel. The four jungle layers retained their framing and parallax. The other 3D checks covered the garden island, insect habitat, hotel depth effect and the animated fallback with WebGL unavailable.
- Desktop and six emulated phone profiles exercised navigation, the bedroom comparison, fabric interactions, journal search, product estimates and WhatsApp drafts. Phone tests included touchscreen drags and rotation. The five landings still worked with the system’s reduced-motion preference enabled. Separate Chrome and WebKit checks verified music playback, independent effects playback, muting and resume.
- All 50 content pages and the custom 404 passed status, title, console and viewport checks at 360 and 1366 CSS pixels. Static verification found all local file references and anchor targets. Astro reported zero errors, warnings and hints.

These are local lab measurements with emulated phones. Physical handset performance and production CDN latency remain unmeasured.
