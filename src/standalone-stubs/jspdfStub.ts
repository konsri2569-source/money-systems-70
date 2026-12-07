function loadJsPdfScript(): Promise<void> {
  const src = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js';
  const existing = document.querySelector(`script[src="${src}"]`);
  if (existing) {
    return new Promise((resolve, reject) => {
      if ((existing as HTMLScriptElement).dataset.loaded === '1') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('โหลด jsPDF ไม่สำเร็จ')), { once: true });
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
    s.onerror = () => reject(new Error('ไม่สามารถโหลด jsPDF จาก CDN ได้'));
    document.head.appendChild(s);
  });
}

export async function createJsPdfInstance(opts: Record<string, unknown>) {
  const w = window as unknown as { jspdf?: { jsPDF: new (o: Record<string, unknown>) => unknown } };
  if (!w.jspdf?.jsPDF) {
    await loadJsPdfScript();
  }
  if (!w.jspdf?.jsPDF) {
    throw new Error('ไม่พบ jsPDF กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต');
  }
  return new w.jspdf.jsPDF(opts);
}

export class jsPDF {
  constructor(_opts?: Record<string, unknown>) {
    throw new Error('Use createJsPdfInstance');
  }
}
