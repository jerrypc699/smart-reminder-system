import type {
  CustodyRecord,
  MasroufiCategory,
  MasroufiTransactionType,
  Task,
} from '../types';

export interface ParsedMasroufiVoiceCommand {
  type: MasroufiTransactionType;
  amount: number;
  title: string;
  projectOrTaskName: string;
  category: MasroufiCategory;
  matchedCustodyId?: string;
  matchedTaskId?: string;
  source?: string;
  date: string; // YYYY-MM-DD
  rawTranscript: string;
  isValid: boolean;
  confidenceNote: string;
}

const ARABIC_INDIC_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

export function normalizeMasroufiArabic(input: string): string {
  let s = (input || '').trim();
  // Remove tashkeel and tatweel
  s = s.replace(/[\u064B-\u065F\u0670\u0640]/g, '');
  for (const [ar, en] of Object.entries(ARABIC_INDIC_DIGITS)) {
    s = s.split(ar).join(en);
  }
  s = s.replace(/[إأآ]/g, 'ا');
  s = s.replace(/ة/g, 'ه');
  s = s.replace(/ى/g, 'ي');
  // Remove thousand separators inside digits like 1,000 -> 1000 (when followed by 3 digits)
  s = s.replace(/(\d)[,،](\d{3})\b/g, '$1$2');
  return s.replace(/\s+/g, ' ').trim();
}

const WORD_VALUES: Record<string, number> = {
  واحد: 1,
  واحده: 1,
  اتنين: 2,
  اثنين: 2,
  اثنان: 2,
  تلات: 3,
  تلاته: 3,
  ثلاث: 3,
  ثلاثه: 3,
  اربع: 4,
  اربعه: 4,
  خمس: 5,
  خمسه: 5,
  ست: 6,
  سته: 6,
  سبع: 7,
  سبعه: 7,
  تمان: 8,
  تمن: 8,
  تمانيه: 8,
  ثمان: 8,
  ثمانيه: 8,
  تسع: 9,
  تسعه: 9,
  عشر: 10,
  عشره: 10,
  حداشر: 11,
  احداشر: 11,
  اتناشر: 12,
  اثناعشر: 12,
  تلتاشر: 13,
  اربعتاشر: 14,
  خمستاشر: 15,
  ستاشر: 16,
  سبعتاشر: 17,
  تمنتاشر: 18,
  تسعتاشر: 19,
  عشرين: 20,
  عشرون: 20,
  تلاتين: 30,
  ثلاثين: 30,
  ثلاثون: 30,
  اربعين: 40,
  اربعون: 40,
  خمسين: 50,
  خمسون: 50,
  ستين: 60,
  ستون: 60,
  سبعين: 70,
  سبعون: 70,
  تمانين: 80,
  ثمانين: 80,
  ثمانون: 80,
  تسعين: 90,
  تسعون: 90,
  ميه: 100,
  مائه: 100,
  مئه: 100,
  ميت: 100,
  ميتين: 200,
  مائتين: 200,
  مئتين: 200,
  تلتميه: 300,
  ثلاثمائه: 300,
  ربعميه: 400,
  اربعمائه: 400,
  خمسميه: 500,
  خمسمائه: 500,
  ستميه: 600,
  ستمائه: 600,
  سبعميه: 700,
  سبعمائه: 700,
  تمنميه: 800,
  ثمانمائه: 800,
  تسعميه: 900,
  تسعمائه: 900,
};

/**
 * Extracts monetary amount from Arabic speech (digits, multipliers, or spoken Egyptian/MSA words).
 * Returns { amount, matchedSpan } so the parser can strip the amount phrase cleanly from the description.
 */
export function extractSpokenArabicAmount(rawInput: string): { amount: number; cleanedWithoutAmount: string } {
  const norm = normalizeMasroufiArabic(rawInput);

  // 1. Special common fractional phrases first (e.g., "الف ونص" = 1500, "الفين ونص" = 2500, "نص الف" = 500, "ربع مليون" = 250000)
  const specialPhrases: Array<[RegExp, number]> = [
    [/(?:^|\s)مليون\s+ونص(?:ف)?(?:\s|$)/, 1500000],
    [/(?:^|\s)نص(?:ف)?\s+مليون(?:\s|$)/, 500000],
    [/(?:^|\s)ربع\s+مليون(?:\s|$)/, 250000],
    [/(?:^|\s)مليون(?:\s|$)/, 1000000],
    [/(?:^|\s)الفين\s+ونص(?:ف)?(?:\s|$)/, 2500],
    [/(?:^|\s)الف\s+ونص(?:ف)?(?:\s|$)/, 1500],
    [/(?:^|\s)الف\s+وربع(?:\s|$)/, 1250],
    [/(?:^|\s)نص(?:ف)?\s+الف(?:\s|$)/, 500],
    [/(?:^|\s)ربع\s+الف(?:\s|$)/, 250],
  ];

  // 2. Digit + optional multiplier ("1000", "2.5 الف", "5 الاف", "1500 جنيه", "250 ونص")
  const digitRegex = /(\d+(?:\.\d+)?)\s*(مليون|الاف|الف)?(?:\s+و\s*(نص|نصف|ربع|خمسميه|خمسمائه|ميتين|مائتين|ميه|مائه|\d+))?/;
  const digitMatch = norm.match(digitRegex);
  if (digitMatch) {
    let val = parseFloat(digitMatch[1]);
    const mult = digitMatch[2];
    const extra = digitMatch[3];
    if (mult === 'مليون') val *= 1000000;
    else if (mult === 'الف' || mult === 'الاف') val *= 1000;

    if (extra) {
      if (extra === 'نص' || extra === 'نصف') {
        val += mult === 'مليون' ? 500000 : mult === 'الف' || mult === 'الاف' || val >= 1000 ? 500 : 0.5;
      } else if (extra === 'ربع') {
        val += mult === 'مليون' ? 250000 : mult === 'الف' || mult === 'الاف' || val >= 1000 ? 250 : 0.25;
      } else if (/^\d+$/.test(extra)) {
        val += parseFloat(extra);
      } else if (WORD_VALUES[extra]) {
        val += WORD_VALUES[extra];
      }
    }

    const cleaned = norm
      .replace(digitMatch[0], ' ')
      .replace(/(?:^|\s)(?:بمبلغ|مبلغ|بقيمه|قيمه|قدرها|جنيه|جنيها|مصري|ج\.م|ريال|دولار)(?:\s|$)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return { amount: Math.round(val * 100) / 100, cleanedWithoutAmount: cleaned };
  }

  for (const [rx, val] of specialPhrases) {
    const m = norm.match(rx);
    if (m) {
      // Check if followed by "و خمسميه" / "و ميتين" etc. unless already "ونص"
      let total = val;
      let cleaned = norm.replace(m[0], ' ');
      const extraMatch = cleaned.match(/^(?:و\s*)?(ميتين|مائتين|تلتميه|ربعميه|خمسميه|ستميه|سبعميه|تمنميه|تسعميه|ميه|مائه|خمسين|عشرين|تلاتين|اربعين|ستين|سبعين|تمانين|تسعين)\b/);
      if (extraMatch && WORD_VALUES[extraMatch[1]]) {
        total += WORD_VALUES[extraMatch[1]];
        cleaned = cleaned.replace(extraMatch[0], ' ');
      }
      cleaned = cleaned
        .replace(/(?:^|\s)(?:بمبلغ|مبلغ|بقيمه|قيمه|قدرها|جنيه|جنيها|مصري|ج\.م|ريال|دولار)(?:\s|$)/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return { amount: total, cleanedWithoutAmount: cleaned };
    }
  }

  // 3. General spoken Arabic number sequence (e.g., "خمس الاف و خمسميه", "الفين", "ميتين وخمسين")
  const tokens = norm.split(/\s+/);
  let total = 0;
  let currentGroup = 0;
  let matchedIndices = new Set<number>();
  let inNumberRun = false;

  for (let i = 0; i < tokens.length; i++) {
    let rawTok = tokens[i];
    // Strip leading conjunction 'و' or preposition 'ب' if attached to number word
    let tok = rawTok;
    if (tok.startsWith('و') && tok.length > 2) {
      const candidate = tok.slice(1);
      if (WORD_VALUES[candidate] || candidate === 'الف' || candidate === 'الفين' || candidate === 'الاف' || candidate === 'نص' || candidate === 'نصف') {
        tok = candidate;
      }
    }
    if (tok.startsWith('ب') && tok.length > 2) {
      const candidate = tok.slice(1);
      if (WORD_VALUES[candidate] || candidate === 'الف' || candidate === 'الفين') {
        tok = candidate;
      }
    }

    if (tok === 'و' && inNumberRun) {
      matchedIndices.add(i);
      continue;
    }

    if (tok === 'الفين') {
      total += 2000;
      matchedIndices.add(i);
      inNumberRun = true;
    } else if (tok === 'الف' || tok === 'الاف') {
      total += (currentGroup || 1) * 1000;
      currentGroup = 0;
      matchedIndices.add(i);
      inNumberRun = true;
    } else if (tok === 'مليون') {
      total += (currentGroup || 1) * 1000000;
      currentGroup = 0;
      matchedIndices.add(i);
      inNumberRun = true;
    } else if ((tok === 'نص' || tok === 'نصف') && inNumberRun) {
      if (total >= 1000 && currentGroup === 0) total += 500;
      else currentGroup += 0.5;
      matchedIndices.add(i);
    } else if (WORD_VALUES[tok] !== undefined) {
      currentGroup += WORD_VALUES[tok];
      matchedIndices.add(i);
      inNumberRun = true;
    } else if (inNumberRun) {
      // Stop at first non-number token (unless currency word)
      if (['جنيه', 'جنيها', 'مصري', 'ريال', 'دولار'].includes(tok)) {
        matchedIndices.add(i);
      }
      break;
    }
  }

  total += currentGroup;
  if (total > 0) {
    const remainingTokens = tokens.filter((_, idx) => !matchedIndices.has(idx));
    const cleaned = remainingTokens
      .join(' ')
      .replace(/(?:^|\s)(?:بمبلغ|مبلغ|بقيمه|قيمه|قدرها|جنيه|جنيها|مصري|ج\.م|ريال|دولار)(?:\s|$)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return { amount: total, cleanedWithoutAmount: cleaned };
  }

  return { amount: 0, cleanedWithoutAmount: norm };
}

function detectCategory(normText: string, txType: MasroufiTransactionType): MasroufiCategory {
  if (/بنزين|سولار|مواصلات|تاكسي|اوبر|كريم|انتقالات|سفر|طريق|كارته|ركنه|جراج|سياره|عربيه/.test(normText)) {
    return 'transport';
  }
  if (/صيانه|تصليح|قطع غيار|سباكه|كهرباء|فني|ميكانيكي/.test(normText)) {
    return 'maintenance';
  }
  if (/ضيافه|غداء|عشاء|فطار|قهوه|شاي|مياه|مطعم|بوفيه|استقبال/.test(normText)) {
    return 'hospitality';
  }
  if (/رسوم|تصريح|تراخيص|ترخيص|دمغه|ضرائب|ضرايب|شهر عقاري|محكمه|حكومي|اوراق رسميه|تامينات/.test(normText)) {
    return 'official';
  }
  if (/عياده|طبي|ادويه|دواء|مستلزمات طبيه|مريض|معمل|اشعه/.test(normText)) {
    return 'clinic';
  }
  if (/شراء|مشتريات|مستلزمات|ادوات|قرطاسيه|طباعه|ورق|احبار|خامات/.test(normText)) {
    return 'supplies';
  }
  if (/مهمه|تكليف/.test(normText)) {
    return 'task';
  }
  if (txType === 'custody_in' || txType === 'topup' || /مشروع|عمليه|موقع|فرع/.test(normText)) {
    return 'project';
  }
  return 'other';
}

function findBestMatch<T extends { id: string; title: string }>(
  targetText: string,
  candidates: T[]
): T | undefined {
  if (!targetText || candidates.length === 0) return undefined;
  const normTarget = normalizeMasroufiArabic(targetText)
    .replace(/^(?:مشروع|مهمه|عهده|عمل|شغل)\s+/, '')
    .trim();
  if (!normTarget || normTarget.length < 2) return undefined;

  let best: T | undefined;
  let bestScore = 0;

  for (const item of candidates) {
    const normTitle = normalizeMasroufiArabic(item.title)
      .replace(/^(?:مشروع|مهمه|عهده|عمل|شغل)\s+/, '')
      .trim();
    if (!normTitle) continue;

    if (normTitle === normTarget) {
      return item;
    }
    if (normTitle.includes(normTarget) || normTarget.includes(normTitle)) {
      const score = Math.min(normTitle.length, normTarget.length) / Math.max(normTitle.length, normTarget.length) + 0.5;
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
      continue;
    }

    // Token overlap
    const targetWords = normTarget.split(/\s+/).filter((w) => w.length > 2);
    const titleWords = new Set(normTitle.split(/\s+/).filter((w) => w.length > 2));
    if (targetWords.length > 0 && titleWords.size > 0) {
      const shared = targetWords.filter((w) => titleWords.has(w)).length;
      const ratio = shared / Math.max(targetWords.length, 1);
      if (ratio >= 0.5 && ratio > bestScore) {
        bestScore = ratio;
        best = item;
      }
    }
  }

  return best;
}

/**
 * Parses natural Egyptian/MSA voice commands for "مصروفي" (Custodies & Expenses):
 * Examples:
 * - "أنا أخدت 1000 جنيه لمشروع الضبعة" -> custody_in, 1000, project: "مشروع الضبعة"
 * - "اخدت الفين لمهمة صيانة السيارات" -> custody_in, 2000, project: "مهمة صيانة السيارات"
 * - "صرفت 250 مواصلات لمشروع الضبعة" -> expense, 250, title: "مواصلات", project: "مشروع الضبعة"
 * - "دفعت 400 بنزين من عهدة الضبعة" -> expense, 400, title: "بنزين", linked to custody "الضبعة"
 * - "رديت 300 باقي عهدة الضبعة" -> return_settlement, 300
 */
export function parseMasroufiVoiceCommand(
  transcript: string,
  activeCustodies: CustodyRecord[] = [],
  existingTasks: Task[] = []
): ParsedMasroufiVoiceCommand {
  const today = new Date();
  const targetDate = new Date(today);
  const normFull = normalizeMasroufiArabic(transcript);

  // Date detection ("امبارح" / "أمس" / "اول امبارح")
  if (/اول\s+امبارح|قبل\s+امس/.test(normFull)) {
    targetDate.setDate(targetDate.getDate() - 2);
  } else if (/امبارح|امس/.test(normFull)) {
    targetDate.setDate(targetDate.getDate() - 1);
  }
  const yyyy = targetDate.getFullYear();
  const mm = String(targetDate.getMonth() + 1).padStart(2, '0');
  const dd = String(targetDate.getDate()).padStart(2, '0');
  const dateStr = `${yyyy}-${mm}-${dd}`;

  // 1. Detect transaction type
  let txType: MasroufiTransactionType = 'custody_in';

  const isReturn = /(?:^|\s)(?:رديت|رجعت|سلمت\s+باقي|سويت|تسويه|قفلت\s+عهده|توريد\s+متبقي)(?:\s|$)/.test(normFull);
  const isTopup = /(?:^|\s)(?:زودت\s+عهده|تغذيه\s+عهده|اضافه\s+علي\s+عهده|اخدت\s+كمان|استلمت\s+كمان)(?:\s|$)/.test(normFull);
  const isExpense =
    /(?:^|\s)(?:صرفت|صرفنا|دفعت|دفعنا|اشتريت|اشترينا|جبت|جبنا|حاسبت|كلفني|كلفتنا|مصروف|منصرف|طلعنا|طلعت|اديت|سددت)(?:\s|$)/.test(
      normFull
    );
  const isCustodyIn =
    /(?:^|\s)(?:اخدت|اخذت|خدت|استلمت|قبضت|معايا\s+عهده|عهده\s+جديده|نزلي|نزل\s+لي|ادوني|سحبت\s+عهده|عهده)(?:\s|$)/.test(
      normFull
    );

  if (isReturn) {
    txType = 'return_settlement';
  } else if (isTopup) {
    txType = 'topup';
  } else if (isExpense && !/^عهده\s/.test(normFull)) {
    txType = 'expense';
  } else if (isCustodyIn) {
    txType = 'custody_in';
  } else {
    // Default heuristic: if mentions "لمشروع" / "لمهمة" / "عهدة" -> custody_in, else expense
    txType = /لمشروع|لمهمه|عهده/.test(normFull) ? 'custody_in' : 'expense';
  }

  // 2. Extract amount
  const { amount, cleanedWithoutAmount } = extractSpokenArabicAmount(transcript);

  // 3. Clean filler words & extract Project/Task/Custody target + Item title + Source
  let working = cleanedWithoutAmount
    .replace(/^(?:يا\s+دكتور(?:\s+عبد\s+العزيز)?\s*)/, '')
    .replace(/(?:^|\s)(?:انا|احنا|دلوقتي|النهارده|اليوم|امبارح|امس|اول\s+امبارح|لو\s+سمحت|سجل|ضيف|اضف|عندي)(?:\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip leading action verbs
  working = working
    .replace(
      /^(?:اخدت\s+كمان|استلمت\s+كمان|اخدت|اخذت|خدت|استلمت|قبضت|صرفت|صرفنا|دفعت|دفعنا|اشتريت|اشترينا|جبت|جبنا|حاسبت|سددت|رديت|رجعت|سويت|تسويه|تغذيه\s+عهده|زودت\s+عهده)\s*/,
      ''
    )
    .replace(/^(?:فلوس\s+عهده|مبلغ\s+عهده|عهده\s+مبلغ|عهده|فلوس|مبلغ|مصروف)\s*/, '')
    .trim();

  // Extract optional source ("من الإدارة" / "من الأستاذ أحمد" for custody_in)
  let source: string | undefined;
  if (txType === 'custody_in' || txType === 'topup') {
    const srcMatch = working.match(/(?:^|\s)من\s+([^،,]+?)(?=\s+(?:عشان|علشان|لمشروع|لمهمه|بخصوص|لـ|لشراء|لعمل)|$)/);
    if (srcMatch && srcMatch[1] && !/عهده/.test(srcMatch[1])) {
      source = srcMatch[1].trim();
      working = working.replace(srcMatch[0], ' ').replace(/\s+/g, ' ').trim();
    }
  }

  let projectOrTaskName = '';
  let itemTitle = '';

  if (txType === 'custody_in' || txType === 'topup') {
    // Examples: "لمشروع الضبعه" | "لمهمه مراجعة العقود" | "عشان صيانه السيارات" | "تحت حساب مشروع كذا"
    const purposeMatch = working.match(
      /(?:تحت\s+حساب|عشان|علشان|بخصوص|لصالح|خاصه\s+بـ?|لـ)?\s*((?:مشروع|مهمه|عمليه|اعمال|شغل|ملف)\s+.+|.+)$/
    );
    let rawPurpose = (purposeMatch ? purposeMatch[1] : working)
      .replace(/^(?:لمشروع)\s+/, 'مشروع ')
      .replace(/^(?:لمهمه)\s+/, 'مهمة ')
      .replace(/^(?:لعمليه)\s+/, 'عملية ')
      .replace(/^(?:لعهدة|لعهده)\s+/, '')
      .replace(/^(?:عشان|علشان|بخصوص|لصالح|تحت\s+حساب|علي|على|لـ|ل)\s*/, '')
      .trim();

    if (/^ل[ا-ي]{3,}/.test(rawPurpose) && !rawPurpose.startsWith('لواء') && !rawPurpose.startsWith('لوجو')) {
      rawPurpose = rawPurpose.slice(1);
    }

    projectOrTaskName = rawPurpose || 'عهدة عامة للأعمال';
    itemTitle = txType === 'topup' ? `تغذية عهدة: ${projectOrTaskName}` : `استلام عهدة: ${projectOrTaskName}`;
  } else {
    // Expense or Return Settlement:
    // Examples:
    // - "مواصلات من عهده مشروع الضبعه"
    // - "بنزين لمشروع الضبعه"
    // - "شراء ورق واحبار لمهمه الميزانيه"
    const custodySplit = working.match(
      /^(.*?)\s*(?:من\s+عهده|من\s+حساب|علي\s+عهده|تبع\s+عهده|لمشروع|لمهمه|في\s+مشروع|في\s+مهمه|عشان\s+مشروع|عشان\s+مهمه|لعهده)\s+(.+)$/
    );
    if (custodySplit) {
      itemTitle = custodySplit[1].replace(/^(?:علي|على|في|بـ|قيمة|تمن|ثمن)\s+/, '').trim();
      const rawTarget = custodySplit[2].trim();
      if (/لمشروع|مشروع/.test(custodySplit[0]) && !rawTarget.startsWith('مشروع')) {
        projectOrTaskName = `مشروع ${rawTarget}`;
      } else if (/لمهمه|مهمه/.test(custodySplit[0]) && !rawTarget.startsWith('مهمة') && !rawTarget.startsWith('مهمه')) {
        projectOrTaskName = `مهمة ${rawTarget}`;
      } else {
        projectOrTaskName = rawTarget;
      }
    } else {
      itemTitle = working.replace(/^(?:علي|على|في|عشان|علشان|تمن|ثمن)\s+/, '').trim();
      // Check if any active custody name appears inside `itemTitle`
      for (const c of activeCustodies) {
        const normC = normalizeMasroufiArabic(c.title);
        if (normC.length >= 3 && itemTitle.includes(normC)) {
          projectOrTaskName = c.title;
          break;
        }
      }
    }

    if (!itemTitle) {
      itemTitle =
        txType === 'return_settlement'
          ? `تسوية ورد متبقي ${projectOrTaskName ? `(${projectOrTaskName})` : ''}`.trim()
          : projectOrTaskName
            ? `مصروف ${projectOrTaskName}`
            : 'مصروف عمل';
    }
  }

  // 4. Match against existing active custodies & tasks
  const matchedCustody =
    findBestMatch(projectOrTaskName || itemTitle, activeCustodies) ||
    (txType === 'expense' && !projectOrTaskName && activeCustodies.length === 1 ? activeCustodies[0] : undefined);

  if (matchedCustody && !projectOrTaskName) {
    projectOrTaskName = matchedCustody.title;
  }

  const matchedTask = findBestMatch(
    projectOrTaskName || itemTitle,
    existingTasks.filter((t) => t.status !== 'completed')
  );

  if (!projectOrTaskName && matchedTask) {
    projectOrTaskName = matchedTask.title;
  }

  const category = detectCategory(normFull, txType);
  const isValid = amount > 0;

  let confidenceNote = '';
  if (!isValid) {
    confidenceNote = 'لم يتم التقاط المبلغ — قل مثلاً: «أنا أخدت 1000 لمشروع كذا» أو «صرفت 250 مواصلات»';
  } else if (txType === 'custody_in') {
    confidenceNote = `سيتم فتح عهدة جديدة بمبلغ ${amount.toLocaleString('en-US')} ج.م لـ «${projectOrTaskName}»`;
  } else if (txType === 'topup') {
    confidenceNote = matchedCustody
      ? `سيتم تغذية عهدة «${matchedCustody.title}» بمبلغ ${amount.toLocaleString('en-US')} ج.م`
      : `سيتم إضافة عهدة بمبلغ ${amount.toLocaleString('en-US')} ج.م لـ «${projectOrTaskName}»`;
  } else if (txType === 'return_settlement') {
    confidenceNote = `سيتم تسجيل تسوية/رد مبلغ ${amount.toLocaleString('en-US')} ج.م`;
  } else {
    confidenceNote = matchedCustody
      ? `سيتم خصم مصروف ${amount.toLocaleString('en-US')} ج.م (${itemTitle}) من عهدة «${matchedCustody.title}»`
      : `سيتم تسجيل مصروف ${amount.toLocaleString('en-US')} ج.م (${itemTitle})`;
  }

  return {
    type: txType,
    amount,
    title: itemTitle,
    projectOrTaskName: projectOrTaskName || 'عام',
    category,
    matchedCustodyId: matchedCustody?.id,
    matchedTaskId: matchedTask?.id || matchedCustody?.linkedTaskId,
    source,
    date: dateStr,
    rawTranscript: transcript.trim(),
    isValid,
    confidenceNote,
  };
}
