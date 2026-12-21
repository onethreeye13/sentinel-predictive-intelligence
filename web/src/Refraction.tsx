import { useLayoutEffect, useRef } from "react";

// A fixed optical print. Lens phase displaces the underlying spectral field.
// Recompute only when the canvas changes size, never during training or replay.
export function Refraction({ mode }: { mode: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!,
      ctx = el.getContext("2d")!;
    const paint = () => {
      const scale = Math.min(devicePixelRatio, 2),
        w = (el.width = Math.ceil(el.clientWidth * scale)),
        h = (el.height = Math.ceil(el.clientHeight * scale));
      if (!w || !h) return;
      const img = ctx.createImageData(w, h),
        p = img.data;
      const palette = [
        [242, 246, 245],
        [195, 227, 237],
        [120, 186, 244],
        [48, 111, 243],
        [16, 51, 167],
        [8, 29, 83],
        [26, 80, 190],
        [134, 199, 255],
        [249, 251, 235],
        [255, 192, 122],
        [255, 97, 39],
        [255, 151, 100],
        [252, 225, 189],
        [241, 246, 241],
        [152, 212, 254],
        [50, 118, 255],
      ];
      const pitch = scale * (mode === 1 ? 9 : mode === 2 ? 8 : 12);
      const lens = (i: number) => {
        const a = (i % pitch) / pitch;
        return [
          Math.sin((a - 0.5) * 2.65),
          32 * Math.exp(-((a - 0.1) ** 2) * 230) -
            31 * Math.exp(-((a - 0.88) ** 2) * 70) +
            7 * Math.cos(a * 6.28),
        ];
      };
      const xs = Array.from({ length: w }, (_, i) => lens(i)),
        ys = Array.from({ length: h }, (_, i) => lens(i));
      let seed = 91;
      for (let i = 0; i < w; i++) {
        const u = i / w,
          a = xs[i],
          x = u + (mode === 2 ? 0 : a[0] * 0.014);
        const curve = 1.34 - 1.25 * x + 0.42 * Math.sin(8.7 * x - 3.3);
        const opacity = Math.min(1, Math.max(0, (u - 0.29) * 3.3));
        for (let j = 0; j < h; j++) {
          const b = ys[j],
            y = j / h + (mode === 0 ? 0 : b[0] * 0.071);
          const intensity =
            mode === 2 ? b[1] : mode === 1 ? (a[1] + b[1]) * 0.69 : a[1];
          let t =
            5.1 +
            (y - curve) * 5.25 +
            (mode === 0 ? 1.25 * a[0] : 0) +
            1.25 * Math.cos(13 * x + y * 1.3);
          t = Math.max(0, Math.min(14.999, t));
          const k = Math.floor(t),
            r = t - k;
          seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
          const grain = (seed / 4294967296 - 0.5) * 13;
          const q = (j * w + i) * 4;
          for (let c = 0; c < 3; c++) {
            const bg = palette[0][c];
            p[q + c] =
              bg +
              grain +
              opacity *
                (palette[k][c] * (1 - r) +
                  palette[k + 1][c] * r +
                  intensity -
                  bg);
          }
          p[q + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    };
    const ro = new ResizeObserver(paint);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);
  return <canvas ref={ref} aria-hidden="true" className="optics" />;
}
