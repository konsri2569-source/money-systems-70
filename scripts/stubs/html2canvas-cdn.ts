function loadScriptOnce(src: string, checkReady: () => boolean): Promise<void> {
  if (checkReady()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-cdn-lib="${src}"]`) as HTMLScriptElement | null;
    if (existing) {
      if (checkReady()) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('ไม่สามารถโหลดไลบรารีจับภาพ PDF ได้')), { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.setAttribute('data-cdn-lib', src);
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('ไม่สามารถโหลดไลบรารีจับภาพ PDF จากอินเทอร์เน็ตได้'));
    document.head.appendChild(s);
  });
}

export default function html2canvas(...args: any[]): Promise<HTMLCanvasElement> {
  const fn = (window as any).html2canvas;
  if (typeof fn !== 'function') {
    return Promise.reject(new Error('ยังไม่ได้โหลดไลบรารี html2canvas'));
  }
  return fn(...args);
}

(html2canvas as any).__ensureLoaded = () =>
  loadScriptOnce(
    'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js',
    () => typeof (window as any).html2canvas === 'function'
  );
