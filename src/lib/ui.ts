import type { Status } from "./memory";

/** color for strength 0..1, null = never answered */
export function strengthColor(s: number | null): string {
  if (s === null) return "#ddd3c3";
  // vermilion (0) -> gold (0.5) -> matcha (0.8+)
  const stops: [number, [number, number, number]][] = [
    [0, [198, 63, 40]],
    [0.5, [214, 160, 52]],
    [0.8, [104, 150, 78]],
    [1, [66, 120, 70]],
  ];
  let i = 0;
  while (i < stops.length - 2 && s > stops[i + 1][0]) i++;
  const [a, ca] = stops[i];
  const [b, cb] = stops[i + 1];
  const t = Math.min(1, Math.max(0, (s - a) / (b - a)));
  const c = ca.map((v, j) => Math.round(v + (cb[j] - v) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

export const STATUS_COLOR: Record<Status, string> = {
  new: "#b9ad9b",
  due: "#c63f28",
  learning: "#c2902a",
  mastered: "#5b8746",
};

export function pct(v: number | null): string {
  return v === null ? "—" : `${Math.round(v * 100)}%`;
}

export function fmtDays(d: number): string {
  if (d < 1 / 24) return `${Math.max(1, Math.round(d * 24 * 60))} นาที`;
  if (d < 1) return `${Math.round(d * 24)} ชม.`;
  if (d < 60) return `${d < 10 ? d.toFixed(1).replace(/\.0$/, "") : Math.round(d)} วัน`;
  return `${Math.round(d / 30)} เดือน`;
}

export function fmtDate(ms: number): string {
  return new Date(ms).toLocaleString("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const TAG_COLORS = ["#26456d", "#c63f28", "#5b8746", "#c2902a", "#7a4a8c", "#2f7f86", "#8a5a3c", "#4b5563"];
