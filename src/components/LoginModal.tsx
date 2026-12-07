import React, { useEffect, useMemo, useState } from 'react';
import {
  Database,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { alertError, toastSuccess } from '../utils/formatters';

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  initialRole?: 'admin' | 'staff';
}

export const LoginModal: React.FC<LoginModalProps> = ({
  open,
  onClose,
  onSuccess,
  initialRole = 'admin',
}) => {
  const {
    db,
    spreadsheetId,
    loginAppUser,
    connectGoogleWorkspace,
    isGoogleConnected,
    pullFromGoogleSheets,
    syncUsersWithSheet,
  } = useApp();

  const [roleTab, setRoleTab] = useState<'admin' | 'staff'>(initialRole);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetIdInput, setSheetIdInput] = useState(spreadsheetId);
  const [showSheetBox, setShowSheetBox] = useState(false);

  const staffUsersCount = useMemo(
    () => db.users.filter((u) => u.role === 'staff' && u.active).length,
    [db.users]
  );


  useEffect(() => {
    if (!open) return;
    setRoleTab(initialRole);
    setUsername(initialRole === 'admin' ? 'admin' : '');
    setPassword('');
    setShowPw(false);
    setSheetIdInput(spreadsheetId);
  }, [open, initialRole, spreadsheetId]);

  const handleSwitchRole = (nextRole: 'admin' | 'staff') => {
    setRoleTab(nextRole);
    setUsername(nextRole === 'admin' ? 'admin' : '');
    setPassword('');
    setShowPw(false);
  };

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const user = await loginAppUser(username, password, roleTab);
      setPassword('');
      toastSuccess(
        'เข้าสู่ระบบสำเร็จ',
        `${user.name} (${user.role === 'admin' ? 'แอดมิน / ผู้ดูแลระบบ' : 'ผู้ใช้ / เจ้าหน้าที่'})`
      );
      onClose();
      onSuccess?.();
    } catch (err: any) {
      alertError(err.message || 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handlePullUsersFromSheet = async () => {
    setSheetBusy(true);
    try {
      const count = await syncUsersWithSheet('pull', sheetIdInput);
      toastSuccess('ดึงข้อมูลผู้ใช้และรหัสจากชีตไอดีสำเร็จ', `พบผู้ใช้งาน ${count} บัญชีในแท็บ FIN_Users`);
    } catch (err: any) {
      alertError(err.message || 'ไม่สามารถดึงข้อมูลจากชีตไอดีได้');
    } finally {
      setSheetBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setBusy(true);
    try {
      await connectGoogleWorkspace();
      toastSuccess('เชื่อมต่อบัญชี Google สำเร็จ', 'สามารถอ่านและซิงก์ข้อมูลกับชีตไอดีได้แล้ว');
      try {
        await pullFromGoogleSheets(sheetIdInput || undefined);
      } catch {
        // User may configure a new sheet ID afterward
      }
    } catch (err: any) {
      alertError(err.message || 'ไม่สามารถเชื่อมต่อบัญชี Google ได้');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {roleTab === 'admin' ? 'เข้าสู่ระบบแอดมิน' : 'เข้าสู่ระบบผู้ใช้ / เจ้าหน้าที่'}
            </h3>
            <p className="text-xs text-slate-500">
              {roleTab === 'admin'
                ? 'สำหรับผู้ดูแลระบบ กำหนดบัญชี/รหัสผ่านเจ้าหน้าที่ และตั้งค่าระบบ'
                : 'ใช้ชื่อผู้ใช้ (User) และรหัสผ่าน (Password) ที่แอดมินกำหนดให้'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Role Switcher Tabs */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => handleSwitchRole('admin')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              roleTab === 'admin'
                ? 'bg-[#14306b] text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>แอดมิน</span>
          </button>
          <button
            type="button"
            onClick={() => handleSwitchRole('staff')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              roleTab === 'staff'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="h-4 w-4 shrink-0" />
            <span>ผู้ใช้ / เจ้าหน้าที่</span>
          </button>
        </div>

        {roleTab === 'staff' && staffUsersCount === 0 && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            ยังไม่มีบัญชีผู้ใช้/เจ้าหน้าที่ในระบบขณะนี้ — ให้แอดมินเข้าสู่ระบบเพื่อสร้าง User &amp; Password ในเมนู{' '}
            <strong>ตั้งค่าระบบ &gt; ผู้ใช้งานและสิทธิ์</strong> หรือกดดึงข้อมูลจากชีตไอดีด้านล่าง
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {roleTab === 'admin' ? 'ชื่อผู้ใช้แอดมิน (User)' : 'ชื่อผู้ใช้เจ้าหน้าที่ (User)'}
            </label>
            <div className="relative">
              <UserIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                placeholder={roleTab === 'admin' ? 'admin' : 'กรอก User ที่แอดมินกำหนดให้'}
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-[#14306b] focus:outline-none focus:ring-1 focus:ring-[#14306b]"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">รหัสผ่าน (Password)</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                placeholder={
                  roleTab === 'admin'
                    ? 'รหัสผ่านแอดมิน'
                    : 'กรอก Password ที่แอดมินกำหนดให้'
                }
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-9 text-sm text-slate-900 focus:border-[#14306b] focus:outline-none focus:ring-1 focus:ring-[#14306b]"
                required
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
                aria-label={showPw ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setShowSheetBox((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#14306b] hover:underline"
            >
              <Database className="h-3.5 w-3.5" />
              {showSheetBox ? 'ซ่อนชีตไอดี' : 'ตรวจสอบ/ดึงรหัสจากชีตไอดี'}
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={busy}
                className={`rounded-lg px-5 py-2 text-sm font-medium text-white disabled:opacity-50 whitespace-nowrap shrink-0 ${
                  roleTab === 'admin'
                    ? 'bg-[#14306b] hover:bg-[#1d428e]'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {busy
                  ? 'กำลังตรวจสอบ...'
                  : roleTab === 'admin'
                  ? 'เข้าสู่ระบบแอดมิน'
                  : 'เข้าสู่ระบบเจ้าหน้าที่'}
              </button>
            </div>
          </div>
        </form>

        {showSheetBox && (
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
            <label className="block text-[11px] font-medium text-slate-700">
              ชีตไอดี (Google Sheet ID) ที่เก็บบัญชีผู้ใช้ (FIN_Users)
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={sheetIdInput}
                onChange={(e) => setSheetIdInput(e.target.value)}
                placeholder="วาง Google Sheet ID หรือ URL..."
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono-num"
              />
              <button
                type="button"
                disabled={sheetBusy || !isGoogleConnected}
                onClick={handlePullUsersFromSheet}
                className="inline-flex items-center gap-1 rounded-lg bg-[#14306b] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1d428e] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${sheetBusy ? 'animate-spin' : ''}`} />
                ดึงรหัส
              </button>
            </div>
            {!isGoogleConnected && (
              <p className="text-[11px] text-amber-700">
                กรุณากด Sign in with Google ด้านล่างก่อนดึงข้อมูลบัญชีจากชีตไอดี
              </p>
            )}
          </div>
        )}

        <div className="mt-5 border-t border-slate-200 pt-4">
          <p className="mb-2.5 text-xs text-slate-500">
            เชื่อมต่อ Google Workspace เพื่อซิงก์บัญชีผู้ใช้ รหัสผ่าน (FIN_Users) และข้อมูลกับชีตไอดีของคุณ
          </p>
          {!isGoogleConnected ? (
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={busy}
              className="gsi-material-button w-full"
            >
              <div className="gsi-material-button-state" />
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {busy ? 'กำลังเชื่อมต่อ...' : 'Sign in with Google'}
                </span>
              </div>
            </button>
          ) : (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              เชื่อมต่อบัญชี Google Sheets &amp; Drive แล้ว (ชีตไอดี: <span className="font-mono-num">{spreadsheetId}</span>)
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
