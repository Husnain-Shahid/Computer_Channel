const presets = {
  thumb: { widths: [96, 192], sizes: '80px' },
  card: { widths: [240, 480, 768], sizes: '(max-width: 767px) 48vw, 320px' },
  detail: { widths: [480, 768, 1280], sizes: '(max-width: 900px) 96vw, 640px' },
};

export function productImage(src: string, variant: keyof typeof presets): React.ImgHTMLAttributes<HTMLImageElement> {
  const base = { src, decoding: 'async' as const };
  // Leave signed, already transformed and third-party images untouched.
  if (!/^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/v\d+\//.test(src) || src.includes('?')) return base;
  const { widths, sizes } = presets[variant];
  const resize = (width: number) => src.replace('/upload/', '/upload/c_limit,w_' + width + '/f_auto/q_auto/');
  return {
    ...base,
    src: resize(widths[1]),
    sizes,
    srcSet: widths.map(w => resize(w) + ' ' + w + 'w').join(', '),
    onError: (event: React.SyntheticEvent<HTMLImageElement>) => {
      const image = event.currentTarget;
      if (!image.hasAttribute('srcset')) return;
      image.removeAttribute('srcset');
      image.src = src;
    },
  };
}
