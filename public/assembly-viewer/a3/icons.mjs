const shapes = {
  cube: "M12 2 3 7l9 5 9-5-9-5Zm-9 5v10l9 5 9-5V7m-9 5v10M7.5 4.5l9 5",
  info: "M12 11v5m0-9v.1M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  reset: "M3 11a9 9 0 1 1 2.4 7M3 4v7h7",
  plus: "M4 12h16M12 4v16",
  minus: "M4 12h16",
  x: "M5 5l14 14m0-14L5 19",
  fit: "M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M9 12a3 3 0 0 0 6 0 3 3 0 0 0-6 0",
  layers: "M2 7l10-5 10 5-10 5-10-5Zm0 5 10 5 10-5M2 17l10 5 10-5",
  hide: "M3 3l18 18M9.8 5.3A11.55 11.55 0 0 1 12 5c6 0 10 7 10 7s-.9 1.6-2.7 3.4M6.5 6.7A18 18 0 0 0 2 12s4 7 10 7c1.9 0 3.6-.6 5-1.4M9 10a3.3 3.3 0 0 0 5 5",
  show: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  search: "M18 10.5a7.5 7.5 0 1 0-15 0 7.5 7.5 0 1 0 15 0ZM16 16l5 5",
  body: "M4 10l2-5h12l2 5m-16 0-2 2v5h20v-5l-2-2ZM4 17v2h2v-2m12 0v2h2v-2M5 14h2m10 0h2",
  hood: "M2 17h2m4 0h8m4 0h2l-1-5-5-1-3-4H8l-3 4-3 1v5Zm5 0a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm12 0a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM16 11l5-6",
  door: "M3 11l6-7h11v16H3v-9Zm0 0h17m-6 4h3",
  engine:
    "M3 10h3V8h3l2-2h6v3h2v2h3v7h-3v-2h-2v3H9l-3-3v-2H3m0-6v8M10 3h7m-4 0v3",
  drive:
    "M3 5v14m18-14v14M3 12h5m8 0h5m-13 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0ZM12 3v5m0 8v5",
  brakes:
    "M21 13a9 9 0 1 1-10-10m4 0a9 9 0 0 1 6 6h-5l-2-2 1-4Zm-6 9a3 3 0 1 0 6 0 3 3 0 0 0-6 0ZM6 10v.1M9 17v.1M16 16v.1",
  wheels:
    "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM18.5 12a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM12 12V6m0 6 5 3m-5-3-5 3",
  susp: "M12 2v3m0 14v3m-5-17h10M7 19h10M8 5l8 3-8 2 8 3-8 2 8 3",
  elec: "M2 6h20v14H2V6Zm3 0V4h3v2m8 0V4h3v2M5 13h5m-2.5-2.5v5M15 13h4",
  cool: "M9 4a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0V4Zm3 4v9m6-11h3m-3 4h2",
  fuel: "M3 21h12m-10 0V4a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v17M5 10h9m0 3h2a2 2 0 0 1 2 2v2a1.5 1.5 0 0 0 3 0V8l-4-4",
  inside:
    "M10 4a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM5 9l2 8h12l1 3H6L3 10Zm3-1 2 6h7v3",
  exhaust: "M2 9h5m10 0h5M7 6h10v6H7zM5 17h14m-11 3h8",
  structure: "M5 3v18m14-18v18M5 6h14M5 18h14M6 6l12 12m0-12L6 18",
  play: "M6 4l14 8-14 8Z",
  pause: "M8 4v16m8-16v16",
  hatch: "M3 17h18V9L10 4l-7 6v7Zm0-6h13m1-5 5-3M5 17v3m13-3v3",
  up: "M6 14l6-6 6 6",
  reveal: "M4 4h16v16H4Zm4 4h8v8H8Zm4-6v20",
};
export const icon = (k) =>
  '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  shapes[k] +
  '"/></svg>';
