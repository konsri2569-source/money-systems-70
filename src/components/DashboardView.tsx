import React, { useEffect, useMemo, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { ArrowUpRight, Building2, Eye, Landmark, Pencil, Save, Trash2, Wallet, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  FY_MONTH_LABELS,
  alertError,
  fmt,
  normalizeTransactionAccounting,
  numRound,
  thDate,
  toastSuccess,
  todayISO,
} from '../utils/formatters';
import {
  classify2544Category,
  get2544GroupLabel,
  getPrimaryFundId,
  resolveFundRole,
} from '../utils/fundMapping';

export const DashboardView: React.FC = () => {
  const { dashboard, db, fy, updateTransaction, deleteTransaction, hasPermission, requestNavigate } = useApp();
  const [group, setGroup] = useState<string>('ทั้งหมด');
  const [inspectFundId, setInspectFundId] = useState<string | null>(null);
  const [editTxId, setEditTxId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    date: string;
    fund: string;
    doc: string;
    desc: string;
    rec: string;
    pay: string;
    loc: 'cash' | 'bank' | 'depo';
    bank: string;
    kind: 'normal' | 'open';
  } | null>(null);
  const ch1Ref = useRef<HTMLCanvasElement | null>(null);
  const ch2Ref = useRef<HTMLCanvasElement | null>(null);
  const chart1Instance = useRef<Chart | null>(null);
  const chart2Instance = useRef<Chart | null>(null);

  const isBudgetRow = (r: { id: string; name: string; group: string }) =>
    resolveFundRole(r) === 'budget';

  const isOtherSubsidyRow = (r: { id: string; name: string; group: string }) => {
    const role = resolveFundRole(r);
    return role === 'other_subsidy' || role === 'lunch_fund_interest' || role === 'eef';
  };

  const isStateRevRow = (r: { id: string; name: string; group: string }) =>
    resolveFundRole(r) === 'state_revenue';

  const isOffBudgetRow = (r: { id: string; name: string; group: string }) =>
    !isBudgetRow(r) && !isStateRevRow(r);

  const categoryCards = useMemo(() => {
    const sumRows = (rows: typeof dashboard.rows) =>
      rows.reduce(
        (acc, r) => ({
          open: numRound(acc.open + r.open),
          rec: numRound(acc.rec + r.rec),
          pay: numRound(acc.pay + r.pay),
          bal: numRound(acc.bal + r.bal),
        }),
        { open: 0, rec: 0, pay: 0, bal: 0 }
      );

    const budget = sumRows(dashboard.rows.filter(isBudgetRow));
    const offBudget = sumRows(dashboard.rows.filter(isOffBudgetRow));
    const otherSubsidy = sumRows(dashboard.rows.filter(isOtherSubsidyRow));
    const stateRev = sumRows(dashboard.rows.filter(isStateRevRow));
    return { budget, offBudget, otherSubsidy, stateRev };
  }, [dashboard.rows]);

  const groups = useMemo(() => {
    const rawGroups = Array.from(new Set(dashboard.rows.map((r) => get2544GroupLabel(r))));
    const ordered = [
      'ทั้งหมด',
      'เงินงบประมาณ',
      'เงินนอกงบประมาณ',
      'เงินอุดหนุนอื่น',
      ...rawGroups.filter((g) => g !== 'เงินงบประมาณ'),
    ];
    return Array.from(new Set(ordered));
  }, [dashboard.rows]);

  const filteredRows = useMemo(() => {
    if (group === 'ทั้งหมด') return dashboard.rows;
    if (group === 'เงินงบประมาณ') return dashboard.rows.filter(isBudgetRow);
    if (group === 'เงินนอกงบประมาณ') return dashboard.rows.filter(isOffBudgetRow);
    if (group === 'เงินอุดหนุนอื่น') return dashboard.rows.filter(isOtherSubsidyRow);
    if (group === 'เงินรายได้แผ่นดิน') return dashboard.rows.filter(isStateRevRow);
    return dashboard.rows.filter((r) => get2544GroupLabel(r) === group || r.group === group);
  }, [dashboard.rows, group]);

  const totals = useMemo(() => {
    const sum = (k: 'open' | 'rec' | 'pay' | 'debtor' | 'cash' | 'bank' | 'depo' | 'bal') =>
      numRound(filteredRows.reduce((s, r) => s + r[k], 0));
    const open = sum('open');
    const rec = sum('rec');
    const pay = sum('pay');
    const debt = sum('debtor');
    const cash = sum('cash');
    const bank = sum('bank');
    const depo = sum('depo');
    const bal = sum('bal');
    const avail = numRound(open + rec);
    const pct = avail > 0 ? Math.round((pay / avail) * 100) : 0;
    return { open, rec, pay, debt, cash, bank, depo, bal, avail, pct };
  }, [filteredRows]);

  const openCustodyTotals = useMemo(() => {
    const filteredIds = new Set(filteredRows.map((r) => r.id));
    let cash = 0;
    let bank = 0;
    let depo = 0;
    db.transactions
      .filter((t) => t.fy === fy && t.kind === 'open' && filteredIds.has(t.fund))
      .map((t) => normalizeTransactionAccounting(t))
      .forEach((t) => {
        const d = t.rec - t.pay;
        if (t.loc === 'cash') cash += d;
        else if (t.loc === 'depo') depo += d;
        else bank += d;
      });
    const schoolIncomeId = getPrimaryFundId(db.funds, 'school_income', 'F12');
    const incomeCash = dashboard.rows.find((r) => r.id === schoolIncomeId)?.cash || 0;
    const limit = db.settings.schoolSize === 'large' ? 30000 : 20000;
    return {
      cash: numRound(cash),
      bank: numRound(bank),
      depo: numRound(depo),
      incomeCash: numRound(incomeCash),
      limit,
      overLimit: incomeCash > limit,
    };
  }, [filteredRows, db.transactions, db.funds, db.settings.schoolSize, fy, dashboard.rows]);

  const inspectedDetail = useMemo(() => {
    if (!inspectFundId) return null;
    const row = dashboard.rows.find((r) => r.id === inspectFundId);
    if (!row) return null;
    const txs = db.transactions
      .filter((t) => t.fy === fy && t.fund === inspectFundId)
      .map((t) => normalizeTransactionAccounting(t))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const loanRets = db.loanRets
      .filter((x) => x.fy === fy && x.fund === inspectFundId && x.voucher > 0)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const openTxs = txs.filter((t) => t.kind === 'open');
    const openRecSum = numRound(openTxs.reduce((s, t) => s + t.rec, 0));
    const openPaySum = numRound(openTxs.reduce((s, t) => s + t.pay, 0));
    return { row, txs, loanRets, openCount: openTxs.length, openRecSum, openPaySum };
  }, [inspectFundId, dashboard.rows, db.transactions, db.loanRets, fy]);

  const startInlineEdit = (t: NonNullable<typeof inspectedDetail>['txs'][number]) => {
    setEditTxId(t.id);
    setEditForm({
      date: t.date,
      fund: t.fund,
      doc: t.doc,
      desc: t.desc,
      rec: t.rec > 0 ? String(t.rec) : '',
      pay: t.pay > 0 ? String(t.pay) : '',
      loc: t.loc || 'bank',
      bank: t.bank || '',
      kind: t.kind === 'open' ? 'open' : 'normal',
    });
  };

  const handleSaveInlineEdit = async () => {
    if (!editTxId || !editForm) return;
    try {
      await updateTransaction(editTxId, {
        date: editForm.date,
        fund: editForm.fund,
        doc: editForm.doc,
        desc: editForm.desc,
        rec: Number(editForm.rec) || 0,
        pay: Number(editForm.pay) || 0,
        loc: editForm.loc,
        bank: editForm.bank,
        kind: editForm.kind,
      });
      setEditTxId(null);
      setEditForm(null);
      toastSuccess('บันทึกการแก้ไขรายการเรียบร้อย');
    } catch (err: any) {
      if (err.message !== '__CANCELLED__') alertError(err.message);
    }
  };

  const handleDeleteInspectTx = async (id: string) => {
    try {
      await deleteTransaction(id);
      if (editTxId === id) {
        setEditTxId(null);
        setEditForm(null);
      }
      toastSuccess('ลบรายการออกจากระบบแล้ว');
    } catch (err: any) {
      if (err.message !== '__CANCELLED__') alertError(err.message);
    }
  };

  useEffect(() => {
    if (!ch1Ref.current || !ch2Ref.current) return;

    if (chart1Instance.current) chart1Instance.current.destroy();
    if (chart2Instance.current) chart2Instance.current.destroy();

    chart1Instance.current = new Chart(ch1Ref.current, {
      type: 'bar',
      data: {
        labels: FY_MONTH_LABELS,
        datasets: [
          {
            label: 'รับ',
            data: dashboard.months.map((m) => m.rec),
            backgroundColor: '#2563eb',
            borderRadius: 4,
          },
          {
            label: 'จ่าย',
            data: dashboard.months.map((m) => m.pay),
            backgroundColor: '#d97706',
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top' },
        },
      },
    });

    const nz = filteredRows.filter((r) => r.bal !== 0);
    const displayRows = nz.length ? nz : filteredRows;

    chart2Instance.current = new Chart(ch2Ref.current, {
      type: 'bar',
      data: {
        labels: displayRows.map((r) => r.name.replace('เงินอุดหนุน', '')),
        datasets: [
          {
            label: 'คงเหลือ (บาท)',
            data: displayRows.map((r) => r.bal),
            backgroundColor: displayRows.map((r) => r.color),
            borderRadius: 4,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
        },
      },
    });

    return () => {
      chart1Instance.current?.destroy();
      chart2Instance.current?.destroy();
    };
  }, [dashboard.months, filteredRows]);

  const kindLabel = (k: string) => {
    if (k === 'open') return 'ยอดยกมา';
    if (k === 'loan') return 'จ่ายเงินยืม';
    if (k === 'loanret') return 'คืนเงินยืม (เงินสด)';
    return 'รับ-จ่ายปกติ';
  };

  return (
    <div className="space-y-5">
      {/* Header Summary Line */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            ภาพรวมการเงิน {db.settings.schoolName}
          </h2>
          <p className="text-xs text-slate-500">
            {db.settings.affiliation} · ปีงบประมาณ {fy} · ข้อมูล ณ วันที่ {thDate(todayISO())}
          </p>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#14306b] bg-[#14306b] p-4 text-white flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-blue-100">เงินคงเหลือยกมา</span>
              <button
                type="button"
                onClick={() => requestNavigate('fin', 'open')}
                className="inline-flex items-center gap-1 rounded bg-white/15 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-white/25 whitespace-nowrap"
              >
                กรอก/แก้ไขยอดยกมา
                <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums">{fmt(totals.open)}</div>
          </div>
          <div className="mt-1 text-xs text-blue-200">
            จากปีงบประมาณก่อน (สด {fmt(openCustodyTotals.cash)} / ธนาคาร {fmt(openCustodyTotals.bank)})
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">รับเงินประจำปี</div>
          <div className="mt-1.5 text-2xl font-bold text-[#2563eb] tabular-nums">
            {fmt(totals.rec)}
          </div>
          <div className="mt-1 text-xs text-slate-400">บาท</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">จ่ายเงินประจำปี</div>
          <div className="mt-1.5 text-2xl font-bold text-[#d97706] tabular-nums">
            {fmt(totals.pay)}
          </div>
          <div className="mt-1 text-xs text-slate-400">บาท</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">ใช้จ่ายคิดเป็นร้อยละ</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {totals.pct}%
          </div>
          <div className="mt-1 text-xs text-slate-400">ของเงินที่มีทั้งหมด</div>
        </div>
      </div>

      {/* Custody Breakdown Strip: เงินสดในมือ / เงินฝากธนาคาร / ส่วนราชการผู้เบิก */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div
          className={`rounded-xl border p-4 ${
            openCustodyTotals.overLimit
              ? 'border-red-300 bg-red-50/70'
              : 'border-emerald-200 bg-emerald-50/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-900">
              <Wallet className="h-4 w-4 text-emerald-700" />
              เงินสดในมือคงเหลือ (สุทธิ)
            </span>
            <button
              type="button"
              onClick={() => requestNavigate('fin', 'open')}
              className="text-[11px] font-medium text-emerald-800 hover:underline whitespace-nowrap"
            >
              ปรับยอดยกมาเงินสด
            </button>
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {fmt(totals.cash)} <span className="text-xs font-normal text-slate-500">บาท</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-600 tabular-nums">
            รวมจากยอดยกมาเงินสด {fmt(openCustodyTotals.cash)} บ. + รับ/จ่ายเงินสดปี {fy}
            {openCustodyTotals.overLimit && (
              <span className="ml-1.5 font-semibold text-red-700">
                (เงินรายได้ฯ เกินเกณฑ์ {fmt(openCustodyTotals.limit)} บ.)
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900">
            <Landmark className="h-4 w-4 text-blue-600" />
            เงินฝากธนาคารคงเหลือ
          </div>
          <div className="mt-1.5 text-2xl font-bold text-blue-700 tabular-nums">
            {fmt(totals.bank)} <span className="text-xs font-normal text-slate-500">บาท</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            รวมจากยอดยกมาธนาคาร {fmt(openCustodyTotals.bank)} บ. + รับ/จ่ายผ่านธนาคาร
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
            <Building2 className="h-4 w-4 text-amber-600" />
            ฝากส่วนราชการผู้เบิกคงเหลือ
          </div>
          <div className="mt-1.5 text-2xl font-bold text-amber-700 tabular-nums">
            {fmt(totals.depo)} <span className="text-xs font-normal text-slate-500">บาท</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            รวมจากยอดยกมาส่วนราชการฯ {fmt(openCustodyTotals.depo)} บ.
          </div>
        </div>
      </div>

      {/* 4 Key Fund Category Summary Cards ตามระเบียบฯ 2544 */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => setGroup(group === 'เงินงบประมาณ' ? 'ทั้งหมด' : 'เงินงบประมาณ')}
          className={`rounded-xl border p-4 text-left transition-colors ${
            group === 'เงินงบประมาณ'
              ? 'border-teal-600 bg-teal-50/70'
              : 'border-slate-200 bg-white hover:border-teal-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-teal-800">1. เงินงบประมาณ</span>
            <span className="rounded bg-teal-100 px-2 py-0.5 text-[11px] font-medium text-teal-800">
              {group === 'เงินงบประมาณ' ? 'กำลังกรอง' : 'บช.010'}
            </span>
          </div>
          <div className="mt-2 text-xl font-bold text-slate-900 tabular-nums">
            {fmt(categoryCards.budget.bal)} <span className="text-xs font-normal text-slate-500">บาท</span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600 tabular-nums">
            <span>ยกมา {fmt(categoryCards.budget.open)}</span>
            <span>รับ {fmt(categoryCards.budget.rec)}</span>
            <span>จ่าย {fmt(categoryCards.budget.pay)}</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setGroup(group === 'เงินนอกงบประมาณ' ? 'ทั้งหมด' : 'เงินนอกงบประมาณ')}
          className={`rounded-xl border p-4 text-left transition-colors ${
            group === 'เงินนอกงบประมาณ'
              ? 'border-blue-600 bg-blue-50/70'
              : 'border-slate-200 bg-white hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-blue-800">2. เงินนอกงบประมาณ</span>
            <span className="rounded bg-blue-100 px-2 py-0.5 text-[11px] font-medium text-blue-800">
              {group === 'เงินนอกงบประมาณ' ? 'กำลังกรอง' : 'บช.020'}
            </span>
          </div>
          <div className="mt-2 text-xl font-bold text-slate-900 tabular-nums">
            {fmt(categoryCards.offBudget.bal)} <span className="text-xs font-normal text-slate-500">บาท</span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600 tabular-nums">
            <span>ยกมา {fmt(categoryCards.offBudget.open)}</span>
            <span>รับ {fmt(categoryCards.offBudget.rec)}</span>
            <span>จ่าย {fmt(categoryCards.offBudget.pay)}</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setGroup(group === 'เงินอุดหนุนอื่น' ? 'ทั้งหมด' : 'เงินอุดหนุนอื่น')}
          className={`rounded-xl border p-4 text-left transition-colors ${
            group === 'เงินอุดหนุนอื่น'
              ? 'border-slate-700 bg-slate-100'
              : 'border-slate-200 bg-white hover:border-slate-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">3. เงินอุดหนุนอื่น/กสศ.</span>
            <span className="rounded bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
              {group === 'เงินอุดหนุนอื่น' ? 'กำลังกรอง' : 'คลิกดูรายการ'}
            </span>
          </div>
          <div className="mt-2 text-xl font-bold text-slate-900 tabular-nums">
            {fmt(categoryCards.otherSubsidy.bal)} <span className="text-xs font-normal text-slate-500">บาท</span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600 tabular-nums">
            <span>ยกมา {fmt(categoryCards.otherSubsidy.open)}</span>
            <span>รับ {fmt(categoryCards.otherSubsidy.rec)}</span>
            <span>จ่าย {fmt(categoryCards.otherSubsidy.pay)}</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setGroup(group === 'เงินรายได้แผ่นดิน' ? 'ทั้งหมด' : 'เงินรายได้แผ่นดิน')}
          className={`rounded-xl border p-4 text-left transition-colors ${
            group === 'เงินรายได้แผ่นดิน'
              ? 'border-rose-600 bg-rose-50/70'
              : 'border-slate-200 bg-white hover:border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-800">4. เงินรายได้แผ่นดิน</span>
            <span className="rounded bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-800">
              {group === 'เงินรายได้แผ่นดิน' ? 'กำลังกรอง' : 'บช.011'}
            </span>
          </div>
          <div className="mt-2 text-xl font-bold text-slate-900 tabular-nums">
            {fmt(categoryCards.stateRev.bal)} <span className="text-xs font-normal text-slate-500">บาท</span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600 tabular-nums">
            <span>ยกมา {fmt(categoryCards.stateRev.open)}</span>
            <span>รับ {fmt(categoryCards.stateRev.rec)}</span>
            <span>นำส่ง {fmt(categoryCards.stateRev.pay)}</span>
          </div>
        </button>
      </div>

      {/* Interactive Filter Segmented Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5">
        <span className="px-2 text-xs font-semibold text-slate-600">กลุ่มประเภทเงิน</span>
        <div className="flex flex-wrap gap-1.5">
          {groups.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGroup(g)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                group === g
                  ? 'bg-[#14306b] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="mb-3 text-sm font-bold text-slate-900">รับ-จ่ายรายเดือน (ต.ค. - ก.ย.)</h3>
          <div className="relative h-72">
            <canvas ref={ch1Ref} />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="mb-3 text-sm font-bold text-slate-900">เงินคงเหลือแยกตามประเภท</h3>
          <div className="relative h-72">
            <canvas ref={ch2Ref} />
          </div>
        </div>
      </div>

      {/* Fund Summary Table with Drill-down Verification */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              สรุปเงินทุกประเภท (ปีงบประมาณ {fy})
            </h3>
            <p className="text-[11px] text-slate-500">
              คลิกที่แถวหรือปุ่ม &quot;ดูที่มา&quot; เพื่อตรวจสอบรายการบัญชีต้นทางที่นำมาคำนวณยอดยกมา รับ จ่าย และคงเหลือ
            </p>
          </div>
          <span className="text-xs text-slate-500">
            คงเหลือสุทธิรวม{' '}
            <span className="font-semibold text-slate-900 tabular-nums">{fmt(totals.bal)}</span> บาท
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-3 py-2.5 text-left">ประเภทเงิน</th>
                <th className="px-2.5 py-2.5 text-right">ยอดยกมา</th>
                <th className="px-2.5 py-2.5 text-right">รับปีนี้</th>
                <th className="px-2.5 py-2.5 text-right">จ่ายปีนี้</th>
                <th className="px-2.5 py-2.5 text-right text-slate-700">เงินสด</th>
                <th className="px-2.5 py-2.5 text-right text-slate-700">เงินฝากธนาคาร</th>
                <th className="px-2.5 py-2.5 text-right text-slate-700">ส่วนราชการฯ</th>
                <th className="px-2.5 py-2.5 text-right">คงเหลือรวม</th>
                <th className="px-2.5 py-2.5 text-left">ใช้ไปแล้ว</th>
                <th className="px-2 py-2.5 text-center">ที่มา</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.map((r) => {
                const avail = r.open + r.rec;
                const pct = avail > 0 ? Math.min(100, (r.pay / avail) * 100) : 0;
                const cat2544 = classify2544Category(r);
                const badgeText =
                  cat2544 === 'budget'
                    ? 'บช.010'
                    : cat2544 === 'state_revenue'
                    ? 'บช.011'
                    : 'บช.020';
                return (
                  <tr
                    key={r.id}
                    onClick={() => setInspectFundId(r.id)}
                    className="cursor-pointer hover:bg-blue-50/50 transition-colors"
                  >
                    <td className="px-3 py-2.5 text-left font-medium text-slate-800">
                      <span
                        className="mr-2 inline-block h-2.5 w-2.5 rounded-sm align-middle"
                        style={{ backgroundColor: r.color }}
                      />
                      <span>{r.name}</span>
                      <span className="ml-1.5 text-[11px] text-slate-400">
                        ({r.id} · {badgeText})
                      </span>
                    </td>
                    <td className={`px-2.5 py-2.5 text-right tabular-nums ${r.open ? 'text-slate-800' : 'text-slate-400'}`}>
                      {fmt(r.open)}
                    </td>
                    <td className={`px-2.5 py-2.5 text-right tabular-nums ${r.rec ? 'text-slate-800' : 'text-slate-400'}`}>
                      {fmt(r.rec)}
                    </td>
                    <td className={`px-2.5 py-2.5 text-right tabular-nums ${r.pay ? 'text-slate-800' : 'text-slate-400'}`}>
                      {fmt(r.pay)}
                    </td>
                    <td className={`px-2.5 py-2.5 text-right tabular-nums ${r.cash ? 'text-slate-800' : 'text-slate-400'}`}>
                      {fmt(r.cash)}
                    </td>
                    <td className={`px-2.5 py-2.5 text-right tabular-nums ${r.bank ? 'text-slate-800' : 'text-slate-400'}`}>
                      {fmt(r.bank)}
                    </td>
                    <td className={`px-2.5 py-2.5 text-right tabular-nums ${r.depo ? 'text-slate-800' : 'text-slate-400'}`}>
                      {fmt(r.depo)}
                    </td>
                    <td className={`px-2.5 py-2.5 text-right font-semibold tabular-nums ${r.bal ? 'text-slate-900' : 'text-slate-400'}`}>
                      {fmt(r.bal)}
                    </td>
                    <td className="px-2.5 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${pct}%`, backgroundColor: r.color }}
                          />
                        </div>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {Math.round(pct)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspectFundId(r.id);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                      >
                        <Eye className="h-3 w-3" />
                        ดูที่มา
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                <td className="px-3 py-2.5 text-left">รวมทั้งหมด</td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{fmt(totals.open)}</td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{fmt(totals.rec)}</td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{fmt(totals.pay)}</td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{fmt(totals.cash)}</td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{fmt(totals.bank)}</td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{fmt(totals.depo)}</td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">{fmt(totals.bal)}</td>
                <td className="px-2.5 py-2.5 text-left text-xs text-slate-500 tabular-nums">
                  {totals.pct}%
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>

        {totals.debt > 0.004 && (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            ลูกหนี้เงินยืมคงค้าง {fmt(totals.debt)} บาท (หักออกจากเงินคงเหลือแล้ว ดูรายละเอียดที่ ระบบควบคุมการเงิน &gt; เงินยืม)
          </p>
        )}
      </div>

      {/* Audit Drill-Down Modal showing exact source transactions with direct Edit/Delete */}
      {inspectedDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => {
            setInspectFundId(null);
            setEditTxId(null);
            setEditForm(null);
          }}
        >
          <div
            className="max-h-[88vh] w-full max-w-5xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  ที่มาของยอดเงิน: {inspectedDetail.row.name} ({inspectedDetail.row.id}) · ปีงบประมาณ {fy}
                </h4>
                <p className="text-xs text-slate-500">
                  แสดงรายการทั้งหมดในทะเบียนรายการ (FIN_Transactions) — สามารถกดแก้ไขหรือลบรายการที่ไม่ต้องการได้ทันที
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setInspectFundId(null);
                  setEditTxId(null);
                  setEditForm(null);
                }}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 border-b border-slate-200 bg-white px-5 py-3 text-xs sm:grid-cols-5">
              <div className="rounded-lg bg-slate-50 p-2">
                <div className="text-slate-500">ยอดยกมา ({inspectedDetail.openCount} รายการ)</div>
                <div className="font-bold text-slate-900 tabular-nums">{fmt(inspectedDetail.row.open)}</div>
                {inspectedDetail.openPaySum > 0 && (
                  <div className="text-[10px] text-amber-700 tabular-nums">
                    รับ {fmt(inspectedDetail.openRecSum)} − จ่าย {fmt(inspectedDetail.openPaySum)}
                  </div>
                )}
              </div>
              <div className="rounded-lg bg-blue-50 p-2">
                <div className="text-blue-700">รับปีนี้</div>
                <div className="font-bold text-blue-900 tabular-nums">{fmt(inspectedDetail.row.rec)}</div>
              </div>
              <div className="rounded-lg bg-amber-50 p-2">
                <div className="text-amber-700">จ่ายปีนี้</div>
                <div className="font-bold text-amber-900 tabular-nums">{fmt(inspectedDetail.row.pay)}</div>
              </div>
              <div className="rounded-lg bg-slate-50 p-2">
                <div className="text-slate-500">ลูกหนี้ค้างส่งใช้</div>
                <div className="font-bold text-slate-900 tabular-nums">{fmt(inspectedDetail.row.debtor)}</div>
              </div>
              <div className="rounded-lg bg-emerald-50 p-2">
                <div className="text-emerald-700">คงเหลือสุทธิ</div>
                <div className="font-bold text-emerald-900 tabular-nums">{fmt(inspectedDetail.row.bal)}</div>
              </div>
            </div>

            {inspectedDetail.openPaySum > 0 && (
              <div className="border-b border-amber-200 bg-amber-50 px-5 py-2 text-xs text-amber-900">
                พบรายการจ่าย {fmt(inspectedDetail.openPaySum)} บาท ที่ถูกตั้งชนิดรายการเป็น &quot;ยอดยกมา&quot; จึงถูกนำไปหักลบออกจากช่องยอดยกมาแทนช่องจ่ายปีนี้ (กด &quot;แก้ไข&quot; เพื่อเปลี่ยนเป็นรายการปกติ หรือกด &quot;ลบ&quot; ออกได้ด้านล่าง)
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-5">
              {inspectedDetail.txs.length === 0 && inspectedDetail.loanRets.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  ไม่มีรายการบันทึกสำหรับรหัสประเภทเงิน {inspectedDetail.row.id} ในปีงบประมาณ {fy}
                </div>
              ) : (
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-2.5 py-2 text-left">วันที่</th>
                      <th className="px-2.5 py-2 text-left">ชนิดรายการ</th>
                      <th className="px-2.5 py-2 text-left">ที่เอกสาร</th>
                      <th className="px-2.5 py-2 text-left">รายการ</th>
                      <th className="px-2.5 py-2 text-right">รับ</th>
                      <th className="px-2.5 py-2 text-right">จ่าย</th>
                      <th className="px-2.5 py-2 text-center">แหล่งเก็บ</th>
                      <th className="px-2.5 py-2 text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inspectedDetail.txs.map((t) => {
                      const isEditing = editTxId === t.id && editForm;
                      const isLoanProtected = t.kind === 'loan' || t.kind === 'loanret';
                      return (
                        <React.Fragment key={t.id}>
                          <tr className={isEditing ? 'bg-amber-50' : t.kind === 'open' ? 'bg-amber-50/40' : ''}>
                            <td className="px-2.5 py-2 whitespace-nowrap">{thDate(t.date)}</td>
                            <td className="px-2.5 py-2 whitespace-nowrap font-medium">
                              {kindLabel(t.kind)}
                              {t.kind === 'open' && t.pay > 0 && (
                                <span className="ml-1 rounded bg-amber-200/80 px-1 py-0.5 text-[10px] text-amber-900">
                                  หักยอดยกมา
                                </span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 whitespace-nowrap">{t.doc || '-'}</td>
                            <td className="px-2.5 py-2">{t.desc}</td>
                            <td className="px-2.5 py-2 text-right tabular-nums text-blue-700">
                              {t.rec > 0 ? fmt(t.rec) : '-'}
                            </td>
                            <td className="px-2.5 py-2 text-right tabular-nums text-amber-700">
                              {t.pay > 0 ? fmt(t.pay) : '-'}
                            </td>
                            <td className="px-2.5 py-2 text-center whitespace-nowrap">
                              {t.loc === 'cash' ? 'เงินสด' : t.loc === 'bank' ? 'ธนาคาร' : 'ฝากเขตฯ'}
                            </td>
                            <td className="px-2.5 py-2 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                {(hasPermission('canEdit') || hasPermission('canAdd')) && !isLoanProtected && (
                                  <button
                                    type="button"
                                    onClick={() => startInlineEdit(t)}
                                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    แก้ไข
                                  </button>
                                )}
                                {hasPermission('canDelete') && !isLoanProtected && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteInspectTx(t.id)}
                                    className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    ลบ
                                  </button>
                                )}
                                {isLoanProtected && (
                                  <span className="text-[10px] text-slate-400">จัดการที่เมนูเงินยืม</span>
                                )}
                              </div>
                            </td>
                          </tr>
                          {isEditing && editForm && (
                            <tr className="bg-amber-50/90">
                              <td colSpan={8} className="p-3">
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                                  <label className="text-[11px] font-medium text-slate-700">
                                    วันที่
                                    <input
                                      type="date"
                                      value={editForm.date}
                                      onChange={(e) => setEditForm({ ...editForm, date: e.target.value })}
                                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                                    />
                                  </label>
                                  <label className="text-[11px] font-medium text-slate-700">
                                    ประเภทเงิน
                                    <select
                                      value={editForm.fund}
                                      onChange={(e) => setEditForm({ ...editForm, fund: e.target.value })}
                                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                                    >
                                      {db.funds.map((f) => (
                                        <option key={f.id} value={f.id}>
                                          {f.name}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                  <label className="text-[11px] font-medium text-slate-700">
                                    ชนิดรายการ
                                    <select
                                      value={editForm.kind}
                                      onChange={(e) =>
                                        setEditForm({ ...editForm, kind: e.target.value as 'normal' | 'open' })
                                      }
                                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                                    >
                                      <option value="normal">รับ-จ่ายปกติ</option>
                                      <option value="open">ยอดยกมา</option>
                                    </select>
                                  </label>
                                  <label className="text-[11px] font-medium text-slate-700">
                                    ที่เอกสาร
                                    <input
                                      type="text"
                                      value={editForm.doc}
                                      onChange={(e) => setEditForm({ ...editForm, doc: e.target.value })}
                                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                                    />
                                  </label>
                                  <label className="text-[11px] font-medium text-slate-700 sm:col-span-2">
                                    รายการ
                                    <input
                                      type="text"
                                      value={editForm.desc}
                                      onChange={(e) => setEditForm({ ...editForm, desc: e.target.value })}
                                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                                    />
                                  </label>
                                  <label className="text-[11px] font-medium text-slate-700">
                                    รับ (บาท)
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={editForm.rec}
                                      onChange={(e) => setEditForm({ ...editForm, rec: e.target.value })}
                                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                                    />
                                  </label>
                                  <label className="text-[11px] font-medium text-slate-700">
                                    จ่าย (บาท)
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={editForm.pay}
                                      onChange={(e) => setEditForm({ ...editForm, pay: e.target.value })}
                                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums"
                                    />
                                  </label>
                                  <label className="text-[11px] font-medium text-slate-700">
                                    เก็บรักษาที่
                                    <select
                                      value={editForm.loc}
                                      onChange={(e) =>
                                        setEditForm({
                                          ...editForm,
                                          loc: e.target.value as 'cash' | 'bank' | 'depo',
                                        })
                                      }
                                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                                    >
                                      <option value="cash">เงินสดในมือ</option>
                                      <option value="bank">เงินฝากธนาคาร</option>
                                      <option value="depo">ฝากส่วนราชการผู้เบิก</option>
                                    </select>
                                  </label>
                                  {editForm.loc === 'bank' && (
                                    <label className="text-[11px] font-medium text-slate-700">
                                      บัญชีธนาคาร
                                      <select
                                        value={editForm.bank}
                                        onChange={(e) => setEditForm({ ...editForm, bank: e.target.value })}
                                        className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                                      >
                                        <option value="">ไม่ระบุบัญชี</option>
                                        {db.banks
                                          .filter((b) => b.active || b.id === editForm.bank)
                                          .map((b) => (
                                            <option key={b.id} value={b.id}>
                                              {b.bank} {b.accountNo}
                                            </option>
                                          ))}
                                      </select>
                                    </label>
                                  )}
                                </div>
                                <div className="mt-2.5 flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditTxId(null);
                                      setEditForm(null);
                                    }}
                                    className="rounded border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                  >
                                    ยกเลิก
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleSaveInlineEdit}
                                    className="inline-flex items-center gap-1 rounded bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                                  >
                                    <Save className="h-3.5 w-3.5" />
                                    บันทึกการแก้ไข
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                    {inspectedDetail.loanRets.map((lr) => (
                      <tr key={lr.id} className="bg-slate-50">
                        <td className="px-2.5 py-2 whitespace-nowrap">{thDate(lr.date)}</td>
                        <td className="px-2.5 py-2 whitespace-nowrap font-medium">ส่งใช้เงินยืม (ใบสำคัญ)</td>
                        <td className="px-2.5 py-2 whitespace-nowrap">{lr.voucherNo}</td>
                        <td className="px-2.5 py-2">ล้างลูกหนี้เงินยืมด้วยใบสำคัญ</td>
                        <td className="px-2.5 py-2 text-right tabular-nums">-</td>
                        <td className="px-2.5 py-2 text-right tabular-nums text-amber-700">{fmt(lr.voucher)}</td>
                        <td className="px-2.5 py-2 text-center">-</td>
                        <td className="px-2.5 py-2 text-right text-[10px] text-slate-400">เมนูเงินยืม</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
