// Small inline icons (no icon font to download).
type P = { className?: string };
const base = (path: JSX.Element, cls = "h-5 w-5") => (p: P) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={p.className ?? cls}>{path}</svg>
);
export const Bolt = base(<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" />);
export const Plug = base(<><path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0V8zM12 18v4" /></>);
export const Sun = base(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>);
export const Chart = base(<><path d="M3 3v18h18" /><path d="M7 15l4-4 3 3 5-6" /></>);
export const Doc = base(<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></>);
export const Check = base(<path d="M20 6 9 17l-5-5" />);
export const Info = base(<><circle cx="12" cy="12" r="9" /><path d="M12 16v-4M12 8h.01" /></>);
export const Warn = base(<><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>);
export const Arrow = base(<path d="M5 12h14M13 6l6 6-6 6" />);
export const Menu = base(<path d="M4 6h16M4 12h16M4 18h16" />);
export const Close = base(<path d="M6 6l12 12M18 6 6 18" />);
export const External = base(<><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>, "h-4 w-4");
export const MapPin = base(<><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" /><circle cx="12" cy="9" r="2.5" /></>);
