import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookMarked,
  CheckCircle2,
  Download,
  FileText,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ActionPlanBook,
  ActionPlanProjectDetail,
  DEPARTMENTS,
  LEVEL_NAMES,
} from '../types/finance';
import {
  alertError,
  confirmAction,
  fmt,
  GENERAL_SUBSIDY_ENVELOPE_NAMES,
  isGeneralSubsidyEnvelopePlan,
  numRound,
  thDate,
  toastSuccess,
  todayISO,
} from '../utils/formatters';
import { getPrimaryFundId, resolveFundRole } from '../utils/fundMapping';
import {
  captureHtmlSnapshot,
  exportElementToPdf,
  exportHtmlToWord,
  printHtmlSection,
} from '../services/exportService';
import { SignatureToggle } from './SignatureToggle';

type BookTab = 'cover' | 'profile' | 'swot' | 'budget' | 'projects' | 'preview';

const DEFAULT_STRATEGIES = [
  'กลยุทธ์ที่ 1 พัฒนาคุณภาพผู้เรียนให้มีผลสัมฤทธิ์ทางการเรียนและทักษะแห่งศตวรรษที่ 21',
  'กลยุทธ์ที่ 2 พัฒนาครูและบุคลากรทางการศึกษาสู่ความเป็นมืออาชีพ',
  'กลยุทธ์ที่ 3 พัฒนาระบบบริหารจัดการสถานศึกษาด้วยหลักธรรมาภิบาลและมีส่วนร่วม',
  'กลยุทธ์ที่ 4 พัฒนาสภาพแวดล้อม แหล่งเรียนรู้ และระบบดูแลช่วยเหลือนักเรียนให้ปลอดภัยและเอื้อต่อการเรียนรู้',
];

function createProjectFromPlan(
  plan: { id: string; project: string; dept: string; fund: string; amount: number },
  index: number,
  fundLabel: string,
  defaultResponsible: string,
  fy: number,
  defaultStrategy: string
): ActionPlanProjectDetail {
  return {
    id: `APJ_${plan.id}_${Date.now().toString(36)}`,
    linkedPlanId: plan.id,
    code: `โครงการที่ ${index + 1}`,
    project: plan.project,
    dept: plan.dept || DEPARTMENTS[0],
    fund: plan.fund || 'F04',
    amount: numRound(plan.amount),
    strategy: defaultStrategy,
    standard: 'มาตรฐานที่ 1 คุณภาพของผู้เรียน / มาตรฐานที่ 2 กระบวนการบริหารและการจัดการ',
    rationale: `สถานศึกษามีความจำเป็นต้องดำเนิน${plan.project} เพื่อส่งเสริมและพัฒนาคุณภาพการจัดการศึกษาและสนับสนุนการจัดกิจกรรมการเรียนรู้ให้บรรลุเป้าหมายตามแผนพัฒนาคุณภาพการศึกษาและนโยบายของต้นสังกัด ประจำปีงบประมาณ พ.ศ. ${fy}`,
    objectives: `1. เพื่อดำเนินงาน${plan.project} ให้บรรลุตามเป้าหมายที่กำหนด\n2. เพื่อพัฒนาคุณภาพผู้เรียนและประสิทธิภาพการบริหารจัดการศึกษาอย่างต่อเนื่อง`,
    targetQuant: `ร้อยละ 100 ของกลุ่มเป้าหมายเข้าร่วมและดำเนินการ${plan.project} แล้วเสร็จตามแผน`,
    targetQual: `ผู้เรียน ครู และผู้มีส่วนเกี่ยวข้องมีความพึงพอใจและได้รับการพัฒนาอย่างมีประสิทธิภาพตามมาตรฐานการศึกษา`,
    activities: `1. ขั้นวางแผน (Plan): ประชุมชี้แจง แต่งตั้งคณะกรรมการ และจัดทำเอกสารขออนุมัติโครงการ\n2. ขั้นดำเนินงาน (Do): ดำเนินการตามกิจกรรมและจัดซื้อ/จัดจ้างหรือเบิกจ่ายตามระเบียบฯ\n3. ขั้นตรวจสอบ (Check): นิเทศ ติดตาม และสรุปผลการใช้จ่ายงบประมาณ\n4. ขั้นปรับปรุง (Act): รายงานผลการดำเนินงานและนำผลไปพัฒนาในปีถัดไป`,
    duration: `ตุลาคม ${fy - 1} – กันยายน ${fy}`,
    location: 'โรงเรียนและแหล่งเรียนรู้ที่เกี่ยวข้อง',
    budgetDetail: `งบประมาณจาก ${fundLabel} เป็นเงินจำนวน ${fmt(plan.amount)} บาท (ถัวจ่ายทุกรายการตามความจำเป็นและเหมาะสม)`,
    evaluation: `แบบประเมินความพึงพอใจ / แบบสังเกตการณ์ดำเนินงาน / รายงานสรุปผลโครงการ และหลักฐานการเบิกจ่าย`,
    expectedOutcome: `การดำเนิน${plan.project} สำเร็จลุล่วงตามวัตถุประสงค์ เกิดประโยชน์สูงสุดต่อผู้เรียนและสถานศึกษา`,
    responsible: defaultResponsible || 'หัวหน้ากลุ่มงาน/ผู้รับผิดชอบโครงการ',
  };
}

export const ActionPlanBookView: React.FC = () => {
  const {
    fy,
    db,
    dashboard,
    fundName,
    includeSignatures,
    hasPermission,
    isGoogleConnected,
    saveActionPlanBook,
    deleteActionPlanBook,
    archivePdfReport,
  } = useApp();

  const [tab, setTab] = useState<BookTab>('cover');
  const [busy, setBusy] = useState(false);
  const [editingProjId, setEditingProjId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickedPlanIds, setPickedPlanIds] = useState<Set<string>>(new Set());
  const previewRef = useRef<HTMLDivElement | null>(null);

  const canEdit = hasPermission('canAdd') || hasPermission('canEdit') || hasPermission('canApprove');
  const canDelete = hasPermission('canDelete') || hasPermission('canApprove');

  /* ---------- Live Auto-Transferred System Snapshots ---------- */
  const studentSummary = useMemo(() => {
    const subs = db.subsidies.filter((s) => s.fy === fy);
    const levels = subs.map((s) => ({
      level: LEVEL_NAMES[s.level],
      grades: s.grades || [],
      m: (s.grades || []).reduce((sum, g) => sum + (Number(g.m) || 0), 0),
      f: (s.grades || []).reduce((sum, g) => sum + (Number(g.f) || 0), 0),
      count: s.count,
      total: s.total,
    }));
    const totalM = levels.reduce((s, l) => s + l.m, 0);
    const totalF = levels.reduce((s, l) => s + l.f, 0);
    const totalAll = levels.reduce((s, l) => s + l.count, 0);
    return { levels, totalM, totalF, totalAll };
  }, [db.subsidies, fy]);

  const staffSummary = useMemo(() => {
    const survey = db.part1Survey;
    if (!survey?.staffCounts?.length) return { rows: [] as Array<{ position: string; count: number }>, total: 0 };
    const rows = survey.staffCounts
      .map((s) => ({
        position: s.position,
        count: Number(s.round2 || s.round1 || 0),
      }))
      .filter((x) => x.count > 0);
    const total = rows.reduce((s, r) => s + r.count, 0);
    return { rows, total };
  }, [db.part1Survey]);

  const allocSummary = useMemo(() => {
    const doc = db.allocDocs[fy] || {};
    const calcs = Object.values(doc.calcs || {});
    const sumCalc = (k: 'teaching' | 'smallBonus' | 'book' | 'tools' | 'uniform' | 'activity' | 'total') =>
      calcs.reduce((s, c) => s + (Number(c[k]) || 0), 0);
    const lu = doc.lunch || { n: 0, rate: 27, days: 200 };
    const lunchTotal = numRound((lu.n || 0) * (lu.rate || 0) * (lu.days || 0));
    const poorTotal = numRound(doc.poor || 0);
    const otherSubs = (doc.otherSubsidies || []).map((x) => ({
      ...x,
      amount: numRound(Number(x.amount) || 0),
    }));
    const otherSubsTotal = numRound(otherSubs.reduce((s, x) => s + x.amount, 0));
    const free15Total = numRound(sumCalc('total'));
    const grandTotal = numRound(free15Total + lunchTotal + poorTotal + otherSubsTotal);
    return {
      teaching: sumCalc('teaching'),
      smallBonus: sumCalc('smallBonus'),
      book: sumCalc('book'),
      tools: sumCalc('tools'),
      uniform: sumCalc('uniform'),
      activity: sumCalc('activity'),
      free15Total,
      lunchTotal,
      poorTotal,
      otherSubs,
      otherSubsTotal,
      grandTotal,
    };
  }, [db.allocDocs, fy]);

  const defaultHeadFund = useMemo(
    () => getPrimaryFundId(db.funds, ['head_general', 'head_primary', 'head_pre'], 'F04'),
    [db.funds]
  );
  const lunchFundId = useMemo(
    () => getPrimaryFundId(db.funds, 'lunch', 'F01'),
    [db.funds]
  );
  const defaultOtherSubFund = useMemo(
    () => getPrimaryFundId(db.funds, ['other_subsidy', 'lunch_fund_interest', 'eef'], 'F11'),
    [db.funds]
  );

  const activeHeadFund = db.allocDocs[fy]?.headFund || defaultHeadFund;

  const allFyPlans = useMemo(() => db.plans.filter((p) => p.fy === fy), [db.plans, fy]);

  const envelopeFyPlans = useMemo(
    () => allFyPlans.filter((p) => isGeneralSubsidyEnvelopePlan(p, activeHeadFund)),
    [allFyPlans, activeHeadFund]
  );

  // Real projects excluding the 6 general subsidy department envelopes (which are statistics, not projects)
  const fyPlans = useMemo(
    () => allFyPlans.filter((p) => !isGeneralSubsidyEnvelopePlan(p, activeHeadFund)),
    [allFyPlans, activeHeadFund]
  );

  const customFyPlans = useMemo(
    () => fyPlans.filter((p) => !String(p.note || '').startsWith('[จัดสรร]')),
    [fyPlans]
  );

  const allocCategoryFyPlans = useMemo(
    () => fyPlans.filter((p) => String(p.note || '').startsWith('[จัดสรร]')),
    [fyPlans]
  );

  const isBookProjectEnvelope = (proj: ActionPlanProjectDetail): boolean => {
    if (proj.linkedPlanId && envelopeFyPlans.some((ep) => ep.id === proj.linkedPlanId)) return true;
    return (GENERAL_SUBSIDY_ENVELOPE_NAMES as readonly string[]).includes(proj.project.trim());
  };

  const isBookProjectAllocCategory = (proj: ActionPlanProjectDetail): boolean => {
    if (isBookProjectEnvelope(proj)) return false;
    if (proj.linkedPlanId) {
      const linked = allFyPlans.find((p) => p.id === proj.linkedPlanId);
      if (linked) return String(linked.note || '').startsWith('[จัดสรร]');
    }
    return false;
  };

  const isLunchPlan = (fundId: string) => {
    const f = db.funds.find((x) => x.id === fundId);
    return fundId === lunchFundId || resolveFundRole(f || { id: fundId, name: '', group: '' }) === 'lunch';
  };

  const buildInitialBook = (targetFy: number): ActionPlanBook => {
    const s = db.settings;
    const targetHeadFund = db.allocDocs[targetFy]?.headFund || defaultHeadFund;
    const rawPlans = db.plans
      .filter((p) => p.fy === targetFy)
      .filter((p) => !isGeneralSubsidyEnvelopePlan(p, targetHeadFund));
    const customOnly = rawPlans.filter((p) => !String(p.note || '').startsWith('[จัดสรร]'));
    // If school already defined real custom projects, default to custom projects + Lunch program (if any)
    // instead of duplicating every 15-year subsidy line item; user can still check/add any others in Tab 5.
    const initialPlans =
      customOnly.length > 0
        ? rawPlans.filter(
            (p) => !String(p.note || '').startsWith('[จัดสรร]') || isLunchPlan(p.fund)
          )
        : rawPlans;
    return {
      fy: targetFy,
      updatedAt: todayISO(),
      updatedBy: s.financeName || s.director || 'ผู้จัดทำแผน',
      bookTitle: `แผนปฏิบัติการประจำปีงบประมาณ พ.ศ. ${targetFy}`,
      subtitle: `${s.schoolName} ${s.affiliation ? `· ${s.affiliation}` : ''}`,
      academicYear: String(targetFy - 1),
      schoolHistory: `${s.schoolName} ${s.district ? `ตั้งอยู่ ณ อำเภอ${s.district}` : ''} ${s.province ? `จังหวัด${s.province}` : ''} สังกัด${s.affiliation || 'สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน'} จัดการศึกษาขั้นพื้นฐานตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน มุ่งพัฒนาผู้เรียนให้มีความรู้คู่คุณธรรม มีทักษะการเรียนรู้ในศตวรรษที่ 21 และบริหารจัดการสถานศึกษาอย่างโปร่งใส ตรวจสอบได้`,
      prefaceText: `แผนปฏิบัติการประจำปีงบประมาณ พ.ศ. ${targetFy} ของ${s.schoolName} จัดทำขึ้นเพื่อใช้เป็นกรอบแนวทางในการบริหารจัดการศึกษา การจัดสรรงบประมาณ และการดำเนินโครงการ/กิจกรรมต่าง ๆ ให้สอดคล้องกับมาตรฐานการศึกษาของชาติ นโยบายของสำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน และความต้องการของชุมชน\n\nข้อมูลด้านงบประมาณ จำนวนนักเรียน บุคลากร และโครงการตามแผนในรูปเล่มฉบับนี้ ได้เชื่อมโยงและโอนข้อมูลจากฐานข้อมูลการเงินและแผนงบประมาณของสถานศึกษา เพื่อให้เกิดความถูกต้อง โปร่งใส และสามารถติดตามประเมินผลได้อย่างมีประสิทธิภาพ`,
      approvalOrderNo: `ที่ ศธ 04xxx/${targetFy}`,
      approvalDate: todayISO(),
      boardChairName: '......................................................',
      planCoordinatorName: s.financeName || '......................................................',
      vision: `${s.schoolName} มุ่งมั่นพัฒนาผู้เรียนให้เป็นคนดี มีปัญญา มีทักษะชีวิตและทักษะอาชีพ ก้าวทันเทคโนโลยี บนพื้นฐานความเป็นไทยและหลักปรัชญาของเศรษฐกิจพอเพียง`,
      mission: `1. พัฒนาหลักสูตรและกระบวนการจัดการเรียนรู้ที่เน้นผู้เรียนเป็นสำคัญ\n2. ส่งเสริมคุณธรรม จริยธรรม และคุณลักษณะอันพึงประสงค์ของผู้เรียน\n3. พัฒนาครูและบุคลากรทางการศึกษาให้มีสมรรถนะวิชาชีพตามมาตรฐาน\n4. บริหารจัดการสถานศึกษาและงบประมาณด้วยหลักธรรมาภิบาลและมีส่วนร่วมทุกภาคส่วน`,
      goals: `1. ผู้เรียนทุกคนมีผลสัมฤทธิ์ทางการเรียนและทักษะการอ่านออกเขียนได้ คิดเลขเป็น เพิ่มขึ้น\n2. ผู้เรียนมีคุณธรรม จริยธรรม และสุขภาวะที่ดีตามเกณฑ์มาตรฐาน\n3. ครูและบุคลากรจัดการเรียนรู้เชิงรุก (Active Learning) และใช้สื่อเทคโนโลยีได้อย่างมีประสิทธิภาพ\n4. สถานศึกษามีระบบการเงินและงบประมาณที่โปร่งใส คุ้มค่า และตรวจสอบได้`,
      identity: 'ยิ้มง่าย ไหว้สวย รักษ์ความสะอาด ใฝ่เรียนรู้',
      uniqueness: 'สถานศึกษาพอเพียงและจัดการศึกษาเพื่อชุมชนอย่างยั่งยืน',
      strategies: [...DEFAULT_STRATEGIES],
      swotS: '1. คณะครูและบุคลากรมีความมุ่งมั่นตั้งใจปฏิบัติหน้าที่และทำงานร่วมกันเป็นทีม\n2. ผู้บริหารสนับสนุนการพัฒนาคุณภาพผู้เรียนและบริหารงานอย่างโปร่งใส\n3. ชุมชนและผู้ปกครองให้ความร่วมมือในการจัดกิจกรรมของโรงเรียนเป็นอย่างดี',
      swotW: '1. ข้อจำกัดด้านงบประมาณและสื่อเทคโนโลยีสารสนเทศบางส่วน\n2. ภาระงานด้านเอกสารและงานสนับสนุนของครูผู้สอนมีจำนวนมาก',
      swotO: '1. นโยบายเรียนฟรี 15 ปี เงินอุดหนุนรายหัว และเงินอุดหนุนอื่น ๆ จากหน่วยงานต้นสังกัดและองค์กรปกครองส่วนท้องถิ่น\n2. มีแหล่งเรียนรู้ในชุมชนและภาคีเครือข่ายสนับสนุนการศึกษา',
      swotT: '1. สภาพเศรษฐกิจและรายได้ของผู้ปกครองส่งผลต่อความพร้อมในการเรียนรู้ของนักเรียนบางส่วน\n2. การเปลี่ยนแปลงทางเทคโนโลยีและสื่อสังคมออนไลน์ที่ต้องเฝ้าระวังและปลูกฝังภูมิคุ้มกัน',
      policyNotes: `สอดคล้องกับนโยบายจุดเน้นของสำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน (สพฐ.) ประจำปีงบประมาณ พ.ศ. ${targetFy} ด้านความปลอดภัยในสถานศึกษา โอกาสและความเสมอภาคทางการศึกษา คุณภาพการศึกษา และประสิทธิภาพการบริหารจัดการ`,
      projects: initialPlans.map((p, idx) =>
        createProjectFromPlan(
          p,
          idx,
          fundName(p.fund),
          s.financeName || '',
          targetFy,
          DEFAULT_STRATEGIES[0]
        )
      ),
      monitoringPlan: `1. ติดตามกำกับดูแลการดำเนินงานทุกโครงการตามปฏิทินปฏิบัติงานรายเดือน/รายภาคเรียน\n2. ตรวจสอบความสอดคล้องของการขอใช้งบประมาณและการเบิกจ่ายจริงผ่านระบบควบคุมการเงิน (ระเบียบฯ พ.ศ. 2544)\n3. สรุปและรายงานผลการดำเนินงานโครงการเมื่อสิ้นสุดโครงการและสิ้นปีงบประมาณต่อคณะกรรมการสถานศึกษาและต้นสังกัด`,
      closingNote: `หวังเป็นอย่างยิ่งว่าแผนปฏิบัติการประจำปีงบประมาณ พ.ศ. ${targetFy} ฉบับนี้ จะเป็นเครื่องมือสำคัญในการขับเคลื่อนคุณภาพการศึกษาของ${s.schoolName} ให้บรรลุตามวิสัยทัศน์และเป้าหมายที่วางไว้อย่างยั่งยืน`,
    };
  };

  const savedBook = db.actionPlanBooks?.[fy];
  const [book, setBook] = useState<ActionPlanBook>(() => savedBook || buildInitialBook(fy));

  useEffect(() => {
    if (savedBook) {
      setBook(savedBook);
    } else {
      setBook(buildInitialBook(fy));
    }
    setEditingProjId(null);
    setPickerOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fy, savedBook]);

  /* ---------- Auto-Transfer / Sync Existing Data Into Book ---------- */
  const syncPlansIntoBook = (targetPlans: typeof fyPlans, modeLabel?: string) => {
    const s = db.settings;
    let addedCount = 0;
    let updatedCount = 0;
    const removedEnvCount = book.projects.filter((proj) => isBookProjectEnvelope(proj)).length;

    const existingByPlanId = new Map<string, ActionPlanProjectDetail>();
    book.projects.forEach((proj) => {
      if (proj.linkedPlanId) existingByPlanId.set(proj.linkedPlanId, proj);
    });

    const syncedLinked: ActionPlanProjectDetail[] = [];
    targetPlans.forEach((p, idx) => {
      const existing = existingByPlanId.get(p.id);
      if (existing) {
        updatedCount++;
        syncedLinked.push({
          ...existing,
          project: p.project,
          dept: p.dept,
          fund: p.fund,
          amount: numRound(p.amount),
          budgetDetail: existing.budgetDetail.includes('บาท')
            ? `งบประมาณจาก ${fundName(p.fund)} เป็นเงินจำนวน ${fmt(p.amount)} บาท (โอนจากแผนปฏิบัติการ)`
            : existing.budgetDetail,
        });
      } else {
        addedCount++;
        syncedLinked.push(
          createProjectFromPlan(
            p,
            idx,
            fundName(p.fund),
            s.financeName || '',
            fy,
            book.strategies[0] || DEFAULT_STRATEGIES[0]
          )
        );
      }
    });

    // Keep purely custom manual book projects (those without linkedPlanId or not found in allFyPlans),
    // but always exclude general subsidy envelopes
    const customBookProjects = book.projects.filter(
      (proj) => !isBookProjectEnvelope(proj) && (!proj.linkedPlanId || !allFyPlans.some((p) => p.id === proj.linkedPlanId))
    );
    const mergedProjects = [...syncedLinked, ...customBookProjects].map((proj, idx) => ({
      ...proj,
      code: `โครงการที่ ${idx + 1}`,
    }));

    setBook((prev) => ({
      ...prev,
      subtitle: `${s.schoolName}${s.affiliation ? ` · ${s.affiliation}` : ''}`,
      planCoordinatorName:
        !prev.planCoordinatorName || prev.planCoordinatorName.startsWith('....')
          ? s.financeName || prev.planCoordinatorName
          : prev.planCoordinatorName,
      projects: mergedProjects,
    }));

    toastSuccess(
      modeLabel || 'โอนข้อมูลจากระบบอัตโนมัติเรียบร้อยแล้ว',
      `โครงการในเล่ม ${mergedProjects.length} โครงการ (เพิ่ม ${addedCount} · อัปเดต ${updatedCount}${
        removedEnvCount > 0 ? ` · คัดงบกลุ่มงานออก ${removedEnvCount} รายการ` : ''
      })`
    );
  };

  const handleAutoTransferFromSystem = () => {
    const defaultPlans =
      customFyPlans.length > 0
        ? fyPlans.filter((p) => !String(p.note || '').startsWith('[จัดสรร]') || isLunchPlan(p.fund))
        : fyPlans;
    syncPlansIntoBook(defaultPlans, 'โอนข้อมูลโครงการจริงจากระบบอัตโนมัติเรียบร้อยแล้ว');
  };

  const handleStripEnvelopesFromBook = () => {
    const cleaned = book.projects
      .filter((proj) => !isBookProjectEnvelope(proj))
      .map((proj, idx) => ({ ...proj, code: `โครงการที่ ${idx + 1}` }));
    const removed = book.projects.length - cleaned.length;
    setBook((prev) => ({ ...prev, projects: cleaned }));
    toastSuccess(
      `คัดงบจัดสรรเงินอุดหนุนทั่วไปออก ${removed} รายการแล้ว`,
      `เหลือโครงการในรูปเล่ม ${cleaned.length} โครงการ (กด "บันทึกรูปเล่ม" เพื่อบันทึกถาวร)`
    );
  };

  const openProjectPicker = () => {
    const currentLinkedIds = new Set(
      book.projects
        .filter((p) => p.linkedPlanId && !isBookProjectEnvelope(p))
        .map((p) => p.linkedPlanId as string)
    );
    setPickedPlanIds(
      currentLinkedIds.size > 0
        ? currentLinkedIds
        : new Set(
            (customFyPlans.length > 0 ? customFyPlans : fyPlans).map((p) => p.id)
          )
    );
    setPickerOpen((prev) => !prev);
  };

  const applyPickedPlans = () => {
    const chosen = fyPlans.filter((p) => pickedPlanIds.has(p.id));
    syncPlansIntoBook(chosen, 'อัปเดตรายการโครงการในรูปเล่มตามที่เลือกแล้ว');
    setPickerOpen(false);
  };

  /* ---------- CRUD Operations on Projects Inside Book ---------- */
  const handleAddCustomProject = () => {
    const idx = book.projects.length;
    const newProj = createProjectFromPlan(
      {
        id: `CUSTOM_${Date.now().toString(36)}`,
        project: `โครงการใหม่ลำดับที่ ${idx + 1}`,
        dept: DEPARTMENTS[0],
        fund: activeHeadFund,
        amount: 0,
      },
      idx,
      fundName(activeHeadFund),
      book.planCoordinatorName || db.settings.financeName || '',
      fy,
      book.strategies[0] || DEFAULT_STRATEGIES[0]
    );
    newProj.linkedPlanId = undefined;
    setBook((prev) => ({ ...prev, projects: [...prev.projects, newProj] }));
    setEditingProjId(newProj.id);
  };

  const updateProjectField = (id: string, patch: Partial<ActionPlanProjectDetail>) => {
    setBook((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const handleDeleteProject = async (id: string) => {
    const target = book.projects.find((p) => p.id === id);
    if (!target) return;
    const ok = await confirmAction(
      'ลบโครงการออกจากรูปเล่ม',
      `ต้องการลบ "${target.project}" ออกจากรูปเล่มแผนปฏิบัติการหรือไม่?`,
      'ลบโครงการ',
      true
    );
    if (!ok) return;
    setBook((prev) => ({
      ...prev,
      projects: prev.projects
        .filter((p) => p.id !== id)
        .map((p, idx) => ({ ...p, code: `โครงการที่ ${idx + 1}` })),
    }));
    if (editingProjId === id) setEditingProjId(null);
    toastSuccess('ลบโครงการออกจากรูปเล่มแล้ว (กด "บันทึกรูปเล่ม" เพื่อยืนยันถาวร)');
  };

  const moveProject = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= book.projects.length) return;
    const next = [...book.projects];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setBook((prev) => ({
      ...prev,
      projects: next.map((p, i) => ({ ...p, code: `โครงการที่ ${i + 1}` })),
    }));
  };

  /* ---------- Save / Update / Delete Book ---------- */
  const handleSaveBook = async () => {
    if (!canEdit) return alertError('บัญชีของคุณไม่มีสิทธิ์บันทึกรูปเล่มแผนปฏิบัติการ');
    setBusy(true);
    try {
      await saveActionPlanBook(fy, book);
      toastSuccess(`บันทึกรูปเล่มแผนปฏิบัติการ ปี ${fy} เรียบร้อยแล้ว`);
    } catch (e: any) {
      if (e.message !== '__CANCELLED__') alertError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBook = async () => {
    if (!canDelete) return alertError('บัญชีของคุณไม่มีสิทธิ์ลบข้อมูลรูปเล่ม');
    setBusy(true);
    try {
      await deleteActionPlanBook(fy);
      setBook(buildInitialBook(fy));
      toastSuccess(`ลบข้อมูลรูปเล่มปีงบประมาณ ${fy} และรีเซ็ตเป็นค่าตั้งต้นจากระบบแล้ว`);
    } catch (e: any) {
      if (e.message !== '__CANCELLED__') alertError(e.message);
    } finally {
      setBusy(false);
    }
  };

  /* ---------- Exports: Word / PDF / Print ---------- */
  const handleExportWord = () => {
    if (!previewRef.current) return;
    exportHtmlToWord(
      `รูปเล่มแผนปฏิบัติการ_${db.settings.schoolName}_${fy}.doc`,
      book.bookTitle,
      captureHtmlSnapshot(previewRef.current),
      { orientation: 'portrait' }
    );
    toastSuccess('ดาวน์โหลดไฟล์ Word (.doc) เรียบร้อยแล้ว', 'สามารถเปิดแก้ไขเพิ่มเติมใน Microsoft Word ได้ทันที');
  };

  const handleExportPdf = async () => {
    if (!previewRef.current) return;
    setBusy(true);
    try {
      const fileName = `รูปเล่มแผนปฏิบัติการ_${fy}.pdf`;
      const blob = await exportElementToPdf(previewRef.current, fileName, {
        download: true,
        orientation: 'portrait',
      });
      await archivePdfReport({
        reportKey: `action_plan_book_${fy}`,
        reportTitle: `${book.bookTitle} (${db.settings.schoolName})`,
        fileName,
        pdfBlob: blob,
        uploadToDrive: Boolean(isGoogleConnected && db.settings.driveFolderId),
      }).catch(() => {});
      toastSuccess('สร้างและบันทึก PDF รูปเล่มแผนปฏิบัติการเรียบร้อยแล้ว');
    } catch (e: any) {
      if (e.message !== '__CANCELLED__') alertError(e.message || 'ไม่สามารถสร้าง PDF ได้');
    } finally {
      setBusy(false);
    }
  };

  const handlePrint = () => {
    if (!previewRef.current) return;
    printHtmlSection(captureHtmlSnapshot(previewRef.current), book.bookTitle, 'portrait');
  };

  /* ---------- Aggregations for Part 3 (Budget & Projects Summary) ---------- */
  const bookProjectSummary = useMemo(() => {
    const totalAmount = numRound(book.projects.reduce((s, p) => s + (Number(p.amount) || 0), 0));
    const byDept = DEPARTMENTS.map((dept) => {
      const items = book.projects.filter((p) => p.dept === dept);
      return {
        dept,
        count: items.length,
        amount: numRound(items.reduce((s, p) => s + (Number(p.amount) || 0), 0)),
      };
    }).filter((x) => x.count > 0);

    const byFundMap = new Map<string, { fundId: string; count: number; amount: number }>();
    book.projects.forEach((p) => {
      const cur = byFundMap.get(p.fund) || { fundId: p.fund, count: 0, amount: 0 };
      cur.count += 1;
      cur.amount = numRound(cur.amount + (Number(p.amount) || 0));
      byFundMap.set(p.fund, cur);
    });
    const byFund = Array.from(byFundMap.values());

    return { totalAmount, byDept, byFund };
  }, [book.projects]);

  const multiLines = (txt: string) =>
    txt
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

  return (
    <div className="space-y-4">
      {/* Header & Action Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#14306b] text-white">
              <BookMarked className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">
                  สร้างรูปเล่มแผนปฏิบัติการประจำปี (ปีงบประมาณ {fy})
                </h2>
                {savedBook ? (
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" /> บันทึกแล้ว ({thDate(savedBook.updatedAt)})
                  </span>
                ) : (
                  <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                    ฉบับร่างอัตโนมัติจากระบบ (ยังไม่ได้บันทึกถาวร)
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {db.settings.schoolName} · โอนข้อมูลอัตโนมัติ {book.projects.length} โครงการ · งบรวมในเล่ม{' '}
                <span className="font-semibold text-slate-800 tabular-nums">
                  {fmt(bookProjectSummary.totalAmount)}
                </span>{' '}
                บาท
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SignatureToggle />
            <button
              type="button"
              onClick={handleAutoTransferFromSystem}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-semibold text-[#14306b] hover:bg-blue-100 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              โอนข้อมูลจากระบบอัตโนมัติ
            </button>
            {canEdit && (
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveBook}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Save className="h-3.5 w-3.5" />
                {savedBook ? 'อัปเดต & บันทึกรูปเล่ม' : 'บันทึกรูปเล่ม'}
              </button>
            )}
            {canDelete && savedBook && (
              <button
                type="button"
                disabled={busy}
                onClick={handleDeleteBook}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                ลบเล่มปีนี้
              </button>
            )}
            <button
              type="button"
              onClick={handleExportWord}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5" />
              ส่งออก Word (.doc)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14306b] px-3 py-2 text-xs font-medium text-white hover:bg-[#1d428e] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              สร้าง PDF &amp; เก็บคลัง
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              พิมพ์
            </button>
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-2">
        {(
          [
            ['cover', '1. ปก คำนำ และอนุมัติ'],
            ['profile', '2. ข้อมูลพื้นฐาน วิสัยทัศน์ กลยุทธ์'],
            ['swot', '3. SWOT นโยบาย และติดตามผล'],
            ['budget', '4. สรุปงบประมาณ 1–5 (โอนอัตโนมัติ)'],
            ['projects', `5. แบบเสนอโครงการในเล่ม (${book.projects.length})`],
            ['preview', '6. ตัวอย่างรูปเล่ม A4 ฉบับสมบูรณ์'],
          ] as Array<[BookTab, string]>
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === k ? 'bg-[#14306b] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Cover, Preface & Approval */}
      {tab === 'cover' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <h3 className="text-base font-bold text-slate-900">ส่วนหน้าปก คำนำ และคำสั่งอนุมัติแผนปฏิบัติการ</h3>
            <span className="inline-flex items-center gap-1 text-xs text-blue-700">
              <Sparkles className="h-3.5 w-3.5" /> โอนชื่อโรงเรียน สังกัด โลโก้ และผู้บริหารจากตั้งค่าระบบอัตโนมัติ
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="text-xs font-medium text-slate-700 md:col-span-2">
              ชื่อปกเล่มแผนปฏิบัติการ
              <input
                type="text"
                value={book.bookTitle}
                onChange={(e) => setBook({ ...book, bookTitle: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              ปีการศึกษา
              <input
                type="text"
                value={book.academicYear}
                onChange={(e) => setBook({ ...book, academicYear: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-slate-700 md:col-span-3">
              ข้อความรองใต้หน้าปก (โรงเรียน / สังกัด)
              <input
                type="text"
                value={book.subtitle}
                onChange={(e) => setBook({ ...book, subtitle: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>

          <label className="block text-xs font-medium text-slate-700">
            คำนำ (Preface)
            <textarea
              rows={5}
              value={book.prefaceText}
              onChange={(e) => setBook({ ...book, prefaceText: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm leading-relaxed"
            />
          </label>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-medium text-slate-700">
              เลขที่หนังสือ / คำสั่งอนุมัติแผน
              <input
                type="text"
                value={book.approvalOrderNo}
                onChange={(e) => setBook({ ...book, approvalOrderNo: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              วันที่เห็นชอบ / อนุมัติแผน
              <input
                type="date"
                value={book.approvalDate}
                onChange={(e) => setBook({ ...book, approvalDate: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              ผู้จัดทำ / หัวหน้างานแผนฯ
              <input
                type="text"
                value={book.planCoordinatorName}
                onChange={(e) => setBook({ ...book, planCoordinatorName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              ประธานคณะกรรมการสถานศึกษาขั้นพื้นฐาน
              <input
                type="text"
                value={book.boardChairName}
                onChange={(e) => setBook({ ...book, boardChairName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>
        </div>
      )}

      {/* TAB 2: School Profile, Vision, Mission, Strategies */}
      {tab === 'profile' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                ข้อมูลพื้นฐานสถานศึกษา (โอนอัตโนมัติจากระบบ)
              </h3>
              <span className="text-xs text-slate-500">
                แก้ไขข้อมูลโรงเรียนได้ที่เมนู ตั้งค่าระบบ · ข้อมูลนักเรียนจากเมนู คำนวณเงินอุดหนุน
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-lg border border-blue-100 bg-blue-50/50 p-3.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <div className="text-slate-500">ชื่อสถานศึกษา</div>
                <div className="font-bold text-slate-900">{db.settings.schoolName}</div>
              </div>
              <div>
                <div className="text-slate-500">สังกัด / เขตพื้นที่ฯ</div>
                <div className="font-semibold text-slate-800">{db.settings.affiliation || '-'}</div>
              </div>
              <div>
                <div className="text-slate-500">ผู้อำนวยการสถานศึกษา</div>
                <div className="font-semibold text-slate-800">{db.settings.director || '-'}</div>
              </div>
              <div>
                <div className="text-slate-500">นักเรียนรวม / บุคลากร</div>
                <div className="font-bold text-[#14306b] tabular-nums">
                  {studentSummary.totalAll} คน / {staffSummary.total} คน
                </div>
              </div>
            </div>

            <label className="block text-xs font-medium text-slate-700">
              ประวัติและบริบทสถานศึกษาโดยสังเขป
              <textarea
                rows={3}
                value={book.schoolHistory}
                onChange={(e) => setBook({ ...book, schoolHistory: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="block text-xs font-medium text-slate-700">
                วิสัยทัศน์ (Vision)
                <textarea
                  rows={3}
                  value={book.vision}
                  onChange={(e) => setBook({ ...book, vision: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                พันธกิจ (Mission)
                <textarea
                  rows={3}
                  value={book.mission}
                  onChange={(e) => setBook({ ...book, mission: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700 md:col-span-2">
                เป้าประสงค์ (Goals)
                <textarea
                  rows={3}
                  value={book.goals}
                  onChange={(e) => setBook({ ...book, goals: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                อัตลักษณ์สถานศึกษา
                <input
                  type="text"
                  value={book.identity}
                  onChange={(e) => setBook({ ...book, identity: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                เอกลักษณ์สถานศึกษา
                <input
                  type="text"
                  value={book.uniqueness}
                  onChange={(e) => setBook({ ...book, uniqueness: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
            </div>

            {/* Editable Strategies */}
            <div className="pt-2">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">กลยุทธ์สถานศึกษา ({book.strategies.length} ข้อ)</span>
                <button
                  type="button"
                  onClick={() =>
                    setBook({
                      ...book,
                      strategies: [...book.strategies, `กลยุทธ์ที่ ${book.strategies.length + 1} `],
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" /> เพิ่มกลยุทธ์
                </button>
              </div>
              <div className="space-y-2">
                {book.strategies.map((st, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={st}
                      onChange={(e) => {
                        const next = [...book.strategies];
                        next[idx] = e.target.value;
                        setBook({ ...book, strategies: next });
                      }}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setBook({
                          ...book,
                          strategies: book.strategies.filter((_, i) => i !== idx),
                        })
                      }
                      className="rounded px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      ลบ
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Live Auto-transferred Student & Staff Summary */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h4 className="mb-2 text-sm font-bold text-slate-900">
                จำนวนนักเรียนปีงบประมาณ {fy} (โอนจากหน้าคำนวณเงินอุดหนุน)
              </h4>
              {studentSummary.levels.length === 0 ? (
                <p className="text-xs text-slate-400">
                  ยังไม่มีข้อมูลนักเรียนที่บันทึกไว้ในหน้า &quot;คำนวณเงินอุดหนุน&quot; ปีงบประมาณ {fy}
                </p>
              ) : (
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-2 py-1.5 text-left">ระดับชั้น</th>
                      <th className="px-2 py-1.5 text-right">ชาย</th>
                      <th className="px-2 py-1.5 text-right">หญิง</th>
                      <th className="px-2 py-1.5 text-right">รวม (คน)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {studentSummary.levels.map((lv) => (
                      <tr key={lv.level}>
                        <td className="px-2 py-1.5">{lv.level}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{lv.m}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{lv.f}</td>
                        <td className="px-2 py-1.5 text-right font-semibold tabular-nums">{lv.count}</td>
                      </tr>
                    ))}
                    <tr className="bg-blue-50 font-bold">
                      <td className="px-2 py-1.5">รวมทั้งสิ้น</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{studentSummary.totalM}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{studentSummary.totalF}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{studentSummary.totalAll}</td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h4 className="mb-2 text-sm font-bold text-slate-900">
                ข้อมูลบุคลากร (โอนจากแบบสำรวจข้อมูลพื้นฐาน ส่วนที่ 1)
              </h4>
              {staffSummary.rows.length === 0 ? (
                <p className="text-xs text-slate-400">
                  ยังไม่มีข้อมูลจำนวนบุคลากรในส่วนที่ 1 (สามารถกรอกได้ที่เมนู เอกสารราชการ &gt; ส่วนที่ 1)
                </p>
              ) : (
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="px-2 py-1.5 text-left">ตำแหน่ง</th>
                      <th className="px-2 py-1.5 text-right">จำนวน (คน)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {staffSummary.rows.map((r) => (
                      <tr key={r.position}>
                        <td className="px-2 py-1.5">{r.position}</td>
                        <td className="px-2 py-1.5 text-right font-semibold tabular-nums">{r.count}</td>
                      </tr>
                    ))}
                    <tr className="bg-blue-50 font-bold">
                      <td className="px-2 py-1.5">รวมบุคลากรทั้งสิ้น</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{staffSummary.total}</td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SWOT & Policy & Monitoring */}
      {tab === 'swot' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900">
            การวิเคราะห์สภาพแวดล้อม (SWOT Analysis) นโยบาย และการติดตามประเมินผล
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block text-xs font-medium text-slate-700">
              จุดแข็ง (Strengths - S)
              <textarea
                rows={4}
                value={book.swotS}
                onChange={(e) => setBook({ ...book, swotS: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              จุดอ่อน (Weaknesses - W)
              <textarea
                rows={4}
                value={book.swotW}
                onChange={(e) => setBook({ ...book, swotW: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              โอกาส (Opportunities - O)
              <textarea
                rows={4}
                value={book.swotO}
                onChange={(e) => setBook({ ...book, swotO: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              อุปสรรค (Threats - T)
              <textarea
                rows={4}
                value={book.swotT}
                onChange={(e) => setBook({ ...book, swotT: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>

          <label className="block text-xs font-medium text-slate-700">
            นโยบายและจุดเน้นของต้นสังกัด / มาตรฐานการศึกษา
            <textarea
              rows={3}
              value={book.policyNotes}
              onChange={(e) => setBook({ ...book, policyNotes: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block text-xs font-medium text-slate-700">
              แนวทางการกำกับ ติดตาม และประเมินผลแผนปฏิบัติการ
              <textarea
                rows={4}
                value={book.monitoringPlan}
                onChange={(e) => setBook({ ...book, monitoringPlan: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              บทสรุป / ข้อเสนอแนะท้ายเล่ม
              <textarea
                rows={4}
                value={book.closingNote}
                onChange={(e) => setBook({ ...book, closingNote: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>
        </div>
      )}

      {/* TAB 4: Auto-transferred Budget Summary (including Item 5) */}
      {tab === 'budget' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                ตารางประมาณการงบประมาณที่ได้รับ ปีงบประมาณ {fy} (โอนอัตโนมัติจากหน้าจัดสรรงบประมาณ 1–5)
              </h3>
              <span className="text-sm font-bold text-[#14306b] tabular-nums">
                รวมจัดสรรทั้งสิ้น {fmt(allocSummary.grandTotal)} บาท
              </span>
            </div>

            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-3 py-2 text-left">รายการงบประมาณ</th>
                  <th className="px-3 py-2 text-right">จำนวนเงิน (บาท)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-3 py-2">1.1 ค่าจัดการเรียนการสอน (รายหัว)</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmt(allocSummary.teaching)}</td>
                </tr>
                <tr>
                  <td className="px-3 py-2">1.2 เงินเพิ่มโรงเรียนขนาดเล็ก</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmt(allocSummary.smallBonus)}</td>
                </tr>
                <tr>
                  <td className="px-3 py-2">1.3 ค่าหนังสือเรียน</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmt(allocSummary.book)}</td>
                </tr>
                <tr>
                  <td className="px-3 py-2">1.4 ค่าอุปกรณ์การเรียน</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmt(allocSummary.tools)}</td>
                </tr>
                <tr>
                  <td className="px-3 py-2">1.5 ค่าเครื่องแบบนักเรียน</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmt(allocSummary.uniform)}</td>
                </tr>
                <tr>
                  <td className="px-3 py-2">2. กิจกรรมพัฒนาคุณภาพผู้เรียน</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmt(allocSummary.activity)}</td>
                </tr>
                <tr>
                  <td className="px-3 py-2">3. งบอุดหนุนอาหารกลางวัน</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmt(allocSummary.lunchTotal)}</td>
                </tr>
                <tr>
                  <td className="px-3 py-2">4. เงินอุดหนุนปัจจัยพื้นฐานนักเรียนยากจน</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmt(allocSummary.poorTotal)}</td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-medium">5. เงินอุดหนุนอื่น ๆ</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmt(allocSummary.otherSubsTotal)}</td>
                </tr>
                {allocSummary.otherSubs.map((item, idx) => (
                  <tr key={item.id || idx} className="text-xs text-slate-600">
                    <td className="py-1.5 pl-8 pr-3">
                      • {item.name} ({fundName(item.fund || defaultOtherSubFund)})
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{fmt(item.amount)}</td>
                  </tr>
                ))}
                <tr className="bg-blue-50 font-bold text-[#14306b]">
                  <td className="px-3 py-2">รวมประมาณการงบประมาณที่จัดสรรทั้งหมด</td>
                  <td className="px-3 py-2 text-right tabular-nums">{fmt(allocSummary.grandTotal)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h4 className="mb-2 text-sm font-bold text-slate-900">
                สรุปโครงการในรูปเล่ม แยกตามฝ่ายงาน / กลุ่มบริหาร
              </h4>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="px-2 py-2 text-left">กลุ่มงาน / ฝ่ายงาน</th>
                    <th className="px-2 py-2 text-right">จำนวนโครงการ</th>
                    <th className="px-2 py-2 text-right">งบประมาณ (บาท)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bookProjectSummary.byDept.map((d) => (
                    <tr key={d.dept}>
                      <td className="px-2 py-2">{d.dept}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{d.count}</td>
                      <td className="px-2 py-2 text-right font-semibold tabular-nums">{fmt(d.amount)}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold">
                    <td className="px-2 py-2">รวมทั้งหมด</td>
                    <td className="px-2 py-2 text-right tabular-nums">{book.projects.length}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{fmt(bookProjectSummary.totalAmount)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h4 className="mb-2 text-sm font-bold text-slate-900">
                สรุปโครงการในรูปเล่ม แยกตามประเภทเงิน
              </h4>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="px-2 py-2 text-left">ประเภทเงิน</th>
                    <th className="px-2 py-2 text-right">จำนวนโครงการ</th>
                    <th className="px-2 py-2 text-right">งบประมาณ (บาท)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bookProjectSummary.byFund.map((f) => (
                    <tr key={f.fundId}>
                      <td className="px-2 py-2">{fundName(f.fundId)}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{f.count}</td>
                      <td className="px-2 py-2 text-right font-semibold tabular-nums">{fmt(f.amount)}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold">
                    <td className="px-2 py-2">รวมทั้งหมด</td>
                    <td className="px-2 py-2 text-right tabular-nums">{book.projects.length}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{fmt(bookProjectSummary.totalAmount)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: CRUD for Projects in Action Plan Book */}
      {tab === 'projects' && (() => {
        const envInBookCount = book.projects.filter((p) => isBookProjectEnvelope(p)).length;
        const allocCatInBookCount = book.projects.filter((p) => isBookProjectAllocCategory(p)).length;
        return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                รายการโครงการและแบบเสนอโครงการในรูปเล่ม ({book.projects.length} โครงการ)
              </h3>
              <p className="text-xs text-slate-500">
                โอนเฉพาะโครงการจริงจากระบบแผน (คัดงบจัดสรรเงินอุดหนุนทั่วไปรายกลุ่มงานออกแล้ว) — เพิ่ม แก้ไข จัดลำดับ หรือลบได้ตามต้องการ
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={openProjectPicker}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                เลือกโครงการเข้าเล่มเอง ({fyPlans.length})
              </button>
              <button
                type="button"
                onClick={handleAutoTransferFromSystem}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-semibold text-[#14306b] hover:bg-blue-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                ซิงก์โครงการจริง ({customFyPlans.length > 0 ? `${customFyPlans.length}+` : fyPlans.length})
              </button>
              <button
                type="button"
                onClick={handleAddCustomProject}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14306b] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1d428e]"
              >
                <Plus className="h-3.5 w-3.5" />
                เพิ่มโครงการในเล่ม
              </button>
            </div>
          </div>

          {(envInBookCount > 0 || (allocCatInBookCount > 0 && customFyPlans.length > 0)) && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
              <div className="font-bold">
                วิเคราะห์จำนวนโครงการในเล่ม ({book.projects.length} รายการ)
              </div>
              <p className="mt-1 text-amber-900">
                ในเล่มปัจจุบันมี
                {envInBookCount > 0 && (
                  <>
                    {' '}
                    <b>&quot;วงเงินจัดสรรเงินอุดหนุนทั่วไปตามกลุ่มงาน&quot; ({envInBookCount} รายการ)</b> (เป็นสถิติตั้งงบ/จ่ายงบ ไม่ใช่โครงการจริง)
                  </>
                )}
                {envInBookCount > 0 && allocCatInBookCount > 0 && ' และ '}
                {allocCatInBookCount > 0 && (
                  <>
                    <b>&quot;รายการหมวดจัดสรร [จัดสรร]&quot; ({allocCatInBookCount} รายการ)</b>
                  </>
                )}{' '}
                รวมอยู่ด้วย ขณะที่โครงการที่โรงเรียนตั้งเองมี <b>{customFyPlans.length} โครงการ</b>
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {envInBookCount > 0 && (
                  <button
                    type="button"
                    onClick={handleStripEnvelopesFromBook}
                    className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                  >
                    คัด {envInBookCount} งบกลุ่มบริหารออกทันที (เหลือ {book.projects.length - envInBookCount})
                  </button>
                )}
                {customFyPlans.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      syncPlansIntoBook(
                        customFyPlans,
                        `ซิงก์เฉพาะโครงการที่ตั้งเอง (${customFyPlans.length} โครงการ) แล้ว`
                      )
                    }
                    className="rounded-lg border border-amber-700 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    ใช้เฉพาะโครงการที่ตั้งเอง ({customFyPlans.length} โครงการ)
                  </button>
                )}
                <button
                  type="button"
                  onClick={openProjectPicker}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  เลือกติ๊กโครงการเข้าเล่มเอง
                </button>
              </div>
            </div>
          )}

          {pickerOpen && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    เลือกโครงการที่จะแสดงในแบบเสนอโครงการในรูปเล่ม (เลือกแล้ว {pickedPlanIds.size} จาก {fyPlans.length} รายการ)
                  </h4>
                  <p className="text-xs text-slate-500">
                    ระบบซ่อน 6 รายการงบจัดสรรเงินอุดหนุนทั่วไป (งบกลุ่มบริหารฯ) ให้อัตโนมัติแล้ว — ติ๊กเลือกเฉพาะโครงการจริงที่ต้องการใส่ในเล่ม
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPickedPlanIds(new Set(customFyPlans.map((p) => p.id)))}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    เฉพาะโครงการตั้งเอง ({customFyPlans.length})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPickedPlanIds(
                        new Set(
                          fyPlans
                            .filter((p) => !String(p.note || '').startsWith('[จัดสรร]') || isLunchPlan(p.fund))
                            .map((p) => p.id)
                        )
                      )
                    }
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    โครงการตั้งเอง + อาหารกลางวัน
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickedPlanIds(new Set(fyPlans.map((p) => p.id)))}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    เลือกทั้งหมด ({fyPlans.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickedPlanIds(new Set())}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    ล้างทั้งหมด
                  </button>
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                {customFyPlans.length > 0 && (
                  <>
                    <div className="bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700">
                      โครงการที่โรงเรียนตั้งเองตามแผน ({customFyPlans.length} โครงการ)
                    </div>
                    {customFyPlans.map((p) => (
                      <label
                        key={p.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={pickedPlanIds.has(p.id)}
                            onChange={(e) => {
                              const next = new Set(pickedPlanIds);
                              if (e.target.checked) next.add(p.id);
                              else next.delete(p.id);
                              setPickedPlanIds(next);
                            }}
                          />
                          <span className="font-medium text-slate-900">{p.project}</span>
                          <span className="text-slate-500">({p.dept} · {fundName(p.fund)})</span>
                        </span>
                        <span className="font-semibold text-slate-800 tabular-nums">{fmt(p.amount)}</span>
                      </label>
                    ))}
                  </>
                )}
                {allocCategoryFyPlans.length > 0 && (
                  <>
                    <div className="bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700">
                      รายการจากหมวดจัดสรร 15 ปี / กิจกรรมพัฒนาผู้เรียน / อาหารกลางวัน / อุดหนุนอื่น ({allocCategoryFyPlans.length} รายการ)
                    </div>
                    {allocCategoryFyPlans.map((p) => (
                      <label
                        key={p.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={pickedPlanIds.has(p.id)}
                            onChange={(e) => {
                              const next = new Set(pickedPlanIds);
                              if (e.target.checked) next.add(p.id);
                              else next.delete(p.id);
                              setPickedPlanIds(next);
                            }}
                          />
                          <span className="font-medium text-slate-900">{p.project}</span>
                          <span className="text-slate-500">({p.dept} · {fundName(p.fund)})</span>
                        </span>
                        <span className="font-semibold text-slate-800 tabular-nums">{fmt(p.amount)}</span>
                      </label>
                    ))}
                  </>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  ปิด
                </button>
                <button
                  type="button"
                  onClick={applyPickedPlans}
                  className="rounded-lg bg-[#14306b] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1d428e]"
                >
                  นำรายการที่เลือกเข้าเล่ม ({pickedPlanIds.size} โครงการ)
                </button>
              </div>
            </div>
          )}

          {book.projects.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-400">
              ยังไม่มีโครงการในรูปเล่ม กด &quot;ซิงก์โครงการจริง&quot; หรือ &quot;เพิ่มโครงการในเล่ม&quot; ด้านบน
            </div>
          ) : (
            <div className="space-y-3">
              {book.projects.map((proj, idx) => {
                const isEditing = editingProjId === proj.id;
                const isEnv = isBookProjectEnvelope(proj);
                return (
                  <div
                    key={proj.id}
                    className={`rounded-xl border bg-white p-4 ${
                      isEditing
                        ? 'border-[#14306b] ring-1 ring-[#14306b]/20'
                        : isEnv
                        ? 'border-amber-300 bg-amber-50/30'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-[#14306b]">
                            {proj.code}
                          </span>
                          <span className="font-bold text-slate-900 text-sm">{proj.project}</span>
                          {isEnv ? (
                            <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              งบจัดสรรตามกลุ่มงาน (ไม่ใช่โครงการ)
                            </span>
                          ) : (
                            proj.linkedPlanId && (
                              <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                                เชื่อมโยงจากแผนฯ
                              </span>
                            )
                          )}
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          {proj.dept} · {fundName(proj.fund)} · งบประมาณ{' '}
                          <span className="font-semibold text-slate-800 tabular-nums">
                            {fmt(proj.amount)}
                          </span>{' '}
                          บาท · ผู้รับผิดชอบ: {proj.responsible || '-'}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveProject(idx, -1)}
                          title="เลื่อนขึ้น"
                          className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === book.projects.length - 1}
                          onClick={() => moveProject(idx, 1)}
                          title="เลื่อนลง"
                          className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingProjId(isEditing ? null : proj.id)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          {isEditing ? 'พับหน้าต่างแก้ไข' : 'แก้ไขรายละเอียด'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProject(proj.id)}
                          className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          ลบ
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="mt-4 border-t border-slate-200 pt-4 space-y-3">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <label className="text-xs font-medium text-slate-700">
                            รหัส / ลำดับโครงการ
                            <input
                              type="text"
                              value={proj.code}
                              onChange={(e) => updateProjectField(proj.id, { code: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                          </label>
                          <label className="text-xs font-medium text-slate-700 sm:col-span-2">
                            ชื่อโครงการ
                            <input
                              type="text"
                              value={proj.project}
                              onChange={(e) => updateProjectField(proj.id, { project: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                          </label>
                          <label className="text-xs font-medium text-slate-700">
                            งบประมาณ (บาท)
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={proj.amount}
                              onChange={(e) =>
                                updateProjectField(proj.id, { amount: Number(e.target.value) || 0 })
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
                            />
                          </label>
                          <label className="text-xs font-medium text-slate-700">
                            ฝ่ายงาน / กลุ่มงาน
                            <select
                              value={proj.dept}
                              onChange={(e) => updateProjectField(proj.id, { dept: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                            >
                              {DEPARTMENTS.map((d) => (
                                <option key={d} value={d}>
                                  {d}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="text-xs font-medium text-slate-700">
                            ประเภทเงินงบประมาณ
                            <select
                              value={proj.fund}
                              onChange={(e) => updateProjectField(proj.id, { fund: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                            >
                              {db.funds.map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="text-xs font-medium text-slate-700">
                            ระยะเวลาดำเนินการ
                            <input
                              type="text"
                              value={proj.duration}
                              onChange={(e) => updateProjectField(proj.id, { duration: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                          </label>
                          <label className="text-xs font-medium text-slate-700">
                            ผู้รับผิดชอบโครงการ
                            <input
                              type="text"
                              value={proj.responsible}
                              onChange={(e) => updateProjectField(proj.id, { responsible: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <label className="text-xs font-medium text-slate-700">
                            สอดคล้องกลยุทธ์
                            <input
                              type="text"
                              value={proj.strategy}
                              onChange={(e) => updateProjectField(proj.id, { strategy: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                          </label>
                          <label className="text-xs font-medium text-slate-700">
                            มาตรฐานการศึกษา / ตัวชี้วัด
                            <input
                              type="text"
                              value={proj.standard}
                              onChange={(e) => updateProjectField(proj.id, { standard: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                          </label>
                        </div>

                        <label className="block text-xs font-medium text-slate-700">
                          1. หลักการและเหตุผล
                          <textarea
                            rows={3}
                            value={proj.rationale}
                            onChange={(e) => updateProjectField(proj.id, { rationale: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                          />
                        </label>
                        <label className="block text-xs font-medium text-slate-700">
                          2. วัตถุประสงค์
                          <textarea
                            rows={2}
                            value={proj.objectives}
                            onChange={(e) => updateProjectField(proj.id, { objectives: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                          />
                        </label>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <label className="block text-xs font-medium text-slate-700">
                            3.1 เป้าหมายเชิงปริมาณ
                            <textarea
                              rows={2}
                              value={proj.targetQuant}
                              onChange={(e) => updateProjectField(proj.id, { targetQuant: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                          </label>
                          <label className="block text-xs font-medium text-slate-700">
                            3.2 เป้าหมายเชิงคุณภาพ
                            <textarea
                              rows={2}
                              value={proj.targetQual}
                              onChange={(e) => updateProjectField(proj.id, { targetQual: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                          </label>
                        </div>
                        <label className="block text-xs font-medium text-slate-700">
                          4. ขั้นตอนและกิจกรรมการดำเนินงาน (PDCA)
                          <textarea
                            rows={4}
                            value={proj.activities}
                            onChange={(e) => updateProjectField(proj.id, { activities: e.target.value })}
                            className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                          />
                        </label>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <label className="block text-xs font-medium text-slate-700">
                            5. รายละเอียดงบประมาณที่ใช้
                            <textarea
                              rows={2}
                              value={proj.budgetDetail}
                              onChange={(e) => updateProjectField(proj.id, { budgetDetail: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                          </label>
                          <label className="block text-xs font-medium text-slate-700">
                            6. สถานที่ดำเนินการ
                            <textarea
                              rows={2}
                              value={proj.location}
                              onChange={(e) => updateProjectField(proj.id, { location: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                          </label>
                          <label className="block text-xs font-medium text-slate-700">
                            7. การติดตามและประเมินผล
                            <textarea
                              rows={2}
                              value={proj.evaluation}
                              onChange={(e) => updateProjectField(proj.id, { evaluation: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                          </label>
                          <label className="block text-xs font-medium text-slate-700">
                            8. ผลที่คาดว่าจะได้รับ
                            <textarea
                              rows={2}
                              value={proj.expectedOutcome}
                              onChange={(e) => updateProjectField(proj.id, { expectedOutcome: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        );
      })()}

      {/* Printable / Exportable Multi-Page A4 Portrait Book (always mounted so Word/PDF/Print works from every tab) */}
      <div
        className={
          tab === 'preview'
            ? 'space-y-6 rounded-xl border border-slate-200 bg-slate-100 p-4 sm:p-6 overflow-x-auto'
            : 'hidden'
        }
      >
        <div ref={previewRef} className="space-y-6">
          {/* PAGE 1: COVER */}
          <div
            className="pdf-page official-doc-form mx-auto bg-white text-black flex flex-col justify-between"
            style={{
              width: '794px',
              minHeight: '1090px',
              padding: '56px 52px',
              fontFamily: "'Sarabun', 'TH SarabunPSK', sans-serif",
              border: '1px solid #cbd5e1',
            }}
          >
            <div className="text-center space-y-4 pt-8">
              {db.assets.logo && (
                <img
                  src={db.assets.logo}
                  alt="ตราโรงเรียน"
                  style={{ height: '108px', margin: '0 auto 12px', objectFit: 'contain' }}
                />
              )}
              <div style={{ fontSize: '26px', fontWeight: 700, color: '#14306b', marginTop: '12px' }}>
                {book.bookTitle}
              </div>
              <div style={{ fontSize: '18px', fontWeight: 600 }}>
                ประจำปีการศึกษา {book.academicYear}
              </div>
              <div
                style={{
                  width: '180px',
                  height: '3px',
                  backgroundColor: '#14306b',
                  margin: '18px auto',
                }}
              />
              <div style={{ fontSize: '22px', fontWeight: 700 }}>{db.settings.schoolName}</div>
              {(db.settings.district || db.settings.province) && (
                <div style={{ fontSize: '16px' }}>
                  {db.settings.district ? `อำเภอ${db.settings.district} ` : ''}
                  {db.settings.province ? `จังหวัด${db.settings.province}` : ''}
                </div>
              )}
              <div style={{ fontSize: '17px', fontWeight: 600 }}>{db.settings.affiliation}</div>
              <div style={{ fontSize: '15px', color: '#334155' }}>
                สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน กระทรวงศึกษาธิการ
              </div>
            </div>

            <div
              className="mx-auto text-center"
              style={{
                width: '82%',
                border: '1.5px solid #14306b',
                borderRadius: '8px',
                padding: '16px 20px',
                backgroundColor: '#f8fafc',
              }}
            >
              <div style={{ fontSize: '15px', fontWeight: 700, color: '#14306b' }}>
                สรุปสารสนเทศงบประมาณและโครงการตามแผนปฏิบัติการ
              </div>
              <div style={{ fontSize: '14px', marginTop: '6px' }}>
                จำนวนโครงการทั้งหมด <b>{book.projects.length}</b> โครงการ · งบประมาณตามแผนรวม{' '}
                <b>{fmt(bookProjectSummary.totalAmount)}</b> บาท
              </div>
              <div style={{ fontSize: '13px', marginTop: '4px', color: '#334155' }}>
                (ข้อมูลนักเรียน {studentSummary.totalAll} คน · บุคลากร {staffSummary.total} คน)
              </div>
            </div>

            <div className="text-center pb-6" style={{ fontSize: '14px', lineHeight: 1.7 }}>
              <div>จัดทำโดย งานนโยบายและแผน / การเงินและงบประมาณ {db.settings.schoolName}</div>
              <div>เอกสารราชการภายในสถานศึกษา · ปีงบประมาณ พ.ศ. {fy}</div>
            </div>
          </div>

          {/* PAGE 2: PREFACE & APPROVAL + TOC */}
          <div
            className="pdf-page official-doc-form mx-auto bg-white text-black"
            style={{
              width: '794px',
              minHeight: '1090px',
              padding: '44px 48px',
              fontFamily: "'Sarabun', 'TH SarabunPSK', sans-serif",
              fontSize: '14px',
              lineHeight: 1.55,
              border: '1px solid #cbd5e1',
            }}
          >
            <h3 className="text-center font-bold" style={{ fontSize: '19px', marginBottom: '12px' }}>
              คำนำ
            </h3>
            <div style={{ textIndent: '2.5em', textAlign: 'justify', marginBottom: '20px' }}>
              {multiLines(book.prefaceText).map((line, i) => (
                <p key={i} style={{ marginBottom: '8px' }}>
                  {line}
                </p>
              ))}
            </div>
            <div className="text-right" style={{ marginBottom: '26px' }}>
              <div>งานนโยบายและแผน {db.settings.schoolName}</div>
              <div>{thDate(book.approvalDate)}</div>
            </div>

            <div style={{ borderTop: '1.5px solid #334155', paddingTop: '16px', marginBottom: '22px' }}>
              <h4 className="text-center font-bold" style={{ fontSize: '16px', marginBottom: '8px' }}>
                การเห็นชอบและอนุมัติใช้แผนปฏิบัติการประจำปีงบประมาณ พ.ศ. {fy}
              </h4>
              <p className="text-center" style={{ fontSize: '13px', marginBottom: '12px' }}>
                ตามคำสั่ง/บันทึกเลขที่ {book.approvalOrderNo} ลงวันที่ {thDate(book.approvalDate)}
              </p>
              <table style={{ width: '100%', borderCollapse: 'collapse', border: 'none' }}>
                <tbody>
                  <tr>
                    <td style={{ width: '33%', textAlign: 'center', border: 'none', verticalAlign: 'bottom', paddingTop: '12px' }}>
                      {includeSignatures && db.assets.sigFinance ? (
                        <img src={db.assets.sigFinance} alt="sig" style={{ height: '42px', margin: '0 auto 2px' }} />
                      ) : (
                        <div style={{ height: '42px' }} />
                      )}
                      <div>ลงชื่อ........................................</div>
                      <div>({book.planCoordinatorName || '..............................'})</div>
                      <div>ผู้จัดทำ / หัวหน้างานแผนฯ</div>
                    </td>
                    <td style={{ width: '33%', textAlign: 'center', border: 'none', verticalAlign: 'bottom', paddingTop: '12px' }}>
                      <div style={{ height: '42px' }} />
                      <div>ลงชื่อ........................................</div>
                      <div>({book.boardChairName || '..............................'})</div>
                      <div>ประธานกรรมการสถานศึกษาฯ</div>
                    </td>
                    <td style={{ width: '34%', textAlign: 'center', border: 'none', verticalAlign: 'bottom', paddingTop: '12px' }}>
                      {includeSignatures && db.assets.sigDirector ? (
                        <img src={db.assets.sigDirector} alt="sig" style={{ height: '42px', margin: '0 auto 2px' }} />
                      ) : (
                        <div style={{ height: '42px' }} />
                      )}
                      <div>ลงชื่อ........................................</div>
                      <div>({db.settings.director || '..............................'})</div>
                      <div>ผู้อำนวยการ{db.settings.schoolName}</div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div style={{ borderTop: '1.5px solid #334155', paddingTop: '14px' }}>
              <h4 className="text-center font-bold" style={{ fontSize: '16px', marginBottom: '8px' }}>
                สารบัญ
              </h4>
              <table className="w-full border-collapse" style={{ fontSize: '13px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f1f5f9' }}>
                    <th className="border border-slate-400 px-3 py-1.5 text-left">หัวข้อ / ส่วนประกอบของรูปเล่ม</th>
                    <th className="border border-slate-400 px-3 py-1.5 text-center w-28">ส่วนที่</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-slate-400 px-3 py-1.5">คำนำ การอนุมัติแผน และสารบัญ</td>
                    <td className="border border-slate-400 px-3 py-1.5 text-center">ส่วนนำ</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-400 px-3 py-1.5">ข้อมูลพื้นฐานสถานศึกษา นักเรียน บุคลากร วิสัยทัศน์ พันธกิจ และกลยุทธ์</td>
                    <td className="border border-slate-400 px-3 py-1.5 text-center">ส่วนที่ 1</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-400 px-3 py-1.5">การวิเคราะห์สภาพแวดล้อม (SWOT Analysis) และนโยบายจุดเน้น</td>
                    <td className="border border-slate-400 px-3 py-1.5 text-center">ส่วนที่ 2</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-400 px-3 py-1.5">สรุปประมาณการงบประมาณ (ข้อ 1–5) และโครงการตามแผนปฏิบัติการ</td>
                    <td className="border border-slate-400 px-3 py-1.5 text-center">ส่วนที่ 3</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-400 px-3 py-1.5">รายละเอียดแบบเสนอโครงการตามแผนปฏิบัติการประจำปี ({book.projects.length} โครงการ)</td>
                    <td className="border border-slate-400 px-3 py-1.5 text-center">ส่วนที่ 4</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-400 px-3 py-1.5">การกำกับ ติดตาม ประเมินผล และบทสรุป</td>
                    <td className="border border-slate-400 px-3 py-1.5 text-center">ส่วนที่ 5</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* PAGE 3: PART 1 - SCHOOL PROFILE, DIRECTION, STUDENTS & STAFF */}
          <div
            className="pdf-page official-doc-form mx-auto bg-white text-black"
            style={{
              width: '794px',
              minHeight: '1090px',
              padding: '40px 44px',
              fontFamily: "'Sarabun', 'TH SarabunPSK', sans-serif",
              fontSize: '13.5px',
              lineHeight: 1.5,
              border: '1px solid #cbd5e1',
            }}
          >
            <h3 className="text-center font-bold" style={{ fontSize: '17px', marginBottom: '12px' }}>
              ส่วนที่ 1 : ข้อมูลพื้นฐานสถานศึกษา และทิศทางการพัฒนาคุณภาพการศึกษา
            </h3>

            <table className="w-full border-collapse mb-3" style={{ fontSize: '13px' }}>
              <tbody>
                <tr>
                  <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left w-44">ชื่อสถานศึกษา</th>
                  <td className="border border-slate-400 px-2.5 py-1.5">{db.settings.schoolName}</td>
                  <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left w-36">รหัสโรงเรียน</th>
                  <td className="border border-slate-400 px-2.5 py-1.5">{db.settings.schoolCode || '-'}</td>
                </tr>
                <tr>
                  <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left">สังกัด</th>
                  <td className="border border-slate-400 px-2.5 py-1.5" colSpan={3}>
                    {db.settings.affiliation}
                  </td>
                </tr>
                <tr>
                  <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left">ผู้บริหารสถานศึกษา</th>
                  <td className="border border-slate-400 px-2.5 py-1.5">{db.settings.director || '-'}</td>
                  <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left">ขนาดสถานศึกษา</th>
                  <td className="border border-slate-400 px-2.5 py-1.5">
                    {db.settings.schoolSize === 'large' ? 'ขนาดใหญ่ / พิเศษ' : 'ขนาดเล็ก / กลาง'}
                  </td>
                </tr>
              </tbody>
            </table>

            <p style={{ marginBottom: '8px' }}>
              <b>1.1 บริบทและประวัติโดยสังเขป :</b> {book.schoolHistory}
            </p>
            <p style={{ marginBottom: '6px' }}>
              <b>1.2 วิสัยทัศน์ (Vision) :</b> {book.vision}
            </p>
            <div style={{ marginBottom: '6px' }}>
              <b>1.3 พันธกิจ (Mission) :</b>
              {multiLines(book.mission).map((m, i) => (
                <div key={i} style={{ paddingLeft: '18px' }}>
                  {m}
                </div>
              ))}
            </div>
            <div style={{ marginBottom: '6px' }}>
              <b>1.4 เป้าประสงค์ (Goals) :</b>
              {multiLines(book.goals).map((g, i) => (
                <div key={i} style={{ paddingLeft: '18px' }}>
                  {g}
                </div>
              ))}
            </div>
            <p style={{ marginBottom: '8px' }}>
              <b>1.5 อัตลักษณ์ :</b> {book.identity} &nbsp;|&nbsp; <b>เอกลักษณ์ :</b> {book.uniqueness}
            </p>
            <div style={{ marginBottom: '12px' }}>
              <b>1.6 กลยุทธ์สถานศึกษา :</b>
              {book.strategies.map((st, i) => (
                <div key={i} style={{ paddingLeft: '18px' }}>
                  {st}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3" style={{ marginTop: '10px' }}>
              <div>
                <div className="font-bold mb-1" style={{ fontSize: '13px' }}>
                  1.7 ข้อมูลจำนวนนักเรียน (ปีงบประมาณ {fy})
                </div>
                <table className="w-full border-collapse" style={{ fontSize: '12px' }}>
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-400 px-2 py-1 text-left">ระดับชั้น</th>
                      <th className="border border-slate-400 px-2 py-1 text-right">ชาย</th>
                      <th className="border border-slate-400 px-2 py-1 text-right">หญิง</th>
                      <th className="border border-slate-400 px-2 py-1 text-right">รวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentSummary.levels.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="border border-slate-400 px-2 py-2 text-center">
                          ยังไม่มีข้อมูลนักเรียนในหน้าคำนวณเงินอุดหนุน
                        </td>
                      </tr>
                    ) : (
                      <>
                        {studentSummary.levels.map((lv) => (
                          <tr key={lv.level}>
                            <td className="border border-slate-400 px-2 py-1">{lv.level}</td>
                            <td className="border border-slate-400 px-2 py-1 text-right tabular-nums">{lv.m}</td>
                            <td className="border border-slate-400 px-2 py-1 text-right tabular-nums">{lv.f}</td>
                            <td className="border border-slate-400 px-2 py-1 text-right font-bold tabular-nums">{lv.count}</td>
                          </tr>
                        ))}
                        <tr className="bg-slate-50 font-bold">
                          <td className="border border-slate-400 px-2 py-1">รวมทั้งสิ้น</td>
                          <td className="border border-slate-400 px-2 py-1 text-right tabular-nums">{studentSummary.totalM}</td>
                          <td className="border border-slate-400 px-2 py-1 text-right tabular-nums">{studentSummary.totalF}</td>
                          <td className="border border-slate-400 px-2 py-1 text-right tabular-nums">{studentSummary.totalAll}</td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              </div>

              <div>
                <div className="font-bold mb-1" style={{ fontSize: '13px' }}>
                  1.8 ข้อมูลบุคลากรในสถานศึกษา
                </div>
                <table className="w-full border-collapse" style={{ fontSize: '12px' }}>
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-400 px-2 py-1 text-left">ตำแหน่ง</th>
                      <th className="border border-slate-400 px-2 py-1 text-right">จำนวน (คน)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staffSummary.rows.length === 0 ? (
                      <tr>
                        <td colSpan={2} className="border border-slate-400 px-2 py-2 text-center">
                          ยังไม่มีข้อมูลบุคลากร (ส่วนที่ 1)
                        </td>
                      </tr>
                    ) : (
                      <>
                        {staffSummary.rows.map((r) => (
                          <tr key={r.position}>
                            <td className="border border-slate-400 px-2 py-1">{r.position}</td>
                            <td className="border border-slate-400 px-2 py-1 text-right tabular-nums">{r.count}</td>
                          </tr>
                        ))}
                        <tr className="bg-slate-50 font-bold">
                          <td className="border border-slate-400 px-2 py-1">รวมทั้งสิ้น</td>
                          <td className="border border-slate-400 px-2 py-1 text-right tabular-nums">{staffSummary.total}</td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* PAGE 4: PART 2 - SWOT & POLICY */}
          <div
            className="pdf-page official-doc-form mx-auto bg-white text-black"
            style={{
              width: '794px',
              minHeight: '1090px',
              padding: '44px 48px',
              fontFamily: "'Sarabun', 'TH SarabunPSK', sans-serif",
              fontSize: '13.5px',
              lineHeight: 1.55,
              border: '1px solid #cbd5e1',
            }}
          >
            <h3 className="text-center font-bold" style={{ fontSize: '17px', marginBottom: '14px' }}>
              ส่วนที่ 2 : การวิเคราะห์สภาพแวดล้อม (SWOT Analysis) และนโยบายจุดเน้น
            </h3>

            <table className="w-full border-collapse mb-4" style={{ fontSize: '13px' }}>
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-3 py-2 text-left w-1/2">จุดแข็ง (Strengths - S)</th>
                  <th className="border border-slate-400 px-3 py-2 text-left w-1/2">จุดอ่อน (Weaknesses - W)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-400 px-3 py-2 align-top">
                    {multiLines(book.swotS).map((l, i) => (
                      <div key={i}>{l}</div>
                    ))}
                  </td>
                  <td className="border border-slate-400 px-3 py-2 align-top">
                    {multiLines(book.swotW).map((l, i) => (
                      <div key={i}>{l}</div>
                    ))}
                  </td>
                </tr>
              </tbody>
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-3 py-2 text-left">โอกาส (Opportunities - O)</th>
                  <th className="border border-slate-400 px-3 py-2 text-left">อุปสรรค (Threats - T)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-400 px-3 py-2 align-top">
                    {multiLines(book.swotO).map((l, i) => (
                      <div key={i}>{l}</div>
                    ))}
                  </td>
                  <td className="border border-slate-400 px-3 py-2 align-top">
                    {multiLines(book.swotT).map((l, i) => (
                      <div key={i}>{l}</div>
                    ))}
                  </td>
                </tr>
              </tbody>
            </table>

            <div style={{ marginTop: '16px' }}>
              <b>นโยบายและจุดเน้นของต้นสังกัด / มาตรฐานการศึกษาที่เกี่ยวข้อง :</b>
              <div className="border border-slate-400 p-3 mt-1.5" style={{ backgroundColor: '#fafafa' }}>
                {multiLines(book.policyNotes).map((l, i) => (
                  <p key={i} style={{ marginBottom: '6px' }}>
                    {l}
                  </p>
                ))}
              </div>
            </div>
          </div>

          {/* PAGE 5: PART 3 - BUDGET & PROJECT SUMMARY */}
          <div
            className="pdf-page official-doc-form mx-auto bg-white text-black"
            style={{
              width: '794px',
              minHeight: '1090px',
              padding: '40px 44px',
              fontFamily: "'Sarabun', 'TH SarabunPSK', sans-serif",
              fontSize: '13px',
              lineHeight: 1.45,
              border: '1px solid #cbd5e1',
            }}
          >
            <h3 className="text-center font-bold" style={{ fontSize: '17px', marginBottom: '12px' }}>
              ส่วนที่ 3 : สรุปประมาณการงบประมาณและบัญชีโครงการตามแผนปฏิบัติการ ปีงบประมาณ {fy}
            </h3>

            <div className="font-bold mb-1">
              3.1 ประมาณการงบประมาณที่ได้รับและการจัดสรร (รวมข้อ 1–5)
            </div>
            <table className="w-full border-collapse mb-4" style={{ fontSize: '12.5px' }}>
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-2.5 py-1.5 text-left">รายการประเภทงบประมาณ</th>
                  <th className="border border-slate-400 px-2.5 py-1.5 text-right w-40">จำนวนเงิน (บาท)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-400 px-2.5 py-1">1. เงินอุดหนุนรายหัว และเงินเรียนฟรี 15 ปี (รวมค่าหนังสือ อุปกรณ์ เครื่องแบบ กิจกรรมฯ รร.ขนาดเล็ก)</td>
                  <td className="border border-slate-400 px-2.5 py-1 text-right tabular-nums">{fmt(allocSummary.free15Total)}</td>
                </tr>
                <tr>
                  <td className="border border-slate-400 px-2.5 py-1">2. งบอุดหนุนโครงการอาหารกลางวัน</td>
                  <td className="border border-slate-400 px-2.5 py-1 text-right tabular-nums">{fmt(allocSummary.lunchTotal)}</td>
                </tr>
                <tr>
                  <td className="border border-slate-400 px-2.5 py-1">3. เงินอุดหนุนปัจจัยพื้นฐานสำหรับนักเรียนยากจน</td>
                  <td className="border border-slate-400 px-2.5 py-1 text-right tabular-nums">{fmt(allocSummary.poorTotal)}</td>
                </tr>
                <tr>
                  <td className="border border-slate-400 px-2.5 py-1 font-bold">4. เงินอุดหนุนอื่น ๆ (ข้อ 5 จากการจัดสรร)</td>
                  <td className="border border-slate-400 px-2.5 py-1 text-right font-bold tabular-nums">{fmt(allocSummary.otherSubsTotal)}</td>
                </tr>
                {allocSummary.otherSubs.map((item, idx) => (
                  <tr key={item.id || idx}>
                    <td className="border border-slate-400 pl-6 pr-2.5 py-1">
                      • {item.name} ({fundName(item.fund || defaultOtherSubFund)})
                    </td>
                    <td className="border border-slate-400 px-2.5 py-1 text-right tabular-nums">{fmt(item.amount)}</td>
                  </tr>
                ))}
                <tr className="bg-slate-100 font-bold">
                  <td className="border border-slate-400 px-2.5 py-1.5">รวมประมาณการงบประมาณที่จัดสรรทั้งสิ้น</td>
                  <td className="border border-slate-400 px-2.5 py-1.5 text-right tabular-nums">{fmt(allocSummary.grandTotal)}</td>
                </tr>
              </tbody>
            </table>

            <div className="font-bold mb-1">
              3.2 บัญชีรายชื่อโครงการตามแผนปฏิบัติการประจำปี ({book.projects.length} โครงการ)
            </div>
            <table className="w-full border-collapse" style={{ fontSize: '12px' }}>
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-400 px-2 py-1.5 text-center w-12">ที่</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-left">ชื่อโครงการ</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-left w-36">กลุ่มงาน</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-left w-36">ประเภทเงิน</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-right w-28">งบประมาณ (บาท)</th>
                </tr>
              </thead>
              <tbody>
                {book.projects.map((p, i) => (
                  <tr key={p.id}>
                    <td className="border border-slate-400 px-2 py-1 text-center">{i + 1}</td>
                    <td className="border border-slate-400 px-2 py-1">{p.project}</td>
                    <td className="border border-slate-400 px-2 py-1">{p.dept}</td>
                    <td className="border border-slate-400 px-2 py-1">{fundName(p.fund)}</td>
                    <td className="border border-slate-400 px-2 py-1 text-right tabular-nums">{fmt(p.amount)}</td>
                  </tr>
                ))}
                <tr className="bg-slate-100 font-bold">
                  <td colSpan={4} className="border border-slate-400 px-2 py-1.5 text-right">
                    รวมงบประมาณโครงการตามแผนทั้งหมด
                  </td>
                  <td className="border border-slate-400 px-2 py-1.5 text-right tabular-nums">
                    {fmt(bookProjectSummary.totalAmount)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* PART 4: PROJECT PAGES (ONE CLEAN PAGE PER PROJECT) */}
          {book.projects.map((proj, idx) => (
            <div
              key={proj.id}
              className="pdf-page official-doc-form mx-auto bg-white text-black"
              style={{
                width: '794px',
                minHeight: '1090px',
                padding: '38px 44px',
                fontFamily: "'Sarabun', 'TH SarabunPSK', sans-serif",
                fontSize: '13px',
                lineHeight: 1.48,
                border: '1px solid #cbd5e1',
              }}
            >
              {idx === 0 && (
                <h3 className="text-center font-bold" style={{ fontSize: '17px', marginBottom: '10px' }}>
                  ส่วนที่ 4 : รายละเอียดโครงการตามแผนปฏิบัติการประจำปีงบประมาณ พ.ศ. {fy}
                </h3>
              )}
              <div
                className="font-bold text-center border border-slate-500 py-1.5 px-3 mb-3"
                style={{ backgroundColor: '#f1f5f9', fontSize: '14.5px' }}
              >
                {proj.code} : {proj.project}
              </div>

              <table className="w-full border-collapse" style={{ fontSize: '12.5px' }}>
                <tbody>
                  <tr>
                    <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left w-44">กลุ่มงาน / ฝ่ายงาน</th>
                    <td className="border border-slate-400 px-2.5 py-1.5">{proj.dept}</td>
                    <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left w-32">ประเภทงบประมาณ</th>
                    <td className="border border-slate-400 px-2.5 py-1.5">{fundName(proj.fund)}</td>
                  </tr>
                  <tr>
                    <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left">สอดคล้องกลยุทธ์</th>
                    <td className="border border-slate-400 px-2.5 py-1.5" colSpan={3}>
                      {proj.strategy}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left">มาตรฐานการศึกษา</th>
                    <td className="border border-slate-400 px-2.5 py-1.5" colSpan={3}>
                      {proj.standard}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left align-top">1. หลักการและเหตุผล</th>
                    <td className="border border-slate-400 px-2.5 py-1.5" colSpan={3}>
                      {multiLines(proj.rationale).map((l, i) => (
                        <div key={i}>{l}</div>
                      ))}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left align-top">2. วัตถุประสงค์</th>
                    <td className="border border-slate-400 px-2.5 py-1.5" colSpan={3}>
                      {multiLines(proj.objectives).map((l, i) => (
                        <div key={i}>{l}</div>
                      ))}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left align-top">3. เป้าหมาย</th>
                    <td className="border border-slate-400 px-2.5 py-1.5" colSpan={3}>
                      <div>
                        <b>เชิงปริมาณ :</b> {proj.targetQuant}
                      </div>
                      <div style={{ marginTop: '4px' }}>
                        <b>เชิงคุณภาพ :</b> {proj.targetQual}
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left align-top">4. กิจกรรมดำเนินงาน</th>
                    <td className="border border-slate-400 px-2.5 py-1.5" colSpan={3}>
                      {multiLines(proj.activities).map((l, i) => (
                        <div key={i}>{l}</div>
                      ))}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left">5. ระยะเวลา / สถานที่</th>
                    <td className="border border-slate-400 px-2.5 py-1.5" colSpan={3}>
                      ระยะเวลา: {proj.duration} · สถานที่: {proj.location}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left align-top">6. งบประมาณ (บาท)</th>
                    <td className="border border-slate-400 px-2.5 py-1.5" colSpan={3}>
                      <b>{fmt(proj.amount)} บาท</b> — {proj.budgetDetail}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left align-top">7. การติดตามประเมินผล</th>
                    <td className="border border-slate-400 px-2.5 py-1.5" colSpan={3}>
                      {proj.evaluation}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left align-top">8. ผลที่คาดว่าจะได้รับ</th>
                    <td className="border border-slate-400 px-2.5 py-1.5" colSpan={3}>
                      {proj.expectedOutcome}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-slate-400 bg-slate-50 px-2.5 py-1.5 text-left">9. ผู้รับผิดชอบ</th>
                    <td className="border border-slate-400 px-2.5 py-1.5" colSpan={3}>
                      {proj.responsible}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ))}

          {/* LAST PAGE: PART 5 - MONITORING & CLOSING SIGN-OFF */}
          <div
            className="pdf-page official-doc-form mx-auto bg-white text-black"
            style={{
              width: '794px',
              minHeight: '1090px',
              padding: '44px 48px',
              fontFamily: "'Sarabun', 'TH SarabunPSK', sans-serif",
              fontSize: '14px',
              lineHeight: 1.6,
              border: '1px solid #cbd5e1',
            }}
          >
            <h3 className="text-center font-bold" style={{ fontSize: '17px', marginBottom: '14px' }}>
              ส่วนที่ 5 : การกำกับ ติดตาม ประเมินผล และภาคผนวกท้ายเล่ม
            </h3>
            <div style={{ marginBottom: '18px' }}>
              <b>5.1 แนวทางการกำกับ ติดตาม และประเมินผลแผนปฏิบัติการประจำปี</b>
              <div className="border border-slate-400 p-3 mt-1.5">
                {multiLines(book.monitoringPlan).map((l, i) => (
                  <p key={i} style={{ marginBottom: '6px' }}>
                    {l}
                  </p>
                ))}
              </div>
            </div>

            <div style={{ marginBottom: '28px' }}>
              <b>5.2 บทสรุป</b>
              <p className="mt-1.5" style={{ textIndent: '2em', textAlign: 'justify' }}>
                {book.closingNote}
              </p>
            </div>

            <table style={{ width: '100%', border: 'none', marginTop: '32px' }}>
              <tbody>
                <tr>
                  <td style={{ width: '50%', textAlign: 'center', border: 'none', verticalAlign: 'bottom' }}>
                    {includeSignatures && db.assets.sigFinance ? (
                      <img src={db.assets.sigFinance} alt="sig" style={{ height: '46px', margin: '0 auto 4px' }} />
                    ) : (
                      <div style={{ height: '46px' }} />
                    )}
                    <div>ลงชื่อ......................................................</div>
                    <div>({book.planCoordinatorName || '..............................'})</div>
                    <div>ผู้จัดทำ / เจ้าหน้าที่แผนงานและการเงิน</div>
                  </td>
                  <td style={{ width: '50%', textAlign: 'center', border: 'none', verticalAlign: 'bottom' }}>
                    {includeSignatures && db.assets.sigDirector ? (
                      <img src={db.assets.sigDirector} alt="sig" style={{ height: '46px', margin: '0 auto 4px' }} />
                    ) : (
                      <div style={{ height: '46px' }} />
                    )}
                    <div>ลงชื่อ......................................................</div>
                    <div>({db.settings.director || '..............................'})</div>
                    <div>ผู้อำนวยการ{db.settings.schoolName}</div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
