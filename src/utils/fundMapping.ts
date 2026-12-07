import type { FundType } from '../types/finance';

export type FundRole =
  | 'budget'
  | 'state_revenue'
  | 'head_pre'
  | 'head_primary'
  | 'head_small'
  | 'head_general'
  | 'poor'
  | 'book'
  | 'uniform'
  | 'tools'
  | 'activity'
  | 'lunch'
  | 'lunch_fund_interest'
  | 'eef'
  | 'other_subsidy'
  | 'school_income'
  | 'guarantee'
  | 'tax'
  | 'other';

/**
 * หมวดหลักตามระเบียบกระทรวงศึกษาธิการ ว่าด้วยการควบคุมเงินย่อย พ.ศ. 2544
 * และโครงสร้างการรายงานเงินคงเหลือประจำวัน (บช.011 / บช.020 / เงินงบประมาณ)
 */
export type Reg2544Category =
  | 'budget' // 1. เงินงบประมาณ
  | 'subsidy_free15' // 2.1 เงินอุดหนุนรายหัว / เรียนฟรี 15 ปี
  | 'subsidy_specific' // 2.2 เงินอุดหนุนเฉพาะกิจ / อาหารกลางวัน / ปัจจัยพื้นฐาน / กสศ. / อุดหนุนอื่น
  | 'school_income' // 3.1 เงินรายได้สถานศึกษา
  | 'guarantee_tax_other' // 3.2 เงินประกันสัญญา / ภาษีหัก ณ ที่จ่าย / เงินนอกงบประมาณอื่น ๆ
  | 'state_revenue'; // 4. เงินรายได้แผ่นดิน (บช.011)

export function sanitizeHexColor(color: unknown, fallback = '#64748b'): string {
  const s = String(color || '').trim();
  const six = s.match(/^#([0-9a-fA-F]{6})/);
  if (six) return `#${six[1].toLowerCase()}`;
  const three = s.match(/^#([0-9a-fA-F]{3})$/);
  if (three) return `#${three[1].toLowerCase()}`;
  return fallback;
}

export function resolveFundRole(fund?: Pick<FundType, 'id' | 'name' | 'group'> | null): FundRole {
  if (!fund) return 'other';
  const id = String(fund.id || '').trim().toUpperCase();
  const name = String(fund.name || '').trim();
  const group = String(fund.group || '').trim();

  // Name-first matching so F01-F19 (actual Sheet rows) and legacy F01-F16 both resolve accurately
  if (name.includes('งบประมาณ') && !name.includes('นอกงบประมาณ')) return 'budget';
  if (name.includes('รายได้แผ่นดิน')) return 'state_revenue';
  if (name.includes('รายได้สถานศึกษา')) return 'school_income';
  if (name.includes('ภาษีหัก') || name.includes('ณ ที่จ่าย')) return 'tax';
  if (name.includes('ประกันสัญญา')) return 'guarantee';
  if (name.includes('กสศ') || name.includes('เสมอภาค')) return 'eef';
  if (name.includes('อาหารกลางวัน') && (name.includes('ดอกผล') || name.includes('กองทุน'))) {
    return 'lunch_fund_interest';
  }
  if (name.includes('อาหารกลางวัน')) return 'lunch';
  if (name.includes('ปัจจัยพื้นฐาน')) return 'poor';
  if (name.includes('หนังสือ')) return 'book';
  if (name.includes('เครื่องแบบ')) return 'uniform';
  if (name.includes('อุปกรณ์การเรียน')) return 'tools';
  if (name.includes('กิจกรรมพัฒนา')) return 'activity';
  if (name.includes('อุดหนุนทั่วไป')) return 'head_general';
  if (name.includes('รายหัว') && name.includes('ก่อนประถม') && name.includes('ประถม')) {
    return 'head_small';
  }
  if (name.includes('รายหัว') && name.includes('ก่อนประถม')) return 'head_pre';
  if (name.includes('รายหัว') && name.includes('ประถม')) return 'head_primary';
  if (name.includes('อุดหนุนอื่น')) return 'other_subsidy';

  // Group fallbacks
  if (group === 'เงินงบประมาณ') return 'budget';
  if (group === 'เงินรายได้แผ่นดิน') return 'state_revenue';
  if (group === 'เงินรายได้สถานศึกษา') return 'school_income';
  if (group === 'เงินอุดหนุนอื่น') return 'other_subsidy';

  // Canonical F01-F19 ID fallbacks
  switch (id) {
    case 'F01':
      return 'lunch';
    case 'F02':
      return 'head_pre';
    case 'F03':
      return 'head_primary';
    case 'F04':
      return 'head_general';
    case 'F05':
      return 'poor';
    case 'F07':
      return 'uniform';
    case 'F08':
      return 'tools';
    case 'F09':
      return 'book';
    case 'F10':
      return 'activity';
    case 'F11':
      return 'other_subsidy';
    case 'F12':
      return 'school_income';
    case 'F13':
      return 'state_revenue';
    case 'F14':
      return 'guarantee';
    case 'F15':
      return 'tax';
    case 'F16':
      return 'eef';
    case 'F17':
      return 'lunch_fund_interest';
    case 'F18':
      return 'budget';
    case 'F19':
    default:
      return 'other';
  }
}

export function classify2544Category(fund?: Pick<FundType, 'id' | 'name' | 'group'> | null): Reg2544Category {
  const role = resolveFundRole(fund);
  if (role === 'budget') return 'budget';
  if (role === 'state_revenue') return 'state_revenue';
  if (role === 'school_income') return 'school_income';
  if (
    role === 'head_pre' ||
    role === 'head_primary' ||
    role === 'head_small' ||
    role === 'head_general' ||
    role === 'book' ||
    role === 'uniform' ||
    role === 'tools' ||
    role === 'activity'
  ) {
    return 'subsidy_free15';
  }
  if (
    role === 'lunch' ||
    role === 'lunch_fund_interest' ||
    role === 'poor' ||
    role === 'eef' ||
    role === 'other_subsidy'
  ) {
    return 'subsidy_specific';
  }
  return 'guarantee_tax_other';
}

export function get2544GroupLabel(fund?: Pick<FundType, 'id' | 'name' | 'group'> | null): string {
  const cat = classify2544Category(fund);
  switch (cat) {
    case 'budget':
      return 'เงินงบประมาณ';
    case 'state_revenue':
      return 'เงินรายได้แผ่นดิน';
    case 'subsidy_free15':
      return 'เงินอุดหนุน (รายหัว/15 ปี)';
    case 'subsidy_specific':
      return 'เงินอุดหนุนเฉพาะกิจ/อื่น';
    case 'school_income':
      return 'เงินรายได้สถานศึกษา';
    case 'guarantee_tax_other':
      return 'เงินประกัน/ภาษี/อื่น ๆ';
  }
}

export function findFundIdsByRoles(funds: FundType[], roles: FundRole[]): string[] {
  const set = new Set<FundRole>(roles);
  return funds.filter((f) => set.has(resolveFundRole(f))).map((f) => f.id);
}

export function getPrimaryFundId(
  funds: FundType[],
  roles: FundRole | FundRole[],
  fallbackId: string
): string {
  const list = Array.isArray(roles) ? roles : [roles];
  for (const role of list) {
    const hit = funds.find((f) => resolveFundRole(f) === role);
    if (hit) return hit.id;
  }
  return funds.find((f) => f.id === fallbackId)?.id || funds[0]?.id || fallbackId;
}

export function getFundById(funds: FundType[], id: string): FundType | undefined {
  return funds.find((f) => f.id === id);
}

/**
 * ตรวจสอบว่าชุดประเภทเงินเป็นโครงสร้างเก่า 16 รายการ (F15 = รายหัวขนาดเล็ก, F16 = เงินงบประมาณ)
 * เพื่ออัปเกรดอัตโนมัติเป็น F01-F19 ตาม Google Sheet ปัจจุบัน (หากไม่มี custom > F16)
 */
export function isLegacy16FundSet(funds: FundType[]): boolean {
  if (!funds.length || funds.length > 16) return false;
  const f15 = funds.find((f) => f.id === 'F15');
  const f16 = funds.find((f) => f.id === 'F16');
  const f18 = funds.find((f) => f.id === 'F18');
  if (f18) return false;
  return Boolean(
    (f15 && f15.name.includes('รายหัว')) ||
      (f16 && f16.name.includes('งบประมาณ'))
  );
}
