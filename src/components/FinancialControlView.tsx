import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LOAN_PURPOSES } from '../types/finance';
import { useApp } from '../context/AppContext';
import {
  addDaysISO,
  alertError,
  classifyDocDirection,
  DOC_PREFIX_OPTIONS,
  escHtml,
  extractDocPrefix,
  fmt,
  fyOf,
  isGeneralSubsidyEnvelopePlan,
  normalizeTransactionAccounting,
  numRound,
  thaiBaht,
  thDate,
  thMonth,
  toastSuccess,
  todayISO,
} from '../utils/formatters';
import { classify2544Category, getPrimaryFundId, resolveFundRole } from '../utils/fundMapping';
import { exportElementToPdf, exportHtmlToWord, printHtmlSection } from '../services/exportService';
import {
  DailyBalanceOfficialForm,
  OffBudgetLedgerOfficialForm,
  buildFundLedgerSections,
} from './OfficialLedgerForms';
import { SignatureToggle } from './SignatureToggle';
import {
  Printer,
  FileText,
  Download,
  CheckCircle2,
  AlertTriangle,
  Upload,
  Pencil,
  Trash2,
  Save,
  X,
  Lock,
  RefreshCw,
  Search,
  ArrowUpRight,
  Wallet,
  Landmark,
  Building2,
  RotateCcw,
} from 'lucide-react';

type FinTab = 'open' | 'req' | 'loan' | 'reg' | 'vouch' | 'daily' | 'chk';

export const FinancialControlView: React.FC = () => {
  const {
    fy,
    db,
    fundName,
    includeSignatures,
    hasPermission,
    isGoogleConnected,
    navRequest,
    clearNavRequest,
    nextDocNo,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    getClosingBalancesForFy,
    saveOpeningBalances,
    saveRequest,
    updateRequest,
    deleteRequest,
    setRequestStatus,
    payRequest,
    uploadRefDocument,
    createLoan,
    returnLoan,
    deleteLoan,
    deleteLoanReturn,
    getRegister,
    getVoucherRegister,
    getDailyReport,
    getChecks,
    markReportSent,
    archivePdfReport,
  } = useApp();

  const [tab, setTab] = useState<FinTab>(() =>
    navRequest?.route === 'fin' && navRequest.subTab
      ? (navRequest.subTab as FinTab)
      : 'req'
  );

  useEffect(() => {
    if (navRequest?.route === 'fin' && navRequest.subTab) {
      setTab(navRequest.subTab as FinTab);
      clearNavRequest();
    }
  }, [navRequest, clearNavRequest]);

  /* ---------- 0. Opening Balances From Previous FY ---------- */
  const defaultOpenDateForFy = `${fy - 544}-10-01`;
  const [openDate, setOpenDate] = useState<string>(defaultOpenDateForFy);
  const [openDoc, setOpenDoc] = useState<string>('ยอดยกมา');
  const [openRows, setOpenRows] = useState<
    Record<string, { cash: string; bank: string; bankId: string; depo: string }>
  >({});
  const [savingOpen, setSavingOpen] = useState(false);

  const savedOpenTxsForFy = useMemo(
    () =>
      db.transactions
        .filter((t) => t.fy === fy && t.kind === 'open')
        .map((t) => normalizeTransactionAccounting(t)),
    [db.transactions, fy]
  );

  useEffect(() => {
    const defaultBankId = db.banks.find((b) => b.active)?.id || '';
    const map: Record<string, { cash: string; bank: string; bankId: string; depo: string }> = {};
    const numAcc: Record<string, { cash: number; bank: number; depo: number; bankId: string }> = {};
    db.funds.forEach((f) => {
      numAcc[f.id] = { cash: 0, bank: 0, depo: 0, bankId: defaultBankId };
    });
    savedOpenTxsForFy.forEach((t) => {
      const slot = numAcc[t.fund];
      if (!slot) return;
      const net = numRound(t.rec - t.pay);
      if (t.loc === 'cash') slot.cash = numRound(slot.cash + net);
      else if (t.loc === 'depo') slot.depo = numRound(slot.depo + net);
      else {
        slot.bank = numRound(slot.bank + net);
        if (t.bank) slot.bankId = t.bank;
      }
    });
    db.funds.forEach((f) => {
      const s = numAcc[f.id];
      map[f.id] = {
        cash: s.cash > 0.004 ? String(s.cash) : '',
        bank: s.bank > 0.004 ? String(s.bank) : '',
        bankId: s.bankId,
        depo: s.depo > 0.004 ? String(s.depo) : '',
      };
    });
    setOpenRows(map);
    setOpenDate(savedOpenTxsForFy[0]?.date || `${fy - 544}-10-01`);
    setOpenDoc(savedOpenTxsForFy[0]?.doc || 'ยอดยกมา');
  }, [fy, db.funds, db.banks, savedOpenTxsForFy]);

  const updateOpenRowField = (
    fundId: string,
    field: 'cash' | 'bank' | 'bankId' | 'depo',
    value: string
  ) => {
    const fallbackBankId = db.banks.find((b) => b.active)?.id || '';
    setOpenRows((prev) => ({
      ...prev,
      [fundId]: {
        cash: prev[fundId]?.cash || '',
        bank: prev[fundId]?.bank || '',
        bankId: prev[fundId]?.bankId ?? fallbackBankId,
        depo: prev[fundId]?.depo || '',
        [field]: value,
      },
    }));
  };

  const openGridTotals = useMemo(() => {
    let cash = 0;
    let bank = 0;
    let depo = 0;
    db.funds.forEach((f) => {
      const r = openRows[f.id];
      if (!r) return;
      cash = numRound(cash + (Number(r.cash) || 0));
      bank = numRound(bank + (Number(r.bank) || 0));
      depo = numRound(depo + (Number(r.depo) || 0));
    });
    const total = numRound(cash + bank + depo);
    const schoolIncomeId = getPrimaryFundId(db.funds, 'school_income', 'F12');
    const incomeCash = numRound(Number(openRows[schoolIncomeId]?.cash) || 0);
    const limit = db.settings.schoolSize === 'large' ? 30000 : 20000;
    return {
      cash,
      bank,
      depo,
      total,
      incomeCash,
      limit,
      overLimit: incomeCash > limit,
    };
  }, [db.funds, db.settings.schoolSize, openRows]);

  const handleCarryFromPrevFy = () => {
    const prevRows = getClosingBalancesForFy(fy - 1);
    const prevTotal = prevRows.reduce((s, r) => s + r.cash + r.bank + r.depo, 0);
    if (prevTotal <= 0.004) {
      alertError(
        `ไม่พบยอดเงินคงเหลือสิ้นปีงบประมาณ ${fy - 1} สำหรับยกมา (สามารถกรอกตัวเลขยอดยกมาในตารางด้านล่างได้โดยตรง)`
      );
      return;
    }
    const nextMap: Record<string, { cash: string; bank: string; bankId: string; depo: string }> = {};
    prevRows.forEach((r) => {
      nextMap[r.fund] = {
        cash: r.cash > 0.004 ? String(r.cash) : '',
        bank: r.bank > 0.004 ? String(r.bank) : '',
        bankId: r.bankId,
        depo: r.depo > 0.004 ? String(r.depo) : '',
      };
    });
    setOpenRows(nextMap);
    toastSuccess(
      `ดึงยอดคงเหลือสิ้นปี ${fy - 1} รวม ${fmt(prevTotal)} บาท มาแสดงแล้ว`,
      'ตรวจสอบความถูกต้อง แล้วกด "บันทึกยอดยกมาทั้งหมด"'
    );
  };

  const handleClearOpenGrid = () => {
    const fallbackBankId = db.banks.find((b) => b.active)?.id || '';
    const emptyMap: Record<string, { cash: string; bank: string; bankId: string; depo: string }> = {};
    db.funds.forEach((f) => {
      emptyMap[f.id] = { cash: '', bank: '', bankId: openRows[f.id]?.bankId || fallbackBankId, depo: '' };
    });
    setOpenRows(emptyMap);
  };

  const handleSaveOpeningBalances = async () => {
    setSavingOpen(true);
    try {
      const rows = db.funds.map((f) => {
        const r = openRows[f.id];
        return {
          fund: f.id,
          cash: Number(r?.cash) || 0,
          bank: Number(r?.bank) || 0,
          bankId: r?.bankId || '',
          depo: Number(r?.depo) || 0,
        };
      });
      const count = await saveOpeningBalances(fy, {
        date: openDate,
        doc: openDoc,
        rows,
      });
      toastSuccess(
        count > 0
          ? `บันทึกยอดยกมาปีงบประมาณ ${fy} จำนวน ${count} รายการเรียบร้อย`
          : `ล้างรายการยอดยกมาปีงบประมาณ ${fy} เรียบร้อย`,
        'คำนวณเข้าเงินสดในมือ สมุดเงินสด และรายงานประจำวันแล้ว'
      );
    } catch (err: any) {
      if (err.message !== '__CANCELLED__') alertError(err.message);
    } finally {
      setSavingOpen(false);
    }
  };

  /* ---------- 1. Requests & Pay ---------- */
  const headFund =
    db.allocDocs[fy]?.headFund ||
    getPrimaryFundId(db.funds, ['head_general', 'head_primary', 'head_pre'], 'F04');

  const plansForFy = useMemo(() => {
    return db.plans
      .filter((p) => p.fy === fy)
      .map((p) => {
        const used = db.requests
          .filter((r) => r.plan === p.id && (r.status === 'อนุมัติแล้ว' || r.status === 'จ่ายเงินแล้ว'))
          .reduce((s, r) => s + r.amount, 0);
        return {
          ...p,
          left: numRound(p.amount - used),
          isEnvelope: isGeneralSubsidyEnvelopePlan(p, headFund),
        };
      });
  }, [db.plans, db.requests, fy, headFund]);

  const realPlansForFy = useMemo(() => plansForFy.filter((p) => !p.isEnvelope), [plansForFy]);
  const envelopePlansForFy = useMemo(() => plansForFy.filter((p) => p.isEnvelope), [plansForFy]);

  const [rDate, setRDate] = useState(todayISO());
  const [rPlan, setRPlan] = useState('');
  const [rFund, setRFund] = useState('');
  const [rItem, setRItem] = useState('');
  const [rAmt, setRAmt] = useState('');
  const [rPerson, setRPerson] = useState('');
  const [rLink, setRLink] = useState('');
  const [editingReqId, setEditingReqId] = useState<string | null>(null);
  const [uploadingReqFile, setUploadingReqFile] = useState(false);
  const [reqSearch, setReqSearch] = useState('');
  const [reqFundFilter, setReqFundFilter] = useState<string>('ALL');
  const [reqStatusFilter, setReqStatusFilter] = useState<string>('ALL');
  const [reqMonthFilter, setReqMonthFilter] = useState<string>('ALL');
  const reqFormRef = useRef<HTMLFormElement | null>(null);
  const reqFileInputRef = useRef<HTMLInputElement | null>(null);
  const ledgerSectionRef = useRef<HTMLDivElement | null>(null);

  // Pay / Sync modal state
  const [payModalId, setPayModalId] = useState<string | null>(null);
  const [payDate, setPayDate] = useState(todayISO());
  const [payDoc, setPayDoc] = useState('');
  const [payLoc, setPayLoc] = useState<'cash' | 'bank' | 'depo'>('bank');
  const [payBank, setPayBank] = useState('');

  const txById = useMemo(
    () => new Map(db.transactions.map((t) => [t.id, t])),
    [db.transactions]
  );

  const reqsForFy = useMemo(
    () =>
      db.requests
        .filter((r) => r.fy === fy)
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    [db.requests, fy]
  );

  const approvedReqsForFy = useMemo(
    () => reqsForFy.filter((r) => r.status === 'อนุมัติแล้ว' || r.status === 'จ่ายเงินแล้ว'),
    [reqsForFy]
  );
  const pendingReqsForFy = useMemo(
    () => reqsForFy.filter((r) => r.status === 'รออนุมัติ'),
    [reqsForFy]
  );
  const readyToSyncReqs = useMemo(
    () => reqsForFy.filter((r) => r.status === 'อนุมัติแล้ว'),
    [reqsForFy]
  );
  const hasApprovedReqForFy = approvedReqsForFy.length > 0;

  const reqMonthOptions = useMemo(() => {
    const months = Array.from(
      new Set(reqsForFy.map((r) => r.date?.slice(0, 7)).filter((m) => /^\d{4}-\d{2}$/.test(m)))
    ).sort((a, b) => (a < b ? 1 : -1));
    return months.map((ym) => {
      const yr = Number(ym.slice(0, 4)) + 543;
      return { value: ym, label: `${thMonth(ym + '-01')} ${yr}` };
    });
  }, [reqsForFy]);

  const filteredReqsForFy = useMemo(() => {
    const q = reqSearch.trim().toLowerCase();
    return reqsForFy.filter((r) => {
      if (reqFundFilter !== 'ALL' && r.fund !== reqFundFilter) return false;
      if (reqStatusFilter !== 'ALL' && r.status !== reqStatusFilter) return false;
      if (reqMonthFilter !== 'ALL' && !r.date.startsWith(reqMonthFilter)) return false;
      if (q) {
        const linkedTx = r.txId ? txById.get(r.txId) : undefined;
        const hay = `${r.date} ${thDate(r.date)} ${r.project} ${r.item} ${r.person} ${fundName(r.fund)} ${r.status} ${r.amount} ${linkedTx?.doc || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reqsForFy, reqFundFilter, reqStatusFilter, reqMonthFilter, reqSearch, txById, fundName]);

  const reqFilteredSummary = useMemo(() => {
    const totalAmount = numRound(filteredReqsForFy.reduce((s, r) => s + r.amount, 0));
    return { count: filteredReqsForFy.length, totalAmount };
  }, [filteredReqsForFy]);

  const activeSelectedPlanId = rPlan || realPlansForFy[0]?.id || plansForFy[0]?.id || '';
  const activeSelectedPlan = useMemo(
    () => plansForFy.find((p) => p.id === activeSelectedPlanId),
    [plansForFy, activeSelectedPlanId]
  );
  const effectiveRFund = rFund || activeSelectedPlan?.fund || db.funds[0]?.id || 'F01';

  const handleReqPlanChange = (planId: string) => {
    setRPlan(planId);
    const p = plansForFy.find((x) => x.id === planId);
    if (p?.fund) {
      setRFund(p.fund);
    }
  };

  const resetReqForm = () => {
    setEditingReqId(null);
    setRDate(todayISO());
    setRPlan('');
    setRFund(plansForFy[0]?.fund || db.funds[0]?.id || 'F01');
    setRItem('');
    setRAmt('');
    setRPerson('');
    setRLink('');
  };

  const startEditRequest = (r: (typeof reqsForFy)[number]) => {
    setEditingReqId(r.id);
    setRDate(r.date || todayISO());
    setRPlan(r.plan);
    setRFund(r.fund || db.funds[0]?.id || 'F01');
    setRItem(r.item);
    setRAmt(String(r.amount));
    setRPerson(r.person);
    setRLink(r.refLink || '');
    reqFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openPaySyncModal = (r: (typeof reqsForFy)[number]) => {
    const linked = r.txId ? txById.get(r.txId) : undefined;
    const baseDate = linked?.date || r.date || todayISO();
    setPayModalId(r.id);
    setPayDate(baseDate);
    setPayDoc(linked?.doc || nextDocNo('บค', baseDate));
    setPayLoc(linked?.loc || 'bank');
    setPayBank(linked?.bank || '');
  };

  const jumpToLedgerTx = (docOrKeyword: string) => {
    setLedgerFundFilter('ALL');
    setLedgerKindFilter('ALL');
    setLedgerSearch(docOrKeyword);
    setTab('req');
    setTimeout(() => {
      ledgerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const submitRequestForm = async () => {
    try {
      const payload = {
        plan: activeSelectedPlanId,
        date: rDate,
        fund: effectiveRFund,
        item: rItem,
        amount: Number(rAmt),
        person: rPerson,
        refLink: rLink,
      };
      if (editingReqId) {
        await updateRequest(editingReqId, payload);
        resetReqForm();
        toastSuccess('บันทึกการแก้ไขและซิงค์ข้อมูลแล้ว');
      } else {
        await saveRequest(payload);
        setRItem('');
        setRAmt('');
        setRLink('');
        toastSuccess('บันทึกคำขอใช้งบประมาณแล้ว');
      }
    } catch (err: any) {
      if (err.message !== '__CANCELLED__') alertError(err.message);
    }
  };

  const handleSaveRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitRequestForm();
  };

  const handleReqFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingReqFile(true);
    try {
      const uploaded = await uploadRefDocument(file, fy);
      setRLink(uploaded.url);
      toastSuccess(`อัปโหลดไฟล์ "${uploaded.name}" แล้ว`, 'สร้างลิงก์เอกสารอ้างอิงเรียบร้อย');
    } catch (err: any) {
      if (err.message !== '__CANCELLED__') alertError(err.message);
    } finally {
      setUploadingReqFile(false);
    }
  };

  /* ---------- 2. Ledger ---------- */
  const [fDate, setFDate] = useState(todayISO());
  const [fFund, setFFund] = useState(db.funds[0]?.id || 'F01');
  const [fDoc, setFDoc] = useState('');
  const [fDesc, setFDesc] = useState('');
  const [fRec, setFRec] = useState('');
  const [fPay, setFPay] = useState('');
  const [fLoc, setFLoc] = useState<'cash' | 'bank' | 'depo'>('bank');
  const [fBank, setFBank] = useState('');
  const [fKind, setFKind] = useState<'normal' | 'open'>('normal');
  const [fPre, setFPre] = useState('บจ');
  const [fRefLink, setFRefLink] = useState('');
  const [linkedReqId, setLinkedReqId] = useState<string>('');
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [uploadingTxFile, setUploadingTxFile] = useState(false);
  const [ledgerFundFilter, setLedgerFundFilter] = useState<string>('ALL');
  const [ledgerKindFilter, setLedgerKindFilter] = useState<'ALL' | 'open' | 'normal'>('ALL');
  const [ledgerSearch, setLedgerSearch] = useState<string>('');
  const ledgerFormRef = useRef<HTMLFormElement | null>(null);
  const txFileInputRef = useRef<HTMLInputElement | null>(null);

  const activeDocPrefix = useMemo(() => extractDocPrefix(fDoc), [fDoc]);
  const activeDocDir = useMemo(
    () => (fKind === 'open' ? 'unknown' : classifyDocDirection(fDoc)),
    [fDoc, fKind]
  );

  const handleDocInputChange = (val: string) => {
    setFDoc(val);
    if (fKind !== 'open') {
      const dir = classifyDocDirection(val);
      if (dir === 'pay' && Number(fRec) > 0 && !(Number(fPay) > 0)) {
        setFPay(fRec);
        setFRec('');
      } else if (dir === 'rec' && Number(fPay) > 0 && !(Number(fRec) > 0)) {
        setFRec(fPay);
        setFPay('');
      }
    }
  };

  const txForFy = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return db.transactions
      .filter((t) => t.fy === fy)
      .map((t) => normalizeTransactionAccounting(t))
      .filter((t) => {
        if (ledgerFundFilter !== 'ALL' && t.fund !== ledgerFundFilter) return false;
        if (ledgerKindFilter === 'open' && t.kind !== 'open') return false;
        if (ledgerKindFilter === 'normal' && t.kind !== 'normal') return false;
        if (q) {
          const hay = `${t.date} ${t.doc} ${t.desc} ${fundName(t.fund)} ${t.rec} ${t.pay}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }, [db.transactions, fy, ledgerFundFilter, ledgerKindFilter, ledgerSearch]);

  const txFilteredSummary = useMemo(() => {
    const recSum = numRound(txForFy.reduce((s, x) => s + x.rec, 0));
    const paySum = numRound(txForFy.reduce((s, x) => s + x.pay, 0));
    return {
      count: txForFy.length,
      recSum,
      paySum,
      net: numRound(recSum - paySum),
    };
  }, [txForFy]);

  const resetLedgerForm = () => {
    setEditingTxId(null);
    setLinkedReqId('');
    setFDoc('');
    setFDesc('');
    setFRec('');
    setFPay('');
    setFRefLink('');
  };

  const applyApprovedReqToLedgerForm = (reqId: string) => {
    setLinkedReqId(reqId);
    const r = readyToSyncReqs.find((x) => x.id === reqId);
    if (!r) return;
    const baseDate = r.date || todayISO();
    setFDate(baseDate);
    setFFund(r.fund || db.funds[0]?.id || 'F01');
    setFKind('normal');
    setFPre('บค');
    setFDoc(nextDocNo('บค', baseDate));
    setFDesc(`${r.project} – ${r.item}`);
    setFRec('');
    setFPay(String(r.amount));
    setFRefLink(r.refLink || '');
  };

  const startEditTx = (x: (typeof txForFy)[number]) => {
    setEditingTxId(x.id);
    setLinkedReqId('');
    setFDate(x.date);
    setFFund(x.fund);
    setFDoc(x.doc);
    const detectedPre = extractDocPrefix(x.doc);
    if (detectedPre && DOC_PREFIX_OPTIONS.some((o) => o.value === detectedPre)) {
      setFPre(detectedPre);
    }
    setFDesc(x.desc);
    setFRec(x.rec > 0 ? String(x.rec) : '');
    setFPay(x.pay > 0 ? String(x.pay) : '');
    setFLoc(x.loc || 'bank');
    setFBank(x.bank || '');
    setFKind(x.kind === 'open' ? 'open' : 'normal');
    setFRefLink(x.refLink || '');
    ledgerFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const submitLedgerForm = async () => {
    try {
      let recVal = Number(fRec) || 0;
      let payVal = Number(fPay) || 0;
      if (fKind !== 'open' && classifyDocDirection(fDoc) === 'pay' && recVal > 0 && payVal === 0) {
        payVal = recVal;
        recVal = 0;
      }
      const payload = {
        date: fDate,
        fund: fFund,
        doc: fDoc,
        desc: fDesc,
        rec: recVal,
        pay: payVal,
        loc: fLoc,
        bank: fLoc === 'bank' ? fBank : '',
        kind: fKind,
        refLink: fRefLink,
        reqId: linkedReqId || undefined,
      };
      if (editingTxId) {
        await updateTransaction(editingTxId, payload);
        resetLedgerForm();
        toastSuccess('บันทึกการแก้ไขรายการในทะเบียนคุมแล้ว');
      } else {
        await addTransaction(payload);
        resetLedgerForm();
        toastSuccess(linkedReqId ? 'บันทึกรายการและซิงค์สถานะคำขอแล้ว' : 'บันทึกรายการในทะเบียนคุมแล้ว');
      }
    } catch (err: any) {
      if (err.message !== '__CANCELLED__') alertError(err.message);
    }
  };

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitLedgerForm();
  };

  const handleTxFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingTxFile(true);
    try {
      const uploaded = await uploadRefDocument(file, fy);
      setFRefLink(uploaded.url);
      toastSuccess(`อัปโหลดเอกสาร "${uploaded.name}" แล้ว`, 'แนบลิงก์เอกสารกับรายการเรียบร้อย');
    } catch (err: any) {
      if (err.message !== '__CANCELLED__') alertError(err.message);
    } finally {
      setUploadingTxFile(false);
    }
  };

  /* ---------- 3. Loans ---------- */
  const [lDate, setLDate] = useState(todayISO());
  const [lDue, setLDue] = useState(addDaysISO(todayISO(), 30));
  const [lFund, setLFund] = useState(() => getPrimaryFundId(db.funds, 'lunch', 'F01'));
  const [lWho, setLWho] = useState('');
  const [lPur, setLPur] = useState(LOAN_PURPOSES[0]);
  const [lAmt, setLAmt] = useState('');
  const [lLoc, setLLoc] = useState<'cash' | 'bank' | 'depo'>('bank');
  const [lBank, setLBank] = useState('');
  const [lOk, setLOk] = useState(false);

  const loansEnriched = useMemo(() => {
    const today = todayISO();
    return [...db.loans]
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .map((l) => {
        const rets = db.loanRets.filter((r) => r.loan === l.id);
        const back = rets.reduce((s, r) => s + r.voucher + r.cash, 0);
        const out = numRound(l.amount - back);
        return {
          ...l,
          rets,
          back: numRound(back),
          out,
          overdue: out > 0.004 && l.due < today,
        };
      });
  }, [db.loans, db.loanRets]);

  const [retModalLoanId, setRetModalLoanId] = useState<string | null>(null);
  const [retDate, setRetDate] = useState(todayISO());
  const [retVoucher, setRetVoucher] = useState('0');
  const [retVNo, setRetVNo] = useState('');
  const [retCash, setRetCash] = useState('0');
  const [retCNo, setRetCNo] = useState('');
  const [retLoc, setRetLoc] = useState<'cash' | 'bank' | 'depo'>('bank');
  const [retBank, setRetBank] = useState('');

  /* ---------- 4. Register ---------- */
  const [gFund, setGFund] = useState(() =>
    getPrimaryFundId(db.funds, 'school_income', 'F12')
  );
  const [gType, setGType] = useState<'1' | '2' | '3'>('1');
  const [gAllFunds, setGAllFunds] = useState(false);
  const [gWithCover, setGWithCover] = useState(true);
  const regRef = useRef<HTMLDivElement | null>(null);

  const regData = useMemo(() => getRegister(fy, gFund), [getRegister, fy, gFund]);
  const isRegStateRevenue = resolveFundRole(regData.fund) === 'state_revenue';

  const regRows = useMemo(() => {
    const bal = { cash: 0, bank: 0, depo: 0 };
    const Y = { rec: 0, debtor: 0, voucher: 0, total: 0 };
    let M = { rec: 0, debtor: 0, voucher: 0, total: 0 };
    let cur = '';
    const rendered: Array<any> = [];

    const flush = () => {
      if (!cur) return;
      rendered.push({ type: 'sub', label: 'รวมเดือนนี้', ...M });
      rendered.push({ type: 'sub', label: 'รวมแต่ต้นปี', ...Y });
    };

    regData.events.forEach((e) => {
      const key = e.date.slice(0, 7);
      let first = false;
      if (key !== cur) {
        flush();
        M = { rec: 0, debtor: 0, voucher: 0, total: 0 };
        cur = key;
        first = true;
      }
      if (e.delta) {
        const locKey = (e.loc || 'bank') as keyof typeof bal;
        bal[locKey] = numRound(bal[locKey] + e.delta);
      }
      if (e.open) {
        Y.rec += e.amount || 0;
      } else {
        M.rec += e.rec;
        M.debtor += e.debtor;
        M.voucher += e.voucher;
        M.total += e.total;
        Y.rec += e.rec;
        Y.debtor += e.debtor;
        Y.voucher += e.voucher;
        Y.total += e.total;
      }
      rendered.push({
        type: 'row',
        first,
        monthLabel: first ? thMonth(e.date) : '',
        day: Number(e.date.slice(8)),
        doc: e.doc,
        desc: e.desc,
        open: e.open,
        rec: e.rec,
        debtor: e.debtor,
        voucher: e.voucher,
        total: e.total,
        bal: { ...bal },
      });
    });
    flush();
    return rendered;
  }, [regData]);

  /* ---------- 5. Voucher Register ---------- */
  const vouchRef = useRef<HTMLDivElement | null>(null);
  const vouchRows = useMemo(() => getVoucherRegister(fy), [getVoucherRegister, fy]);
  const vouchTotal = useMemo(() => vouchRows.reduce((s, r) => s + r.amount, 0), [vouchRows]);

  /* ---------- 6. Daily Report ---------- */
  const [dDate, setDDate] = useState(todayISO());
  const [committeeNames, setCommitteeNames] = useState<[string, string, string]>(['', '', '']);
  const dailyRef = useRef<HTMLDivElement | null>(null);
  const daily = useMemo(() => getDailyReport(dDate), [getDailyReport, dDate]);

  const dailyTotals = useMemo(() => {
    return daily.rows.reduce(
      (acc, r) => [acc[0] + r.cash, acc[1] + r.bank, acc[2] + r.depo],
      [0, 0, 0]
    );
  }, [daily]);

  const printCustodyMemo = () => {
    const cashRows = daily.rows.filter((x) => x.cash > 0.004);
    const tot = cashRows.reduce((s, x) => s + x.cash, 0);
    const html = `
      <div style="text-align:center">
        <b style="font-size:18px">บันทึกการรับเงินเพื่อเก็บรักษา</b><br/>
        ${escHtml(daily.school)}<br/>
        วันที่ ${thDate(daily.date)}
      </div>
      <p>ข้าพเจ้าได้รับเงินคงเหลือตามรายการ ดังต่อไปนี้</p>
      <table style="width:100%;border-collapse:collapse">
        <tr><th style="text-align:left">รายการ</th><th style="width:25%;text-align:right">จำนวนเงิน</th><th style="width:20%">หมายเหตุ</th></tr>
        ${
          cashRows.length
            ? cashRows
                .map(
                  (x) =>
                    `<tr><td>${escHtml(x.name)}</td><td style="text-align:right">${fmt(x.cash)}</td><td></td></tr>`
                )
                .join('')
            : '<tr><td colspan="3">ไม่มีเงินสดคงเหลือ</td></tr>'
        }
        <tr><td><b>รวมทั้งสิ้น</b> (${thaiBaht(tot)})</td><td style="text-align:right"><b>${fmt(tot)}</b></td><td></td></tr>
      </table>
      <p style="margin-top:14px">ข้าพเจ้าจะรับผิดชอบในการเก็บรักษาเงินดังกล่าว และจะส่งคืนให้เจ้าหน้าที่การเงินเพื่อจ่ายในวันทำการถัดไป</p>
      <div style="text-align:right;margin-top:26px">${includeSignatures && daily.sigDirector ? `<img src="${daily.sigDirector}" style="height:40px;display:inline-block;margin-bottom:2px" alt="sig"/><br/>` : ''}ลงชื่อ .............................. หัวหน้าสถานศึกษา<br/>(${escHtml(daily.director || '..............................')})</div>
      <p style="margin-top:18px">ข้าพเจ้าได้รับเงินจำนวน ${fmt(tot)} บาท (${thaiBaht(tot)}) คืนจากหัวหน้าสถานศึกษาในวันที่ ............ เดือน ........................ พ.ศ. ........ เพื่อจะนำไปใช้ตามระเบียบของทางราชการ</p>
      <div style="text-align:right;margin-top:26px">${includeSignatures && daily.sigFinance ? `<img src="${daily.sigFinance}" style="height:40px;display:inline-block;margin-bottom:2px" alt="sig"/><br/>` : ''}ลงชื่อ .............................. เจ้าหน้าที่การเงิน<br/>(${escHtml(daily.financeName || '..............................')})</div>
      <p style="color:#475569;font-size:12px;margin-top:16px">หมายเหตุ บันทึกการรับเงินเพื่อเก็บรักษา ให้ถือเป็นหลักฐานแทนเงินสด ต้องบันทึกไว้ทุกวันที่เก็บรักษาเงินสด และแสดงไว้ในรายงานเงินคงเหลือประจำวัน</p>
    `;
    printHtmlSection(html, `บันทึกการเก็บรักษาเงิน_${daily.date}`);
  };

  /* ---------- 7. Checks ---------- */
  const checks = useMemo(() => getChecks(fy), [getChecks, fy]);

  return (
    <div className="space-y-5">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-2">
        {(
          [
            ['open', 'ยอดยกมาจากปีก่อน'],
            ['req', 'ขอใช้และจ่ายเงิน / ทะเบียนรายการ'],
            ['loan', 'เงินยืม'],
            ['reg', 'ทะเบียนคุมเงินนอกฯ (แบบ 1/2)'],
            ['vouch', 'ทะเบียนคุมใบสำคัญคู่จ่าย'],
            ['daily', 'รายงานเงินคงเหลือประจำวัน'],
            ['chk', 'ตรวจสอบตามคู่มือ'],
          ] as Array<[FinTab, string]>
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === k
                ? 'bg-[#14306b] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 0: Opening Balances From Previous FY */}
      {tab === 'open' && (
        <div className="space-y-4">
          {/* Top KPI Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#14306b] bg-[#14306b] p-4 text-white">
              <div className="text-xs font-medium text-blue-100">รวมยอดยกมาทั้งหมด (ปี {fy})</div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{fmt(openGridTotals.total)}</div>
              <div className="mt-1 text-[11px] text-blue-200">
                บันทึกแล้วในระบบ {fmt(savedOpenTxsForFy.reduce((s, t) => s + t.rec - t.pay, 0))} บาท
              </div>
            </div>

            <div
              className={`rounded-xl border p-4 ${
                openGridTotals.overLimit
                  ? 'border-red-300 bg-red-50'
                  : 'border-emerald-300 bg-emerald-50/70'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
                <span className="inline-flex items-center gap-1.5">
                  <Wallet className="h-4 w-4 text-emerald-700" />
                  เงินสดในมือยกมา
                </span>
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {fmt(openGridTotals.cash)}
              </div>
              <div className="mt-1 text-[11px] text-slate-600">
                คำนวณเข้า &quot;เงินสดในมือ&quot; และรายงานคงเหลือประจำวันทันที
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <Landmark className="h-4 w-4 text-blue-600" />
                เงินฝากธนาคารยกมา
              </div>
              <div className="mt-1 text-2xl font-bold text-blue-700 tabular-nums">
                {fmt(openGridTotals.bank)}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">บาท</div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <Building2 className="h-4 w-4 text-amber-600" />
                ฝากส่วนราชการผู้เบิกยกมา
              </div>
              <div className="mt-1 text-2xl font-bold text-amber-700 tabular-nums">
                {fmt(openGridTotals.depo)}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">บาท</div>
            </div>
          </div>

          {openGridTotals.overLimit && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div>
                <strong>แจ้งเตือนระเบียบฯ 2544:</strong> เงินสดในมือของ &quot;เงินรายได้สถานศึกษา&quot; ยอดยกมา{' '}
                <strong>{fmt(openGridTotals.incomeCash)} บาท</strong> เกินวงเงินเก็บรักษาประจำวัน ({fmt(openGridTotals.limit)} บาท) กรุณาตรวจสอบว่าส่วนที่เกินฝากธนาคารไว้หรือไม่
              </div>
            </div>
          )}

          {/* Controls & Actions */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  บันทึกยอดยกมาจากปีงบประมาณ {fy - 1} → เข้าปีงบประมาณ {fy}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  กรอกยอดเงินคงเหลือ ณ สิ้นปีงบประมาณก่อน แยกตามประเภทเงินและสถานที่เก็บรักษา (เงินสดในมือ / เงินฝากธนาคาร / ส่วนราชการผู้เบิก) เพื่อใช้ตั้งต้นสมุดเงินสด แดชบอร์ด และรายงานเงินคงเหลือประจำวัน
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCarryFromPrevFy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-100 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  ดึงยอดคงเหลือสิ้นปี {fy - 1}
                </button>
                <button
                  type="button"
                  onClick={handleClearOpenGrid}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  ล้างตัวเลข
                </button>
                {(hasPermission('canEdit') || hasPermission('canAdd')) && (
                  <button
                    type="button"
                    disabled={savingOpen}
                    onClick={handleSaveOpeningBalances}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#14306b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1d428e] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Save className="h-4 w-4" />
                    {savingOpen ? 'กำลังบันทึก...' : 'บันทึกยอดยกมาทั้งหมด'}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
              <label className="text-xs font-medium text-slate-700">
                วันที่ตั้งต้นยอดยกมา ({thDate(openDate)})
                <input
                  type="date"
                  value={openDate}
                  onChange={(e) => setOpenDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  ค่าเริ่มต้น 1 ตุลาคม {fy - 1} (วันเริ่มต้นปีงบประมาณ {fy})
                </span>
              </label>
              <label className="text-xs font-medium text-slate-700">
                ที่เอกสาร / เลขที่อ้างอิง
                <input
                  type="text"
                  value={openDoc}
                  onChange={(e) => setOpenDoc(e.target.value)}
                  placeholder="เช่น ยอดยกมา หรือ บจ 0/2570"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </label>
              <div className="flex flex-col justify-center rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs text-slate-600">
                <div className="font-semibold text-slate-800">ส่วนที่ระบบจะอัปเดตให้อัตโนมัติ</div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  แดชบอร์ด (เงินสดในมือ/ธนาคาร) · สมุดเงินสด (ต.ค. 1 ยอดยกมา) · รายงานคงเหลือประจำวัน · ทะเบียนคุม 9 แบบ · รายงานส่วนที่ 2, 3, 5
                </div>
              </div>
            </div>

            {/* Fund Opening Balance Table */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-3 py-2.5 text-left">ประเภทเงิน (ตามระเบียบฯ 2544)</th>
                    <th className="w-40 px-2.5 py-2.5 text-right text-emerald-800">เงินสดในมือ (บาท)</th>
                    <th className="w-40 px-2.5 py-2.5 text-right text-blue-800">เงินฝากธนาคาร (บาท)</th>
                    <th className="w-52 px-2.5 py-2.5 text-left">บัญชีธนาคาร</th>
                    <th className="w-40 px-2.5 py-2.5 text-right text-amber-800">ส่วนราชการผู้เบิก (บาท)</th>
                    <th className="w-36 px-3 py-2.5 text-right">รวมยอดยกมา</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {db.funds.map((f) => {
                    const row = openRows[f.id] || { cash: '', bank: '', bankId: '', depo: '' };
                    const rowSum = numRound(
                      (Number(row.cash) || 0) + (Number(row.bank) || 0) + (Number(row.depo) || 0)
                    );
                    const cat = classify2544Category(f);
                    const badge = cat === 'budget' ? 'บช.010' : cat === 'state_revenue' ? 'บช.011' : 'บช.020';
                    return (
                      <tr key={f.id} className={rowSum > 0 ? 'bg-blue-50/25' : 'hover:bg-slate-50'}>
                        <td className="px-3 py-2 text-xs font-medium text-slate-800">
                          <span
                            className="mr-2 inline-block h-2.5 w-2.5 rounded-sm align-middle"
                            style={{ backgroundColor: f.color }}
                          />
                          <span>{f.name}</span>
                          <span className="ml-1.5 text-[11px] text-slate-400">
                            ({f.id} · {badge})
                          </span>
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={row.cash}
                            onChange={(e) => updateOpenRowField(f.id, 'cash', e.target.value)}
                            placeholder="0.00"
                            className="w-full rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-right text-xs font-medium text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={row.bank}
                            onChange={(e) => updateOpenRowField(f.id, 'bank', e.target.value)}
                            placeholder="0.00"
                            className="w-full rounded-lg border border-blue-300 bg-white px-2.5 py-1.5 text-right text-xs font-medium text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={row.bankId}
                            onChange={(e) => updateOpenRowField(f.id, 'bankId', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700"
                          >
                            <option value="">ไม่ระบุบัญชี</option>
                            {db.banks
                              .filter((b) => b.active || b.id === row.bankId)
                              .map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.bank} {b.accountNo}
                                </option>
                              ))}
                          </select>
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={row.depo}
                            onChange={(e) => updateOpenRowField(f.id, 'depo', e.target.value)}
                            placeholder="0.00"
                            className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-right text-xs font-medium text-slate-900 tabular-nums focus:border-amber-600 focus:outline-none"
                          />
                        </td>
                        <td
                          className={`px-3 py-2 text-right text-xs font-bold tabular-nums ${
                            rowSum > 0 ? 'text-[#14306b]' : 'text-slate-400'
                          }`}
                        >
                          {fmt(rowSum)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                    <td className="px-3 py-2.5 text-xs">รวมยอดยกมาทุกประเภท (ปีงบประมาณ {fy})</td>
                    <td className="px-3 py-2.5 text-right text-emerald-800 tabular-nums">
                      {fmt(openGridTotals.cash)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-blue-800 tabular-nums">
                      {fmt(openGridTotals.bank)}
                    </td>
                    <td className="px-2.5 py-2.5 text-[11px] font-normal text-slate-500">
                      {db.banks.filter((b) => b.active).length === 0 && openGridTotals.bank > 0
                        ? 'เพิ่มบัญชีธนาคารได้ที่ ตั้งค่าระบบ'
                        : ''}
                    </td>
                    <td className="px-3 py-2.5 text-right text-amber-800 tabular-nums">
                      {fmt(openGridTotals.depo)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#14306b] tabular-nums">
                      {fmt(openGridTotals.total)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {(hasPermission('canEdit') || hasPermission('canAdd')) && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
                <span className="text-xs text-slate-500">
                  สามารถแก้ไขและบันทึกซ้ำได้ตลอดเวลา ระบบจะอัปเดตรายการยอดยกมาของปีงบประมาณ {fy} ใน Google Sheets (FIN_Transactions) ให้เป็นปัจจุบัน
                </span>
                <button
                  type="button"
                  disabled={savingOpen}
                  onClick={handleSaveOpeningBalances}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#14306b] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1d428e] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Save className="h-4 w-4" />
                  {savingOpen ? 'กำลังบันทึก...' : 'บันทึกยอดยกมาทั้งหมด'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 1: Unified Requests, Pay & Ledger */}
      {tab === 'req' && (
        <div className="space-y-5">
          {/* Quick section jump bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-700">
              <span>ขั้นตอนปฏิบัติงาน:</span>
              <button
                type="button"
                onClick={() => reqFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#14306b] hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                1. ขอใช้งบประมาณตามแผน ({reqsForFy.length})
              </button>
              <span className="text-slate-400">→</span>
              <button
                type="button"
                onClick={() => ledgerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  hasApprovedReqForFy
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                }`}
              >
                {!hasApprovedReqForFy && <Lock className="h-3 w-3 shrink-0" />}
                2. ทะเบียนรายการรับ - จ่าย ({txForFy.length})
              </button>
            </div>
            <span className="text-[11px] text-slate-500">
              {hasApprovedReqForFy
                ? 'ซิงค์ข้อมูลระหว่างคำขอใช้งบและทะเบียนรายการได้อัตโนมัติ'
                : 'ยื่นขอและอนุมัติงบประมาณอย่างน้อย 1 รายการเพื่อปลดล็อกทะเบียนรายการ'}
            </span>
          </div>

          <form
            ref={reqFormRef}
            onSubmit={handleSaveRequest}
            className={`rounded-xl border p-4 ${
              editingReqId ? 'border-amber-400 bg-amber-50/30' : 'border-slate-200 bg-white'
            }`}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  {editingReqId ? 'แก้ไขคำขอใช้งบประมาณตามแผน' : 'ขอใช้งบประมาณตามแผน'}
                </h3>
                {!hasApprovedReqForFy && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                    <Lock className="h-3 w-3" />
                    ต้องขอใช้งบประมาณและอนุมัติอย่างน้อย 1 รายการก่อน จึงจะเปิดใช้ &quot;ทะเบียนรายการ&quot; ได้
                  </span>
                )}
              </div>
              {editingReqId && (
                <span className="text-xs font-semibold text-amber-800">
                  กำลังแก้ไขรายการ: {rItem || editingReqId}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs font-medium text-slate-600">
                วันที่ / เดือน / ปี ({thDate(rDate)})
                <input
                  type="date"
                  value={rDate}
                  onChange={(e) => setRDate(e.target.value)}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                {rDate && fyOf(rDate) !== fy && (
                  <span className="mt-0.5 block text-[11px] text-amber-700">
                    วันที่นี้อยู่ในปีงบประมาณ {fyOf(rDate)}
                  </span>
                )}
              </label>
              <label className="text-xs font-medium text-slate-600">
                ประเภทงบประมาณ
                <select
                  value={effectiveRFund}
                  onChange={(e) => setRFund(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {db.funds.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.id})
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-slate-600 lg:col-span-2">
                โครงการตามแผน
                <select
                  value={activeSelectedPlanId}
                  onChange={(e) => handleReqPlanChange(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {plansForFy.length === 0 ? (
                    <option value="">ยังไม่มีโครงการตามแผน</option>
                  ) : (
                    <>
                      {realPlansForFy.length > 0 && (
                        <optgroup label={`โครงการตามแผนและงบประมาณ (${realPlansForFy.length} โครงการ)`}>
                          {realPlansForFy.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.project} — คงเหลือ {fmt(p.left)} ({fundName(p.fund)})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {envelopePlansForFy.length > 0 && (
                        <optgroup label={`วงเงินจัดสรรเงินอุดหนุนทั่วไปตามกลุ่มงาน (${envelopePlansForFy.length} รายการ)`}>
                          {envelopePlansForFy.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.project} — คงเหลือ {fmt(p.left)} ({fundName(p.fund)})
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </>
                  )}
                </select>
              </label>
              <label className="text-xs font-medium text-slate-600">
                รายการค่าใช้จ่าย
                <input
                  type="text"
                  value={rItem}
                  onChange={(e) => setRItem(e.target.value)}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-medium text-slate-600">
                จำนวนเงิน (บาท)
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={rAmt}
                  onChange={(e) => setRAmt(e.target.value)}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs font-medium text-slate-600">
                ผู้รับผิดชอบ
                <input
                  type="text"
                  value={rPerson}
                  onChange={(e) => setRPerson(e.target.value)}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </label>
              <div className="text-xs font-medium text-slate-600">
                <label className="block">
                  ลิงก์เอกสารอ้างอิง
                  <input
                    type="text"
                    value={rLink}
                    onChange={(e) => setRLink(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingReqFile}
                    onClick={() => reqFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-200 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingReqFile ? 'กำลังอัปโหลด...' : 'เลือกอัพโหลดไฟล์'}
                  </button>
                  <input
                    ref={reqFileInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                    className="hidden"
                    onChange={handleReqFileChosen}
                  />
                </div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {editingReqId ? (
                <>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                  >
                    <Save className="h-4 w-4" />
                    บันทึก
                  </button>
                  <button
                    type="button"
                    onClick={resetReqForm}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <X className="h-4 w-4" />
                    ยกเลิกแก้ไข
                  </button>
                </>
              ) : (
                <button
                  type="submit"
                  className="rounded-lg bg-[#14306b] px-4 py-2 text-sm font-medium text-white hover:bg-[#1d428e] whitespace-nowrap shrink-0"
                >
                  ยื่นขออนุมัติ
                </button>
              )}
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">รายการขอใช้เงิน ปีงบประมาณ {fy}</h3>
              <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums text-slate-600">
                <span>พบ {reqFilteredSummary.count} รายการ</span>
                <span>
                  รวมขอใช้งบ <strong className="text-slate-900">{fmt(reqFilteredSummary.totalAmount)}</strong> บาท
                </span>
              </div>
            </div>

            <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={reqSearch}
                  onChange={(e) => setReqSearch(e.target.value)}
                  placeholder="ค้นหาโครงการ / รายการ / ผู้รับผิดชอบ / จำนวนเงิน..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs"
                />
              </div>
              <select
                value={reqMonthFilter}
                onChange={(e) => setReqMonthFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                <option value="ALL">ทุกเดือน / ปี</option>
                {reqMonthOptions.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <select
                value={reqFundFilter}
                onChange={(e) => setReqFundFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                <option value="ALL">ทุกประเภทงบประมาณ</option>
                {db.funds.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.id})
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                <select
                  value={reqStatusFilter}
                  onChange={(e) => setReqStatusFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                >
                  <option value="ALL">ทุกสถานะ</option>
                  <option value="รออนุมัติ">รออนุมัติ</option>
                  <option value="อนุมัติแล้ว">อนุมัติแล้ว</option>
                  <option value="จ่ายเงินแล้ว">จ่ายเงินแล้ว</option>
                  <option value="ไม่อนุมัติ">ไม่อนุมัติ</option>
                </select>
                {(reqSearch || reqFundFilter !== 'ALL' || reqStatusFilter !== 'ALL' || reqMonthFilter !== 'ALL') && (
                  <button
                    type="button"
                    onClick={() => {
                      setReqSearch('');
                      setReqFundFilter('ALL');
                      setReqStatusFilter('ALL');
                      setReqMonthFilter('ALL');
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    ล้าง
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-3 py-2 text-left">วันที่</th>
                    <th className="px-3 py-2 text-left">โครงการ / รายการ</th>
                    <th className="px-3 py-2 text-right">จำนวนเงิน</th>
                    <th className="px-3 py-2 text-center">สถานะ</th>
                    <th className="px-3 py-2 text-right">การดำเนินการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredReqsForFy.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-xs text-slate-400">
                        {reqsForFy.length === 0
                          ? 'ยังไม่มีคำขอใช้เงินในปีงบประมาณนี้'
                          : 'ไม่พบคำขอใช้เงินตามเงื่อนไขที่ค้นหา'}
                      </td>
                    </tr>
                  ) : (
                    filteredReqsForFy.map((r) => {
                      const isEditingThis = editingReqId === r.id;
                      const linkedTx = r.txId ? txById.get(r.txId) : undefined;
                      return (
                        <tr
                          key={r.id}
                          className={isEditingThis ? 'bg-amber-50/70' : 'hover:bg-slate-50'}
                        >
                          <td className="px-3 py-2 text-xs text-slate-600 whitespace-nowrap">{thDate(r.date)}</td>
                          <td className="px-3 py-2">
                            <div className="font-medium text-slate-900">{r.project}</div>
                            <div className="text-xs text-slate-500">
                              {r.item} · {r.person} · <span className="font-medium text-slate-700">{fundName(r.fund)}</span>
                              {linkedTx && (
                                <>
                                  {' '}
                                  ·{' '}
                                  <span className="inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">
                                    ซิงค์ทะเบียน: {linkedTx.doc}
                                  </span>
                                </>
                              )}
                              {r.refLink && (
                                <>
                                  {' '}
                                  ·{' '}
                                  <a
                                    href={r.refLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[#2563eb] hover:underline"
                                  >
                                    เอกสาร
                                  </a>
                                </>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums">{fmt(r.amount)}</td>
                          <td className="px-3 py-2 text-center text-xs font-bold whitespace-nowrap">
                            <span
                              className={
                                r.status === 'จ่ายเงินแล้ว'
                                  ? 'text-emerald-700'
                                  : r.status === 'อนุมัติแล้ว'
                                  ? 'text-blue-700'
                                  : r.status === 'ไม่อนุมัติ'
                                  ? 'text-red-600'
                                  : 'text-amber-600'
                              }
                            >
                              {r.status}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {r.status === 'รออนุมัติ' && hasPermission('canApprove') && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setRequestStatus(r.id, 'อนุมัติแล้ว')}
                                    className="rounded bg-[#14306b] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1d428e] whitespace-nowrap shrink-0"
                                  >
                                    อนุมัติ
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRequestStatus(r.id, 'ไม่อนุมัติ')}
                                    className="rounded px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 whitespace-nowrap shrink-0"
                                  >
                                    ไม่อนุมัติ
                                  </button>
                                </>
                              )}
                              {r.status === 'อนุมัติแล้ว' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openPaySyncModal(r)}
                                    className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                                  >
                                    <RefreshCw className="h-3 w-3" />
                                    จ่ายเงิน &amp; ซิงค์ทะเบียน
                                  </button>
                                  {hasPermission('canApprove') && (
                                    <button
                                      type="button"
                                      onClick={() => setRequestStatus(r.id, 'รออนุมัติ')}
                                      className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50 whitespace-nowrap shrink-0"
                                    >
                                      ยกเลิกอนุมัติ
                                    </button>
                                  )}
                                </>
                              )}
                              {r.status === 'จ่ายเงินแล้ว' && (
                                <>
                                  {linkedTx ? (
                                    <button
                                      type="button"
                                      onClick={() => jumpToLedgerTx(linkedTx.doc || r.item)}
                                      className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap shrink-0"
                                    >
                                      <ArrowUpRight className="h-3 w-3" />
                                      ดูในทะเบียนรายการ
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => openPaySyncModal(r)}
                                      className="inline-flex items-center gap-1 rounded bg-[#14306b] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1d428e] whitespace-nowrap shrink-0"
                                    >
                                      <RefreshCw className="h-3 w-3" />
                                      ซิงค์ไปทะเบียนรายการ
                                    </button>
                                  )}
                                </>
                              )}
                              {r.status === 'ไม่อนุมัติ' && hasPermission('canApprove') && (
                                <button
                                  type="button"
                                  onClick={() => setRequestStatus(r.id, 'รออนุมัติ')}
                                  className="rounded border border-slate-300 px-2.5 py-1 text-xs text-slate-700 whitespace-nowrap shrink-0"
                                >
                                  ส่งกลับรออนุมัติ
                                </button>
                              )}

                              {isEditingThis ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={submitRequestForm}
                                    className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                                  >
                                    <Save className="h-3 w-3" />
                                    บันทึก
                                  </button>
                                  <button
                                    type="button"
                                    onClick={resetReqForm}
                                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0"
                                  >
                                    ยกเลิก
                                  </button>
                                </>
                              ) : (
                                (hasPermission('canEdit') || (hasPermission('canAdd') && r.status === 'รออนุมัติ')) && (
                                  <button
                                    type="button"
                                    onClick={() => startEditRequest(r)}
                                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    แก้ไข
                                  </button>
                                )
                              )}

                              {(hasPermission('canDelete') || (hasPermission('canAdd') && r.status === 'รออนุมัติ')) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    deleteRequest(r.id).catch((err: any) => alertError(err.message))
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 whitespace-nowrap shrink-0"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  ลบ
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* PART 2 inside Unified Tab: Ledger */}
          <div ref={ledgerSectionRef} className="space-y-4 border-t border-slate-200 pt-5">
            {!hasApprovedReqForFy ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                  <Lock className="h-6 w-6" />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  ส่วนที่ 2: ทะเบียนรายการรับ - จ่าย (รอปลดล็อก ปีงบประมาณ {fy})
                </h3>
                <p className="mx-auto mt-1.5 max-w-xl text-sm text-slate-700">
                  ระบบกำหนดให้ต้องยื่น <strong>ขอใช้งบประมาณตามแผน</strong> และได้รับการ <strong>อนุมัติ</strong> อย่างน้อย 1 รายการด้านบนก่อน จึงจะเปิดใช้งานทะเบียนรายการรับ - จ่ายได้
                  {pendingReqsForFy.length > 0 && (
                    <span className="mt-1 block text-xs font-medium text-amber-800">
                      ขณะนี้มีคำขอที่ &quot;รออนุมัติ&quot; อยู่ {pendingReqsForFy.length} รายการ
                    </span>
                  )}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => reqFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#14306b] px-4 py-2 text-sm font-medium text-white hover:bg-[#1d428e]"
                  >
                    ขึ้นไปยื่นคำขอใช้งบประมาณตามแผน
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('open')}
                    className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-white px-4 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-50"
                  >
                    <Wallet className="h-4 w-4" />
                    หรือกรอกยอดยกมาจากปีก่อนทันที
                  </button>
                </div>
              </div>
            ) : (
              <>
              <form
                ref={ledgerFormRef}
                onSubmit={handleAddTx}
                className={`rounded-xl border p-4 ${
                  editingTxId ? 'border-amber-400 bg-amber-50/30' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    {editingTxId ? 'แก้ไขรายการรับ - จ่าย' : 'บันทึกรายการรับ - จ่าย'}
                  </h3>
                  {editingTxId && (
                    <span className="text-xs font-semibold text-amber-800">
                      กำลังแก้ไขเอกสาร: {fDoc || editingTxId}
                    </span>
                  )}
                </div>
                {!editingTxId && readyToSyncReqs.length > 0 && (
                  <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50/70 p-2.5">
                    <label className="flex flex-col gap-1.5 text-xs font-medium text-blue-900 sm:flex-row sm:items-center sm:justify-between">
                      <span className="whitespace-nowrap">ดึงข้อมูลจากคำขอใช้งบประมาณที่อนุมัติแล้ว (ซิงค์อัตโนมัติ):</span>
                      <select
                        value={linkedReqId}
                        onChange={(e) => applyApprovedReqToLedgerForm(e.target.value)}
                        className="w-full rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs text-slate-800 sm:max-w-lg"
                      >
                        <option value="">-- เลือกคำขอที่อนุมัติแล้วเพื่อดึงลงทะเบียนรายการ (ถ้ามี) --</option>
                        {readyToSyncReqs.map((r) => (
                          <option key={r.id} value={r.id}>
                            [{thDate(r.date)}] {r.project} – {r.item} ({fmt(r.amount)} บ. · {fundName(r.fund)})
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <label className="text-xs font-medium text-slate-600">
                วันที่ ({thDate(fDate)})
                <input
                  type="date"
                  value={fDate}
                  onChange={(e) => setFDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-medium text-slate-600">
                ประเภทเงิน
                <select
                  value={fFund}
                  onChange={(e) => setFFund(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {db.funds.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-slate-600">
                ที่เอกสาร
                <input
                  type="text"
                  value={fDoc}
                  onChange={(e) => handleDocInputChange(e.target.value)}
                  placeholder="เช่น บจ 1/2569 หรือ บคล 1/2569"
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-medium text-slate-600 lg:col-span-2">
                รายการ
                <input
                  type="text"
                  value={fDesc}
                  onChange={(e) => setFDesc(e.target.value)}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-medium text-slate-600">
                รับ (บาท)
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={fRec}
                  disabled={activeDocDir === 'pay'}
                  onChange={(e) => setFRec(e.target.value)}
                  placeholder={activeDocDir === 'pay' ? 'เฉพาะด้านจ่าย' : '0.00'}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm tabular-nums ${
                    activeDocDir === 'pay'
                      ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                      : 'border-slate-300 bg-white'
                  }`}
                />
              </label>
              <label className="text-xs font-medium text-slate-600">
                จ่าย (บาท)
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={fPay}
                  disabled={activeDocDir === 'rec'}
                  onChange={(e) => setFPay(e.target.value)}
                  placeholder={activeDocDir === 'rec' ? 'เฉพาะด้านรับ' : '0.00'}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm tabular-nums ${
                    activeDocDir === 'rec'
                      ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                      : activeDocDir === 'pay'
                      ? 'border-amber-400 bg-amber-50/40'
                      : 'border-slate-300 bg-white'
                  }`}
                />
              </label>
              <label className="text-xs font-medium text-slate-600">
                เก็บรักษาที่
                <select
                  value={fLoc}
                  onChange={(e) => setFLoc(e.target.value as 'cash' | 'bank' | 'depo')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="cash">เงินสด</option>
                  <option value="bank">เงินฝากธนาคาร</option>
                  <option value="depo">เงินฝากส่วนราชการผู้เบิก</option>
                </select>
              </label>
              {fLoc === 'bank' && (
                <label className="text-xs font-medium text-slate-600">
                  บัญชีธนาคาร
                  <select
                    value={fBank}
                    onChange={(e) => setFBank(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">ไม่ระบุบัญชี</option>
                    {db.banks
                      .filter((b) => b.active)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.bank} {b.accountNo}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <label className="text-xs font-medium text-slate-600">
                ชนิดรายการ
                <select
                  value={fKind}
                  onChange={(e) => setFKind(e.target.value as 'normal' | 'open')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="normal">รายการปกติ</option>
                  <option value="open">ยอดยกมา</option>
                </select>
              </label>
              <div className="text-xs font-medium text-slate-600">
                <label className="block">
                  เอกสารแนบ / อัปโหลดไฟล์
                  <input
                    type="text"
                    value={fRefLink}
                    onChange={(e) => setFRefLink(e.target.value)}
                    placeholder="วางลิงก์หรือกดเลือกไฟล์"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingTxFile}
                    onClick={() => txFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-200 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingTxFile ? 'กำลังอัปโหลด...' : 'เลือกอัพโหลดไฟล์'}
                  </button>
                  <input
                    ref={txFileInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                    className="hidden"
                    onChange={handleTxFileChosen}
                  />
                </div>
              </div>
            </div>

            {activeDocDir === 'pay' && (
              <p className="mt-2 text-xs text-amber-800">
                เอกสาร &quot;{activeDocPrefix}&quot; เป็นเอกสารด้านจ่าย ระบบกำหนดให้ลงในช่อง &quot;จ่าย (บาท)&quot; ตามหลักบัญชีสถานศึกษาอัตโนมัติ
              </p>
            )}
            {activeDocDir === 'rec' && (
              <p className="mt-2 text-xs text-blue-800">
                เอกสาร &quot;{activeDocPrefix}&quot; เป็นเอกสารด้านรับ ระบบกำหนดให้ลงในช่อง &quot;รับ (บาท)&quot; ตามหลักบัญชีสถานศึกษาอัตโนมัติ
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <select
                value={fPre}
                onChange={(e) => setFPre(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                {DOC_PREFIX_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => handleDocInputChange(nextDocNo(fPre, fDate))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                ออกเลขที่อัตโนมัติ
              </button>
              {editingTxId ? (
                <>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                  >
                    <Save className="h-4 w-4" />
                    บันทึก
                  </button>
                  <button
                    type="button"
                    onClick={resetLedgerForm}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <X className="h-4 w-4" />
                    ยกเลิกแก้ไข
                  </button>
                </>
              ) : (
                <button
                  type="submit"
                  className="rounded-lg bg-[#14306b] px-5 py-2 text-sm font-medium text-white hover:bg-[#1d428e] whitespace-nowrap shrink-0"
                >
                  บันทึกรายการ
                </button>
              )}
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                ทะเบียนคุมเงินนอกงบประมาณ (รายการทั้งหมด ปีงบประมาณ {fy})
              </h3>
              <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums text-slate-600">
                <span>พบ {txFilteredSummary.count} รายการ</span>
                <span>
                  รวมรับ <strong className="text-blue-700">{fmt(txFilteredSummary.recSum)}</strong>
                </span>
                <span>
                  รวมจ่าย <strong className="text-amber-700">{fmt(txFilteredSummary.paySum)}</strong>
                </span>
                <span>
                  สุทธิ <strong className="text-slate-900">{fmt(txFilteredSummary.net)}</strong>
                </span>
              </div>
            </div>

            <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <select
                value={ledgerFundFilter}
                onChange={(e) => setLedgerFundFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                <option value="ALL">ทุกประเภทเงิน</option>
                {db.funds.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.id})
                  </option>
                ))}
              </select>
              <select
                value={ledgerKindFilter}
                onChange={(e) => setLedgerKindFilter(e.target.value as 'ALL' | 'open' | 'normal')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                <option value="ALL">ทุกชนิดรายการ</option>
                <option value="open">เฉพาะยอดยกมา (ยกมา)</option>
                <option value="normal">เฉพาะรับ-จ่ายปกติ</option>
              </select>
              <input
                type="text"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="ค้นหาเลขที่เอกสาร / รายการ / จำนวนเงิน..."
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-3 py-2 text-left">วันที่</th>
                    <th className="px-3 py-2 text-left">ประเภทเงิน</th>
                    <th className="px-3 py-2 text-left">ที่เอกสาร / รายการ</th>
                    <th className="px-3 py-2 text-right">รับ</th>
                    <th className="px-3 py-2 text-right">จ่าย</th>
                    <th className="px-3 py-2 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {txForFy.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-xs text-slate-400">
                        ยังไม่มีรายการในปีงบประมาณนี้ บันทึกรายการแรกด้านบนได้เลย
                      </td>
                    </tr>
                  ) : (
                    txForFy.map((x) => {
                      const isEditingThis = editingTxId === x.id;
                      return (
                        <tr
                          key={x.id}
                          className={isEditingThis ? 'bg-amber-50/70' : 'hover:bg-slate-50'}
                        >
                          <td className="px-3 py-2 text-xs text-slate-600 whitespace-nowrap">{thDate(x.date)}</td>
                          <td className="px-3 py-2 text-xs">
                            {fundName(x.fund)}
                            {x.kind === 'open' && <span className="ml-1 text-slate-400">(ยกมา)</span>}
                            {x.kind === 'loan' && <span className="ml-1 text-slate-400">(ให้ยืม)</span>}
                            {x.kind === 'loanret' && <span className="ml-1 text-slate-400">(รับคืนเงินยืม)</span>}
                          </td>
                          <td className="px-3 py-2">
                            <span className="font-medium text-slate-800">{x.doc}</span> — {x.desc}
                            {x.refLink && (
                              <>
                                {' '}
                                ·{' '}
                                <a
                                  href={x.refLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs font-medium text-[#2563eb] hover:underline"
                                >
                                  เอกสาร
                                </a>
                              </>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-blue-700">{fmt(x.rec)}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-amber-700">{fmt(x.pay)}</td>
                          <td className="px-3 py-2 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {isEditingThis ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={submitLedgerForm}
                                    className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                                  >
                                    <Save className="h-3 w-3" />
                                    บันทึก
                                  </button>
                                  <button
                                    type="button"
                                    onClick={resetLedgerForm}
                                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0"
                                  >
                                    ยกเลิก
                                  </button>
                                </>
                              ) : (
                                (hasPermission('canEdit') || hasPermission('canAdd')) && (
                                  <button
                                    type="button"
                                    onClick={() => startEditTx(x)}
                                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    แก้ไข
                                  </button>
                                )
                              )}
                              {hasPermission('canDelete') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    deleteTransaction(x.id).catch((e: any) => alertError(e.message))
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 whitespace-nowrap shrink-0"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  ลบ
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Loans */}
      {tab === 'loan' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 text-base font-bold text-slate-900">ทำสัญญายืมเงิน (เอกสาร บย)</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs font-medium text-slate-600">
                วันที่ยืม
                <input
                  type="date"
                  value={lDate}
                  onChange={(e) => {
                    setLDate(e.target.value);
                    setLDue(addDaysISO(e.target.value, 30));
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-medium text-slate-600">
                กำหนดส่งใช้
                <input
                  type="date"
                  value={lDue}
                  onChange={(e) => setLDue(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-medium text-slate-600">
                ประเภทเงินที่ยืม
                <select
                  value={lFund}
                  onChange={(e) => setLFund(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {db.funds.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-slate-600">
                ผู้ยืม
                <input
                  type="text"
                  value={lWho}
                  onChange={(e) => setLWho(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-medium text-slate-600">
                วัตถุประสงค์
                <select
                  value={lPur}
                  onChange={(e) => setLPur(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {LOAN_PURPOSES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-slate-600">
                จำนวนเงิน (บาท)
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={lAmt}
                  onChange={(e) => setLAmt(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs font-medium text-slate-600">
                จ่ายจาก
                <select
                  value={lLoc}
                  onChange={(e) => setLLoc(e.target.value as 'cash' | 'bank' | 'depo')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="cash">เงินสด</option>
                  <option value="bank">เงินฝากธนาคาร</option>
                  <option value="depo">เงินฝากส่วนราชการผู้เบิก</option>
                </select>
              </label>
              {lLoc === 'bank' && (
                <label className="text-xs font-medium text-slate-600">
                  บัญชีธนาคาร
                  <select
                    value={lBank}
                    onChange={(e) => setLBank(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">ไม่ระบุบัญชี</option>
                    {db.banks
                      .filter((b) => b.active)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.bank} {b.accountNo}
                        </option>
                      ))}
                  </select>
                </label>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={lOk}
                  onChange={(e) => setLOk(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                ผู้อำนวยการอนุมัติแล้ว
              </label>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const no = await createLoan({
                      date: lDate,
                      due: lDue,
                      fund: lFund,
                      borrower: lWho,
                      purpose: lPur,
                      amount: Number(lAmt),
                      loc: lLoc,
                      bank: lBank,
                      approved: lOk,
                    });
                    setLWho('');
                    setLAmt('');
                    setLOk(false);
                    toastSuccess(`บันทึกสัญญายืมเงิน ${no} แล้ว`);
                  } catch (e: any) {
                    if (e.message !== '__CANCELLED__') alertError(e.message);
                  }
                }}
                className="rounded-lg bg-[#14306b] px-4 py-2 text-sm font-medium text-white hover:bg-[#1d428e]"
              >
                บันทึกสัญญายืมเงิน
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              ตามคู่มือ: ให้ยืมเฉพาะ ค่าจ้างชั่วคราว ค่าตอบแทนใช้สอยและวัสดุ ค่าสาธารณูปโภค และอาหารกลางวัน ห้ามยืมรายใหม่ถ้ายังไม่ส่งใช้รายเก่า
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 text-sm font-bold text-slate-900">สัญญายืมเงินและการส่งใช้</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-3 py-2 text-left">เลขที่ / วันที่</th>
                    <th className="px-3 py-2 text-left">ผู้ยืม / วัตถุประสงค์</th>
                    <th className="px-3 py-2 text-right">จำนวนเงิน</th>
                    <th className="px-3 py-2 text-right">ส่งใช้แล้ว</th>
                    <th className="px-3 py-2 text-right">ค้างชำระ</th>
                    <th className="px-3 py-2 text-left">กำหนดส่งใช้</th>
                    <th className="px-3 py-2 text-center">สถานะ</th>
                    <th className="px-3 py-2 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loansEnriched.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-3 py-6 text-center text-xs text-slate-400">
                        ยังไม่มีสัญญายืมเงิน
                      </td>
                    </tr>
                  ) : (
                    loansEnriched.map((l) => (
                      <React.Fragment key={l.id}>
                        <tr className="hover:bg-slate-50">
                          <td className="px-3 py-2">
                            <div className="font-semibold">{l.no}</div>
                            <div className="text-xs text-slate-500">{thDate(l.date)}</div>
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-medium">{l.borrower}</div>
                            <div className="text-xs text-slate-500">
                              {l.purpose} · {fundName(l.fund)}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">{fmt(l.amount)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{fmt(l.back)}</td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums">{fmt(l.out)}</td>
                          <td className="px-3 py-2 text-xs">{thDate(l.due)}</td>
                          <td className="px-3 py-2 text-center text-xs font-bold">
                            <span
                              className={
                                l.out <= 0.004
                                  ? 'text-emerald-700'
                                  : l.overdue
                                  ? 'text-red-600'
                                  : 'text-amber-600'
                              }
                            >
                              {l.out <= 0.004
                                ? 'ส่งใช้ครบ'
                                : l.overdue
                                ? 'เกินกำหนด'
                                : l.back > 0
                                ? 'ส่งใช้บางส่วน'
                                : 'ค้างชำระ'}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <div className="inline-flex gap-1.5">
                              {l.out > 0.004 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRetModalLoanId(l.id);
                                    setRetDate(todayISO());
                                    setRetVoucher(String(l.out));
                                    setRetCash('0');
                                    setRetVNo('');
                                    setRetCNo('');
                                  }}
                                  className="rounded bg-[#14306b] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1d428e]"
                                >
                                  ส่งใช้
                                </button>
                              )}
                              {hasPermission('canDelete') && !l.rets.length && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    deleteLoan(l.id).catch((e: any) => alertError(e.message))
                                  }
                                  className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                                >
                                  ลบ
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {l.rets.map((r) => (
                          <tr key={r.id} className="bg-slate-50/70 text-xs text-slate-600">
                            <td colSpan={8} className="px-6 py-1.5">
                              ↳ {thDate(r.date)}:{' '}
                              {r.voucher > 0 ? `ใบสำคัญ ${r.voucherNo} ${fmt(r.voucher)} บาท ` : ''}
                              {r.cash > 0 ? `เงินสด/โอน ${r.cashNo} ${fmt(r.cash)} บาท` : ''}
                              {hasPermission('canDelete') && (
                                <button
                                  type="button"
                                  onClick={() => deleteLoanReturn(r.id)}
                                  className="ml-3 text-red-600 hover:underline"
                                >
                                  ลบ
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </React.Fragment>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Off-Budget Register */}
      {tab === 'reg' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4" ref={regRef}>
          <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {!(gType === '3' && gAllFunds) && (
                <select
                  value={gFund}
                  onChange={(e) => setGFund(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  {db.funds.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              )}
              <select
                value={gType}
                onChange={(e) => setGType(e.target.value as '1' | '2' | '3')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="1">แบบที่ 1 (มีเงินยืม — แนวนอน)</option>
                <option value="2">แบบที่ 2 (ไม่มีเงินยืม — แนวนอน)</option>
                <option value="3">แบบทะเบียนคุม A4 แนวตั้ง + ปก (แยกประเภท)</option>
              </select>
              {gType === '3' && (
                <>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer ml-1">
                    <input
                      type="checkbox"
                      checked={gAllFunds}
                      onChange={(e) => setGAllFunds(e.target.checked)}
                    />
                    แสดงทุกประเภทที่มีรายการ
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={gWithCover}
                      onChange={(e) => setGWithCover(e.target.checked)}
                    />
                    สร้างหน้าปก
                  </label>
                </>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  regRef.current &&
                  exportHtmlToWord(
                    `ทะเบียนคุม_${gAllFunds ? 'ทุกประเภท' : regData.fund.id}_${fy}.doc`,
                    regData.fund.name,
                    regRef.current.innerHTML,
                    { orientation: gType === '3' ? 'portrait' : 'landscape' }
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <FileText className="h-3.5 w-3.5" /> Word (.doc)
              </button>
              <button
                type="button"
                onClick={() =>
                  regRef.current &&
                  printHtmlSection(
                    regRef.current,
                    gType === '3' && gAllFunds ? `ทะเบียนคุมเงินนอกงบประมาณ_ทุกประเภท_${fy}` : regData.fund.name,
                    gType === '3' ? 'portrait' : 'landscape'
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg bg-[#14306b] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1d428e] whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" /> พิมพ์ / PDF
              </button>
            </div>
          </div>

          {gType === '3' ? (
            <div className="bg-slate-100 p-3 sm:p-5 rounded-lg overflow-x-auto">
              <OffBudgetLedgerOfficialForm
                sections={buildFundLedgerSections(
                  db.funds,
                  db.transactions,
                  fy,
                  gAllFunds ? 'all_active' : 'single',
                  gFund
                )}
                fy={fy}
                settings={db.settings}
                logo={db.assets.logo}
                includeCover={gWithCover}
              />
            </div>
          ) : (
            <>
              <div className="mb-3 text-center">
                <div className="font-bold text-slate-900">
                  {isRegStateRevenue
                    ? 'ทะเบียนคุมการรับและนำส่งเงินรายได้แผ่นดิน'
                    : `ทะเบียนคุมเงินนอกงบประมาณ แบบที่ ${gType}`}
                </div>
                <div className="text-xs text-slate-600">
                  ประเภท {regData.fund.name} ประจำปีงบประมาณ {fy}
                </div>
                <div className="text-xs text-slate-500">
                  {db.settings.schoolName} · {db.settings.affiliation}
                </div>
              </div>

              <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-xs">
              <thead>
                <tr className="bg-amber-300 text-slate-900">
                  <th rowSpan={2} className="border border-slate-300 px-2 py-2">เดือน</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-2">วันที่</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-2">ที่เอกสาร</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-2 text-left">รายการ</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-2 text-right">รับ</th>
                  {gType === '1' ? (
                    <th colSpan={3} className="border border-slate-300 px-2 py-1 text-center">
                      {isRegStateRevenue ? 'นำส่ง' : 'จ่าย'}
                    </th>
                  ) : (
                    <th rowSpan={2} className="border border-slate-300 px-2 py-2 text-right">
                      {isRegStateRevenue ? 'นำส่ง' : 'จ่าย'}
                    </th>
                  )}
                  <th colSpan={3} className="border border-slate-300 px-2 py-1 text-center">คงเหลือ</th>
                </tr>
                <tr className="bg-amber-200 text-slate-900">
                  {gType === '1' && (
                    <>
                      <th className="border border-slate-300 px-2 py-1 text-right">ลูกหนี้</th>
                      <th className="border border-slate-300 px-2 py-1 text-right">ใบสำคัญ</th>
                      <th className="border border-slate-300 px-2 py-1 text-right">รวม</th>
                    </>
                  )}
                  <th className="border border-slate-300 px-2 py-1 text-right">เงินสด</th>
                  <th className="border border-slate-300 px-2 py-1 text-right">เงินฝากธนาคาร</th>
                  <th className="border border-slate-300 px-2 py-1 text-right">เงินฝากเขตฯ</th>
                </tr>
              </thead>
              <tbody>
                {regRows.length === 0 ? (
                  <tr>
                    <td colSpan={gType === '1' ? 11 : 9} className="border border-slate-200 py-6 text-center text-slate-400">
                      ยังไม่มีรายการในประเภทเงินนี้ ปีงบประมาณนี้
                    </td>
                  </tr>
                ) : (
                  regRows.map((row, i) =>
                    row.type === 'sub' ? (
                      <tr key={i} className="bg-blue-50 font-bold">
                        <td colSpan={4} className="border border-slate-200 px-2 py-1.5 text-right">
                          {row.label}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                          {row.rec ? fmt(row.rec) : ''}
                        </td>
                        {gType === '1' && (
                          <>
                            <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                              {row.debtor ? fmt(row.debtor) : ''}
                            </td>
                            <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                              {row.voucher ? fmt(row.voucher) : ''}
                            </td>
                          </>
                        )}
                        <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                          {row.total ? fmt(row.total) : ''}
                        </td>
                        <td colSpan={3} className="border border-slate-200" />
                      </tr>
                    ) : (
                      <tr key={i} className="hover:bg-slate-50">
                        <td className="border border-slate-200 px-2 py-1.5">{row.monthLabel}</td>
                        <td className="border border-slate-200 px-2 py-1.5 text-center tabular-nums">{row.day}</td>
                        <td className="border border-slate-200 px-2 py-1.5">{row.doc}</td>
                        <td className="border border-slate-200 px-2 py-1.5">{row.desc}</td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                          {row.open || !row.rec ? '' : fmt(row.rec)}
                        </td>
                        {gType === '1' && (
                          <>
                            <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                              {row.debtor ? (row.debtor < 0 ? `(${fmt(-row.debtor)})` : fmt(row.debtor)) : ''}
                            </td>
                            <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                              {row.voucher ? fmt(row.voucher) : ''}
                            </td>
                          </>
                        )}
                        <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                          {row.total ? (row.total < 0 ? `(${fmt(-row.total)})` : fmt(row.total)) : ''}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                          {row.bal.cash ? fmt(row.bal.cash) : ''}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                          {row.bal.bank ? fmt(row.bal.bank) : ''}
                        </td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">
                          {row.bal.depo ? fmt(row.bal.depo) : ''}
                        </td>
                      </tr>
                    )
                  )
                )}
              </tbody>
            </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 5: Voucher Register */}
      {tab === 'vouch' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4" ref={vouchRef}>
          <div className="no-print mb-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() =>
                vouchRef.current &&
                exportHtmlToWord(`ทะเบียนคุมใบสำคัญคู่จ่าย_${fy}.doc`, 'ทะเบียนคุมใบสำคัญคู่จ่าย', vouchRef.current.innerHTML)
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileText className="h-3.5 w-3.5" /> Word (.doc)
            </button>
            <button
              type="button"
              onClick={() =>
                vouchRef.current && printHtmlSection(vouchRef.current, 'ทะเบียนคุมใบสำคัญคู่จ่าย', 'portrait')
              }
              className="inline-flex items-center gap-1 rounded-lg bg-[#14306b] px-3 py-1.5 text-xs font-medium text-white"
            >
              <Printer className="h-3.5 w-3.5" /> พิมพ์ / PDF
            </button>
          </div>
          <div className="mb-3 text-center">
            <div className="font-bold">ทะเบียนคุมใบสำคัญคู่จ่าย</div>
            <div className="text-xs text-slate-600">
              ประจำปีงบประมาณ {fy} · {db.settings.schoolName} {db.settings.affiliation}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-xs">
              <thead>
                <tr className="bg-amber-300 text-slate-900">
                  <th className="border border-slate-300 px-2 py-2 text-left">วันที่</th>
                  <th className="border border-slate-300 px-2 py-2 text-left">บจ</th>
                  <th className="border border-slate-300 px-2 py-2 text-left">บค</th>
                  <th className="border border-slate-300 px-2 py-2 text-left">บคล</th>
                  <th className="border border-slate-300 px-2 py-2 text-left">รายการ</th>
                  <th className="border border-slate-300 px-2 py-2 text-right">จำนวนเงิน</th>
                  <th className="border border-slate-300 px-2 py-2 text-left">ประเภทเงิน</th>
                </tr>
              </thead>
              <tbody>
                {vouchRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="border border-slate-200 py-6 text-center text-slate-400">
                      ยังไม่มีรายการจ่าย
                    </td>
                  </tr>
                ) : (
                  <>
                    {vouchRows.map((r, i) => {
                      const pre = extractDocPrefix(r.doc);
                      const isKc = pre === 'บค';
                      const isBkl = pre === 'บคล';
                      return (
                        <tr key={i}>
                          <td className="border border-slate-200 px-2 py-1.5">{thDate(r.date)}</td>
                          <td className="border border-slate-200 px-2 py-1.5">{!isKc && !isBkl ? r.doc : ''}</td>
                          <td className="border border-slate-200 px-2 py-1.5">{isKc ? r.doc : ''}</td>
                          <td className="border border-slate-200 px-2 py-1.5">{isBkl ? r.doc : ''}</td>
                          <td className="border border-slate-200 px-2 py-1.5">{r.desc}</td>
                          <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">{fmt(r.amount)}</td>
                          <td className="border border-slate-200 px-2 py-1.5">{r.fund}</td>
                        </tr>
                      );
                    })}
                    <tr className="bg-blue-50 font-bold">
                      <td colSpan={5} className="border border-slate-200 px-2 py-1.5 text-right">
                        รวมทั้งสิ้น
                      </td>
                      <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">{fmt(vouchTotal)}</td>
                      <td className="border border-slate-200" />
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            บจ = ใบเสร็จรับเงินจากเจ้าหนี้/บุคคลภายนอก, บค = ใบสำคัญรับเงิน (แนบสำเนาบัตรประชาชนผู้รับเงิน), บคล = บันทึกการจ่าย ทุกฉบับต้องประทับตรา &quot;จ่ายเงินแล้ว&quot; ลงชื่อผู้จ่าย และวันที่จ่าย
          </p>
        </div>
      )}

      {/* TAB 6: Daily Report (ตามเอกสาร 1 — A4 แนวตั้ง) */}
      {tab === 'daily' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                ประจำวันที่
                <input
                  type="date"
                  value={dDate}
                  onChange={(e) => setDDate(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <SignatureToggle />
                {dailyTotals[0] > 0.004 && (
                  <button
                    type="button"
                    onClick={printCustodyMemo}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    พิมพ์บันทึกการรับเงินเพื่อเก็บรักษา
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!dailyRef.current) return;
                    exportHtmlToWord(
                      `รายงานเงินคงเหลือประจำวัน_${dDate}.doc`,
                      'รายงานเงินคงเหลือประจำวัน',
                      dailyRef.current.innerHTML,
                      { orientation: 'portrait' }
                    );
                    toastSuccess('ดาวน์โหลดไฟล์ Word (.doc) แล้ว');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <FileText className="h-3.5 w-3.5" /> Word (.doc)
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!dailyRef.current) return;
                    try {
                      const blob = await exportElementToPdf(
                        dailyRef.current,
                        `รายงานเงินคงเหลือประจำวัน_${dDate}.pdf`,
                        { download: true, orientation: 'portrait' }
                      );
                      toastSuccess('บันทึกไฟล์ PDF เรียบร้อยแล้ว');
                      await archivePdfReport({
                        reportKey: 'daily_report',
                        reportTitle: `รายงานเงินคงเหลือประจำวัน ${thDate(dDate)}`,
                        fileName: `รายงานเงินคงเหลือประจำวัน_${dDate}.pdf`,
                        pdfBlob: blob,
                        uploadToDrive: Boolean(isGoogleConnected && db.settings.driveFolderId),
                      }).catch(() => {});
                    } catch (e: any) {
                      alertError(e?.message || 'ไม่สามารถสร้างไฟล์ PDF ได้');
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" /> บันทึกเป็น PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    dailyRef.current &&
                    printHtmlSection(dailyRef.current, `รายงานเงินคงเหลือประจำวัน_${dDate}`, 'portrait')
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-[#14306b] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1d428e] whitespace-nowrap shrink-0"
                >
                  <Printer className="h-3.5 w-3.5" /> พิมพ์
                </button>
              </div>
            </div>

            {daily.overLimit && (
              <div className="no-print mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                เงินสดเงินรายได้สถานศึกษาคงเหลือ {fmt(daily.incomeCash)} บาท เกินวงเงินเก็บรักษา {fmt(daily.limit)} บาท/วัน ให้นำส่วนที่เกินฝากธนาคารหรือฝากสำนักงานเขตพื้นที่ฯ
              </div>
            )}
            {!daily.hasMove && (
              <p className="no-print mt-2 text-xs text-red-600">
                หมายเหตุ: ไม่มีการรับ-จ่ายเงินในวันที่เลือก (หากวันนั้นมีเฉพาะการส่งใช้เงินยืมด้วยใบสำคัญ ไม่ต้องจัดทำรายงาน)
              </p>
            )}
            <div className="no-print mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {[0, 1, 2].map((idx) => (
                <input
                  key={idx}
                  type="text"
                  value={committeeNames[idx]}
                  onChange={(e) => {
                    const next: [string, string, string] = [...committeeNames] as [string, string, string];
                    next[idx] = e.target.value;
                    setCommitteeNames(next);
                  }}
                  placeholder={`ชื่อกรรมการเก็บรักษาเงิน คนที่ ${idx + 1} (ถ้ามี)`}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              ))}
            </div>
          </div>

          {/* Printable Official Document matching ภาพ 1 */}
          <div className="rounded-xl border border-slate-200 bg-slate-100 p-4 sm:p-6 overflow-x-auto">
            <div ref={dailyRef} className="min-w-[680px]">
              <DailyBalanceOfficialForm
                daily={daily}
                transactions={db.transactions}
                funds={db.funds}
                committeeNames={committeeNames}
                showSignatures={includeSignatures}
              />
            </div>
          </div>

          {/* Supplemental Bank Accounts & Outstanding Loans reference (screen/info) */}
          <div className="no-print rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <h4 className="text-xs font-bold text-slate-800">รายละเอียดประกอบ: ยอดคงเหลือบัญชีเงินฝากธนาคาร ณ {thDate(daily.date)}</h4>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="border border-slate-300 px-2.5 py-2 text-left">บัญชีเงินฝากธนาคาร</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left">เลขที่บัญชี</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-left">ชื่อบัญชี</th>
                    <th className="border border-slate-300 px-2.5 py-2 text-right">ยอดคงเหลือ</th>
                  </tr>
                </thead>
                <tbody>
                  {daily.banks.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="border border-slate-200 py-3 text-center text-slate-400">
                        ยังไม่ได้เพิ่มบัญชีธนาคาร (ตั้งค่า &gt; บัญชีธนาคาร)
                      </td>
                    </tr>
                  ) : (
                    daily.banks.map((b) => (
                      <tr key={b.id}>
                        <td className="border border-slate-200 px-2.5 py-1.5">{b.bank}</td>
                        <td className="border border-slate-200 px-2.5 py-1.5 tabular-nums">{b.accountNo}</td>
                        <td className="border border-slate-200 px-2.5 py-1.5">{b.accountName}</td>
                        <td className="border border-slate-200 px-2.5 py-1.5 text-right tabular-nums">{fmt(b.bal)}</td>
                      </tr>
                    ))
                  )}
                  {daily.unassigned !== 0 && (
                    <tr>
                      <td colSpan={3} className="border border-slate-200 px-2.5 py-1.5">ไม่ระบุบัญชี</td>
                      <td className="border border-slate-200 px-2.5 py-1.5 text-right tabular-nums">{fmt(daily.unassigned)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {daily.loans.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                <b>ลูกหนี้เงินยืมคงค้าง ณ {thDate(daily.date)}</b> (ตัดจากเงินคงเหลือของประเภทเงินแล้ว ไม่ถือเป็นเงินสด)
                <ul className="mt-1 list-disc pl-5">
                  {daily.loans.map((l) => (
                    <li key={l.no}>
                      {l.no} {l.borrower} {fmt(l.out)} บาท กำหนดส่ง {thDate(l.due)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 7: Manual Compliance Checks */}
      {tab === 'chk' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 text-base font-bold text-slate-900">รายการที่ต้องตรวจสอบหรือติดตาม</h3>
            {checks.alerts.length === 0 ? (
              <div className="flex items-center gap-2 text-sm font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4" /> ไม่พบรายการผิดปกติตามเกณฑ์ของคู่มือ
              </div>
            ) : (
              <div className="space-y-2">
                {checks.alerts.map((a, i) => (
                  <div
                    key={i}
                    className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                      a.level === 'red'
                        ? 'border-red-200 bg-red-50 text-red-900'
                        : 'border-amber-200 bg-amber-50 text-amber-900'
                    }`}
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{a.msg}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 text-sm font-bold text-slate-900">
              รายงานเงินคงเหลือประจำวัน ณ วันทำการสุดท้ายของเดือน ส่ง สพป. ภายในวันที่ 15 ของเดือนถัดไป (ปีงบประมาณ {fy})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-3 py-2 text-left">รายการ</th>
                    <th className="px-3 py-2 text-left">กำหนดส่ง</th>
                    <th className="px-3 py-2 text-left">สถานะ</th>
                    <th className="px-3 py-2 text-right">บันทึก</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {checks.monthly.map((m) => (
                    <tr key={m.key}>
                      <td className="px-3 py-2 text-xs">
                        รายงานเงินคงเหลือประจำวัน ณ วันทำการสุดท้ายของเดือน {thMonth(m.month)}
                      </td>
                      <td className="px-3 py-2 text-xs tabular-nums">{thDate(m.due)}</td>
                      <td
                        className={`px-3 py-2 text-xs font-bold ${
                          m.state === 'done'
                            ? 'text-emerald-700'
                            : m.state === 'late'
                            ? 'text-red-600'
                            : m.state === 'open'
                            ? 'text-amber-600'
                            : 'text-slate-400'
                        }`}
                      >
                        {m.state === 'done'
                          ? `ส่งแล้ว ${thDate(m.sent)}`
                          : m.state === 'late'
                          ? 'เลยกำหนด'
                          : m.state === 'open'
                          ? 'ถึงเวลาส่ง / ยังไม่ส่ง'
                          : 'ยังไม่ถึงเดือน'}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => markReportSent(m.key, !m.sent)}
                          className={`rounded px-2.5 py-1 text-xs font-medium ${
                            m.sent
                              ? 'border border-slate-300 bg-white text-slate-700'
                              : 'bg-[#14306b] text-white'
                          }`}
                        >
                          {m.sent ? 'ยกเลิกการส่ง' : 'บันทึกว่าส่งแล้ว'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 text-sm font-bold text-slate-900">รายงานประจำปี / ประจำภาคเรียน</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-3 py-2 text-left">รายการ</th>
                    <th className="px-3 py-2 text-left">กำหนดส่ง</th>
                    <th className="px-3 py-2 text-left">สถานะ</th>
                    <th className="px-3 py-2 text-right">บันทึก</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {checks.annual.map((a) => (
                    <tr key={a.key}>
                      <td className="px-3 py-2 text-xs">{a.label}</td>
                      <td className="px-3 py-2 text-xs tabular-nums">{thDate(a.due)}</td>
                      <td
                        className={`px-3 py-2 text-xs font-bold ${
                          a.state === 'done'
                            ? 'text-emerald-700'
                            : a.state === 'late'
                            ? 'text-red-600'
                            : 'text-amber-600'
                        }`}
                      >
                        {a.state === 'done'
                          ? `ส่งแล้ว ${thDate(a.sent)}`
                          : a.state === 'late'
                          ? 'เลยกำหนด'
                          : 'ถึงเวลาส่ง / ยังไม่ส่ง'}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => markReportSent(a.key, !a.sent)}
                          className={`rounded px-2.5 py-1 text-xs font-medium ${
                            a.sent
                              ? 'border border-slate-300 bg-white text-slate-700'
                              : 'bg-[#14306b] text-white'
                          }`}
                        >
                          {a.sent ? 'ยกเลิกการส่ง' : 'บันทึกว่าส่งแล้ว'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Pay / Sync Request Modal */}
      {payModalId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">จ่ายเงินและซิงค์ไปยังทะเบียนรายการ</h3>
            <div className="mt-3 space-y-3">
              <label className="block text-xs font-medium text-slate-600">
                วันที่จ่าย ({thDate(payDate)})
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs font-medium text-slate-600">
                ที่เอกสาร (ใบสำคัญรับเงิน/ใบเสร็จ/บคล)
                <div className="mt-1 flex gap-1.5">
                  <input
                    type="text"
                    value={payDoc}
                    onChange={(e) => setPayDoc(e.target.value)}
                    placeholder="เช่น บจ 1/2569, บค 1/2569 หรือ บคล 1/2569"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setPayDoc(nextDocNo('บค', payDate))}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                  >
                    ออกเลข บค
                  </button>
                </div>
              </label>
              <label className="block text-xs font-medium text-slate-600">
                จ่ายจาก
                <select
                  value={payLoc}
                  onChange={(e) => setPayLoc(e.target.value as 'cash' | 'bank' | 'depo')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="cash">เงินสด</option>
                  <option value="bank">เงินฝากธนาคาร</option>
                  <option value="depo">เงินฝากส่วนราชการผู้เบิก</option>
                </select>
              </label>
              {payLoc === 'bank' && (
                <label className="block text-xs font-medium text-slate-600">
                  บัญชีธนาคาร
                  <select
                    value={payBank}
                    onChange={(e) => setPayBank(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">ไม่ระบุบัญชี</option>
                    {db.banks
                      .filter((b) => b.active)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.bank} {b.accountNo}
                        </option>
                      ))}
                  </select>
                </label>
              )}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayModalId(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await payRequest(payModalId, {
                      date: payDate,
                      doc: payDoc,
                      loc: payLoc,
                      bank: payBank,
                    });
                    setPayModalId(null);
                    toastSuccess('จ่ายเงินและบันทึกในทะเบียนคุมแล้ว');
                  } catch (e: any) {
                    if (e.message !== '__CANCELLED__') alertError(e.message);
                  }
                }}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
              >
                ยืนยันจ่ายเงิน
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Return Loan Modal */}
      {retModalLoanId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">ส่งใช้เงินยืม</h3>
            <div className="mt-3 space-y-2.5">
              <label className="block text-xs font-medium text-slate-600">
                วันที่ส่งใช้
                <input
                  type="date"
                  value={retDate}
                  onChange={(e) => setRetDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block text-xs font-medium text-slate-600">
                  ส่งใช้เป็นใบสำคัญ (บาท)
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={retVoucher}
                    onChange={(e) => setRetVoucher(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm tabular-nums"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-600">
                  เลขที่ บค/บจ/บคล
                  <div className="mt-1 flex gap-1">
                    <input
                      type="text"
                      value={retVNo}
                      onChange={(e) => setRetVNo(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setRetVNo(nextDocNo('บค', retDate))}
                      className="rounded border border-slate-300 px-2 text-xs whitespace-nowrap"
                    >
                      บค
                    </button>
                    <button
                      type="button"
                      onClick={() => setRetVNo(nextDocNo('บคล', retDate))}
                      className="rounded border border-slate-300 px-2 text-xs whitespace-nowrap"
                    >
                      บคล
                    </button>
                  </div>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="block text-xs font-medium text-slate-600">
                  ส่งใช้เป็นเงินสด/ฝาก (บาท)
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={retCash}
                    onChange={(e) => setRetCash(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm tabular-nums"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-600">
                  เลขที่ใบเสร็จ บร
                  <div className="mt-1 flex gap-1">
                    <input
                      type="text"
                      value={retCNo}
                      onChange={(e) => setRetCNo(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setRetCNo(nextDocNo('บร', retDate))}
                      className="rounded border border-slate-300 px-2 text-xs whitespace-nowrap"
                    >
                      บร
                    </button>
                  </div>
                </label>
              </div>
              <label className="block text-xs font-medium text-slate-600">
                นำเงินเข้า
                <select
                  value={retLoc}
                  onChange={(e) => setRetLoc(e.target.value as 'cash' | 'bank' | 'depo')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  <option value="cash">เงินสด</option>
                  <option value="bank">เงินฝากธนาคาร</option>
                  <option value="depo">เงินฝากส่วนราชการผู้เบิก</option>
                </select>
              </label>
              {retLoc === 'bank' && (
                <label className="block text-xs font-medium text-slate-600">
                  บัญชีธนาคาร
                  <select
                    value={retBank}
                    onChange={(e) => setRetBank(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="">ไม่ระบุบัญชี</option>
                    {db.banks
                      .filter((b) => b.active)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.bank} {b.accountNo}
                        </option>
                      ))}
                  </select>
                </label>
              )}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRetModalLoanId(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await returnLoan({
                      loanId: retModalLoanId,
                      date: retDate,
                      voucherNo: retVNo,
                      voucher: Number(retVoucher) || 0,
                      cashNo: retCNo,
                      cash: Number(retCash) || 0,
                      loc: retLoc,
                      bank: retBank,
                    });
                    setRetModalLoanId(null);
                    toastSuccess('บันทึกการส่งใช้เงินยืมแล้ว');
                  } catch (e: any) {
                    if (e.message !== '__CANCELLED__') alertError(e.message);
                  }
                }}
                className="rounded-lg bg-[#14306b] px-4 py-2 text-xs font-medium text-white hover:bg-[#1d428e]"
              >
                บันทึกการส่งใช้
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
