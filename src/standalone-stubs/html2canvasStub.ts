function loadScriptOnce(src: string): Promise<void> {
  if (typeof document === 'undefined') {
    return Promise.reject(new Error('DOM unavailable'));
  }
  const existing = document.querySelector(`script[src="${src}"]`);
  if (existing) {
    return new Promise((resolve, reject) => {
      if ((existing as HTMLScriptElement).dataset.loaded === '1') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('โหลดไลบรารี PDF ไม่สำเร็จ')), { once: true });
    });
  }
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => {
      s.dataset.loaded = '1';
      resolve();
    };
    s.onerror = () => reject(new Error('ไม่สามารถโหลด html2canvas จาก CDN ได้'));
    document.head.appendChild(s);
  });
}

export default async function html2canvas(el: HTMLElement, opts?: Record<string, unknown>) {
  const w = window as unknown as { html2canvas?: (e: HTMLElement, o?: Record<string, unknown>) => Promise<HTMLCanvasElement> };
  if (!w.html2canvas) {
    await loadScriptOnce('https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js');
  }
  if (!w.html2canvas) {
    throw new Error('ไม่พบ html2canvas กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต');
  }
  return w.html2canvas(el, opts);
}
