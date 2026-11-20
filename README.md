# MOSPRO · Let life in

[Explore the live MOSPRO website](https://mospro-web.netlify.app/) · [Project share image](docs/showcase/social-preview.jpg)

![The MOSPRO hero with a flying mosquito above a green valley](docs/showcase/hero.jpg)

MOSPRO installs fitted insect screens in Kenya. This site lets a visitor see what a screen changes in a bedroom, explore a material with their fingertips, and take the measurements of an actual opening into a WhatsApp enquiry.

## Designing for attention

The homepage follows one mosquito from the hero through five chapter headings. Between chapters it pursues the pointer and banks into a turn. Once it lands, the visitor can drag the bedroom comparison or stretch a net without an insect hovering over their hand. Touch users can move the bait directly. A preset pull and keyboard controls give the demonstrations another entry point.

![The mosquito pursues the pointer and lands in the jungle scene](docs/showcase/flight.gif)

![Slider between the unscreened bedroom and the fitted-screen view](docs/showcase/bedroom.jpg)

The net lab puts two virtual materials under the same gesture. One mesh breaks under tension. The other pulls back into shape. The close-up weave responds to a press and release with separate sounds. The header speaker and music note each remember their own setting.

![Ordinary and resilient fabric responding to a pull](docs/showcase/net-lab.gif)

## From an opening to an enquiry

Nine product families span windows, doors, balconies and pergolas. A visitor chooses an application, finish, size and quantity. The estimator carries those values into a WhatsApp draft. Public pricing uses confirmed rates. A product awaiting a confirmed rate offers a personalised quote. The figures in these two local demonstrations are **illustrative prices**.

<img src="docs/showcase/mobile-estimator.jpg" width="270" alt="Phone view of the illustrative product estimator"> <img src="docs/showcase/estimate.gif" width="270" alt="Dimensions and illustrative price changing on a phone before the WhatsApp quote action">

## How a chapter reaches the screen

```mermaid
flowchart LR
    A[Astro static HTML] --> B[Responsive artwork and readable content]
    B --> C[Scene approaches viewport]
    C --> D[Three.js mosquito or habitat]
    C --> E[Canvas fabric simulation]
    D --> F[Render movement on animation frames]
    E --> F
    A --> G[Versioned media and bundles]
    G --> H[Browser cache on return visits]
```

| Engineering decision | Implementation |
| --- | --- |
| Let the page appear while the full specimen loads | Astro renders the document ahead of time. TypeScript starts the losslessly packed geometry and Three.js renderer in parallel. The GLB retains its original wingbeat and six articulated legs. [Flight renderer](src/components/home/flight.ts) |
| Spend rendering time where movement is visible | IntersectionObserver activates scenes near the viewport. Native Web Animations handles reveals. The mosquito uses requestAnimationFrame in flight and stops issuing redundant draws at rest. [Tour controller](src/components/home/tour.ts) |
| Make material interactions tangible | Canvas 2D draws the deforming net, while Web Audio plays material sounds and loops the stereo score. [Cloth simulation](src/components/home/cloth.ts) · [Music](src/lib/music.ts) |
| Serve detail at the size it will be seen | Sharp produces responsive image candidates with matching sampling for the bedroom comparison. Gallery zoom opens the original. The glTF preparation scripts use glTF Transform and meshoptimizer. [Image pipeline](scripts/responsive-images.mjs) · [Geometry preparation](scripts/prepare-model.mjs) |
| Keep repeat visits fast through release changes | HTML revalidates. Media and chunks have content-derived URLs and a one-year immutable cache. The previous asset generation remains available for an open tab. [Asset delivery](scripts/asset-delivery.mjs) |

## Measured performance

| Local homepage median | Before | After |
| --- | ---: | ---: |
| Transfer through the first full 3D frame | 7.11 MB | 3.15 MB |
| First full 3D frame, cold visit | 6.046 s | 2.805 s |
| First full 3D frame, return visit | 669 ms | 337 ms |
| Return-visit transfer through that frame | 4,359 B | 329 B |

Three cold and three warm runs per build in installed Chrome, with a 390 × 844 viewport, 2.75× pixel ratio, 4× CPU slowdown, 10 Mbps down and 80 ms latency. Chrome and Playwright checks also exercised desktop and six emulated phone profiles. These measurements describe the local production build. [Method and detailed results](docs/performance-review.md)

## Run locally

Use Node 24.22.3 as pinned in `.nvmrc`.

```sh
npm ci
npm run dev
```

For the production price mode and caching behavior:

```sh
npm run check
PUBLIC_PRICE_MODE=confirmed npm run build
npm run preview
```

Open the address printed by the preview server. Product data lives in [the catalogue](src/data/products.ts) and [pricing file](src/data/prices.json). The checked-in media is sufficient for a clean build. Netlify builds the main branch with the [project configuration](netlify.toml) and publishes the generated dist directory. PUBLIC_SITE_URL can override the canonical origin.

Website developed by **Huejet**.
