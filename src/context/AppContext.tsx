import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ActionPlanBook,
  ADMIN_PERMISSIONS,
  AppUser,
  BankAccount,
  BudgetDoc,
  BudgetPlan,
  BudgetRequest,
  DEFAULT_DIRECTOR_INDICATORS,
  DEFAULT_SHEET_ID,
  DEFAULT_STAFF_PERMISSIONS,
  DEFAULT_STAFF_POSITIONS_PART1,
  DirectorEvalIndicator,
  FUNDS,
  FundType,
  LOAN_PURPOSES,
  Loan,
  LoanReturn,
  Part1SchoolSurvey,
  PdfArchiveRecord,
  ProjectReport,
  RATE_LABELS,
  ReceiptControlEntry,
  ReceiptRequisition,
  SchoolAssets,
  SchoolSettings,
  SubsidyRecord,
  Transaction,
  UserPermissions,
} from '../types/finance';
import {
  classifyDocDirection,
  confirmAction,
  fmt,
  fyOf,
  normalizeTransactionAccounting,
  numRound,
  todayISO,
} from '../utils/formatters';
import {
  getAccessToken,
  googleSignIn,
  initAuth,
  logoutGoogle,
} from '../services/googleAuth';
import {
  appendSheetRow,
  createDriveRootFolder,
  createNewSchoolSpreadsheet,
  deleteDriveFile,
  ensureSpreadsheetStructure,
  extractDriveId,
  extractSpreadsheetId,
  getDriveFolderName,
  loadAllFromGoogleSheets,
  loadUsersFromGoogleSheet,
  SheetDatabaseSnapshot,
  syncSnapshotToGoogleSheets,
  syncUsersToGoogleSheet,
  uploadFileToDriveFolder,
  writeSheetRows,
} from '../services/googleSheetsDb';
import { hashPassword, verifyPassword } from '../utils/authCrypto';
import {
  blobToBase64Data,
  callGasBridge,
  getGasRuntimeConfig,
  isGasBridgeAvailable,
} from '../services/gasRuntimeBridge';
import {
  getPrimaryFundId,
  isLegacy16FundSet,
  sanitizeHexColor,
} from '../utils/fundMapping';

const LOCAL_STORAGE_DATA_KEY = 'dms_school_finance_state_v1';
const LOCAL_STORAGE_SHEET_ID_KEY = 'dms_school_sheet_id_v1';
const LOCAL_STORAGE_SIGNATURES_KEY = 'dms_include_signatures_v1';

const COUNTED_STATUSES: Array<BudgetRequest['status']> = ['อนุมัติแล้ว', 'จ่ายเงินแล้ว'];

function createDefaultSnapshot(): SheetDatabaseSnapshot {
  const currentFy = fyOf(todayISO());
  return {
    funds: FUNDS,
    transactions: [],
    settings: {
      schoolName: 'โรงเรียนตัวอย่าง',
      affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาระยอง เขต 2',
      district: '',
      province: '',
      schoolCode: '',
      schoolSize: 'small',
      director: '',
      financeName: '',
      driveFolderId: '',
      sentMarkers: {},
    },
    assets: {},
    allocDocs: {},
    loans: [],
    loanRets: [],
    reports: [],
    plans: [],
    requests: [],
    subsidies: [],
    banks: [],
    users: [
      {
        username: 'admin',
        name: 'ผู้ดูแลระบบ',
        role: 'admin',
        active: true,
        pw: '1939',
        permissions: ADMIN_PERMISSIONS,
      },
    ],
    receipts: [],
    receiptReqs: [],
    directorEval: DEFAULT_DIRECTOR_INDICATORS,
    pdfArchive: [],
    part1Survey: {
      fy: currentFy,
      round1SurveyDate: `${currentFy - 544}-11-10`,
      round2SurveyDate: `${currentFy - 543}-06-10`,
      hasAccountingRoom: ['มี', 'มี'],
      hasSafeBox: ['มี', 'มี'],
      hasFinanceSign: ['มี', 'มี'],
      staffCounts: DEFAULT_STAFF_POSITIONS_PART1.map((position, idx) => ({
        no: idx + 1,
        position,
        round1: 0,
        round2: 0,
      })),
    },
    actionPlanBooks: {},
  };
}

export interface DashboardFundRow extends FundType {
  open: number;
  rec: number;
  pay: number;
  loan: number;
  loanRet: number;
  setl: number;
  debtor: number;
  cash: number;
  bank: number;
  depo: number;
  bal: number;
}

export interface DailyReportData {
  date: string;
  rows: Array<{ id: string; name: string; group: string; cash: number; bank: number; depo: number }>;
  school: string;
  affiliation: string;
  district: string;
  province: string;
  director: string;
  financeName: string;
  logo: string;
  sigDirector: string;
  sigFinance: string;
  banks: Array<BankAccount & { bal: number }>;
  unassigned: number;
  limit: number;
  incomeCash: number;
  overLimit: boolean;
  hasMove: boolean;
  loans: Array<{ no: string; borrower: string; fund: string; out: number; due: string }>;
}

export interface AppContextValue {
  // Navigation & Fiscal Year
  fy: number;
  setFy: (fy: number) => void;
  availableYears: number[];
  navRequest: { route: UserPermissions['menus'][number]; subTab?: string; nonce: number } | null;
  requestNavigate: (route: UserPermissions['menus'][number], subTab?: string) => void;
  clearNavRequest: () => void;

  // Google Workspace Auth & Sync
  googleUser: User | null;
  googleToken: string | null;
  isGoogleConnected: boolean;
  gasBridgeMode: 'gas' | 'netlify' | null;
  isSyncing: boolean;
  spreadsheetId: string;
  lastSyncedAt: string | null;
  connectGoogleWorkspace: () => Promise<void>;
  disconnectGoogleWorkspace: () => Promise<void>;
  pullFromGoogleSheets: (customSheetId?: string) => Promise<void>;
  pushToGoogleSheets: (confirmMsg?: string, customSnap?: SheetDatabaseSnapshot) => Promise<boolean>;
  createAndConnectNewSheet: (schoolName?: string) => Promise<string | null>;
  changeSpreadsheetId: (newId: string) => Promise<void>;

  // App RBAC Authentication
  currentUser: AppUser | null;
  loginAppUser: (username: string, password: string, expectedRole?: 'admin' | 'staff') => Promise<AppUser>;
  logoutAppUser: () => void;
  hasPermission: (perm: keyof Omit<UserPermissions, 'menus'>) => boolean;
  canAccessMenu: (menu: UserPermissions['menus'][number]) => boolean;

  // Data Snapshot & UI Print Preferences
  db: SheetDatabaseSnapshot;
  fundName: (id: string) => string;
  includeSignatures: boolean;
  setIncludeSignatures: (on: boolean) => void;

  // Computed Views
  dashboard: {
    fy: number;
    years: number[];
    rows: DashboardFundRow[];
    months: Array<{ rec: number; pay: number }>;
  };
  getDailyReport: (date: string) => DailyReportData;
  getRegister: (fy: number, fundId: string) => {
    fund: FundType;
    fy: number;
    events: Array<{
      date: string;
      doc: string;
      desc: string;
      open?: boolean;
      amount?: number;
      loc: string;
      rec: number;
      debtor: number;
      voucher: number;
      total: number;
      delta: number;
      o: number;
    }>;
  };
  getVoucherRegister: (fy: number) => Array<{ date: string; doc: string; desc: string; amount: number; fund: string }>;
  getChecks: (fy: number) => {
    alerts: Array<{ level: 'red' | 'amber'; msg: string }>;
    monthly: Array<{ key: string; month: string; due: string; sent: string; state: 'done' | 'late' | 'open' | 'future' }>;
    annual: Array<{ key: string; label: string; due: string; sent: string; state: 'done' | 'late' | 'open' }>;
  };
  nextDocNo: (prefix: string, date: string) => string;

  // Domain Mutations (persist locally and sync to Google Sheets with confirmation when connected)
  addTransaction: (tx: {
    date: string;
    fund: string;
    doc: string;
    desc: string;
    rec: number;
    pay: number;
    loc: 'cash' | 'bank' | 'depo';
    bank: string;
    kind: 'normal' | 'open';
    refLink?: string;
    reqId?: string;
  }) => Promise<void>;
  updateTransaction: (
    id: string,
    tx: {
      date: string;
      fund: string;
      doc: string;
      desc: string;
      rec: number;
      pay: number;
      loc: 'cash' | 'bank' | 'depo';
      bank: string;
      kind: 'normal' | 'open';
      refLink?: string;
    }
  ) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  getClosingBalancesForFy: (
    prevFy: number
  ) => Array<{ fund: string; cash: number; bank: number; depo: number; bankId: string }>;
  saveOpeningBalances: (
    targetFy: number,
    payload: {
      date: string;
      doc: string;
      rows: Array<{ fund: string; cash: number; bank: number; depo: number; bankId: string }>;
    }
  ) => Promise<number>;

  saveSubsidy: (payload: {
    fy: number;
    level: SubsidyRecord['level'];
    small: boolean;
    rates: Record<string, number>;
    grades: Array<{ name: string; m: number; f: number; count: number; rate: number }>;
  }) => Promise<{ total: number; updated: boolean }>;
  deleteSubsidy: (id: string) => Promise<void>;

  saveBudgetDoc: (fy: number, partial: Partial<BudgetDoc>) => Promise<void>;
  createPlansFromDoc: (fy: number, overridePartial?: Partial<BudgetDoc>) => Promise<number>;
  confirmPlanCheck: (fy: number, total: number, expected: number) => Promise<void>;

  savePlan: (p: { id?: string; fy: number; fund: string; dept: string; project: string; amount: number; note: string }) => Promise<void>;
  deletePlan: (id: string) => Promise<void>;

  saveRequest: (r: { plan: string; date?: string; fund?: string; item: string; amount: number; person: string; refLink: string }) => Promise<void>;
  updateRequest: (id: string, r: { plan: string; date?: string; fund?: string; item: string; amount: number; person: string; refLink: string }) => Promise<void>;
  deleteRequest: (id: string) => Promise<void>;
  setRequestStatus: (id: string, status: BudgetRequest['status']) => Promise<void>;
  payRequest: (id: string, d: { date: string; doc: string; loc: 'cash' | 'bank' | 'depo'; bank: string }) => Promise<void>;
  uploadRefDocument: (file: File, targetFy?: number) => Promise<{ url: string; name: string }>;

  saveReport: (r: Omit<ProjectReport, 'id' | 'date' | 'by' | 'files'>) => Promise<ProjectReport>;
  uploadReportDocument: (reportId: string, file: File) => Promise<void>;
  deleteReportDocument: (reportId: string, fileId: string) => Promise<void>;

  createLoan: (d: {
    date: string;
    due: string;
    fund: string;
    borrower: string;
    purpose: string;
    amount: number;
    loc: 'cash' | 'bank' | 'depo';
    bank: string;
    approved: boolean;
  }) => Promise<string>;
  returnLoan: (d: {
    loanId: string;
    date: string;
    voucherNo: string;
    voucher: number;
    cashNo: string;
    cash: number;
    loc: 'cash' | 'bank' | 'depo';
    bank: string;
  }) => Promise<void>;
  deleteLoan: (id: string) => Promise<void>;
  deleteLoanReturn: (id: string) => Promise<void>;

  markReportSent: (key: string, on: boolean) => Promise<void>;

  saveSettings: (s: Partial<SchoolSettings>) => Promise<void>;
  saveFunds: (funds: FundType[]) => Promise<void>;
  saveAsset: (key: keyof SchoolAssets, dataUrl: string) => Promise<void>;
  saveUser: (u: AppUser) => Promise<void>;
  deleteUser: (username: string) => Promise<void>;
  syncUsersWithSheet: (mode: 'push' | 'pull', customSheetId?: string) => Promise<number>;
  saveBank: (b: Omit<BankAccount, 'id'> & { id?: string }) => Promise<void>;
  saveDriveFolder: (idOrUrl: string) => Promise<string>;
  createAndLinkDriveFolder: (folderName: string) => Promise<{ id: string; name: string }>;

  // Section 4 & Director PA
  savePart1Survey: (survey: Part1SchoolSurvey) => Promise<void>;
  addReceiptEntry: (entry: Omit<ReceiptControlEntry, 'id'>) => Promise<void>;
  deleteReceiptEntry: (id: string) => Promise<void>;
  addReceiptRequisition: (req: Omit<ReceiptRequisition, 'id'>) => Promise<void>;
  saveDirectorEval: (indicators: DirectorEvalIndicator[]) => Promise<void>;
  saveActionPlanBook: (targetFy: number, book: ActionPlanBook) => Promise<void>;
  deleteActionPlanBook: (targetFy: number) => Promise<void>;
  saveThaiReportToSheet: (sheetTitle: string, rows2D: any[][]) => Promise<void>;
  archivePdfReport: (params: {
    reportKey: string;
    reportTitle: string;
    fileName: string;
    pdfBlob: Blob;
    uploadToDrive: boolean;
  }) => Promise<PdfArchiveRecord>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const runtimeCfg = getGasRuntimeConfig();

  const [db, setDb] = useState<SheetDatabaseSnapshot>(() => {
    const def = createDefaultSnapshot();
    if (runtimeCfg?.schoolName) {
      def.settings.schoolName = runtimeCfg.schoolName;
    }
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_DATA_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<SheetDatabaseSnapshot>;
        const parsedFunds = parsed.funds?.length
          ? parsed.funds.map((f) => ({ ...f, color: sanitizeHexColor(f.color, '#64748b') }))
          : def.funds;
        const mergedFunds = isLegacy16FundSet(parsedFunds)
          ? FUNDS
          : [
              ...parsedFunds,
              ...FUNDS.filter((f) => !parsedFunds.some((pf) => pf.id === f.id)),
            ];
        return {
          ...def,
          ...parsed,
          transactions: Array.isArray(parsed.transactions)
            ? parsed.transactions.map((t) => normalizeTransactionAccounting(t))
            : def.transactions,
          funds: mergedFunds,
          users: parsed.users?.length ? parsed.users : def.users,
          directorEval: parsed.directorEval?.length ? parsed.directorEval : def.directorEval,
          settings: { ...def.settings, ...(parsed.settings || {}) },
        };
      }
    } catch {
      // ignore storage errors
    }
    return def;
  });

  const [spreadsheetId, setSpreadsheetId] = useState<string>(() => {
    if (runtimeCfg?.spreadsheetId) return runtimeCfg.spreadsheetId;
    try {
      return localStorage.getItem(LOCAL_STORAGE_SHEET_ID_KEY) || DEFAULT_SHEET_ID;
    } catch {
      return DEFAULT_SHEET_ID;
    }
  });

  const [fy, setFy] = useState<number>(() => (runtimeCfg?.fy ? runtimeCfg.fy : fyOf(todayISO())));
  const [navRequest, setNavRequest] = useState<{
    route: UserPermissions['menus'][number];
    subTab?: string;
    nonce: number;
  } | null>(null);
  const requestNavigate = (route: UserPermissions['menus'][number], subTab?: string) => {
    setNavRequest({ route, subTab, nonce: Date.now() + Math.random() });
  };
  const clearNavRequest = () => setNavRequest(null);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [includeSignatures, setIncludeSignatures] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LOCAL_STORAGE_SIGNATURES_KEY) !== '0';
    } catch {
      return true;
    }
  });

  // Persist domain data locally (note: NO OAuth tokens are ever written to localStorage)
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_DATA_KEY, JSON.stringify(db));
    } catch {
      // ignore quota issues
    }
  }, [db]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_SHEET_ID_KEY, spreadsheetId);
    } catch {
      // ignore
    }
  }, [spreadsheetId]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_SIGNATURES_KEY, includeSignatures ? '1' : '0');
    } catch {
      // ignore
    }
  }, [includeSignatures]);

  // Listen to Firebase Auth state (skipped in standalone GAS/Netlify bridge mode)
  useEffect(() => {
    if (runtimeCfg) return;
    const unsub = initAuth(
      (user, token) => {
        setGoogleUser(user);
        setGoogleToken(token);
      },
      () => {
        setGoogleUser(null);
        setGoogleToken(null);
      }
    );
    return () => unsub();
  }, [runtimeCfg]);

  const gasBridgeReady = isGasBridgeAvailable();
  const isGoogleConnected = Boolean((googleUser && googleToken) || gasBridgeReady);
  const gasBridgeMode: 'gas' | 'netlify' | null = runtimeCfg ? runtimeCfg.mode : null;

  const hasRemoteSync = (): boolean => Boolean(getAccessToken() || googleToken || isGasBridgeAvailable());

  const syncRemoteSnapshot = async (
    snap: SheetDatabaseSnapshot,
    targetSheetId?: string
  ): Promise<void> => {
    const targetId = (targetSheetId || spreadsheetId).trim();
    const token = getAccessToken() || googleToken;
    if (token) {
      await syncSnapshotToGoogleSheets(targetId, token, snap);
      return;
    }
    if (isGasBridgeAvailable()) {
      await callGasBridge('syncFullSnapshot', targetId, snap);
    }
  };

  const updateDb = (updater: (prev: SheetDatabaseSnapshot) => SheetDatabaseSnapshot) => {
    let nextSnapshot!: SheetDatabaseSnapshot;
    setDb((prev) => {
      nextSnapshot = updater(prev);
      return nextSnapshot;
    });
    return nextSnapshot;
  };

  const pushToGoogleSheets = async (
    confirmMsg?: string,
    customSnap?: SheetDatabaseSnapshot
  ): Promise<boolean> => {
    if (!hasRemoteSync()) return false;
    if (confirmMsg) {
      const ok = await confirmAction('ยืนยันการบันทึกข้อมูลลง Google Sheets', confirmMsg, 'ยืนยันบันทึก');
      if (!ok) return false;
    }
    setIsSyncing(true);
    try {
      await syncRemoteSnapshot(customSnap || db);
      setLastSyncedAt(new Date().toLocaleTimeString('th-TH'));
      return true;
    } finally {
      setIsSyncing(false);
    }
  };

  const pullFromGoogleSheets = async (customSheetId?: string) => {
    const token = getAccessToken() || googleToken;
    const useBridge = !token && isGasBridgeAvailable();
    if (!token && !useBridge) {
      throw new Error('กรุณาเชื่อมต่อบัญชี Google ก่อนโหลดข้อมูลจาก Google Sheets');
    }
    const targetId = (customSheetId || spreadsheetId).trim();
    setIsSyncing(true);
    try {
      const remote = token
        ? await loadAllFromGoogleSheets(targetId, token)
        : await callGasBridge<SheetDatabaseSnapshot>('getFullSnapshot', targetId);
      const normTxs = Array.isArray(remote.transactions)
        ? remote.transactions.map((t) => normalizeTransactionAccounting(t))
        : [];
      setDb((prev) => ({
        ...prev,
        ...remote,
        funds: remote.funds?.length ? remote.funds : prev.funds,
        transactions: normTxs,
        directorEval: remote.directorEval?.length ? remote.directorEval : prev.directorEval,
        part1Survey: remote.part1Survey || prev.part1Survey,
        actionPlanBooks:
          remote.actionPlanBooks && Object.keys(remote.actionPlanBooks).length > 0
            ? remote.actionPlanBooks
            : prev.actionPlanBooks || {},
      }));
      if (customSheetId) setSpreadsheetId(targetId);
      setLastSyncedAt(new Date().toLocaleTimeString('th-TH'));
    } finally {
      setIsSyncing(false);
    }
  };

  // Auto-update on load & optional periodic background sync in GAS/Netlify mode
  useEffect(() => {
    if (!runtimeCfg || !isGasBridgeAvailable()) return;
    if (runtimeCfg.autoUpdateOnLoad) {
      pullFromGoogleSheets().catch(() => {});
    }
    if (runtimeCfg.refreshIntervalSec > 0) {
      const timer = window.setInterval(() => {
        pullFromGoogleSheets().catch(() => {});
      }, runtimeCfg.refreshIntervalSec * 1000);
      return () => window.clearInterval(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connectGoogleWorkspace = async () => {
    const { user, accessToken } = await googleSignIn();
    setGoogleUser(user);
    setGoogleToken(accessToken);
  };

  const disconnectGoogleWorkspace = async () => {
    await logoutGoogle();
    setGoogleUser(null);
    setGoogleToken(null);
  };

  const createAndConnectNewSheet = async (schoolName?: string): Promise<string | null> => {
    const token = getAccessToken() || googleToken;
    if (!token) throw new Error('กรุณาเข้าสู่ระบบ Google Workspace ก่อนสร้างไฟล์ Google Sheet');
    const ok = await confirmAction(
      'สร้าง Google Sheet ใหม่สำหรับโรงเรียน',
      `ระบบจะสร้างไฟล์ Google Sheet ใหม่ชื่อ "ระบบบริหารการเงินสถานศึกษา - ${schoolName || db.settings.schoolName}" พร้อมแท็บภาษาไทยและโครงสร้างฐานข้อมูลทั้งหมดใน Google Drive ของคุณ`,
      'สร้าง Google Sheet'
    );
    if (!ok) return null;

    setIsSyncing(true);
    try {
      const created = await createNewSchoolSpreadsheet(schoolName || db.settings.schoolName, token);
      setSpreadsheetId(created.spreadsheetId);
      await syncSnapshotToGoogleSheets(created.spreadsheetId, token, db);
      setLastSyncedAt(new Date().toLocaleTimeString('th-TH'));
      return created.spreadsheetId;
    } finally {
      setIsSyncing(false);
    }
  };

  const changeSpreadsheetId = async (newId: string) => {
    const clean = extractSpreadsheetId(newId);
    if (!clean) throw new Error('กรุณาระบุ Spreadsheet ID');
    if (hasRemoteSync()) {
      const ok = await confirmAction(
        'เปลี่ยนรหัส Google Sheet และเชื่อมต่อ',
        `ระบบจะเชื่อมต่อกับชีต ${clean} และสร้างแท็บที่จำเป็นให้อัตโนมัติ`,
        'เชื่อมต่อชีต'
      );
      if (!ok) return;
      await pullFromGoogleSheets(clean);
    } else {
      setSpreadsheetId(clean);
    }
  };

  /* ---------- RBAC & App Login ---------- */
  const loginAppUser: AppContextValue['loginAppUser'] = async (username, password, expectedRole) => {
    const un = username.trim().toLowerCase();
    if (!un || !password) {
      throw new Error('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');
    }

    let userPool = db.users;
    const token = getAccessToken() || googleToken;
    if (token && spreadsheetId) {
      try {
        const remoteUsers = await loadUsersFromGoogleSheet(spreadsheetId, token);
        if (remoteUsers.length > 0) {
          userPool = remoteUsers;
          setDb((prev) => ({ ...prev, users: remoteUsers }));
        }
      } catch {
        // Fall back to local snapshot if network/sheet read fails
      }
    } else if (isGasBridgeAvailable()) {
      try {
        const remoteUsers = await callGasBridge<AppUser[]>('getUsersFromSheet', spreadsheetId);
        if (Array.isArray(remoteUsers) && remoteUsers.length > 0) {
          userPool = remoteUsers;
          setDb((prev) => ({ ...prev, users: remoteUsers }));
        }
      } catch {
        // Fall back to local snapshot
      }
    }

    const found = userPool.find((u) => u.username.toLowerCase() === un && u.active);
    if (!found) {
      if (expectedRole === 'staff' && !userPool.some((u) => u.role === 'staff' && u.active)) {
        throw new Error('ยังไม่มีบัญชีผู้ใช้/เจ้าหน้าที่ในระบบ กรุณาให้แอดมินสร้างบัญชีและรหัสผ่านให้ก่อน');
      }
      throw new Error('ไม่พบชื่อผู้ใช้งานนี้ หรือบัญชีถูกปิดใช้งาน');
    }

    if (expectedRole === 'admin' && found.role !== 'admin') {
      throw new Error('บัญชีนี้เป็นสิทธิ์ผู้ใช้/เจ้าหน้าที่ กรุณาเข้าสู่ระบบที่แท็บ "ผู้ใช้ / เจ้าหน้าที่"');
    }
    if (expectedRole === 'staff' && found.role !== 'staff') {
      throw new Error('บัญชีนี้เป็นสิทธิ์แอดมิน กรุณาเข้าสู่ระบบที่แท็บ "แอดมิน"');
    }

    const matched = await verifyPassword(password, found.pw);
    if (!matched) {
      throw new Error('รหัสผ่านไม่ถูกต้อง');
    }

    setCurrentUser(found);
    return found;
  };

  const logoutAppUser = () => setCurrentUser(null);

  const hasPermission = (perm: keyof Omit<UserPermissions, 'menus'>): boolean => {
    if (!currentUser) return false;
    if (currentUser.role === 'admin') return true;
    return Boolean(currentUser.permissions?.[perm]);
  };

  const canAccessMenu = (menu: UserPermissions['menus'][number]): boolean => {
    if (menu === 'dash') return true;
    if (!currentUser) return false;
    if (currentUser.role === 'admin') return true;
    return Boolean(currentUser.permissions?.menus?.includes(menu));
  };

  const fundName = (id: string) => db.funds.find((f) => f.id === id)?.name || id;

  const availableYears = useMemo(() => {
    const set = new Set<number>([fyOf(todayISO()), fy]);
    db.transactions.forEach((t) => set.add(t.fy));
    db.plans.forEach((p) => set.add(p.fy));
    db.subsidies.forEach((s) => set.add(s.fy));
    return Array.from(set).sort((a, b) => b - a);
  }, [db.transactions, db.plans, db.subsidies, fy]);

  /* ---------- Dashboard Calculation (Exact parity with Code.gs & ระเบียบฯ 2544) ---------- */
  const dashboard = useMemo(() => {
    const rows: DashboardFundRow[] = db.funds.map((f) => ({
      ...f,
      color: sanitizeHexColor(f.color, '#64748b'),
      open: 0,
      rec: 0,
      pay: 0,
      loan: 0,
      loanRet: 0,
      setl: 0,
      debtor: 0,
      cash: 0,
      bank: 0,
      depo: 0,
      bal: 0,
    }));
    const map: Record<string, DashboardFundRow> = {};
    rows.forEach((r) => {
      map[r.id] = r;
    });

    const months = Array.from({ length: 12 }, () => ({ rec: 0, pay: 0 }));

    db.transactions
      .filter((t) => t.fy === fy && map[t.fund])
      .map((t) => normalizeTransactionAccounting(t))
      .forEach((t) => {
        const r = map[t.fund];
        const delta = t.rec - t.pay;
        if (t.loc === 'cash') r.cash += delta;
        else if (t.loc === 'depo') r.depo += delta;
        else r.bank += delta;

        if (t.kind === 'open') {
          r.open += delta;
          return;
        }
        if (t.kind === 'loan') {
          r.loan += t.pay;
          return;
        }
        if (t.kind === 'loanret') {
          r.loanRet += t.rec;
          return;
        }
        r.rec += t.rec;
        r.pay += t.pay;
        const mIdx = (Number(t.date.slice(5, 7)) + 2) % 12;
        if (months[mIdx]) {
          months[mIdx].rec += t.rec;
          months[mIdx].pay += t.pay;
        }
      });

    db.loanRets
      .filter((x) => x.fy === fy && map[x.fund] && x.voucher > 0)
      .forEach((x) => {
        map[x.fund].pay += x.voucher;
        map[x.fund].setl += x.voucher;
        const mIdx = (Number(x.date.slice(5, 7)) + 2) % 12;
        if (months[mIdx]) months[mIdx].pay += x.voucher;
      });

    rows.forEach((r) => {
      r.open = numRound(r.open);
      r.rec = numRound(r.rec);
      r.pay = numRound(r.pay);
      r.loan = numRound(r.loan);
      r.loanRet = numRound(r.loanRet);
      r.setl = numRound(r.setl);
      r.debtor = numRound(r.loan - r.loanRet - r.setl);
      r.cash = numRound(r.cash);
      r.bank = numRound(r.bank);
      r.depo = numRound(r.depo);
      r.bal = numRound(r.open + r.rec - r.pay - r.debtor);
    });

    return { fy, years: availableYears, rows, months };
  }, [db.funds, db.transactions, db.loanRets, fy, availableYears]);

  const loansFull = (upTo?: string) => {
    const rets = db.loanRets.filter((r) => !upTo || r.date <= upTo);
    const refDate = upTo || todayISO();
    return db.loans
      .filter((l) => !upTo || l.date <= upTo)
      .map((l) => {
        const rs = rets.filter((r) => r.loan === l.id);
        const back = rs.reduce((s, r) => s + r.voucher + r.cash, 0);
        const out = numRound(l.amount - back);
        return {
          ...l,
          rets: rs,
          back: numRound(back),
          out,
          overdue: out > 0.004 && l.due < refDate,
        };
      });
  };

  const getDailyReport = (date: string): DailyReportData => {
    const rows = db.funds.map((f) => ({
      id: f.id,
      name: f.name,
      group: f.group,
      cash: 0,
      bank: 0,
      depo: 0,
    }));
    const map: Record<string, (typeof rows)[number]> = {};
    rows.forEach((r) => (map[r.id] = r));

    const targetFy = fyOf(date || todayISO());
    const hasOpenInTargetFy = db.transactions.some(
      (t) => t.fy === targetFy && t.kind === 'open' && t.date <= date
    );

    const normTxs = db.transactions
      .filter((t) => (hasOpenInTargetFy ? t.fy === targetFy && t.date <= date : t.date <= date))
      .map((t) => normalizeTransactionAccounting(t));

    normTxs
      .filter((t) => map[t.fund])
      .forEach((t) => {
        if (map[t.fund][t.loc] !== undefined) {
          map[t.fund][t.loc] = numRound(map[t.fund][t.loc] + t.rec - t.pay);
        }
      });

    const limit = db.settings.schoolSize === 'large' ? 30000 : 20000;
    const schoolIncomeId = getPrimaryFundId(db.funds, 'school_income', 'F12');
    const incomeCash = map[schoolIncomeId] ? map[schoolIncomeId].cash : 0;
    const btx = normTxs.filter((t) => t.loc === 'bank');
    const sum = (arr: Transaction[]) => arr.reduce((x, t) => x + t.rec - t.pay, 0);

    const banks = db.banks
      .filter((b) => b.active || btx.some((t) => t.bank === b.id))
      .map((b) => ({ ...b, bal: numRound(sum(btx.filter((t) => t.bank === b.id))) }));
    const unassigned = numRound(sum(btx.filter((t) => !banks.some((b) => b.id === t.bank))));

    return {
      date,
      rows,
      school: db.settings.schoolName,
      affiliation: db.settings.affiliation,
      district: db.settings.district || '',
      province: db.settings.province || '',
      director: db.settings.director,
      financeName: db.settings.financeName,
      logo: db.assets.logo || '',
      sigDirector: db.assets.sigDirector || '',
      sigFinance: db.assets.sigFinance || '',
      banks,
      unassigned,
      limit,
      incomeCash,
      overLimit: incomeCash > limit,
      hasMove: db.transactions.some((t) => t.date === date && t.kind !== 'open'),
      loans: loansFull(date)
        .filter((l) => l.out > 0.004)
        .map((l) => ({ no: l.no, borrower: l.borrower, fund: l.fund, out: l.out, due: l.due })),
    };
  };

  const nextDocNo = (prefix: string, date: string): string => {
    const targetFy = fyOf(date || todayISO());
    const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^\\s*${escapedPrefix}\\s*0*(\\d+)\\s*/\\s*${targetFy}\\s*$`);
    const docs = [
      ...db.transactions.map((t) => t.doc),
      ...db.loans.map((l) => l.no),
      ...db.loanRets.flatMap((r) => [r.voucherNo, r.cashNo]),
    ];
    let mx = 0;
    docs.forEach((d) => {
      const m = re.exec(String(d || ''));
      if (m) mx = Math.max(mx, Number(m[1]));
    });
    return `${prefix} ${mx + 1}/${targetFy}`;
  };

  const getRegister = (targetFy: number, fundId: string) => {
    const fund = db.funds.find((f) => f.id === fundId) || db.funds[0];
    const ev: Array<any> = [];
    db.transactions
      .filter((t) => t.fy === targetFy && t.fund === fundId && t.kind !== 'loanret')
      .map((t) => normalizeTransactionAccounting(t))
      .forEach((t, i) => {
        if (t.kind === 'open') {
          ev.push({
            date: t.date,
            doc: t.doc,
            desc: t.desc || 'ยอดยกมา',
            open: true,
            amount: t.rec - t.pay,
            loc: t.loc,
            rec: 0,
            debtor: 0,
            voucher: 0,
            total: 0,
            delta: t.rec - t.pay,
            o: i,
          });
        } else if (t.kind === 'loan') {
          ev.push({
            date: t.date,
            doc: t.doc,
            desc: t.desc,
            rec: 0,
            debtor: t.pay,
            voucher: 0,
            total: t.pay,
            loc: t.loc,
            delta: -t.pay,
            o: i,
          });
        } else {
          ev.push({
            date: t.date,
            doc: t.doc,
            desc: t.desc,
            rec: t.rec,
            debtor: 0,
            voucher: t.pay,
            total: t.pay,
            loc: t.loc,
            delta: t.rec - t.pay,
            o: i,
          });
        }
      });

    db.loanRets
      .filter((r) => r.fy === targetFy && r.fund === fundId)
      .forEach((r, i) => {
        const l = db.loans.find((x) => x.id === r.loan);
        ev.push({
          date: r.date,
          doc: [r.voucherNo, r.cashNo].filter(Boolean).join(' / '),
          desc: `รับส่งใช้เงินยืม ${l?.no || ''}${r.voucher ? ' เป็นใบสำคัญ' : ''}${r.cash ? ' เป็นเงิน' : ''}`,
          rec: 0,
          debtor: -(r.voucher + r.cash),
          voucher: r.voucher,
          total: -r.cash,
          loc: r.loc || 'bank',
          delta: r.cash,
          o: 100000 + i,
        });
      });

    ev.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.o - b.o));
    return { fund, fy: targetFy, events: ev };
  };

  const getVoucherRegister = (targetFy: number) => {
    const rows: Array<{ date: string; doc: string; desc: string; amount: number; fund: string }> = [];
    db.transactions
      .filter((t) => t.fy === targetFy)
      .map((t) => normalizeTransactionAccounting(t))
      .filter((t) => t.kind === 'normal' && t.pay > 0)
      .forEach((t) => {
        rows.push({
          date: t.date,
          doc: t.doc,
          desc: t.desc,
          amount: t.pay,
          fund: fundName(t.fund),
        });
      });
    db.loanRets
      .filter((r) => r.fy === targetFy && r.voucher > 0)
      .forEach((r) => {
        const l = db.loans.find((x) => x.id === r.loan);
        rows.push({
          date: r.date,
          doc: r.voucherNo,
          desc: `ส่งใช้เงินยืม ${l?.no || ''} – ${l?.borrower || ''}`,
          amount: r.voucher,
          fund: fundName(r.fund),
        });
      });
    rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return rows;
  };

  const getChecks = (targetFy: number) => {
    const today = todayISO();
    const alerts: Array<{ level: 'red' | 'amber'; msg: string }> = [];
    const sent = db.settings.sentMarkers || {};

    loansFull()
      .filter((l) => l.out > 0.004)
      .forEach((l) => {
        alerts.push({
          level: l.overdue ? 'red' : 'amber',
          msg: `${l.overdue ? 'เงินยืมเกินกำหนดส่งใช้ ' : 'เงินยืมค้างส่งใช้ '}${l.no} ผู้ยืม ${l.borrower} ค้าง ${l.out.toFixed(2)} บาท กำหนดส่ง ${l.due}${l.overdue ? ' → ติดตามทวงถาม' : ''}`,
        });
      });

    const rep = getDailyReport(today);
    if (rep.overLimit) {
      alerts.push({
        level: 'red',
        msg: `เงินสดเงินรายได้สถานศึกษาคงเหลือ ${rep.incomeCash.toFixed(2)} บาท เกินวงเงินเก็บรักษา ${rep.limit} บาท/วัน ให้นำฝากธนาคาร`,
      });
    }

    const revId = getPrimaryFundId(db.funds, 'state_revenue', 'F13');
    const revRow = rep.rows.find((r) => r.id === revId);
    if (revRow && revRow.cash + revRow.bank > 0.004) {
      alerts.push({
        level: 'amber',
        msg: `มีเงินรายได้แผ่นดิน (เช่น ดอกเบี้ย) คงเหลือ ${(revRow.cash + revRow.bank).toFixed(2)} บาท ต้องนำส่ง สพป. (อย่างน้อยเดือนละ 1 ครั้ง)`,
      });
    }

    rep.rows
      .filter((r) => r.cash < -0.004 || r.bank < -0.004 || r.depo < -0.004)
      .forEach((r) => {
        alerts.push({
          level: 'red',
          msg: `ยอดคงเหลือติดลบในประเภท ${r.name} ตรวจสอบการบันทึก`,
        });
      });

    const ce = targetFy - 543;
    const monthly = Array.from({ length: 12 }, (_, k) => {
      const m = ((9 + k) % 12) + 1;
      const y = m >= 10 ? ce - 1 : ce;
      const ny = m === 12 ? y + 1 : y;
      const nm = m === 12 ? 1 : m + 1;
      const key = `${targetFy}_${m < 10 ? '0' : ''}${m}`;
      const due = `${ny}-${nm < 10 ? '0' : ''}${nm}-15`;
      const monthStr = `${y}-${m < 10 ? '0' : ''}${m}`;
      const state: 'done' | 'late' | 'open' | 'future' = sent[key]
        ? 'done'
        : today > due
        ? 'late'
        : today >= `${monthStr}-01`
        ? 'open'
        : 'future';
      return { key, month: monthStr, due, sent: sent[key] || '', state };
    });

    const annual = [
      { key: `${targetFy}_REC`, label: 'รายงานการใช้ใบเสร็จรับเงิน ส่ง สพป.', due: `${ce}-10-15` },
      {
        key: `${targetFy}_INC`,
        label: 'รายงานการรับ-จ่ายเงินรายได้สถานศึกษาประจำปี ส่ง สพป. (ภายใน 30 วันนับแต่สิ้นปีงบประมาณ)',
        due: `${ce}-10-30`,
      },
      {
        key: `${targetFy}_SEM1`,
        label: 'รายงานเงินรายได้สถานศึกษาต่อคณะกรรมการสถานศึกษา ภาคเรียนที่ 1',
        due: `${ce - 1}-11-15`,
      },
      {
        key: `${targetFy}_SEM2`,
        label: 'รายงานเงินรายได้สถานศึกษาต่อคณะกรรมการสถานศึกษา ภาคเรียนที่ 2',
        due: `${ce}-04-30`,
      },
    ].map((a) => ({
      ...a,
      sent: sent[a.key] || '',
      state: (sent[a.key] ? 'done' : today > a.due ? 'late' : 'open') as 'done' | 'late' | 'open',
    }));

    [...monthly, ...annual]
      .filter((x) => x.state === 'late')
      .forEach((x) => {
        alerts.push({
          level: 'red',
          msg: `เลยกำหนดส่งรายงาน: ${'label' in x ? x.label : `รายงานเงินคงเหลือประจำวัน เดือน ${x.month}`} (กำหนด ${x.due})`,
        });
      });

    return { alerts, monthly, annual };
  };

  /* ---------- Helpers for sync with confirmation ---------- */
  const persistChange = async (
    nextSnap: SheetDatabaseSnapshot,
    confirmTitle: string,
    confirmDetail: string
  ) => {
    if (hasRemoteSync()) {
      const ok = await confirmAction(confirmTitle, confirmDetail, 'ยืนยันและซิงก์ Google Sheets');
      if (!ok) throw new Error('__CANCELLED__');
      setDb(nextSnap);
      setIsSyncing(true);
      try {
        await syncRemoteSnapshot(nextSnap);
        setLastSyncedAt(new Date().toLocaleTimeString('th-TH'));
      } finally {
        setIsSyncing(false);
      }
    } else {
      setDb(nextSnap);
    }
  };

  const uid = (prefix = '') => prefix + Math.random().toString(36).slice(2, 8);

  /* ---------- Mutations ---------- */
  const addTransaction: AppContextValue['addTransaction'] = async (d) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) throw new Error('วันที่ไม่ถูกต้อง');
    let rec = numRound(d.rec);
    let pay = numRound(d.pay);
    if (rec < 0 || pay < 0 || (rec > 0) === (pay > 0)) {
      throw new Error('กรอกจำนวนเงิน "รับ" หรือ "จ่าย" อย่างใดอย่างหนึ่ง');
    }
    if (!d.doc.trim() || !d.desc.trim()) throw new Error('ต้องระบุที่เอกสารและรายการ');

    const docDir = classifyDocDirection(d.doc);
    if (d.kind !== 'open' && docDir === 'pay' && rec > 0 && pay === 0) {
      // เอกสารด้านจ่าย (บคล = บันทึกการจ่าย, บค, บจ, บก) ต้องบันทึกลงช่องรายจ่ายเสมอ
      pay = rec;
      rec = 0;
    } else if (d.kind !== 'open' && docDir === 'rec' && pay > 0 && rec === 0) {
      throw new Error('เอกสาร บร (ใบเสร็จรับเงิน) เป็นรายการรับ กรุณากรอกยอดในช่อง "รับ" หรือเปลี่ยนเลขที่เอกสารเป็น บจ/บค/บคล/บก');
    }

    const targetFy = fyOf(d.date);
    if (d.kind !== 'open' && pay > 0) {
      const hasApprovedRequest = db.requests.some(
        (r) => r.fy === targetFy && (r.status === 'อนุมัติแล้ว' || r.status === 'จ่ายเงินแล้ว')
      );
      if (!hasApprovedRequest) {
        throw new Error(
          `ต้องขอใช้งบประมาณตามแผนและอนุมัติในเมนู "ขอใช้และจ่ายเงิน" (ปีงบประมาณ ${targetFy}) อย่างน้อย 1 รายการก่อน จึงจะบันทึกรายจ่ายในทะเบียนรายการได้`
        );
      }
    }

    const getFundBalance = (fundId: string, refFy: number, excludeTxId?: string) => {
      const hasOpen = db.transactions.some((t) => t.fy === refFy && t.kind === 'open');
      return db.transactions
        .filter((t) => t.fund === fundId && t.id !== excludeTxId && (hasOpen ? t.fy === refFy : t.fy <= refFy))
        .map((t) => normalizeTransactionAccounting(t))
        .reduce((s, t) => s + t.rec - t.pay, 0);
    };

    if (pay > 0 && d.kind !== 'open') {
      const bal = getFundBalance(d.fund, targetFy);
      if (pay > bal + 0.001) {
        throw new Error(`ยอดจ่ายเกินเงินคงเหลือของประเภทนี้ (คงเหลือ ${bal.toFixed(2)} บาท)`);
      }
    }
    const tx: Transaction = {
      id: uid('T'),
      date: d.date,
      fy: targetFy,
      fund: d.fund,
      doc: d.doc.trim(),
      desc: d.desc.trim(),
      rec,
      pay,
      loc: d.loc,
      kind: d.kind,
      by: currentUser?.username || 'admin',
      bank: d.loc === 'bank' ? d.bank : '',
      refLink: d.refLink?.trim() || '',
    };
    const nextRequests = d.reqId
      ? db.requests.map((r) =>
          r.id === d.reqId
            ? {
                ...r,
                date: tx.date,
                fy: tx.fy,
                fund: tx.fund,
                amount: tx.pay > 0 ? tx.pay : r.amount,
                refLink: tx.refLink || r.refLink,
                status: 'จ่ายเงินแล้ว' as const,
                txId: tx.id,
              }
            : r
        )
      : db.requests;
    const nextSnap: SheetDatabaseSnapshot = {
      ...db,
      transactions: [...db.transactions, tx],
      requests: nextRequests,
    };
    await persistChange(
      nextSnap,
      'บันทึกรายการรับ-จ่าย',
      `ต้องการบันทึกรายการ "${tx.desc}" (${rec > 0 ? 'รายรับ' : 'รายจ่าย'} ${rec > 0 ? rec.toLocaleString() : pay.toLocaleString()} บาท) ลงฐานข้อมูลและ Google Sheets หรือไม่?`
    );
  };

  const updateTransaction: AppContextValue['updateTransaction'] = async (id, d) => {
    const target = db.transactions.find((t) => t.id === id);
    if (!target) throw new Error('ไม่พบรายการที่ต้องการแก้ไข');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) throw new Error('วันที่ไม่ถูกต้อง');
    let rec = numRound(d.rec);
    let pay = numRound(d.pay);
    if (rec < 0 || pay < 0 || (rec > 0) === (pay > 0)) {
      throw new Error('กรอกจำนวนเงิน "รับ" หรือ "จ่าย" อย่างใดอย่างหนึ่ง');
    }
    if (!d.doc.trim() || !d.desc.trim()) throw new Error('ต้องระบุที่เอกสารและรายการ');

    const effectiveKind =
      target.kind === 'loan' || target.kind === 'loanret' ? target.kind : d.kind;
    const docDir = classifyDocDirection(d.doc);
    if (effectiveKind !== 'open' && effectiveKind !== 'loanret' && docDir === 'pay' && rec > 0 && pay === 0) {
      pay = rec;
      rec = 0;
    } else if (effectiveKind !== 'open' && effectiveKind !== 'loan' && docDir === 'rec' && pay > 0 && rec === 0) {
      throw new Error('เอกสาร บร (ใบเสร็จรับเงิน) เป็นรายการรับ กรุณากรอกยอดในช่อง "รับ" หรือเปลี่ยนเลขที่เอกสารเป็น บจ/บค/บคล/บก');
    }

    const updatedFy = fyOf(d.date);
    if (pay > 0 && effectiveKind !== 'open') {
      const hasOpen = db.transactions.some((t) => t.fy === updatedFy && t.kind === 'open');
      const bal = db.transactions
        .filter((t) => t.fund === d.fund && t.id !== id && (hasOpen ? t.fy === updatedFy : t.fy <= updatedFy))
        .map((t) => normalizeTransactionAccounting(t))
        .reduce((s, t) => s + t.rec - t.pay, 0);
      if (pay > bal + 0.001) {
        throw new Error(`ยอดจ่ายเกินเงินคงเหลือของประเภทนี้ (คงเหลือหลังหักรายการเดิม ${bal.toFixed(2)} บาท)`);
      }
    }

    const updatedTx: Transaction = {
      ...target,
      date: d.date,
      fy: fyOf(d.date),
      fund: d.fund,
      doc: d.doc.trim(),
      desc: d.desc.trim(),
      rec,
      pay,
      loc: d.loc,
      kind: effectiveKind,
      bank: d.loc === 'bank' ? d.bank : '',
      refLink: d.refLink !== undefined ? d.refLink.trim() : target.refLink || '',
    };

    const nextSnap: SheetDatabaseSnapshot = {
      ...db,
      transactions: db.transactions.map((t) => (t.id === id ? updatedTx : t)),
      requests: db.requests.map((r) =>
        r.txId === id
          ? {
              ...r,
              date: updatedTx.date,
              fy: updatedTx.fy,
              fund: updatedTx.fund,
              amount: updatedTx.pay > 0 ? updatedTx.pay : r.amount,
              refLink: updatedTx.refLink || r.refLink,
            }
          : r
      ),
    };
    await persistChange(
      nextSnap,
      'บันทึกการแก้ไขรายการรับ-จ่าย',
      `ต้องการบันทึกการแก้ไขรายการ "${updatedTx.doc} — ${updatedTx.desc}" (${rec > 0 ? 'รายรับ' : 'รายจ่าย'} ${rec > 0 ? rec.toLocaleString() : pay.toLocaleString()} บาท) หรือไม่?`
    );
  };

  const getClosingBalancesForFy: AppContextValue['getClosingBalancesForFy'] = (prevFy) => {
    const hasOpenInPrev = db.transactions.some((t) => t.fy === prevFy && t.kind === 'open');
    const prevTxs = db.transactions
      .filter((t) => (hasOpenInPrev ? t.fy === prevFy : t.fy <= prevFy))
      .map((t) => normalizeTransactionAccounting(t));

    const accMap: Record<string, { cash: number; bank: number; depo: number; bankCounts: Record<string, number> }> = {};
    db.funds.forEach((f) => {
      accMap[f.id] = { cash: 0, bank: 0, depo: 0, bankCounts: {} };
    });

    prevTxs.forEach((t) => {
      const entry = accMap[t.fund];
      if (!entry) return;
      const delta = t.rec - t.pay;
      if (t.loc === 'cash') entry.cash += delta;
      else if (t.loc === 'depo') entry.depo += delta;
      else {
        entry.bank += delta;
        if (t.bank) {
          entry.bankCounts[t.bank] = (entry.bankCounts[t.bank] || 0) + 1;
        }
      }
    });

    const fallbackBankId = db.banks.find((b) => b.active)?.id || '';
    return db.funds.map((f) => {
      const entry = accMap[f.id];
      const topBank = Object.entries(entry.bankCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || fallbackBankId;
      return {
        fund: f.id,
        cash: Math.max(0, numRound(entry.cash)),
        bank: Math.max(0, numRound(entry.bank)),
        depo: Math.max(0, numRound(entry.depo)),
        bankId: topBank,
      };
    });
  };

  const saveOpeningBalances: AppContextValue['saveOpeningBalances'] = async (targetFy, payload) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(payload.date)) {
      throw new Error('วันที่ยอดยกมาไม่ถูกต้อง');
    }
    if (fyOf(payload.date) !== targetFy) {
      throw new Error(
        `วันที่ยอดยกมา (${payload.date}) อยู่ในปีงบประมาณ ${fyOf(payload.date)} กรุณาเลือกวันที่ในช่วง 1 ต.ค. ${targetFy - 1} – 30 ก.ย. ${targetFy}`
      );
    }
    const cleanDoc = payload.doc.trim() || 'ยอดยกมา';
    const byUser = currentUser?.username || 'admin';
    const fallbackBank = db.banks.find((b) => b.active)?.id || '';
    const validFundIds = new Set(db.funds.map((f) => f.id));

    const created: Transaction[] = [];
    let sumCash = 0;
    let sumBank = 0;
    let sumDepo = 0;

    payload.rows.forEach((row) => {
      if (!validFundIds.has(row.fund)) return;
      const cash = numRound(row.cash);
      const bank = numRound(row.bank);
      const depo = numRound(row.depo);
      if (cash < 0 || bank < 0 || depo < 0) {
        throw new Error('ยอดยกมาต้องไม่ติดลบ');
      }
      if (cash > 0.004) {
        sumCash = numRound(sumCash + cash);
        created.push({
          id: uid('T'),
          date: payload.date,
          fy: targetFy,
          fund: row.fund,
          doc: cleanDoc,
          desc: 'ยอดยกมาจากปีงบประมาณก่อน (เงินสดในมือ)',
          rec: cash,
          pay: 0,
          loc: 'cash',
          kind: 'open',
          by: byUser,
          bank: '',
          refLink: '',
        });
      }
      if (bank > 0.004) {
        sumBank = numRound(sumBank + bank);
        created.push({
          id: uid('T'),
          date: payload.date,
          fy: targetFy,
          fund: row.fund,
          doc: cleanDoc,
          desc: 'ยอดยกมาจากปีงบประมาณก่อน (เงินฝากธนาคาร)',
          rec: bank,
          pay: 0,
          loc: 'bank',
          kind: 'open',
          by: byUser,
          bank: row.bankId || fallbackBank,
          refLink: '',
        });
      }
      if (depo > 0.004) {
        sumDepo = numRound(sumDepo + depo);
        created.push({
          id: uid('T'),
          date: payload.date,
          fy: targetFy,
          fund: row.fund,
          doc: cleanDoc,
          desc: 'ยอดยกมาจากปีงบประมาณก่อน (ฝากส่วนราชการผู้เบิก)',
          rec: depo,
          pay: 0,
          loc: 'depo',
          kind: 'open',
          by: byUser,
          bank: '',
          refLink: '',
        });
      }
    });

    const existingOpenCount = db.transactions.filter((t) => t.fy === targetFy && t.kind === 'open').length;
    if (created.length === 0 && existingOpenCount === 0) {
      throw new Error('กรุณากรอกจำนวนเงินยอดยกมาอย่างน้อย 1 รายการ');
    }

    const retained = db.transactions.filter((t) => !(t.fy === targetFy && t.kind === 'open'));
    const nextSnap: SheetDatabaseSnapshot = {
      ...db,
      transactions: [...created, ...retained],
    };
    const total = numRound(sumCash + sumBank + sumDepo);
    await persistChange(
      nextSnap,
      created.length === 0
        ? `ล้างยอดยกมา ปีงบประมาณ ${targetFy}`
        : `บันทึกยอดยกมา ปีงบประมาณ ${targetFy}`,
      created.length === 0
        ? `ต้องการล้างรายการยอดยกมาเดิม (${existingOpenCount} รายการ) ของปีงบประมาณ ${targetFy} ออกจากฐานข้อมูลและ Google Sheets หรือไม่?`
        : `บันทึกยอดยกมา ปีงบประมาณ ${targetFy} รวม ${fmt(total)} บาท (เงินสดในมือ ${fmt(sumCash)} บ. · ธนาคาร ${fmt(sumBank)} บ. · ส่วนราชการฯ ${fmt(sumDepo)} บ.) จำนวน ${created.length} รายการ และคำนวณเข้าเงินสดในมือ/สมุดเงินสด/รายงานประจำวันทันทีหรือไม่?`
    );
    return created.length;
  };

  const deleteTransaction: AppContextValue['deleteTransaction'] = async (id) => {
    if (db.loans.some((l) => l.txId === id) || db.loanRets.some((r) => r.txId === id)) {
      throw new Error('รายการนี้เกิดจากเงินยืม ให้ลบที่เมนู เงินยืม');
    }
    const target = db.transactions.find((t) => t.id === id);
    if (!target) throw new Error('ไม่พบรายการ');
    const ok = await confirmAction(
      'ยืนยันการลบรายการ',
      `ลบรายการ "${target.doc} — ${target.desc}" ออกจากทะเบียนและ Google Sheets?`,
      'ลบรายการ',
      true
    );
    if (!ok) return;

    const nextSnap: SheetDatabaseSnapshot = {
      ...db,
      transactions: db.transactions.filter((t) => t.id !== id),
      requests: db.requests.map((r) =>
        r.txId === id ? { ...r, status: 'อนุมัติแล้ว', txId: '' } : r
      ),
    };
    setDb(nextSnap);
    if (hasRemoteSync()) {
      setIsSyncing(true);
      try {
        await syncRemoteSnapshot(nextSnap);
        setLastSyncedAt(new Date().toLocaleTimeString('th-TH'));
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const rebuildCalcsInDoc = (
    targetFy: number,
    subs: SubsidyRecord[],
    prevDocs: Record<number, BudgetDoc>
  ): Record<number, BudgetDoc> => {
    const doc = { ...(prevDocs[targetFy] || {}) };
    const calcs: NonNullable<BudgetDoc['calcs']> = {};
    subs
      .filter((s) => s.fy === targetFy)
      .forEach((s) => {
        calcs[s.level] = {
          count: s.count,
          small: s.small,
          teaching: s.amounts.teaching || 0,
          book: s.amounts.book || 0,
          tools: s.amounts.tools || 0,
          uniform: s.amounts.uniform || 0,
          activity: s.amounts.activity || 0,
          smallBonus: s.amounts.small || 0,
          total: s.total,
          grades: s.grades,
        };
      });
    doc.calcs = calcs;
    return { ...prevDocs, [targetFy]: doc };
  };

  const saveSubsidy: AppContextValue['saveSubsidy'] = async (d) => {
    const grades = d.grades
      .map((g) => ({
        name: g.name,
        m: Math.floor(Number(g.m)) || 0,
        f: Math.floor(Number(g.f)) || 0,
        count: Math.floor(Number(g.m) + Number(g.f)) || 0,
        rate: Number(g.rate) || 0,
      }))
      .filter((g) => g.count > 0);
    const count = grades.reduce((s, g) => s + g.count, 0);
    if (count < 1) throw new Error('กรอกจำนวนนักเรียนอย่างน้อย 1 ชั้น');

    const rates: Record<string, number> = {};
    const A: Record<string, number> = {};
    Object.keys(RATE_LABELS).forEach((k) => {
      rates[k] = Number(d.rates[k]) || 0;
      A[k] =
        k === 'small' && !d.small
          ? 0
          : numRound(
              k === 'book' && grades.length
                ? grades.reduce((s, g) => s + g.count * g.rate, 0)
                : rates[k] * count
            );
    });
    const total = numRound(Object.values(A).reduce((s, v) => s + v, 0));
    const existing = db.subsidies.find((s) => s.fy === d.fy && s.level === d.level);
    const record: SubsidyRecord = {
      id: existing ? existing.id : uid('S'),
      fy: d.fy,
      level: d.level,
      count,
      small: d.small,
      total,
      by: currentUser?.username || 'admin',
      date: todayISO(),
      grades,
      rates,
      amounts: A,
    };

    const nextSubs = existing
      ? db.subsidies.map((s) => (s.id === existing.id ? record : s))
      : [...db.subsidies, record];
    const nextDocs = rebuildCalcsInDoc(d.fy, nextSubs, db.allocDocs);
    const nextSnap = { ...db, subsidies: nextSubs, allocDocs: nextDocs };

    await persistChange(
      nextSnap,
      'บันทึกผลคำนวณเงินอุดหนุนรายหัว',
      `บันทึกยอดรวม ${total.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท (${count} คน)`
    );
    return { total, updated: Boolean(existing) };
  };

  const deleteSubsidy: AppContextValue['deleteSubsidy'] = async (id) => {
    const target = db.subsidies.find((s) => s.id === id);
    if (!target) return;
    const ok = await confirmAction(
      'ลบผลคำนวณเงินอุดหนุน',
      'ยอดรวมในการจัดสรรและสรุปรวมจะเปลี่ยนตาม ยืนยันการลบหรือไม่?',
      'ลบข้อมูล',
      true
    );
    if (!ok) return;
    const nextSubs = db.subsidies.filter((s) => s.id !== id);
    const nextDocs = rebuildCalcsInDoc(target.fy, nextSubs, db.allocDocs);
    const nextSnap = { ...db, subsidies: nextSubs, allocDocs: nextDocs };
    setDb(nextSnap);
    if (hasRemoteSync()) {
      setIsSyncing(true);
      try {
        await syncRemoteSnapshot(nextSnap);
        setLastSyncedAt(new Date().toLocaleTimeString('th-TH'));
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const saveBudgetDoc: AppContextValue['saveBudgetDoc'] = async (targetFy, partial) => {
    const prevDoc = db.allocDocs[targetFy] || {};
    const nextDoc: BudgetDoc = { ...prevDoc, ...partial };
    const nextSnap: SheetDatabaseSnapshot = {
      ...db,
      allocDocs: { ...db.allocDocs, [targetFy]: nextDoc },
    };
    await persistChange(
      nextSnap,
      'บันทึกการจัดสรรงบประมาณ',
      `ยืนยันบันทึกเอกสารจัดสรรงบประมาณปีงบประมาณ ${targetFy} ลง Google Sheets?`
    );
  };

  const createPlansFromDoc: AppContextValue['createPlansFromDoc'] = async (targetFy, overridePartial) => {
    const prevDoc = db.allocDocs[targetFy] || {};
    const doc: BudgetDoc = overridePartial ? { ...prevDoc, ...overridePartial } : prevDoc;
    const c = Object.values(doc.calcs || {});
    const lu = doc.lunch || { n: 0, rate: 27, days: 200 };
    const lunchTotalAmt = (lu.n || 0) * (lu.rate || 0) * (lu.days || 0);
    const poorAmt = Number(doc.poor) || 0;
    const otherSubs = doc.otherSubsidies || [];
    const hasOtherSubs = otherSubs.some((item) => numRound(item.amount || 0) > 0);
    if (!c.length && lunchTotalAmt <= 0 && poorAmt <= 0 && !hasOtherSubs) {
      throw new Error('ยังไม่มีผลคำนวณเงินอุดหนุนหรือรายการจัดสรร กรุณาคำนวณหรือกรอกรายการจัดสรรก่อน');
    }

    const sum = (k: 'teaching' | 'smallBonus' | 'book' | 'tools' | 'uniform') =>
      c.reduce((s, x) => s + (Number(x[k]) || 0), 0);
    const base = numRound(sum('teaching') + sum('smallBonus'));
    const pct = doc.pct || { acad: 50, gen: 30, res: 20 };
    const g = doc.gen || { bud: 0, hr: 0, gen: 0, stu: 0 };
    const defaultHeadFund = getPrimaryFundId(db.funds, ['head_general', 'head_primary', 'head_pre'], 'F04');
    const hf = doc.headFund || defaultHeadFund;
    const bookFund = getPrimaryFundId(db.funds, 'book', 'F09');
    const toolsFund = getPrimaryFundId(db.funds, 'tools', 'F08');
    const uniformFund = getPrimaryFundId(db.funds, 'uniform', 'F07');
    const actFund = getPrimaryFundId(db.funds, 'activity', 'F10');
    const lunchFund = getPrimaryFundId(db.funds, 'lunch', 'F01');
    const poorFund = getPrimaryFundId(db.funds, 'poor', 'F05');
    const otherSubFund = getPrimaryFundId(db.funds, 'other_subsidy', 'F11');

    const L: Array<[string, string, string, number]> = [
      [hf, 'กลุ่มบริหารวิชาการ', 'งบกลุ่มบริหารวิชาการ', (base * (pct.acad || 0)) / 100],
      [hf, 'กลุ่มบริหารงบประมาณ', 'งบกลุ่มบริหารงบประมาณ', g.bud || 0],
      [hf, 'กลุ่มบริหารงานบุคคล', 'งบกลุ่มบริหารงานบุคคล', g.hr || 0],
      [hf, 'กลุ่มบริหารทั่วไป', 'งบกลุ่มบริหารทั่วไป', g.gen || 0],
      [hf, 'กลุ่มบริหารกิจการนักเรียน', 'งบกลุ่มบริหารกิจการนักเรียน', g.stu || 0],
      [hf, 'ส่วนกลาง', 'งบสำรอง/ค่าไฟฟ้า', (base * (pct.res || 0)) / 100],
      [bookFund, 'ส่วนกลาง', 'ค่าหนังสือเรียน', sum('book')],
      [toolsFund, 'ส่วนกลาง', 'ค่าอุปกรณ์การเรียน', sum('tools')],
      [uniformFund, 'ส่วนกลาง', 'ค่าเครื่องแบบนักเรียน', sum('uniform')],
    ];
    (doc.act || []).forEach((a) =>
      L.push([actFund, 'กลุ่มบริหารกิจการนักเรียน', `กิจกรรมพัฒนาผู้เรียน – ${a[0]}`, a[1]])
    );
    L.push([lunchFund, 'ส่วนกลาง', 'โครงการอาหารกลางวัน', lunchTotalAmt]);
    L.push([poorFund, 'ส่วนกลาง', 'เงินอุดหนุนปัจจัยพื้นฐานนักเรียนยากจน', poorAmt]);
    otherSubs.forEach((item) => {
      const amt = numRound(item.amount || 0);
      if (amt > 0) {
        L.push([
          item.fund || otherSubFund,
          item.dept || 'ส่วนกลาง',
          (item.name || '').trim() || 'เงินอุดหนุนอื่น ๆ',
          amt,
        ]);
      }
    });

    const oldAllocPlans = db.plans.filter(
      (p) => p.fy === targetFy && p.note.startsWith('[จัดสรร]')
    );
    if (oldAllocPlans.some((p) => db.requests.some((q) => q.plan === p.id))) {
      throw new Error('มีคำขอใช้เงินในโครงการที่สร้างจากการจัดสรรแล้ว สร้างใหม่ไม่ได้ ให้แก้ไขที่หน้าโครงการ');
    }

    const generated: BudgetPlan[] = L.filter((x) => numRound(x[3]) > 0).map((x) => ({
      id: uid('P'),
      fy: targetFy,
      fund: x[0],
      dept: x[1],
      project: x[2],
      amount: numRound(x[3]),
      note: '[จัดสรร]',
    }));

    const remainingPlans = db.plans.filter(
      (p) => !(p.fy === targetFy && p.note.startsWith('[จัดสรร]'))
    );
    const nextSnap: SheetDatabaseSnapshot = {
      ...db,
      allocDocs: overridePartial ? { ...db.allocDocs, [targetFy]: doc } : db.allocDocs,
      plans: [...remainingPlans, ...generated],
    };

    await persistChange(
      nextSnap,
      'สร้างโครงการตามแผนจากการจัดสรร',
      `จะสร้างโครงการตามแผนจำนวน ${generated.length} รายการ (แทนที่รายการ [จัดสรร] เดิมที่ยังไม่มีคำขอใช้เงิน)`
    );
    return generated.length;
  };

  const confirmPlanCheck: AppContextValue['confirmPlanCheck'] = async (targetFy, total, expected) => {
    const prevDoc = db.allocDocs[targetFy] || {};
    const nextDoc: BudgetDoc = {
      ...prevDoc,
      planConfirm: {
        by: currentUser?.username || 'admin',
        date: todayISO(),
        total: numRound(total),
        expected: numRound(expected),
      },
    };
    const nextSnap = {
      ...db,
      allocDocs: { ...db.allocDocs, [targetFy]: nextDoc },
    };
    await persistChange(
      nextSnap,
      'ยืนยันความตรงกันของงบประมาณ',
      'ยืนยันว่างบจัดสรรตรงกับโครงการตามแผนทั้งหมดแล้ว?'
    );
  };

  const savePlan: AppContextValue['savePlan'] = async (p) => {
    if (!p.project.trim()) throw new Error('ต้องระบุชื่อโครงการ');
    if (!(numRound(p.amount) > 0)) throw new Error('งบประมาณต้องมากกว่า 0');
    const amt = numRound(p.amount);

    if (p.id) {
      const used = db.requests
        .filter((r) => r.plan === p.id && COUNTED_STATUSES.includes(r.status))
        .reduce((s, r) => s + r.amount, 0);
      if (amt < used) {
        throw new Error(`ลดงบต่ำกว่ายอดที่อนุมัติ/จ่ายไปแล้วไม่ได้ (${used.toFixed(2)})`);
      }
    }

    const plan: BudgetPlan = {
      id: p.id || uid('P'),
      fy: p.fy,
      fund: p.fund,
      dept: p.dept || 'ส่วนกลาง',
      project: p.project.trim(),
      amount: amt,
      note: p.note || '',
    };

    const nextPlans = p.id
      ? db.plans.map((x) => (x.id === p.id ? plan : x))
      : [...db.plans, plan];
    const nextSnap = { ...db, plans: nextPlans };

    await persistChange(
      nextSnap,
      p.id ? 'แก้ไขโครงการตามแผน' : 'เพิ่มโครงการตามแผน',
      `บันทึกโครงการ "${plan.project}" งบประมาณ ${amt.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท?`
    );
  };

  const deletePlan: AppContextValue['deletePlan'] = async (id) => {
    if (db.requests.some((r) => r.plan === id)) {
      throw new Error('มีคำขอใช้เงินในโครงการนี้แล้ว ลบไม่ได้');
    }
    const target = db.plans.find((p) => p.id === id);
    if (!target) return;
    const ok = await confirmAction('ลบโครงการ', `ยืนยันลบโครงการ "${target.project}"?`, 'ลบโครงการ', true);
    if (!ok) return;
    const nextSnap = { ...db, plans: db.plans.filter((p) => p.id !== id) };
    setDb(nextSnap);
    if (hasRemoteSync()) {
      setIsSyncing(true);
      try {
        await syncRemoteSnapshot(nextSnap);
        setLastSyncedAt(new Date().toLocaleTimeString('th-TH'));
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const saveRequest: AppContextValue['saveRequest'] = async (r) => {
    const amount = numRound(r.amount);
    if (!(amount > 0) || !r.item.trim() || !r.person.trim()) {
      throw new Error('กรอกรายการ จำนวนเงิน และผู้รับผิดชอบให้ครบ');
    }
    const plan = db.plans.find((p) => p.id === r.plan);
    if (!plan) throw new Error('ไม่พบโครงการตามแผน');
    const used = db.requests
      .filter((x) => x.plan === plan.id && COUNTED_STATUSES.includes(x.status))
      .reduce((s, x) => s + x.amount, 0);
    if (amount > plan.amount - used + 0.001) {
      throw new Error(`เกินงบตามแผนของโครงการ (คงเหลือ ${(plan.amount - used).toFixed(2)} บาท)`);
    }

    const reqDate = r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : todayISO();
    const reqFy = r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? fyOf(reqDate) : plan.fy;
    const reqFund = r.fund?.trim() || plan.fund;

    const req: BudgetRequest = {
      id: uid('Q'),
      date: reqDate,
      fy: reqFy,
      plan: plan.id,
      fund: reqFund,
      dept: plan.dept,
      project: plan.project,
      item: r.item.trim(),
      amount,
      person: r.person.trim(),
      status: 'รออนุมัติ',
      refLink: r.refLink || '',
      txId: '',
      by: currentUser?.username || 'staff',
    };
    const nextSnap = { ...db, requests: [req, ...db.requests] };
    await persistChange(
      nextSnap,
      'ยื่นคำขอใช้งบประมาณ',
      `ยื่นขอใช้งบรายการ "${req.item}" จำนวน ${amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท?`
    );
  };

  const updateRequest: AppContextValue['updateRequest'] = async (id, r) => {
    const target = db.requests.find((x) => x.id === id);
    if (!target) throw new Error('ไม่พบคำขอใช้งบประมาณ');
    const amount = numRound(r.amount);
    if (!(amount > 0) || !r.item.trim() || !r.person.trim()) {
      throw new Error('กรอกรายการ จำนวนเงิน และผู้รับผิดชอบให้ครบ');
    }
    const plan = db.plans.find((p) => p.id === r.plan);
    if (!plan) throw new Error('ไม่พบโครงการตามแผน');
    const used = db.requests
      .filter((x) => x.plan === plan.id && x.id !== id && COUNTED_STATUSES.includes(x.status))
      .reduce((s, x) => s + x.amount, 0);
    if (amount > plan.amount - used + 0.001) {
      throw new Error(`เกินงบตามแผนของโครงการ (คงเหลือ ${(plan.amount - used).toFixed(2)} บาท)`);
    }

    const reqDate = r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : target.date || todayISO();
    const reqFy = r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? fyOf(reqDate) : plan.fy;
    const reqFund = r.fund?.trim() || target.fund || plan.fund;

    let nextTransactions = db.transactions;
    if (target.status === 'จ่ายเงินแล้ว' && target.txId) {
      const linkedTx = db.transactions.find((t) => t.id === target.txId);
      if (linkedTx) {
        const bal = db.transactions
          .filter((t) => t.fund === reqFund && t.id !== linkedTx.id)
          .map((t) => normalizeTransactionAccounting(t))
          .reduce((s, t) => s + t.rec - t.pay, 0);
        if (amount > bal + 0.001) {
          throw new Error(`ยอดจ่ายเกินเงินคงเหลือของประเภทเงินนี้ (คงเหลือ ${bal.toFixed(2)} บาท)`);
        }
        nextTransactions = db.transactions.map((t) =>
          t.id === linkedTx.id
            ? {
                ...t,
                date: reqDate,
                fy: reqFy,
                fund: reqFund,
                desc: `${plan.project} – ${r.item.trim()}`,
                pay: amount,
                refLink: r.refLink.trim() || t.refLink || '',
              }
            : t
        );
      }
    }

    const updatedReq: BudgetRequest = {
      ...target,
      date: reqDate,
      fy: reqFy,
      plan: plan.id,
      fund: reqFund,
      dept: plan.dept,
      project: plan.project,
      item: r.item.trim(),
      amount,
      person: r.person.trim(),
      refLink: r.refLink.trim(),
    };

    const nextSnap: SheetDatabaseSnapshot = {
      ...db,
      transactions: nextTransactions,
      requests: db.requests.map((x) => (x.id === id ? updatedReq : x)),
    };
    await persistChange(
      nextSnap,
      'บันทึกการแก้ไขคำขอใช้เงิน',
      `บันทึกการแก้ไขคำขอ "${updatedReq.item}" จำนวน ${amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท?`
    );
  };

  const deleteRequest: AppContextValue['deleteRequest'] = async (id) => {
    const target = db.requests.find((r) => r.id === id);
    if (!target) throw new Error('ไม่พบคำขอใช้งบประมาณ');
    if (target.txId && (db.loans.some((l) => l.txId === target.txId) || db.loanRets.some((lr) => lr.txId === target.txId))) {
      throw new Error('รายการนี้เชื่อมโยงกับสัญญาเงินยืม');
    }
    const ok = await confirmAction(
      'ยืนยันการลบคำขอใช้เงิน',
      target.status === 'จ่ายเงินแล้ว' && target.txId
        ? `คำขอ "${target.item}" จ่ายเงินแล้ว การลบจะลบคำขอและรายการจ่ายที่เชื่อมโยงในทะเบียนคุมออกด้วย ยืนยันหรือไม่?`
        : `ต้องการลบคำขอ "${target.item}" (${target.amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท) หรือไม่?`,
      'ลบคำขอ',
      true
    );
    if (!ok) return;

    const nextSnap: SheetDatabaseSnapshot = {
      ...db,
      requests: db.requests.filter((r) => r.id !== id),
      transactions:
        target.txId && target.status === 'จ่ายเงินแล้ว'
          ? db.transactions.filter((t) => t.id !== target.txId)
          : db.transactions,
    };
    setDb(nextSnap);
    if (hasRemoteSync()) {
      setIsSyncing(true);
      try {
        await syncRemoteSnapshot(nextSnap);
        setLastSyncedAt(new Date().toLocaleTimeString('th-TH'));
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const setRequestStatus: AppContextValue['setRequestStatus'] = async (id, status) => {
    const target = db.requests.find((r) => r.id === id);
    if (!target) throw new Error('ไม่พบคำขอ');
    if (target.status === 'จ่ายเงินแล้ว') {
      throw new Error('คำขอนี้จ่ายเงินแล้ว เปลี่ยนสถานะไม่ได้ (ให้แอดมินลบรายการจ่ายในทะเบียนก่อน)');
    }
    if (status === 'อนุมัติแล้ว') {
      const plan = db.plans.find((p) => p.id === target.plan);
      const used = db.requests
        .filter((x) => x.plan === target.plan && x.id !== id && COUNTED_STATUSES.includes(x.status))
        .reduce((s, x) => s + x.amount, 0);
      if (!plan || target.amount > plan.amount - used + 0.001) {
        throw new Error('อนุมัติไม่ได้ เกินงบตามแผน');
      }
    }
    const nextSnap = {
      ...db,
      requests: db.requests.map((r) => (r.id === id ? { ...r, status } : r)),
    };
    await persistChange(
      nextSnap,
      `เปลี่ยนสถานะคำขอเป็น "${status}"`,
      `ยืนยันเปลี่ยนสถานะคำขอ "${target.item}" เป็น ${status}?`
    );
  };

  const payRequest: AppContextValue['payRequest'] = async (id, d) => {
    const target = db.requests.find((r) => r.id === id);
    if (!target) throw new Error('ไม่พบคำขอ');
    if (target.status !== 'อนุมัติแล้ว' && target.status !== 'จ่ายเงินแล้ว') {
      throw new Error('จ่ายและซิงค์ได้เฉพาะคำขอที่อนุมัติแล้ว');
    }
    const existingTx = target.txId ? db.transactions.find((t) => t.id === target.txId) : undefined;
    const payFy = fyOf(d.date);
    const hasOpen = db.transactions.some((t) => t.fy === payFy && t.kind === 'open');
    const bal = db.transactions
      .filter((t) => t.fund === target.fund && t.id !== existingTx?.id && (hasOpen ? t.fy === payFy : t.fy <= payFy))
      .map((t) => normalizeTransactionAccounting(t))
      .reduce((s, t) => s + t.rec - t.pay, 0);
    if (target.amount > bal + 0.001) {
      throw new Error(`ยอดจ่ายเกินเงินคงเหลือของประเภทเงินนี้ (คงเหลือ ${bal.toFixed(2)} บาท)`);
    }

    const txId = existingTx?.id || uid('T');
    const tx: Transaction = {
      id: txId,
      date: d.date,
      fy: fyOf(d.date),
      fund: target.fund,
      doc: d.doc.trim() || existingTx?.doc || id,
      desc: `${target.project} – ${target.item}`,
      rec: 0,
      pay: target.amount,
      loc: d.loc,
      kind: 'normal',
      by: existingTx?.by || currentUser?.username || 'admin',
      bank: d.loc === 'bank' ? d.bank : '',
      refLink: target.refLink || existingTx?.refLink || '',
    };

    const nextTransactions = existingTx
      ? db.transactions.map((t) => (t.id === existingTx.id ? tx : t))
      : [...db.transactions, tx];

    const nextSnap = {
      ...db,
      transactions: nextTransactions,
      requests: db.requests.map((r) =>
        r.id === id ? { ...r, status: 'จ่ายเงินแล้ว' as const, txId } : r
      ),
    };
    await persistChange(
      nextSnap,
      existingTx ? 'ซิงค์คำขอไปยังทะเบียนรายการ' : 'ยืนยันการจ่ายเงินตามคำขอ',
      `${existingTx ? 'อัปเดต' : 'บันทึก'}รายการจ่าย "${tx.desc}" จำนวน ${tx.pay.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท ในทะเบียนรายการ?`
    );
  };

  const uploadRefDocument: AppContextValue['uploadRefDocument'] = async (file, targetFy) => {
    const token = getAccessToken() || googleToken;
    const useBridge = !token && isGasBridgeAvailable();
    if (!token && !useBridge) {
      throw new Error(
        'กรุณาเชื่อมต่อ Google Workspace (ปุ่ม "เชื่อมต่อ Google" ด้านบน) ก่อนอัปโหลดไฟล์ไปยัง Google Drive หรือวางลิงก์ไฟล์ในช่องได้โดยตรง'
      );
    }

    let folderId = db.settings.driveFolderId || '';
    if (!folderId && token) {
      const ok = await confirmAction(
        'สร้างโฟลเดอร์ Google Drive อัตโนมัติ',
        `ยังไม่ได้กำหนด Folder ID ต้องการสร้างโฟลเดอร์ "เอกสารการเงิน-${db.settings.schoolName}" และอัปโหลดไฟล์ "${file.name}" หรือไม่?`,
        'สร้างโฟลเดอร์และอัปโหลด'
      );
      if (!ok) throw new Error('__CANCELLED__');
      const created = await createDriveRootFolder(`เอกสารการเงิน-${db.settings.schoolName}`, token);
      folderId = created.id;
      const nextSnap: SheetDatabaseSnapshot = {
        ...db,
        settings: { ...db.settings, driveFolderId: folderId },
      };
      setDb(nextSnap);
      await syncSnapshotToGoogleSheets(spreadsheetId, token, nextSnap);
    } else {
      const ok = await confirmAction(
        'อัปโหลดเอกสารแนบไปยัง Google Drive',
        `ต้องการอัปโหลดไฟล์ "${file.name}" เข้าโฟลเดอร์ "ปีงบประมาณ ${targetFy || fy}" เพื่อสร้างลิงก์เอกสารอ้างอิงหรือไม่?`,
        'อัปโหลดไฟล์'
      );
      if (!ok) throw new Error('__CANCELLED__');
    }

    setIsSyncing(true);
    try {
      if (token) {
        const uploaded = await uploadFileToDriveFolder(
          folderId,
          targetFy || fy,
          file.name,
          file,
          file.type || 'application/octet-stream',
          token
        );
        return { url: uploaded.webViewLink, name: uploaded.name };
      }
      const b64 = await blobToBase64Data(file);
      const uploaded = await callGasBridge<{ url: string; name: string }>(
        'uploadFileToDrive',
        folderId,
        targetFy || fy,
        file.name,
        b64,
        file.type || 'application/octet-stream'
      );
      return { url: uploaded.url, name: uploaded.name };
    } finally {
      setIsSyncing(false);
    }
  };

  const saveReport: AppContextValue['saveReport'] = async (r) => {
    if (!r.project.trim() || !r.reporter.trim() || !r.summary.trim()) {
      throw new Error('กรอกชื่อโครงการ สรุปผล และผู้รายงานให้ครบ');
    }
    const rep: ProjectReport = {
      id: uid('R'),
      fy: r.fy,
      plan: r.plan || '',
      project: r.project.trim(),
      dept: r.dept || '',
      approved: numRound(r.approved),
      spent: numRound(r.spent),
      summary: r.summary,
      issues: r.issues || '',
      status: r.status || 'เสร็จสิ้นตามแผน',
      reporter: r.reporter.trim(),
      date: todayISO(),
      by: currentUser?.username || 'admin',
      files: [],
    };
    const nextSnap = { ...db, reports: [rep, ...db.reports] };
    await persistChange(
      nextSnap,
      'บันทึกรายงานผลโครงการ',
      `บันทึกรายงานผลโครงการ "${rep.project}" ลงระบบและ Google Sheets?`
    );
    return rep;
  };

  const uploadReportDocument: AppContextValue['uploadReportDocument'] = async (reportId, file) => {
    const token = getAccessToken() || googleToken;
    const useBridge = !token && isGasBridgeAvailable();
    if (!token && !useBridge) throw new Error('กรุณาเชื่อมต่อ Google Workspace ก่อนอัปโหลดไฟล์ไปยัง Google Drive');
    const folderId = db.settings.driveFolderId || '';
    if (!folderId && token) throw new Error('ยังไม่ได้ตั้งค่า Folder ID (ตั้งค่าระบบ > ที่เก็บข้อมูล)');
    const rep = db.reports.find((r) => r.id === reportId);
    if (!rep) throw new Error('ไม่พบรายงานโครงการ');

    const ok = await confirmAction(
      'อัปโหลดไฟล์รายงานไปยัง Google Drive',
      `ต้องการอัปโหลดไฟล์ "${file.name}" เข้าโฟลเดอร์ "ปีงบประมาณ ${rep.fy}" และผูกลิงก์กับรายงาน "${rep.project}" หรือไม่?`,
      'อัปโหลดไฟล์'
    );
    if (!ok) return;

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    let fileId = '';
    let fileName = file.name;
    let fileUrl = '';
    if (token) {
      const uploaded = await uploadFileToDriveFolder(
        folderId,
        rep.fy,
        file.name,
        file,
        file.type || 'application/octet-stream',
        token
      );
      fileId = uploaded.id;
      fileName = uploaded.name;
      fileUrl = uploaded.webViewLink;
    } else {
      const b64 = await blobToBase64Data(file);
      const uploaded = await callGasBridge<{ id: string; name: string; url: string }>(
        'uploadFileToDrive',
        folderId,
        rep.fy,
        file.name,
        b64,
        file.type || 'application/octet-stream'
      );
      fileId = uploaded.id || uid('DF');
      fileName = uploaded.name || file.name;
      fileUrl = uploaded.url;
    }
    const nextReports = db.reports.map((r) =>
      r.id === reportId
        ? {
            ...r,
            files: [
              ...r.files,
              {
                id: fileId,
                name: fileName,
                url: fileUrl,
                type: (ext === 'pdf' ? 'PDF' : 'Word') as 'PDF' | 'Word',
                by: currentUser?.username || 'admin',
                date: todayISO(),
              },
            ],
          }
        : r
    );
    const nextSnap = { ...db, reports: nextReports };
    setDb(nextSnap);
    await syncRemoteSnapshot(nextSnap);
    setLastSyncedAt(new Date().toLocaleTimeString('th-TH'));
  };

  const deleteReportDocument: AppContextValue['deleteReportDocument'] = async (reportId, fileId) => {
    const ok = await confirmAction(
      'ลบไฟล์รายงานออกจาก Google Drive',
      'ไฟล์จะถูกลบออกจาก Google Drive และถอดลิงก์ออกจากรายงานโครงการ ยืนยันหรือไม่?',
      'ลบไฟล์',
      true
    );
    if (!ok) return;

    const token = getAccessToken() || googleToken;
    if (token) {
      await deleteDriveFile(fileId, token);
    }
    const nextSnap = {
      ...db,
      reports: db.reports.map((r) =>
        r.id === reportId ? { ...r, files: r.files.filter((f) => f.id !== fileId) } : r
      ),
    };
    setDb(nextSnap);
    if (hasRemoteSync()) {
      await syncRemoteSnapshot(nextSnap);
    }
  };

  const createLoan: AppContextValue['createLoan'] = async (d) => {
    const amount = numRound(d.amount);
    const borrower = d.borrower.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || !/^\d{4}-\d{2}-\d{2}$/.test(d.due)) {
      throw new Error('วันที่ยืมและกำหนดส่งใช้ไม่ถูกต้อง');
    }
    if (d.due < d.date) throw new Error('กำหนดส่งใช้ต้องไม่ก่อนวันที่ยืม');
    if (!(amount > 0) || !borrower) throw new Error('กรอกชื่อผู้ยืมและจำนวนเงินให้ครบ');
    if (!LOAN_PURPOSES.includes(d.purpose)) {
      throw new Error('ให้ยืมได้เฉพาะ ค่าจ้างชั่วคราว ค่าตอบแทนใช้สอยและวัสดุ ค่าสาธารณูปโภค และอาหารกลางวัน');
    }
    if (!d.approved) throw new Error('ต้องได้รับอนุมัติจากผู้อำนวยการก่อน (ติ๊กยืนยันการอนุมัติ)');

    const old = loansFull().find(
      (l) => l.out > 0.004 && l.borrower.trim().toLowerCase() === borrower.toLowerCase()
    );
    if (old) {
      throw new Error(
        `ผู้ยืมยังส่งใช้เงินยืมรายเก่าไม่เสร็จ (${old.no} ค้าง ${old.out.toFixed(2)} บาท) ห้ามอนุมัติยืมรายใหม่`
      );
    }

    const targetFy = fyOf(d.date);
    const hasOpen = db.transactions.some((t) => t.fy === targetFy && t.kind === 'open');
    const bal = db.transactions
      .filter((t) => t.fund === d.fund && (hasOpen ? t.fy === targetFy : t.fy <= targetFy))
      .map((t) => normalizeTransactionAccounting(t))
      .reduce((s, t) => s + t.rec - t.pay, 0);
    if (amount > bal + 0.001) {
      throw new Error(`ยอดให้ยืมเกินเงินคงเหลือของประเภทนี้ (คงเหลือ ${bal.toFixed(2)} บาท)`);
    }
    const no = nextDocNo('บย', d.date);
    const txId = uid('T');
    const tx: Transaction = {
      id: txId,
      date: d.date,
      fy: targetFy,
      fund: d.fund,
      doc: no,
      desc: `จ่ายให้ยืม ${d.purpose} – ${borrower}`,
      rec: 0,
      pay: amount,
      loc: d.loc,
      kind: 'loan',
      by: currentUser?.username || 'admin',
      bank: d.loc === 'bank' ? d.bank : '',
    };
    const loan: Loan = {
      id: uid('L'),
      no,
      date: d.date,
      fy: targetFy,
      fund: d.fund,
      borrower,
      purpose: d.purpose,
      amount,
      due: d.due,
      txId,
      by: currentUser?.username || 'admin',
    };
    const nextSnap = {
      ...db,
      transactions: [...db.transactions, tx],
      loans: [loan, ...db.loans],
    };
    await persistChange(
      nextSnap,
      'บันทึกสัญญายืมเงิน',
      `สร้างสัญญายืมเงิน ${no} ผู้ยืม ${borrower} จำนวน ${amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท?`
    );
    return no;
  };

  const returnLoan: AppContextValue['returnLoan'] = async (d) => {
    const v = numRound(d.voucher);
    const c = numRound(d.cash);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) throw new Error('วันที่ไม่ถูกต้อง');
    if (v < 0 || c < 0 || v + c <= 0) throw new Error('กรอกยอดส่งใช้ด้วยใบสำคัญและ/หรือเงินสด');
    if (v > 0 && !d.voucherNo.trim()) throw new Error('ส่งใช้ด้วยใบสำคัญ ต้องระบุเลขที่ใบสำคัญ (บค/บจ/บคล)');
    if (c > 0 && !d.cashNo.trim()) throw new Error('ส่งใช้เป็นเงิน ต้องระบุเลขที่ใบเสร็จรับเงิน (บร)');

    const loan = loansFull().find((l) => l.id === d.loanId);
    if (!loan) throw new Error('ไม่พบสัญญายืมเงิน');
    if (d.date < loan.date) throw new Error('วันที่ส่งใช้ต้องไม่ก่อนวันที่ยืม');
    if (v + c > loan.out + 0.004) {
      throw new Error(`ยอดส่งใช้เกินยอดค้างชำระ (ค้าง ${loan.out.toFixed(2)} บาท)`);
    }

    let txId = '';
    const extraTx: Transaction[] = [];
    if (c > 0) {
      txId = uid('T');
      extraTx.push({
        id: txId,
        date: d.date,
        fy: fyOf(d.date),
        fund: loan.fund,
        doc: d.cashNo.trim(),
        desc: `รับคืนเงินยืม ${loan.no} – ${loan.borrower}`,
        rec: c,
        pay: 0,
        loc: d.loc,
        kind: 'loanret',
        by: currentUser?.username || 'admin',
        bank: d.loc === 'bank' ? d.bank : '',
      });
    }

    const ret: LoanReturn = {
      id: uid('LR'),
      loan: loan.id,
      date: d.date,
      fy: fyOf(d.date),
      fund: loan.fund,
      voucherNo: d.voucherNo.trim(),
      voucher: v,
      cashNo: d.cashNo.trim(),
      cash: c,
      loc: c > 0 ? d.loc : '',
      bank: c > 0 && d.loc === 'bank' ? d.bank : '',
      txId,
      by: currentUser?.username || 'admin',
    };

    const nextSnap = {
      ...db,
      transactions: [...db.transactions, ...extraTx],
      loanRets: [...db.loanRets, ret],
    };
    await persistChange(
      nextSnap,
      'บันทึกการส่งใช้เงินยืม',
      `บันทึกส่งใช้เงินยืม ${loan.no} รวม ${(v + c).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท?`
    );
  };

  const deleteLoan: AppContextValue['deleteLoan'] = async (id) => {
    if (db.loanRets.some((r) => r.loan === id)) {
      throw new Error('มีการส่งใช้เงินยืมแล้ว ให้ลบรายการส่งใช้ก่อน');
    }
    const loan = db.loans.find((l) => l.id === id);
    if (!loan) return;
    const ok = await confirmAction(
      'ลบสัญญายืมเงิน',
      `ยืนยันลบสัญญา ${loan.no} และรายการจ่ายให้ยืมในทะเบียน?`,
      'ลบสัญญา',
      true
    );
    if (!ok) return;

    const nextSnap = {
      ...db,
      loans: db.loans.filter((l) => l.id !== id),
      transactions: db.transactions.filter((t) => t.id !== loan.txId),
    };
    setDb(nextSnap);
    if (hasRemoteSync()) {
      await syncRemoteSnapshot(nextSnap);
    }
  };

  const deleteLoanReturn: AppContextValue['deleteLoanReturn'] = async (id) => {
    const ret = db.loanRets.find((r) => r.id === id);
    if (!ret) return;
    const ok = await confirmAction('ลบรายการส่งใช้เงินยืม', 'ยืนยันลบรายการส่งใช้เงินยืมนี้?', 'ลบรายการ', true);
    if (!ok) return;

    const nextSnap = {
      ...db,
      loanRets: db.loanRets.filter((r) => r.id !== id),
      transactions: ret.txId ? db.transactions.filter((t) => t.id !== ret.txId) : db.transactions,
    };
    setDb(nextSnap);
    if (hasRemoteSync()) {
      await syncRemoteSnapshot(nextSnap);
    }
  };

  const markReportSent: AppContextValue['markReportSent'] = async (key, on) => {
    const nextMarkers = { ...(db.settings.sentMarkers || {}) };
    if (on) nextMarkers[key] = todayISO();
    else delete nextMarkers[key];

    const nextSnap = {
      ...db,
      settings: { ...db.settings, sentMarkers: nextMarkers },
    };
    await persistChange(
      nextSnap,
      on ? 'บันทึกว่าส่งรายงานแล้ว' : 'ยกเลิกสถานะการส่งรายงาน',
      'ยืนยันอัปเดตสถานะในปฏิทินส่งรายงาน?'
    );
  };

  const saveSettings: AppContextValue['saveSettings'] = async (s) => {
    if (s.schoolName !== undefined && !s.schoolName.trim()) {
      throw new Error('ต้องระบุชื่อโรงเรียน');
    }
    const nextSnap = {
      ...db,
      settings: { ...db.settings, ...s },
    };
    await persistChange(nextSnap, 'บันทึกข้อมูลโรงเรียน', 'ยืนยันบันทึกการตั้งค่าโรงเรียนลงระบบและ Google Sheets?');
  };

  const saveFunds: AppContextValue['saveFunds'] = async (nextFunds) => {
    if (!nextFunds.length) throw new Error('ต้องมีประเภทเงินอย่างน้อย 1 รายการ');
    const cleaned = nextFunds.map((f) => ({
      id: f.id.trim(),
      name: f.name.trim() || f.id.trim(),
      group: f.group.trim() || 'อื่น ๆ',
      color: sanitizeHexColor(f.color, '#64748b'),
    }));
    const nextSnap = { ...db, funds: cleaned };
    await persistChange(
      nextSnap,
      'บันทึกประเภทเงิน (FIN_FundTypes)',
      `ยืนยันบันทึกประเภทเงินจำนวน ${cleaned.length} รายการลงระบบและแท็บ FIN_FundTypes ในชีตไอดี?`
    );
  };

  const saveAsset: AppContextValue['saveAsset'] = async (key, dataUrl) => {
    const nextSnap = {
      ...db,
      assets: { ...db.assets, [key]: dataUrl },
    };
    await persistChange(
      nextSnap,
      dataUrl ? 'บันทึกรูปภาพ/ลายเซ็น' : 'ลบรูปภาพ/ลายเซ็น',
      'ยืนยันอัปเดตข้อมูลรูปภาพในระบบและ Google Sheets?'
    );
  };

  const saveUser: AppContextValue['saveUser'] = async (u) => {
    if (!currentUser || currentUser.role !== 'admin') {
      throw new Error('เฉพาะแอดมินเท่านั้นที่สามารถกำหนดผู้ใช้งานและรหัสผ่านได้');
    }
    const un = u.username.trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,20}$/.test(un)) {
      throw new Error('ชื่อผู้ใช้ใช้ได้เฉพาะ a-z ตัวเลข _ . - ยาว 3-20 ตัว');
    }
    const exists = db.users.find((x) => x.username.toLowerCase() === un);
    const trimmedPw = (u.pw || '').trim();
    if (!exists && !trimmedPw) throw new Error('ผู้ใช้ใหม่ต้องกำหนดรหัสผ่าน');
    if (trimmedPw && trimmedPw.length < 4) throw new Error('รหัสผ่านต้องยาวอย่างน้อย 4 ตัว');

    const othersActiveAdmin = db.users.filter(
      (x) => x.role === 'admin' && x.active && x.username.toLowerCase() !== un
    ).length;
    if (othersActiveAdmin === 0 && !(u.role === 'admin' && u.active)) {
      throw new Error('ต้องมีแอดมินที่ใช้งานอยู่อย่างน้อย 1 คน');
    }

    const finalPw = trimmedPw ? await hashPassword(trimmedPw) : exists!.pw;

    const finalUser: AppUser = {
      username: un,
      name: u.name.trim() || un,
      role: u.role,
      active: u.active,
      pw: finalPw,
      permissions:
        u.role === 'admin'
          ? { ...ADMIN_PERMISSIONS }
          : u.permissions || { ...DEFAULT_STAFF_PERMISSIONS },
    };

    const nextUsers = exists
      ? db.users.map((x) => (x.username.toLowerCase() === un ? finalUser : x))
      : [...db.users, finalUser];
    const nextSnap = { ...db, users: nextUsers };
    await persistChange(
      nextSnap,
      'บันทึกข้อมูลผู้ใช้งานและเก็บลงชีตไอดี',
      `บันทึกชื่อผู้ใช้ "${finalUser.username}" (${finalUser.role === 'admin' ? 'แอดมิน' : 'ผู้ใช้/เจ้าหน้าที่'}) และซิงก์ลงแท็บ FIN_Users ของชีตไอดี ${spreadsheetId} หรือไม่?`
    );
    if (currentUser.username.toLowerCase() === un) {
      setCurrentUser(finalUser);
    }
  };

  const deleteUser: AppContextValue['deleteUser'] = async (username) => {
    if (!currentUser || currentUser.role !== 'admin') {
      throw new Error('เฉพาะแอดมินเท่านั้นที่สามารถลบบัญชีผู้ใช้ได้');
    }
    const un = username.trim().toLowerCase();
    if (currentUser.username.toLowerCase() === un) {
      throw new Error('ไม่สามารถลบบัญชีแอดมินที่กำลังเข้าสู่ระบบอยู่ได้');
    }
    const target = db.users.find((x) => x.username.toLowerCase() === un);
    if (!target) throw new Error('ไม่พบผู้ใช้งานที่ต้องการลบ');

    const othersActiveAdmin = db.users.filter(
      (x) => x.role === 'admin' && x.active && x.username.toLowerCase() !== un
    ).length;
    if (target.role === 'admin' && othersActiveAdmin === 0) {
      throw new Error('ต้องมีแอดมินที่ใช้งานอยู่อย่างน้อย 1 คน');
    }

    const ok = await confirmAction(
      'ยืนยันการลบผู้ใช้งาน',
      `ต้องการลบบัญชี "${target.name}" (${target.username}) ออกจากระบบและแท็บ FIN_Users ในชีตไอดีหรือไม่?`,
      'ลบผู้ใช้งาน',
      true
    );
    if (!ok) return;

    const nextSnap = {
      ...db,
      users: db.users.filter((x) => x.username.toLowerCase() !== un),
    };
    setDb(nextSnap);
    if (hasRemoteSync()) {
      setIsSyncing(true);
      try {
        await syncRemoteSnapshot(nextSnap);
        setLastSyncedAt(new Date().toLocaleTimeString('th-TH'));
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const syncUsersWithSheet: AppContextValue['syncUsersWithSheet'] = async (mode, customSheetId) => {
    const token = getAccessToken() || googleToken;
    const useBridge = !token && isGasBridgeAvailable();
    if (!token && !useBridge) {
      throw new Error('กรุณาเชื่อมต่อ Google Workspace (ปุ่ม "เชื่อมต่อ Google") ก่อนซิงก์ข้อมูลกับชีตไอดี');
    }
    const targetId = extractSpreadsheetId(customSheetId || spreadsheetId);
    if (!targetId) throw new Error('กรุณาระบุ Google Sheet ID');
    if (customSheetId && targetId !== spreadsheetId) {
      setSpreadsheetId(targetId);
    }
    setIsSyncing(true);
    try {
      if (mode === 'pull') {
        const remoteUsers = token
          ? await loadUsersFromGoogleSheet(targetId, token)
          : await callGasBridge<AppUser[]>('getUsersFromSheet', targetId);
        setDb((prev) => ({ ...prev, users: remoteUsers }));
        setLastSyncedAt(new Date().toLocaleTimeString('th-TH'));
        return remoteUsers.length;
      } else {
        if (!currentUser || currentUser.role !== 'admin') {
          throw new Error('เฉพาะแอดมินเท่านั้นที่สามารถบันทึกรหัสลงชีตไอดีได้');
        }
        if (token) {
          await syncUsersToGoogleSheet(targetId, token, db.users);
        } else {
          await callGasBridge('syncUsersToSheet', targetId, db.users);
        }
        setLastSyncedAt(new Date().toLocaleTimeString('th-TH'));
        return db.users.length;
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const saveBank: AppContextValue['saveBank'] = async (b) => {
    if (!b.bank.trim() || !b.accountName.trim()) throw new Error('ต้องระบุชื่อธนาคารและชื่อบัญชี');
    if (!/^[0-9-]{6,20}$/.test(b.accountNo.trim())) {
      throw new Error('เลขที่บัญชีใช้ตัวเลขและขีด (-) ยาว 6-20 ตัว');
    }
    const bankObj: BankAccount = {
      id: b.id || uid('B'),
      bank: b.bank.trim(),
      accountNo: b.accountNo.trim(),
      accountName: b.accountName.trim(),
      note: b.note.trim(),
      active: b.active,
    };
    const nextBanks = b.id
      ? db.banks.map((x) => (x.id === b.id ? bankObj : x))
      : [...db.banks, bankObj];
    const nextSnap = { ...db, banks: nextBanks };
    await persistChange(nextSnap, 'บันทึกบัญชีธนาคาร', `บันทึกบัญชี ${bankObj.bank} เลขที่ ${bankObj.accountNo}?`);
  };

  const saveDriveFolder: AppContextValue['saveDriveFolder'] = async (idOrUrl) => {
    const id = extractDriveId(idOrUrl);
    if (!id) throw new Error('รูปแบบ Folder ID ไม่ถูกต้อง (วางรหัสโฟลเดอร์หรือลิงก์โฟลเดอร์ได้)');
    const token = getAccessToken() || googleToken;
    let folderName = id;
    if (token) {
      folderName = await getDriveFolderName(id, token);
    }
    const nextSnap = {
      ...db,
      settings: { ...db.settings, driveFolderId: id },
    };
    await persistChange(
      nextSnap,
      'บันทึกโฟลเดอร์ Google Drive',
      `ผูกโฟลเดอร์ "${folderName}" (${id}) สำหรับจัดเก็บไฟล์รายงาน?`
    );
    return folderName;
  };

  const createAndLinkDriveFolder: AppContextValue['createAndLinkDriveFolder'] = async (folderName) => {
    const token = getAccessToken() || googleToken;
    if (!token) throw new Error('กรุณาเชื่อมต่อ Google Workspace ก่อนสร้างโฟลเดอร์');
    const ok = await confirmAction(
      'สร้างโฟลเดอร์ใน Google Drive',
      `สร้างโฟลเดอร์ใหม่ชื่อ "${folderName}" ใน Google Drive ของคุณ?`,
      'สร้างโฟลเดอร์'
    );
    if (!ok) throw new Error('__CANCELLED__');

    const created = await createDriveRootFolder(folderName, token);
    const nextSnap = {
      ...db,
      settings: { ...db.settings, driveFolderId: created.id },
    };
    setDb(nextSnap);
    await syncSnapshotToGoogleSheets(spreadsheetId, token, nextSnap);
    return created;
  };

  /* ---------- Section 4 Official Reports & Director PA ---------- */
  const savePart1Survey: AppContextValue['savePart1Survey'] = async (survey) => {
    const nextSnap = { ...db, part1Survey: survey };
    await persistChange(nextSnap, 'บันทึกข้อมูลรายงานส่วนที่ 1', 'บันทึกข้อมูลพื้นฐานโรงเรียนและบุคลากรลง Google Sheets?');
  };

  const addReceiptEntry: AppContextValue['addReceiptEntry'] = async (entry) => {
    const rec: ReceiptControlEntry = { ...entry, id: uid('RC') };
    const nextSnap = { ...db, receipts: [...db.receipts, rec] };
    await persistChange(nextSnap, 'บันทึกรายการใบเสร็จรับเงิน', `บันทึกใบเสร็จเลขที่ ${rec.receiptNo}?`);
  };

  const deleteReceiptEntry: AppContextValue['deleteReceiptEntry'] = async (id) => {
    const ok = await confirmAction('ลบรายการใบเสร็จรับเงิน', 'ยืนยันลบรายการใบเสร็จนี้ออกจากทะเบียนคุม?', 'ลบรายการ', true);
    if (!ok) return;
    const nextSnap = { ...db, receipts: db.receipts.filter((r) => r.id !== id) };
    setDb(nextSnap);
    if (hasRemoteSync()) await syncRemoteSnapshot(nextSnap);
  };

  const addReceiptRequisition: AppContextValue['addReceiptRequisition'] = async (req) => {
    const item: ReceiptRequisition = { ...req, id: uid('RQ') };
    const nextSnap = { ...db, receiptReqs: [item, ...db.receiptReqs] };
    await persistChange(nextSnap, 'บันทึกใบเบิกใบเสร็จรับเงิน', `บันทึกการขอเบิกใบเสร็จ ${item.qtyRequested} เล่ม?`);
  };

  const saveDirectorEval: AppContextValue['saveDirectorEval'] = async (indicators) => {
    const nextSnap = { ...db, directorEval: indicators };
    await persistChange(
      nextSnap,
      'บันทึกผลการประเมินสัมฤทธิผลฯ ผู้อำนวยการ',
      'ยืนยันบันทึกคะแนนและหลักฐานประกอบการประเมิน PA ลง Google Sheets?'
    );
  };

  const saveActionPlanBook: AppContextValue['saveActionPlanBook'] = async (targetFy, book) => {
    const cleanBook: ActionPlanBook = {
      ...book,
      fy: targetFy,
      updatedAt: todayISO(),
      updatedBy: currentUser?.name || currentUser?.username || 'admin',
    };
    const nextSnap: SheetDatabaseSnapshot = {
      ...db,
      actionPlanBooks: { ...(db.actionPlanBooks || {}), [targetFy]: cleanBook },
    };
    await persistChange(
      nextSnap,
      'บันทึกรูปเล่มแผนปฏิบัติการประจำปี',
      `ยืนยันบันทึก/อัปเดตข้อมูลรูปเล่มแผนปฏิบัติการประจำปีงบประมาณ ${targetFy} ลงฐานข้อมูลและ Google Sheets?`
    );
  };

  const deleteActionPlanBook: AppContextValue['deleteActionPlanBook'] = async (targetFy) => {
    const ok = await confirmAction(
      'ลบข้อมูลรูปเล่มแผนปฏิบัติการ',
      `ต้องการลบข้อมูลรูปเล่มแผนปฏิบัติการปีงบประมาณ ${targetFy} ที่บันทึกไว้หรือไม่? (ข้อมูลโครงการตามแผนหลักจะไม่ถูกลบ)`,
      'ลบข้อมูลรูปเล่ม',
      true
    );
    if (!ok) return;
    const nextBooks = { ...(db.actionPlanBooks || {}) };
    delete nextBooks[targetFy];
    const nextSnap: SheetDatabaseSnapshot = {
      ...db,
      actionPlanBooks: nextBooks,
    };
    setDb(nextSnap);
    if (hasRemoteSync()) {
      setIsSyncing(true);
      try {
        await syncRemoteSnapshot(nextSnap);
        setLastSyncedAt(new Date().toLocaleTimeString('th-TH'));
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const saveThaiReportToSheet: AppContextValue['saveThaiReportToSheet'] = async (sheetTitle, rows2D) => {
    const token = getAccessToken() || googleToken;
    const useBridge = !token && isGasBridgeAvailable();
    if (!token && !useBridge) {
      throw new Error('กรุณาเชื่อมต่อ Google Workspace (ปุ่ม Sign in with Google) ก่อนบันทึกเข้า Google Sheets');
    }

    const ok = await confirmAction(
      `บันทึกข้อมูลลงแท็บ "${sheetTitle}"`,
      `ระบบจะสร้างแท็บ "${sheetTitle}" (หากยังไม่มี) และเขียนตารางข้อมูลรายงานลงใน Google Sheet ID: ${spreadsheetId}`,
      'บันทึกลง Google Sheet'
    );
    if (!ok) return;

    setIsSyncing(true);
    try {
      if (token) {
        await ensureSpreadsheetStructure(spreadsheetId, token);
        await writeSheetRows(spreadsheetId, sheetTitle, rows2D, token);
      } else {
        await callGasBridge('saveThaiReport', spreadsheetId, sheetTitle, rows2D);
      }
      setLastSyncedAt(new Date().toLocaleTimeString('th-TH'));
    } finally {
      setIsSyncing(false);
    }
  };

  const archivePdfReport: AppContextValue['archivePdfReport'] = async ({
    reportKey,
    reportTitle,
    fileName,
    pdfBlob,
    uploadToDrive,
  }) => {
    const token = getAccessToken() || googleToken;
    const useBridge = !token && isGasBridgeAvailable();
    let driveFileId = '';
    let driveUrl = '';

    if (uploadToDrive && token && db.settings.driveFolderId) {
      const ok = await confirmAction(
        'บันทึก PDF ลง Google Drive และ Google Sheets',
        `อัปโหลดไฟล์ "${fileName}" ไปยัง Google Drive และบันทึกประวัติลงแท็บ "คลังเอกสาร_PDF" ใน Google Sheets?`,
        'ยืนยันบันทึก'
      );
      if (!ok) throw new Error('__CANCELLED__');

      const uploaded = await uploadFileToDriveFolder(
        db.settings.driveFolderId,
        fy,
        fileName,
        pdfBlob,
        'application/pdf',
        token
      );
      driveFileId = uploaded.id;
      driveUrl = uploaded.webViewLink;
    } else if (uploadToDrive && useBridge) {
      const ok = await confirmAction(
        'บันทึก PDF ลง Google Drive และ Google Sheets',
        `อัปโหลดไฟล์ "${fileName}" ไปยัง Google Drive และบันทึกประวัติลงแท็บ "คลังเอกสาร_PDF" ใน Google Sheets?`,
        'ยืนยันบันทึก'
      );
      if (!ok) throw new Error('__CANCELLED__');
      const b64 = await blobToBase64Data(pdfBlob);
      const saved = await callGasBridge<{ url: string; name: string; id?: string }>(
        'savePdfToDrive',
        db.settings.driveFolderId || '',
        fy,
        reportKey,
        reportTitle,
        fileName,
        b64,
        currentUser?.name || currentUser?.username || 'ผู้ใช้งาน',
        spreadsheetId
      );
      driveFileId = saved.id || '';
      driveUrl = saved.url || '';
    } else if (token || useBridge) {
      const ok = await confirmAction(
        'บันทึกประวัติ PDF ลง Google Sheets',
        `บันทึกข้อมูลเอกสาร "${reportTitle}" ลงแท็บ "คลังเอกสาร_PDF" ใน Google Sheets?`,
        'บันทึกข้อมูล'
      );
      if (!ok) throw new Error('__CANCELLED__');
    }

    const record: PdfArchiveRecord = {
      id: uid('PDF'),
      fy,
      reportKey,
      reportTitle,
      fileName,
      driveFileId,
      driveUrl: driveUrl || 'ดาวน์โหลดแล้ว (ในเครื่อง)',
      createdAt: todayISO(),
      createdBy: currentUser?.name || currentUser?.username || 'ผู้ใช้งาน',
    };

    const nextSnap = {
      ...db,
      pdfArchive: [record, ...db.pdfArchive],
    };
    setDb(nextSnap);

    if (token) {
      setIsSyncing(true);
      try {
        await ensureSpreadsheetStructure(spreadsheetId, token);
        await appendSheetRow(
          spreadsheetId,
          'คลังเอกสาร_PDF',
          [
            record.id,
            record.fy,
            record.reportKey,
            record.reportTitle,
            record.fileName,
            record.driveUrl || '',
            record.createdAt,
            record.createdBy,
          ],
          token
        );
        setLastSyncedAt(new Date().toLocaleTimeString('th-TH'));
      } finally {
        setIsSyncing(false);
      }
    } else if (useBridge && !uploadToDrive) {
      setIsSyncing(true);
      try {
        await syncRemoteSnapshot(nextSnap);
        setLastSyncedAt(new Date().toLocaleTimeString('th-TH'));
      } finally {
        setIsSyncing(false);
      }
    }

    return record;
  };

  return (
    <AppContext.Provider
      value={{
        fy,
        setFy,
        availableYears,
        navRequest,
        requestNavigate,
        clearNavRequest,
        googleUser,
        googleToken,
        isGoogleConnected,
        gasBridgeMode,
        isSyncing,
        spreadsheetId,
        lastSyncedAt,
        connectGoogleWorkspace,
        disconnectGoogleWorkspace,
        pullFromGoogleSheets,
        pushToGoogleSheets,
        createAndConnectNewSheet,
        changeSpreadsheetId,
        currentUser,
        loginAppUser,
        logoutAppUser,
        hasPermission,
        canAccessMenu,
        db,
        fundName,
        includeSignatures,
        setIncludeSignatures,
        dashboard,
        getDailyReport,
        getRegister,
        getVoucherRegister,
        getChecks,
        nextDocNo,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        getClosingBalancesForFy,
        saveOpeningBalances,
        saveSubsidy,
        deleteSubsidy,
        saveBudgetDoc,
        createPlansFromDoc,
        confirmPlanCheck,
        savePlan,
        deletePlan,
        saveRequest,
        updateRequest,
        deleteRequest,
        setRequestStatus,
        payRequest,
        uploadRefDocument,
        saveReport,
        uploadReportDocument,
        deleteReportDocument,
        createLoan,
        returnLoan,
        deleteLoan,
        deleteLoanReturn,
        markReportSent,
        saveSettings,
        saveFunds,
        saveAsset,
        saveUser,
        deleteUser,
        syncUsersWithSheet,
        saveBank,
        saveDriveFolder,
        createAndLinkDriveFolder,
        savePart1Survey,
        addReceiptEntry,
        deleteReceiptEntry,
        addReceiptRequisition,
        saveDirectorEval,
        saveActionPlanBook,
        deleteActionPlanBook,
        saveThaiReportToSheet,
        archivePdfReport,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};
