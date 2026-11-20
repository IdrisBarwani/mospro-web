import images from 'virtual:mospro-responsive-images';

export function imageSourceSet(src: string) {
  const image = images[src];
  if (!image?.variants.length) return undefined;
  return [...image.variants, [src, image.width]].map(([url, width]) => url + ' ' + width + 'w').join(', ');
}

// object-fit:cover can draw a wide photograph much wider than its visible frame.
export function imageAttributes(src: string, slot: string, frameRatio?: number) {
  const image = images[src];
  const srcset = imageSourceSet(src);
  const scale = image && frameRatio ? Math.max(1, image.width / image.height / frameRatio) : 1;
  const sizes = scale === 1 ? slot : slot.replace(
    /\([^()]*:[^()]*\)|([\d.]+)(vw|px|vh)/g,
    (match, number, unit) => number ? +(Number(number) * scale).toFixed(2) + unit : match,
  );
  return { srcset, sizes: srcset ? sizes : undefined, width: image?.width, height: image?.height };
}
