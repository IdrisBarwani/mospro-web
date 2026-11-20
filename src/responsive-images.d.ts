declare module 'virtual:mospro-responsive-images' {
  const images: Record<string, { width: number; height: number; variants: [string, number][] }>;
  export default images;
}
