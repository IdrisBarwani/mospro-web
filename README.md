# MOSPRO · Let life in

[Explore the live MOSPRO website](https://mospro.co.ke/) · [Project share image](docs/showcase/social-preview.jpg)

![The MOSPRO hero with a flying mosquito above a green valley](docs/showcase/hero.jpg)

MOSPRO installs fitted insect screens in Kenya. This site lets a visitor see what a screen changes in a bedroom, explore a material with their fingertips, and take the measurements of an actual opening into a WhatsApp enquiry.

## Designing for attention

The homepage follows one mosquito from the hero through five chapter headings. Between chapters it pursues the pointer and banks into a turn. Once it lands, the visitor can drag the bedroom comparison or stretch a net without an insect hovering over their hand. Touch users can move the bait directly. A preset pull and keyboard controls give the demonstrations another entry point.

![The mosquito pursues the pointer and lands in the jungle scene](docs/showcase/flight.gif)

![Slider between the unscreened bedroom and the fitted-screen view](docs/showcase/bedroom.jpg)

The net lab puts two virtual materials under the same gesture. One mesh breaks under tension. The other pulls back into shape. The close-up weave responds to a press and release with separate sounds. The header speaker and music note each remember their own setting.

![Ordinary and resilient fabric responding to a pull](docs/showcase/net-lab.gif)

## The tactile interface · anatomy of a pull

How do you make a sheet of glass feel like a stretched screen? Try a slow pull in the fitted mesh, hold your finger still, then lift. Watch the distance between your fingertip and the strand you grabbed. That growing gap is the visual signature of tension. On a phone with browser vibration support, three progressively longer pulses mark the loading stages. Holding steady gives the hand a quiet interval before the release. [Try the Net Lab](https://mospro.co.ke/#net-lab)

The design takes inspiration from the changing resistance of a PS5 DualSense adaptive trigger and the distinct action cues of OnePlus O-Haptics. MOSPRO translates those ideas into two quantities a web page can control precisely enough to be expressive: **how far the mesh follows** and **when the motor is asked to pulse**. The device determines motor strength.

### Inside the material model

For a drag distance *d* and a mesh panel width *w*, both in CSS pixels, the fitted mesh uses a characteristic length **L = max(90, 0.62w)**. It scales the drag vector by **1 / (1 + d/L)** before distributing displacement across nearby nodes. At a pull of *L*, the target displacement at the grab point is *L/2*. Doubling the pull to *2L* moves that target only to *2L/3*. The fingertip keeps travelling while each extra millimetre buys less stretch. Pinned edges, linked nodes and damping turn that target into the visible motion. [Cloth solver](src/components/home/cloth.ts)

```mermaid
flowchart TD
    A[Finger pulls one mesh node] --> B[Measure distance from first contact]
    B --> C[Fitted mesh]
    B --> D[Ordinary mesh]
    C --> E[Reduce displacement as extension grows]
    E --> F[Neighbours share load · edges stay pinned]
    F --> G[Lift finger · strands spring back]
    D --> H[Pull crosses intact links along the cut path]
    H --> I[Sever links · gap persists until reset]
    C --> J[Cross a new loading threshold]
    J --> K[Request one duration-coded pulse]
    I --> M[Request a two-part tearing pulse]
```

### A pulse trace from the Net Lab

This trace shows the requested timings for a slow, uninterrupted touch pull on a supporting phone. Each loading cue fires as the gesture enters a higher band. A fast pull can skip a band. [Haptic controller](src/lib/haptics.ts)

```mermaid
sequenceDiagram
    participant H as Hand
    participant N as Fitted mesh
    participant V as Phone motor
    H->>N: Touch a strand
    N->>V: Contact · 40 ms
    H->>N: Drag through successive load bands
    N->>V: Tension · 50 ms
    N->>V: Load · 72 ms
    N->>V: Limit · 96 ms
    H->>N: Hold position
    Note over N,V: No repeated pulse at steady extension
    H->>N: Release
    N->>V: Recoil · 52 ms
```

The same timing vocabulary extends across the interface. A button rebounds over **215 ms** and a touch click requests **58 ms on, 24 ms off, 24 ms on**. Magnetic hover shifts the contents of a primary link while its hit area stays fixed. During finger-driven page scrolling, a light **18 ms** tick requires at least **120 CSS pixels** of travel and **185 ms** since the last scroll cue. Crossing a story landmark has its own double pulse. Lifting the finger silences the scroll texture even while the page coasts. The visual responses also work on devices without the Vibration API. [Control motion](src/lib/control-motion.ts) · [Story landmarks](src/components/home/story.ts)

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
