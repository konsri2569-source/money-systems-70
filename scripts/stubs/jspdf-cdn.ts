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
      existing.addEventListener('error', () => reject(new Error('ไม่สามารถโหลดไลบรารีสร้าง PDF ได้')), { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.setAttribute('data-cdn-lib', src);
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('ไม่สามารถโหลดไลบรารีสร้าง PDF จากอินเทอร์เน็ตได้'));
    document.head.appendChild(s);
  });
}

function getJsPdfCtor(): any {
  const w = window as any;
  return w.jspdf?.jsPDF || w.jsPDF;
}

export function jsPDF(this: any, ...args: any[]) {
  const Ctor = getJsPdfCtor();
  if (!Ctor) {
    throw new Error('ยังไม่ได้โหลดไลบรารี jsPDF');
  }
  return new Ctor(...args);
}

(jsPDF as any).__ensureLoaded = () =>
  loadScriptOnce(
    'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js',
    () => Boolean(getJsPdfCtor())
  );
