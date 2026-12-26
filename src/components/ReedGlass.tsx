"use client";

import { useEffect, useRef, useState } from "react";

export interface ReedGlassLabels {
  solstice: string;
  forest: string;
  azure: string;
  next: string;
  optics: string;
}

export const defaultLabels: ReedGlassLabels = {
  solstice: "하지",
  forest: "숲",
  azure: "하늘빛",
  next: "다음 프리즘 사진",
  optics: "방사형　/　광학",
};

export const DEFAULT_REED_GLASS_PRINTS = [
  "/smart-quote-ai/images/1470252649378-9c29740c9fa8.webp",
  "/smart-quote-ai/images/1470770841072-f978cf4d019e.webp",
  "/smart-quote-ai/images/1507525428034-b723cf961d3e.webp",
];

export interface ReedGlassProps {
  labels?: ReedGlassLabels;
  prints?: string[];
  lang?: string;
  paused?: boolean;
  speed?: number;
  className?: string;
}

export default function ReedGlass({
  labels = defaultLabels,
  prints = DEFAULT_REED_GLASS_PRINTS,
  lang = "ko",
  paused = false,
  speed = 1,
  className = "",
}: ReedGlassProps) {
  const titles = [labels.solstice, labels.forest, labels.azure];
  const [photo, select] = useState(0);
  const pointer = useRef<number | null>(null);
  const center = useRef(0.56);
  const ref = useRef<HTMLCanvasElement>(null);
  const start = useRef(0);
  const moved = useRef(false);

  const safeIndex = photo % Math.max(1, prints.length);
  const activePrint = prints[safeIndex] ?? DEFAULT_REED_GLASS_PRINTS[0];

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const pane = document.createElement("canvas");
    const art = pane.getContext("2d");
    if (!art) return;

    let frame = 0;
    let last = 0;
    let visible = false;
    let ready = false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const img = new Image();
    img.decoding = "async";

    function paint(now: number) {
      frame = 0;
      if (!canvas || !ctx || !visible || !ready || document.hidden) return;
      const still = paused || reduced.matches;
      if (!still) frame = requestAnimationFrame(paint);
      if (last && now - last < 32) return;
      const dt = last ? Math.min(0.068, (now - last) / 1000) : 0;
      last = now;
      const target =
        pointer.current ??
        (paused
          ? center.current
          : still
          ? 0.5
          : 0.52 + 0.23 * Math.sin(now * 0.00076 * speed));
      center.current +=
        (target - center.current) * (still ? 1 : 1 - Math.exp(-10 * dt));

      const w = canvas.width;
      const h = canvas.height;

      // A circular stack of nested prisms samples alternating angles of the print.
      const cx = w * (0.5 + 0.26 * center.current);
      const cy = h * 0.49;
      const radius = Math.min(w * 0.33, h * 0.405);

      ctx.drawImage(pane, 0, 0);
      for (let i = 0; i < 12; i++) {
        const r = radius * (1 - i * 0.069);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.clip();
        const rotation =
          ((0.08 + center.current * 1.6) * (i % 2 ? 1 : -1) * (12 - i)) / 12;
        ctx.rotate(rotation);
        const zoom = 1.09 + (12 - i) * 0.044;
        ctx.scale(zoom, zoom);
        ctx.drawImage(pane, -cx, -cy);
        ctx.restore();

        const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
        g.addColorStop(0, "#fff");
        g.addColorStop(0.32, "#ffffff11");
        g.addColorStop(0.76, "#14102b42");
        g.addColorStop(1, "#b5fffd");
        ctx.strokeStyle = g;
        ctx.lineWidth = Math.max(1.2, r * 0.012);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function resize() {
      if (!canvas || !art || !visible || !img.naturalWidth) return;
      const scale = Math.min(
        2,
        1100 / Math.max(1, canvas.clientWidth, canvas.clientHeight)
      );
      const w = (canvas.width = pane.width =
        Math.max(1, Math.round(canvas.clientWidth * scale)));
      const h = (canvas.height = pane.height =
        Math.max(1, Math.round(canvas.clientHeight * scale)));
      const zoom = Math.max(w / img.width, h / img.height);
      art.drawImage(
        img,
        (w - img.width * zoom) / 2,
        (h - img.height * zoom) / 2,
        img.width * zoom,
        img.height * zoom
      );
      art.fillStyle = "#09172150";
      art.fillRect(0, 0, w, h);

      ready = true;
      refresh();
    }

    function refresh() {
      cancelAnimationFrame(frame);
      last = 0;
      paint(performance.now());
    }

    img.onload = resize;
    img.src = activePrint;

    const ro = new ResizeObserver(resize);
    const io = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (visible) resize();
      else cancelAnimationFrame(frame);
    });
    io.observe(canvas);
    ro.observe(canvas);
    canvas.addEventListener("reveal", refresh);
    document.addEventListener("visibilitychange", refresh);
    reduced.addEventListener("change", refresh);

    return () => {
      img.onload = null;
      cancelAnimationFrame(frame);
      io.disconnect();
      ro.disconnect();
      canvas.removeEventListener("reveal", refresh);
      document.removeEventListener("visibilitychange", refresh);
      reduced.removeEventListener("change", refresh);
    };
  }, [activePrint, paused, speed]);

  function point(pos: number | null) {
    pointer.current = pos;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      ref.current?.dispatchEvent(new Event("reveal"));
    }
  }

  return (
    <div
      className={`fg-reedglass${className ? ` ${className}` : ""}`}
      lang={lang}
    >
      <button
        type="button"
        aria-label={`${labels.next}, ${titles[safeIndex]}`}
        onPointerDown={(e) => {
          start.current = e.clientX;
          moved.current = false;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          if (e.buttons && Math.abs(e.clientX - start.current) > 6) {
            moved.current = true;
          }
          point(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
        }}
        onPointerLeave={() => point(null)}
        onPointerCancel={() => point(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            const nextPos = Math.max(0, (pointer.current ?? center.current) - 0.12);
            point(nextPos);
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
              center.current = nextPos;
            }
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            const nextPos = Math.min(1, (pointer.current ?? center.current) + 0.12);
            point(nextPos);
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
              center.current = nextPos;
            }
          }
        }}
        onClick={(e) => {
          if (!e.detail || !moved.current) {
            select((prev) => (prev + 1) % titles.length);
          }
        }}
      >
        <canvas ref={ref} aria-hidden="true" />
        <strong key={safeIndex}>{titles[safeIndex]}</strong>
        <span>{labels.optics}</span>
        <b>
          0{safeIndex + 1} &nbsp; — &nbsp; 0{titles.length}
        </b>
      </button>
    </div>
  );
}
