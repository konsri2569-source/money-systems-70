export interface GasNetlifyRuntimeConfig {
  mode: 'gas' | 'netlify';
  schoolName: string;
  spreadsheetId: string;
  fy: number;
  gasUrl: string;
  autoUpdateOnLoad: boolean;
  refreshIntervalSec: number;
}

const NETLIFY_URL_OVERRIDE_KEY = 'dms_gas_url_override';

export function getGasRuntimeConfig(): GasNetlifyRuntimeConfig | null {
  if (typeof window === 'undefined') return null;
  const raw = (window as unknown as { __GAS_NETLIFY_RUNTIME__?: GasNetlifyRuntimeConfig | null })
    .__GAS_NETLIFY_RUNTIME__;
  if (!raw || typeof raw !== 'object') return null;

  let overrideUrl = '';
  try {
    overrideUrl = localStorage.getItem(NETLIFY_URL_OVERRIDE_KEY) || '';
  } catch {
    overrideUrl = '';
  }

  return {
    mode: raw.mode === 'netlify' ? 'netlify' : 'gas',
    schoolName: raw.schoolName || '',
    spreadsheetId: raw.spreadsheetId || '',
    fy: Number(raw.fy) || 0,
    gasUrl: (overrideUrl || raw.gasUrl || '').trim(),
    autoUpdateOnLoad: raw.autoUpdateOnLoad !== false,
    refreshIntervalSec: Math.max(0, Number(raw.refreshIntervalSec) || 0),
  };
}

export function setNetlifyGasUrlOverride(url: string): void {
  try {
    if (url.trim()) {
      localStorage.setItem(NETLIFY_URL_OVERRIDE_KEY, url.trim());
    } else {
      localStorage.removeItem(NETLIFY_URL_OVERRIDE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function isGasBridgeAvailable(): boolean {
  const cfg = getGasRuntimeConfig();
  if (!cfg) return false;
  if (cfg.mode === 'gas') {
    const g = (window as unknown as { google?: { script?: { run?: unknown } } }).google;
    return Boolean(g?.script?.run);
  }
  return Boolean(cfg.gasUrl && /^https?:\/\//i.test(cfg.gasUrl));
}

export async function callGasBridge<T = unknown>(action: string, ...args: unknown[]): Promise<T> {
  const cfg = getGasRuntimeConfig();
  if (!cfg) {
    throw new Error('ไม่ได้รันในโหมด GAS / Netlify');
  }

  if (cfg.mode === 'gas') {
    const g = (window as unknown as {
      google?: {
        script?: {
          run?: {
            withSuccessHandler: (cb: (res: unknown) => void) => {
              withFailureHandler: (cb: (err: unknown) => void) => Record<string, (...a: unknown[]) => void>;
            };
          };
        };
      };
    }).google;
    const scriptRun = g?.script?.run;
    if (!scriptRun) {
      throw new Error('ไม่พบ google.script.run (กรุณาเปิดผ่านลิงก์ Google Apps Script Web App)');
    }
    return new Promise<T>((resolve, reject) => {
      const runner = scriptRun
        .withSuccessHandler((res) => resolve(res as T))
        .withFailureHandler((err) => {
          const msg =
            err && typeof err === 'object' && 'message' in err
              ? String((err as { message: unknown }).message)
              : String(err || 'GAS Error');
          reject(new Error(msg));
        });
      if (typeof runner[action] !== 'function') {
        reject(new Error(`ไม่พบฟังก์ชัน ${action} ใน Code.gs`));
        return;
      }
      runner[action](...args);
    });
  }

  if (!cfg.gasUrl || !/^https?:\/\//i.test(cfg.gasUrl)) {
    throw new Error('ยังไม่ได้ระบุ GAS Web App Deployment URL สำหรับ Netlify');
  }

  const res = await fetch(cfg.gasUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, args }),
  });
  if (!res.ok) {
    throw new Error(`เชื่อมต่อ GAS ไม่สำเร็จ (HTTP ${res.status})`);
  }
  const json = (await res.json()) as { ok?: boolean; data?: T; error?: string };
  if (!json || !json.ok) {
    throw new Error(json?.error || 'GAS Web App ตอบกลับผิดพลาด');
  }
  return json.data as T;
}

export function blobToBase64Data(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์เป็น Base64 ได้'));
    reader.readAsDataURL(blob);
  });
}
