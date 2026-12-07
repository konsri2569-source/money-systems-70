import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  GasNetlifyOptions,
  generateFullGasCodeGs,
  generateFullWebAppHtml,
  injectRuntimeIntoStandaloneHtml,
} from '../services/gasPackageGenerator';
import { toastSuccess } from '../utils/formatters';

type CodeTabId = 'code' | 'gas_html' | 'netlify_html';

const STORAGE_KEY_GAS_URL = 'dms_netlify_gas_url_v1';
const PREVIEW_CHAR_LIMIT = 40000;

export const GasNetlifyView: React.FC = () => {
  const { db, fy, spreadsheetId } = useApp();

  const [schoolName, setSchoolName] = useState<string>(
    db.settings.schoolName || 'โรงเรียนบ้านคอนศรีบะสะแบง'
  );
  const [sheetIdInput, setSheetIdInput] = useState<string>(spreadsheetId || '');
  const [fyInput, setFyInput] = useState<string>(String(fy || 2570));
  const [gasUrl, setGasUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_GAS_URL) || '';
    } catch {
      return '';
    }
  });
  const [autoUpdateOnLoad, setAutoUpdateOnLoad] = useState<boolean>(true);
  const [refreshIntervalSec, setRefreshIntervalSec] = useState<string>('60');
  const [activeTab, setActiveTab] = useState<CodeTabId>('code');
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [standaloneTemplate, setStandaloneTemplate] = useState<string | null>(null);
  const [isLoadingBundle, setIsLoadingBundle] = useState<boolean>(true);

  const loadStandaloneTemplate = useCallback(async (bustCache = false) => {
    setIsLoadingBundle(true);
    try {
      const res = await fetch(
        bustCache ? `/standalone-app.html?t=${Date.now()}` : '/standalone-app.html'
      );
      if (res.ok) {
        const text = await res.text();
        if (text.includes('gas-runtime-config') || text.includes('<div id="root">')) {
          setStandaloneTemplate(text);
          return;
        }
      }
      setStandaloneTemplate(null);
    } catch {
      setStandaloneTemplate(null);
    } finally {
      setIsLoadingBundle(false);
    }
  }, []);

  useEffect(() => {
    loadStandaloneTemplate(false);
  }, [loadStandaloneTemplate]);

  useEffect(() => {
    if (spreadsheetId && !sheetIdInput) {
      setSheetIdInput(spreadsheetId);
    }
  }, [spreadsheetId, sheetIdInput]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_GAS_URL, gasUrl);
    } catch {
      // ignore storage errors
    }
  }, [gasUrl]);

  const options: GasNetlifyOptions = useMemo(
    () => ({
      schoolName: schoolName.trim() || db.settings.schoolName || 'โรงเรียนบ้านคอนศรีบะสะแบง',
      spreadsheetId: sheetIdInput.trim(),
      fy: Number(fyInput) || fy || 2570,
      gasUrl: gasUrl.trim(),
      autoUpdateOnLoad,
      refreshIntervalSec: Math.max(0, Number(refreshIntervalSec) || 0),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [schoolName, sheetIdInput, fyInput, gasUrl, autoUpdateOnLoad, refreshIntervalSec, db.settings.schoolName, fy, refreshTick]
  );

  const codeGs = useMemo(() => generateFullGasCodeGs(options), [options]);

  const gasIndexHtml = useMemo(() => {
    if (standaloneTemplate) {
      return injectRuntimeIntoStandaloneHtml(standaloneTemplate, 'gas', options);
    }
    return generateFullWebAppHtml('gas', options);
  }, [standaloneTemplate, options]);

  const netlifyIndexHtml = useMemo(() => {
    if (standaloneTemplate) {
      return injectRuntimeIntoStandaloneHtml(standaloneTemplate, 'netlify', options);
    }
    return generateFullWebAppHtml('netlify', options);
  }, [standaloneTemplate, options]);

  const activeContent =
    activeTab === 'code'
      ? codeGs
      : activeTab === 'gas_html'
      ? gasIndexHtml
      : netlifyIndexHtml;

  const activeFilename =
    activeTab === 'code'
      ? 'Code.gs'
      : activeTab === 'gas_html'
      ? 'Index.html'
      : 'index.html';

  const isPreviewTruncated = activeContent.length > PREVIEW_CHAR_LIMIT;
  const previewText = isPreviewTruncated
    ? activeContent.slice(0, PREVIEW_CHAR_LIMIT)
    : activeContent;

  const downloadFile = (filename: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toastSuccess(`ดาวน์โหลด ${filename} แล้ว`);
  };

  const handleCopyCode = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(activeContent);
        toastSuccess(`คัดลอกโค้ดเต็ม ${activeFilename} (${activeContent.length.toLocaleString()} ตัวอักษร) แล้ว`);
        return;
      }
    } catch {
      // Fallback below when Clipboard API is blocked inside iframe
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = activeContent;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(ta);
      if (copied) {
        toastSuccess(`คัดลอกโค้ดเต็ม ${activeFilename} (${activeContent.length.toLocaleString()} ตัวอักษร) แล้ว`);
        return;
      }
    } catch {
      // Ignore and show download guidance
    }
    toastSuccess('ไม่สามารถเข้าถึงคลิปบอร์ดอัตโนมัติ กรุณากดปุ่ม "ดาวน์โหลด" แทน');
  };

  const handleRefreshCode = async () => {
    await loadStandaloneTemplate(true);
    setRefreshTick((t) => t + 1);
    toastSuccess('อัปเดตชุดโค้ดล่าสุดตามพารามิเตอร์เรียบร้อยแล้ว');
  };

  return (
    <div className="space-y-4">
      {/* Top 3 Quick Download Buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => downloadFile('Code.gs', codeGs, 'text/plain')}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 shadow-xs transition-colors hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5 text-slate-600" />
          <span>โหลด Code.gs</span>
        </button>

        <button
          type="button"
          disabled={isLoadingBundle}
          onClick={() => downloadFile('Index.html', gasIndexHtml, 'text/html')}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 shadow-xs transition-colors hover:bg-slate-50 disabled:opacity-60"
        >
          <Download className="h-3.5 w-3.5 text-slate-600" />
          <span>โหลด GAS Index.html (รุ่นเต็ม)</span>
        </button>

        <button
          type="button"
          disabled={isLoadingBundle}
          onClick={() => downloadFile('index.html', netlifyIndexHtml, 'text/html')}
          className="inline-flex items-center gap-2 rounded-lg bg-[#64748b] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#475569] disabled:opacity-60"
        >
          <Download className="h-3.5 w-3.5" />
          <span>โหลด Netlify index.html (รุ่นเต็ม)</span>
        </button>
      </div>

      {/* Green Status Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-3">
        <div className="flex items-center gap-2.5 text-xs text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            <strong className="font-bold">พร้อมใช้งานรุ่นเต็ม 100%:</strong>{' '}
            {standaloneTemplate
              ? 'สร้างชุดโค้ด Index.html (GAS) และ index.html (Netlify) ที่มีหน้าจอ UI เหมือนต้นฉบับทุกประการ ครบทุกโมดูล แผน/งบ ควบคุมการเงิน เอกสารราชการ ประเมิน ผอ. รูปเล่มแผนฯ และเชื่อม Google Sheets ตรง'
              : isLoadingBundle
              ? 'กำลังเตรียมชุดโค้ดฉบับเต็มจากหน้าจอระบบ...'
              : 'สร้างชุดโค้ด Code.gs และ Web App รุ่นเต็มพร้อมใช้งาน'}
          </span>
        </div>
        <button
          type="button"
          onClick={handleRefreshCode}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100/60 shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoadingBundle ? 'animate-spin' : ''}`} />
          <span>อัปเดตชุดโค้ดล่าสุด</span>
        </button>
      </div>

      {/* Yellow Installation Guide Card */}
      <div className="rounded-xl border border-amber-300 bg-amber-50/75 px-4 py-3.5 text-xs text-amber-950">
        <div className="mb-2 flex items-center gap-2 font-bold text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>ขั้นตอนติดตั้งบน Google Apps Script และ Netlify (หน้าจอเหมือนต้นฉบับ 100%)</span>
        </div>
        <ol className="list-decimal space-y-1 pl-6 leading-relaxed">
          <li>
            นำโค้ดจากแท็บ <strong>Code.gs</strong> ไปวางทับโค้ดเดิมในไฟล์{' '}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] text-amber-950">
              รหัส.gs / Code.gs
            </code>{' '}
            แล้วกด <strong>บันทึก (Ctrl+S)</strong>
          </li>
          <li>
            กดเครื่องหมาย <strong>+</strong> ข้างเมนู &ldquo;ไฟล์&rdquo; เลือก <strong>HTML</strong> ตั้งชื่อว่า{' '}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] text-amber-950">
              Index
            </code>{' '}
            หรือ{' '}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] text-amber-950">
              index
            </code>{' '}
            แล้ววางโค้ดฉบับเต็มจากแท็บ <strong>Index.html (GAS Web App รุ่นเต็ม)</strong> จากนั้นกด{' '}
            <strong>บันทึก (Ctrl+S)</strong>
          </li>
          <li>
            เลือกฟังก์ชัน{' '}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] text-amber-950">
              initializeSheets
            </code>{' '}
            แล้วกด <strong>เรียกใช้ (Run)</strong> 1 ครั้งเพื่ออนุญาตสิทธิ์และสร้างชีตหลัก + แท็บรายงานภาษาไทย 21 แท็บ (ไม่ต้องกด Run ที่ doGet โดยตรง)
          </li>
          <li>
            กด <strong>การทำให้ใช้งานได้ (Deploy) &rarr; จัดการการทำให้ใช้งานได้ &rarr; แก้ไข (รูปดินสอ) &rarr; เวอร์ชันใหม่</strong>{' '}
            (กรณีขึ้น Netlify สามารถนำลิงก์ Web App URL มาใส่ด้านล่าง แล้วลากไฟล์{' '}
            <strong>index.html</strong> ที่ดาวน์โหลดไปวางใน Netlify Drop ได้ทันที)
          </li>
        </ol>
      </div>

      {/* Parameter Configuration Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-900">
          <SlidersHorizontal className="h-4 w-4 text-[#14306b]" />
          <span>ตั้งค่าพารามิเตอร์ก่อนสร้างชุดโค้ด (ฝังลงในไฟล์ที่ดาวน์โหลดทันที)</span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">
            <span>ชื่อโรงเรียน</span>
            <input
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="โรงเรียนบ้านคอนศรีบะสะแบง"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-[#14306b] focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">
            <span>Google Spreadsheet ID (สำหรับ Code.gs)</span>
            <input
              type="text"
              value={sheetIdInput}
              onChange={(e) => setSheetIdInput(e.target.value)}
              placeholder="1UrYnSvldGFvLn9kaLunlcsAyESipESSI63qOhEUKGNI"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-normal text-slate-900 focus:border-[#14306b] focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">
            <span>ปีงบประมาณ</span>
            <input
              type="number"
              value={fyInput}
              onChange={(e) => setFyInput(e.target.value)}
              placeholder="2570"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 tabular-nums focus:border-[#14306b] focus:outline-none"
            />
          </label>
        </div>

        <div className="mt-3.5 grid grid-cols-1 items-end gap-4 lg:grid-cols-12">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 lg:col-span-8">
            <span>GAS Web App Deployment URL (สำหรับ Netlify index.html เชื่อมข้อมูลกับ GAS)</span>
            <input
              type="url"
              value={gasUrl}
              onChange={(e) => setGasUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-normal text-slate-900 focus:border-[#14306b] focus:outline-none"
            />
          </label>

          <div className="flex flex-col gap-2 text-xs text-slate-800 lg:col-span-4">
            <label className="inline-flex cursor-pointer items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={autoUpdateOnLoad}
                onChange={(e) => setAutoUpdateOnLoad(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#14306b] focus:ring-[#14306b]"
              />
              <span>อัปเดตข้อมูลอัตโนมัติทุกครั้งเมื่อรัน (Auto-Update on Load)</span>
            </label>

            <div className="flex flex-wrap items-center gap-2 text-slate-600">
              <span>รีเฟรชซ้ำทุก</span>
              <input
                type="number"
                min={0}
                value={refreshIntervalSec}
                onChange={(e) => setRefreshIntervalSec(e.target.value)}
                className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-center text-xs font-semibold text-slate-900 tabular-nums focus:border-[#14306b] focus:outline-none"
              />
              <span>วินาที (0 = เฉพาะตอนเปิด)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Code Viewer Card */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/60 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <Code2 className="mr-1 h-4 w-4 text-slate-500" />
            <button
              type="button"
              onClick={() => setActiveTab('code')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'code'
                  ? 'bg-[#0f2454] text-white'
                  : 'text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              Code.gs (Google Apps Script)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('gas_html')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'gas_html'
                  ? 'bg-[#0f2454] text-white'
                  : 'text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              Index.html (GAS Web App รุ่นเต็ม)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('netlify_html')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'netlify_html'
                  ? 'bg-[#0f2454] text-white'
                  : 'text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              index.html (Netlify รุ่นเต็ม)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>คัดลอกโค้ดเต็ม</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  activeFilename,
                  activeContent,
                  activeTab === 'code' ? 'text/plain' : 'text/html'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f2454] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#19377a]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>ดาวน์โหลด {activeFilename}</span>
            </button>
          </div>
        </div>

        {isPreviewTruncated && (
          <div className="flex items-center justify-between bg-slate-800 px-4 py-2 text-[11px] text-amber-300 border-b border-slate-700">
            <span>
              แสดงตัวอย่าง {PREVIEW_CHAR_LIMIT.toLocaleString()} ตัวอักษรแรก (ไฟล์ฉบับเต็ม {(activeContent.length / 1024).toFixed(1)} KB / {activeContent.length.toLocaleString()} ตัวอักษร — ห้ามคัดลอกในกรอบนี้ ให้กดปุ่ม &ldquo;คัดลอกโค้ดเต็ม&rdquo; หรือ &ldquo;ดาวน์โหลด&rdquo; เพื่อรับโค้ดครบ 100%)
            </span>
          </div>
        )}

        <div className="max-h-[540px] overflow-auto bg-[#0f172a] p-4 font-mono text-xs leading-relaxed text-slate-100">
          <pre className="whitespace-pre-wrap break-all">{previewText}</pre>
        </div>
      </div>
    </div>
  );
};
