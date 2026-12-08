import type { VercelRequest, VercelResponse } from '@vercel/node';
import { put, head } from '@vercel/blob';

const STATE_PATH = 'dr-abdelaziz/state.json';
const GITHUB_REPO = 'jerrypc699/smart-reminder-system';
const GITHUB_BRANCH = 'sync-data';
const GITHUB_FILE = 'cloud-state.json';

// In-memory cache across serverless warm lambdas
declare global {
  var __drAbdelazizState: any;
}

const SEED_EMPLOYEES = [
  {
    id: 'emp-1',
    name: 'م. أحمد الشافعي',
    role: 'مساعد تنفيذي وتقني',
    department: 'المكتب التنفيذي والتقنية',
    phone: '01001234567',
    whatsappPhone: '201001234567',
    email: 'ahmed@smartreminder.clinic',
    notes: 'مسؤول الأنظمة التقنية وجداول الاجتماعات والتقارير التنفيذية.',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'emp-2',
    name: 'د. سارة عادل',
    role: 'منسقة العيادة والملفات الطبية',
    department: 'العيادة الطبية',
    phone: '01123456789',
    whatsappPhone: '201123456789',
    email: 'sara@smartreminder.clinic',
    notes: 'مسؤولة تنسيق مواعيد الكشوفات، ملفات المرضى، ونتائج الفحوصات.',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'emp-3',
    name: 'أ. محمود إبراهيم',
    role: 'سكرتارية ومتابعة المرضى',
    department: 'خدمة العملاء والاستقبال',
    phone: '01234567890',
    whatsappPhone: '201234567890',
    email: 'mahmoud@smartreminder.clinic',
    notes: 'متابعة استفسارات المرضى والاتصالات وتجهيز الوصفات والملفات.',
    createdAt: new Date().toISOString(),
  },
];

const SEED_TASKS = [
  {
    id: 'task-1',
    title: 'مراجعة التقرير الطبي والأسبوعي',
    description: 'تدقيق مؤشرات الأداء ومراجعة الأرقام النهائية قبل الاجتماع الدوري',
    category: 'work',
    priority: 'high',
    employeeId: 'emp-1',
    dueDate: new Date().toISOString().split('T')[0],
    dueTime: '11:00',
    reminderMinutesBefore: 10,
    voiceMessage: 'يا دكتور عبد العزيز، تنبيه مهم: يرجى مراجعة التقرير وتدقيق الأرقام قبل الاجتماع.',
    status: 'pending',
    repeat: 'none',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'task-2',
    title: 'اجتماع تنسيق فريق العمل عبر زووم',
    description: 'مناقشة خطة تسليم مهام المرحلة الثانية وتوزيع الأدوار',
    category: 'meeting',
    priority: 'urgent',
    employeeId: 'emp-2',
    dueDate: new Date().toISOString().split('T')[0],
    dueTime: '14:30',
    reminderMinutesBefore: 15,
    voiceMessage: 'يا دكتور عبد العزيز، تذكير عاجل: موعد اجتماع فريق العمل يبدأ بعد قليل، يرجى الاستعداد والانضمام.',
    status: 'pending',
    repeat: 'none',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'task-3',
    title: 'استراحة وتجديد النشاط وشرب الماء',
    description: 'تمارين تمدد خفيفة وإراحة العينين من شاشات الحاسوب',
    category: 'health',
    priority: 'low',
    employeeId: 'emp-3',
    dueDate: new Date().toISOString().split('T')[0],
    dueTime: '16:00',
    reminderMinutesBefore: 0,
    voiceMessage: 'يا دكتور عبد العزيز، حان وقت استراحة صحية قصيرة، تذكر شرب كوب ماء والابتعاد عن الشاشة قليلاً.',
    status: 'pending',
    repeat: 'daily',
    createdAt: new Date().toISOString(),
  },
];

/**
 * Read state from GitHub sync-data branch
 */
async function readGitHubState<T = any>(): Promise<T | null> {
  const token = process.env.SYNC_GITHUB_TOKEN;
  if (!token) return null;
  try {
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/contents/${GITHUB_FILE}?ref=${GITHUB_BRANCH}&t=${Date.now()}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'User-Agent': 'DrAbdelaziz-SmartReminder-Sync',
          Accept: 'application/vnd.github.v3+json',
        },
        cache: 'no-store',
      }
    );
    if (!res.ok) return null;
    const json = await res.json();
    if (!json.content) return null;
    const content = Buffer.from(json.content, 'base64').toString('utf-8');
    return JSON.parse(content) as T;
  } catch (e) {
    console.warn('readGitHubState warning:', e);
    return null;
  }
}

/**
 * Write state to GitHub sync-data branch with conflict retry
 */
async function writeGitHubState(data: any): Promise<boolean> {
  const token = process.env.SYNC_GITHUB_TOKEN;
  if (!token) return false;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      let sha: string | undefined;
      const checkRes = await fetch(
        `https://api.github.com/repos/${GITHUB_REPO}/contents/${GITHUB_FILE}?ref=${GITHUB_BRANCH}&t=${Date.now()}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'User-Agent': 'DrAbdelaziz-SmartReminder-Sync',
            Accept: 'application/vnd.github.v3+json',
          },
          cache: 'no-store',
        }
      );
      if (checkRes.ok) {
        const checkJson = await checkRes.json();
        sha = checkJson.sha;
      }

      const content = Buffer.from(JSON.stringify(data, null, 2), 'utf-8').toString('base64');
      const putRes = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/contents/${GITHUB_FILE}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'User-Agent': 'DrAbdelaziz-SmartReminder-Sync',
          Accept: 'application/vnd.github.v3+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: `chore: sync state update ${new Date().toISOString()}`,
          content,
          branch: GITHUB_BRANCH,
          ...(sha ? { sha } : {}),
        }),
      });

      if (putRes.ok) return true;
      if (putRes.status === 409 && attempt === 0) {
        // SHA conflict between concurrent pushes, retry once with fresh SHA
        continue;
      }
    } catch (e) {
      console.warn('writeGitHubState attempt warning:', e);
    }
  }
  return false;
}

/**
 * Fallback: Read state from Vercel Blob
 */
async function readBlobJson<T = any>(path: string): Promise<T | null> {
  try {
    const meta = await head(path);
    if (!meta || !meta.url) return null;
    const fetchUrl = `${meta.url}?t=${Date.now()}`;
    const cloudRes = await fetch(fetchUrl, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (cloudRes.ok) {
      return (await cloudRes.json()) as T;
    }
  } catch (e) {
    // ignore
  }
  return null;
}

/**
 * Merge two lists by item ID so mobile and PC never overwrite each other's tasks
 */
function mergeItemsById<T extends { id: string }>(
  existingList: T[] = [],
  incomingList: T[] = [],
  deletedIds: string[] = []
): T[] {
  const deletedSet = new Set(deletedIds || []);
  const map = new Map<string, T>();

  // 1. Load existing items (filtering out any explicitly deleted ones)
  if (Array.isArray(existingList)) {
    for (const item of existingList) {
      if (item && item.id && !deletedSet.has(item.id)) {
        map.set(item.id, item);
      }
    }
  }

  // 2. Overlay incoming items (updating existing or inserting new)
  if (Array.isArray(incomingList)) {
    for (const item of incomingList) {
      if (item && item.id && !deletedSet.has(item.id)) {
        const prev = map.get(item.id);
        map.set(item.id, prev ? { ...prev, ...item } : item);
      }
    }
  }

  return Array.from(map.values());
}

function getEffectiveFieldTs(
  fieldMap: Record<string, number>,
  dayTs: number,
  clearTs: number,
  fieldKey: string,
  isNonDefault: boolean
): number {
  const explicit = Number(fieldMap && fieldMap[fieldKey]) || 0;
  const base = Math.max(explicit, clearTs);
  if (base > 0) return base;
  return isNonDefault ? Math.max(1, dayTs) : 0;
}

function mergeDailyDayRecord(existingRaw: any, incomingRaw: any, dateKey: string): any {
  if (!existingRaw && !incomingRaw) return null;
  if (!existingRaw) return incomingRaw;
  if (!incomingRaw) return existingRaw;

  const a = existingRaw;
  const b = incomingRaw;
  const fa: Record<string, number> = a.fieldUpdatedAt && typeof a.fieldUpdatedAt === 'object' ? a.fieldUpdatedAt : {};
  const fb: Record<string, number> = b.fieldUpdatedAt && typeof b.fieldUpdatedAt === 'object' ? b.fieldUpdatedAt : {};
  const dayTsA = Date.parse(a.updatedAt || '') || 0;
  const dayTsB = Date.parse(b.updatedAt || '') || 0;
  const clearA = Number(a.clearedAt) || 0;
  const clearB = Number(b.clearedAt) || 0;

  const pick = <T>(key: string, valA: T, valB: T, nonDefA: boolean, nonDefB: boolean): T => {
    const tsA = getEffectiveFieldTs(fa, dayTsA, clearA, key, nonDefA);
    const tsB = getEffectiveFieldTs(fb, dayTsB, clearB, key, nonDefB);
    if (tsA > tsB) return valA;
    if (tsB > tsA) return valB;
    return valB !== undefined ? valB : valA;
  };

  const defaultPrayers: Record<string, number> = { fajr: 0, duha: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0, qiyam: 0, witr: 0, sunan: 0 };
  const mergedPrayers: Record<string, number> = { ...defaultPrayers };
  const prayerKeys = new Set([...Object.keys(defaultPrayers), ...Object.keys(a.prayers || {}), ...Object.keys(b.prayers || {})]);
  prayerKeys.forEach((k) => {
    const vA = Number(a.prayers?.[k]) || 0;
    const vB = Number(b.prayers?.[k]) || 0;
    mergedPrayers[k] = pick(`prayer:${k}`, vA, vB, vA > 0, vB > 0);
  });

  const defaultAdhkar: Record<string, boolean> = { sabah: false, masaa: false, nawm: false, dua: false };
  const mergedAdhkar: Record<string, boolean> = { ...defaultAdhkar };
  const adhkarKeys = new Set([...Object.keys(defaultAdhkar), ...Object.keys(a.adhkar || {}), ...Object.keys(b.adhkar || {})]);
  adhkarKeys.forEach((k) => {
    const vA = Boolean(a.adhkar?.[k]);
    const vB = Boolean(b.adhkar?.[k]);
    mergedAdhkar[k] = pick(`adhkar:${k}`, vA, vB, vA, vB);
  });

  const quran = pick('quran', Number(a.quran) || 0, Number(b.quran) || 0, (Number(a.quran) || 0) > 0, (Number(b.quran) || 0) > 0);
  const sport = pick('sport', Number(a.sport) || 0, Number(b.sport) || 0, (Number(a.sport) || 0) > 0, (Number(b.sport) || 0) > 0);
  const study = pick('study', Number(a.study) || 0, Number(b.study) || 0, (Number(a.study) || 0) > 0, (Number(b.study) || 0) > 0);
  const sleep = pick('sleep', Number(a.sleep) || 0, Number(b.sleep) || 0, (Number(a.sleep) || 0) > 0, (Number(b.sleep) || 0) > 0);
  const water = pick('water', Number(a.water) || 0, Number(b.water) || 0, (Number(a.water) || 0) > 0, (Number(b.water) || 0) > 0);
  const food = pick('food', Boolean(a.food), Boolean(b.food), Boolean(a.food), Boolean(b.food));
  const wA = typeof a.weight === 'string' ? a.weight : '';
  const wB = typeof b.weight === 'string' ? b.weight : '';
  const weight = pick('weight', wA, wB, wA.trim().length > 0, wB.trim().length > 0);

  const notes = {
    good: pick('note:good', a.notes?.good || '', b.notes?.good || '', Boolean(a.notes?.good?.trim()), Boolean(b.notes?.good?.trim())),
    block: pick('note:block', a.notes?.block || '', b.notes?.block || '', Boolean(a.notes?.block?.trim()), Boolean(b.notes?.block?.trim())),
    tomorrow: pick('note:tomorrow', a.notes?.tomorrow || '', b.notes?.tomorrow || '', Boolean(a.notes?.tomorrow?.trim()), Boolean(b.notes?.tomorrow?.trim())),
  };

  const customValues: Record<string, number> = {};
  new Set([...Object.keys(a.customValues || {}), ...Object.keys(b.customValues || {})]).forEach((k) => {
    const vA = Number(a.customValues?.[k]) || 0;
    const vB = Number(b.customValues?.[k]) || 0;
    customValues[k] = pick(`customVal:${k}`, vA, vB, vA > 0, vB > 0);
  });

  const customNotes: Record<string, string> = {};
  new Set([...Object.keys(a.customNotes || {}), ...Object.keys(b.customNotes || {})]).forEach((k) => {
    const vA = a.customNotes?.[k] || '';
    const vB = b.customNotes?.[k] || '';
    customNotes[k] = pick(`customNote:${k}`, vA, vB, vA.trim().length > 0, vB.trim().length > 0);
  });

  const habitSubTaskCompletions: Record<string, Record<string, boolean>> = {};
  new Set([...Object.keys(a.habitSubTaskCompletions || {}), ...Object.keys(b.habitSubTaskCompletions || {})]).forEach((hKey) => {
    const mapA = a.habitSubTaskCompletions?.[hKey] || {};
    const mapB = b.habitSubTaskCompletions?.[hKey] || {};
    const mergedSub: Record<string, boolean> = {};
    new Set([...Object.keys(mapA), ...Object.keys(mapB)]).forEach((sId) => {
      const vA = Boolean(mapA[sId]);
      const vB = Boolean(mapB[sId]);
      mergedSub[sId] = pick(`sub:${hKey}:${sId}`, vA, vB, vA, vB);
    });
    habitSubTaskCompletions[hKey] = mergedSub;
  });

  const listA: string[] = Array.isArray(a.dismissedTaskIds) ? a.dismissedTaskIds : [];
  const listB: string[] = Array.isArray(b.dismissedTaskIds) ? b.dismissedTaskIds : [];
  const mergedDismissed =
    clearA > dayTsB ? [...listA] : clearB > dayTsA ? [...listB] : Array.from(new Set([...listA, ...listB]));
  const dismissedSet = new Set(mergedDismissed);

  const taskMap = new Map<string, any>();
  const getTaskKey = (t: any, idx: number) => t?.sourceTaskId || t?.id || `dt_${dateKey}_${idx}`;
  (Array.isArray(a.tasks) ? a.tasks : []).forEach((t: any, idx: number) => {
    if (!t) return;
    const tk = getTaskKey(t, idx);
    if (!dismissedSet.has(tk) && (!t.id || !dismissedSet.has(t.id))) taskMap.set(tk, t);
  });
  (Array.isArray(b.tasks) ? b.tasks : []).forEach((t: any, idx: number) => {
    if (!t) return;
    const tk = getTaskKey(t, idx);
    if (dismissedSet.has(tk) || (t.id && dismissedSet.has(t.id))) return;
    const prev = taskMap.get(tk);
    if (!prev) {
      const tsTaskB = Number(fb[`task:${tk}`]) || (t.sourceTaskId ? 1 : dayTsB);
      if (clearA > 0 && tsTaskB > 0 && clearA > tsTaskB && !t.sourceTaskId) return;
      taskMap.set(tk, t);
    } else {
      taskMap.set(tk, pick(`task:${tk}`, prev, t, Boolean(prev.d), Boolean(t.d)));
    }
  });

  const mergedFieldUpdatedAt: Record<string, number> = {};
  new Set([...Object.keys(fa), ...Object.keys(fb)]).forEach((k) => {
    const maxTs = Math.max(Number(fa[k]) || 0, Number(fb[k]) || 0);
    if (maxTs > 0) mergedFieldUpdatedAt[k] = maxTs;
  });

  const mergedClearedAt = Math.max(clearA, clearB) || undefined;
  const maxDayTs = Math.max(dayTsA, dayTsB, mergedClearedAt || 0);
  const mergedUpdatedAt =
    maxDayTs > 0
      ? dayTsA >= dayTsB && a.updatedAt
        ? a.updatedAt
        : b.updatedAt || new Date(maxDayTs).toISOString()
      : undefined;

  return {
    ...a,
    ...b,
    date: dateKey,
    prayers: mergedPrayers,
    adhkar: mergedAdhkar,
    quran,
    sport,
    study,
    sleep,
    water,
    food,
    weight,
    tasks: Array.from(taskMap.values()),
    dismissedTaskIds: mergedDismissed,
    notes,
    customValues,
    customNotes,
    habitSubTaskCompletions,
    ...(mergedUpdatedAt ? { updatedAt: mergedUpdatedAt } : {}),
    ...(mergedClearedAt ? { clearedAt: mergedClearedAt } : {}),
    fieldUpdatedAt: mergedFieldUpdatedAt,
  };
}

function mergeDailyDaysMap(existingDays: Record<string, any> = {}, incomingDays: Record<string, any> = {}) {
  const out: Record<string, any> = {};
  const allKeys = new Set([...Object.keys(existingDays || {}), ...Object.keys(incomingDays || {})]);
  allKeys.forEach((dateKey) => {
    out[dateKey] = mergeDailyDayRecord(existingDays?.[dateKey], incomingDays?.[dateKey], dateKey);
  });
  return out;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Global CORS headers allowing all origins, methods, and request headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Expose-Headers', '*');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    if (req.method === 'GET') {
      let data: any = (await readGitHubState()) || (await readBlobJson<any>(STATE_PATH)) || globalThis.__drAbdelazizState || null;
      const forceSeed = req.query.seed === '1' || req.query.seed === 'true';

      const tombstones = data?.tombstones || {
        taskIds: [],
        employeeIds: [],
        scheduledIds: [],
        habitIds: [],
        mediaIds: [],
      };
      const hasTombstones = (tombstones.taskIds?.length || 0) > 0 || (tombstones.employeeIds?.length || 0) > 0 || (tombstones.mediaIds?.length || 0) > 0;

      if ((!data && !hasTombstones) || forceSeed) {
        data = {
          tombstones: { taskIds: [], employeeIds: [], scheduledIds: [], habitIds: [], mediaIds: [] },
          tasks: SEED_TASKS,
          employees: SEED_EMPLOYEES,
          scheduledMedia: [],
          mediaLibrary: [],
          whatsappSettings: {},
          dailySystem: null,
          athkar: null,
          updatedAt: new Date().toISOString(),
          seeded: true,
        };

        // Cache in memory
        globalThis.__drAbdelazizState = data;

        // Persist seed to GitHub
        await writeGitHubState(data).catch(() => {});

        // Try persist to blob if available
        try {
          await put(STATE_PATH, JSON.stringify(data), {
            access: 'public',
            addRandomSuffix: false,
            allowOverwrite: true,
          });
        } catch (saveErr) {
          // ignore blob limits
        }
      } else if (data) {
        // Filter out any tombstoned deletions before returning to client
        const taskTombSet = new Set<string>(tombstones.taskIds || []);
        const empTombSet = new Set<string>(tombstones.employeeIds || []);
        const schedTombSet = new Set<string>(tombstones.scheduledIds || []);
        const habitTombSet = new Set<string>(tombstones.habitIds || []);
        const mediaTombSet = new Set<string>(tombstones.mediaIds || []);

        if (Array.isArray(data.tasks)) {
          data.tasks = data.tasks.filter((t: any) => t && t.id && !taskTombSet.has(t.id));
        }
        if (Array.isArray(data.employees)) {
          data.employees = data.employees.filter((e: any) => e && e.id && !empTombSet.has(e.id));
        }
        if (Array.isArray(data.scheduledMedia)) {
          data.scheduledMedia = data.scheduledMedia.filter((s: any) => s && s.id && !schedTombSet.has(s.id));
        }
        if (Array.isArray(data.mediaLibrary)) {
          data.mediaLibrary = data.mediaLibrary.filter((m: any) => m && m.id && !mediaTombSet.has(m.id));
        }
        if (data.dailySystem?.settings) {
          if (Array.isArray(data.dailySystem.settings.customHabits)) {
            data.dailySystem.settings.customHabits = data.dailySystem.settings.customHabits.filter(
              (h: any) => h && h.id && !habitTombSet.has(h.id)
            );
          }
          if (Array.isArray(data.dailySystem.settings.customPrayers)) {
            data.dailySystem.settings.customPrayers = data.dailySystem.settings.customPrayers.filter(
              (p: any) => p && p.id && !habitTombSet.has(p.id)
            );
          }
          if (Array.isArray(data.dailySystem.settings.customAdhkar)) {
            data.dailySystem.settings.customAdhkar = data.dailySystem.settings.customAdhkar.filter(
              (a: any) => a && a.id && !habitTombSet.has(a.id)
            );
          }
        }
        if (data.athkar && Array.isArray(data.athkar.athkarVideos) && Array.isArray(data.athkar.deletedAthkarVideoIds)) {
          const athkarVideoTomb = new Set<string>(data.athkar.deletedAthkarVideoIds);
          data.athkar.athkarVideos = data.athkar.athkarVideos.filter((v: any) => v && v.id && !athkarVideoTomb.has(v.id));
        }
      }

      return res.status(200).json(data);
    }

    if (req.method === 'POST') {
      const rawBody = req.body;
      const body = typeof rawBody === 'string' ? JSON.parse(rawBody) : (rawBody || {});

      // Fetch existing cloud state (GitHub first, fallback Blob, fallback Memory)
      const existingData: any =
        (await readGitHubState()) ||
        (await readBlobJson<any>(STATE_PATH)) ||
        globalThis.__drAbdelazizState ||
        {};

      const existingTombstones = existingData.tombstones || {
        taskIds: [],
        employeeIds: [],
        scheduledIds: [],
        habitIds: [],
        mediaIds: [],
      };

      const incomingDeletedTasks: string[] = Array.isArray(body.deletedTaskIds) ? body.deletedTaskIds : [];
      const incomingDeletedEmployees: string[] = Array.isArray(body.deletedEmployeeIds) ? body.deletedEmployeeIds : [];
      const incomingDeletedScheduled: string[] = Array.isArray(body.deletedScheduledIds) ? body.deletedScheduledIds : [];
      const incomingDeletedHabits: string[] = Array.isArray(body.deletedHabitIds) ? body.deletedHabitIds : [];
      const incomingDeletedMedia: string[] = Array.isArray(body.deletedMediaIds) ? body.deletedMediaIds : [];

      const allDeletedTasks = Array.from(new Set([...(existingTombstones.taskIds || []), ...incomingDeletedTasks]));
      const allDeletedEmployees = Array.from(new Set([...(existingTombstones.employeeIds || []), ...incomingDeletedEmployees]));
      const allDeletedScheduled = Array.from(new Set([...(existingTombstones.scheduledIds || []), ...incomingDeletedScheduled]));
      const allDeletedHabits = Array.from(new Set([...(existingTombstones.habitIds || []), ...incomingDeletedHabits]));
      const allDeletedMedia = Array.from(new Set([...(existingTombstones.mediaIds || []), ...incomingDeletedMedia]));

      const updatedTombstones = {
        taskIds: allDeletedTasks,
        employeeIds: allDeletedEmployees,
        scheduledIds: allDeletedScheduled,
        habitIds: allDeletedHabits,
        mediaIds: allDeletedMedia,
      };

      // Smart Merge by ID: Merges local tasks with existing cloud tasks, ALWAYS filtering against all tombstones
      let mergedTasks: any[] = [];
      if (body.forceWipe) {
        mergedTasks = [];
      } else if (Array.isArray(body.tasks)) {
        mergedTasks = mergeItemsById(existingData.tasks || [], body.tasks, allDeletedTasks);
      } else {
        mergedTasks = (existingData.tasks || []).filter((t: any) => !allDeletedTasks.includes(t.id));
      }

      let mergedEmployees: any[] = [];
      if (body.forceWipe) {
        mergedEmployees = [];
      } else if (Array.isArray(body.employees)) {
        mergedEmployees = mergeItemsById(existingData.employees || [], body.employees, allDeletedEmployees);
      } else {
        mergedEmployees = (existingData.employees || []).filter((e: any) => !allDeletedEmployees.includes(e.id));
      }

      let mergedScheduledMedia: any[] = [];
      if (body.forceWipe) {
        mergedScheduledMedia = [];
      } else if (Array.isArray(body.scheduledMedia)) {
        mergedScheduledMedia = mergeItemsById(existingData.scheduledMedia || [], body.scheduledMedia, allDeletedScheduled);
      } else {
        mergedScheduledMedia = (existingData.scheduledMedia || []).filter((m: any) => !allDeletedScheduled.includes(m.id));
      }

      let mergedMediaLibrary: any[] = [];
      if (body.forceWipe) {
        mergedMediaLibrary = [];
      } else if (Array.isArray(body.mediaLibrary)) {
        mergedMediaLibrary = mergeItemsById(existingData.mediaLibrary || [], body.mediaLibrary, allDeletedMedia);
      } else {
        mergedMediaLibrary = (existingData.mediaLibrary || []).filter((m: any) => !allDeletedMedia.includes(m.id));
      }

      // Smart merge dailySystem so days, custom habits, and voice alert settings are preserved across devices
      let mergedDailySystem = existingData.dailySystem || null;
      if (body.dailySystem) {
        const rawHabits = body.dailySystem.settings?.customHabits ?? existingData.dailySystem?.settings?.customHabits ?? [];
        const rawPrayers = body.dailySystem.settings?.customPrayers ?? existingData.dailySystem?.settings?.customPrayers ?? [];
        const rawAdhkar = body.dailySystem.settings?.customAdhkar ?? existingData.dailySystem?.settings?.customAdhkar ?? [];

        const habitTombSet = new Set(allDeletedHabits);
        const cleanHabits = rawHabits.filter((h: any) => h && h.id && !habitTombSet.has(h.id));
        const cleanPrayers = rawPrayers.filter((p: any) => p && p.id && !habitTombSet.has(p.id));
        const cleanAdhkar = rawAdhkar.filter((a: any) => a && a.id && !habitTombSet.has(a.id));

        if (!mergedDailySystem) {
          mergedDailySystem = {
            ...body.dailySystem,
            settings: {
              ...(body.dailySystem.settings || {}),
              customHabits: cleanHabits,
              customPrayers: cleanPrayers,
              customAdhkar: cleanAdhkar,
            },
          };
        } else {
          mergedDailySystem = {
            ...mergedDailySystem,
            ...body.dailySystem,
            days: mergeDailyDaysMap(mergedDailySystem.days || {}, body.dailySystem.days || {}),
            months: {
              ...(mergedDailySystem.months || {}),
              ...(body.dailySystem.months || {}),
            },
            settings: {
              ...(mergedDailySystem.settings || {}),
              ...(body.dailySystem.settings || {}),
              customHabits: cleanHabits,
              customPrayers: cleanPrayers,
              customAdhkar: cleanAdhkar,
              builtInSchedules: {
                ...(mergedDailySystem.settings?.builtInSchedules || {}),
                ...(body.dailySystem.settings?.builtInSchedules || {}),
              },
              habitSubTasks: {
                ...(mergedDailySystem.settings?.habitSubTasks || {}),
                ...(body.dailySystem.settings?.habitSubTasks || {}),
              },
            },
          };
        }
      }

      const payload = {
        ...existingData,
        ...body,
        tombstones: updatedTombstones,
        tasks: mergedTasks,
        employees: mergedEmployees,
        scheduledMedia: mergedScheduledMedia,
        mediaLibrary: mergedMediaLibrary,
        dailySystem: mergedDailySystem,
        athkar: (() => {
          const prevA = existingData.athkar || null;
          const incA = body.athkar || null;
          if (!prevA && !incA) return null;
          if (body.forceWipe) return null;
          const delAthkarVideos = Array.from(
            new Set<string>([
              ...(Array.isArray(prevA?.deletedAthkarVideoIds) ? prevA.deletedAthkarVideoIds : []),
              ...(Array.isArray(incA?.deletedAthkarVideoIds) ? incA.deletedAthkarVideoIds : []),
            ])
          );
          const mergedHiddenIds = Array.from(
            new Set<string>([
              ...(Array.isArray(prevA?.hiddenAthkarIds) ? prevA.hiddenAthkarIds : []),
              ...(Array.isArray(incA?.hiddenAthkarIds) ? incA.hiddenAthkarIds : []),
            ])
          );
          return {
            ...(prevA || {}),
            ...(incA || {}),
            athkarVideos: mergeItemsById(prevA?.athkarVideos || [], incA?.athkarVideos || [], delAthkarVideos),
            deletedAthkarVideoIds: delAthkarVideos,
            hiddenAthkarIds: mergedHiddenIds,
          };
        })(),
        whatsappSettings: body.whatsappSettings ?? existingData.whatsappSettings ?? null,
        prayerSettings: (() => {
          const exP = existingData.prayerSettings || null;
          const inP = body.prayerSettings || null;
          if (!exP) return inP;
          if (!inP) return exP;
          const exTs = Date.parse(exP.updatedAt || '') || 0;
          const inTs = Date.parse(inP.updatedAt || '') || 0;
          return exTs > inTs ? { ...inP, ...exP } : { ...exP, ...inP };
        })(),
        audioSettings: body.audioSettings ?? existingData.audioSettings ?? null,
        updatedAt: new Date().toISOString(),
      };

      // 1. Update in-memory state
      globalThis.__drAbdelazizState = payload;

      // 2. Persist to GitHub sync-data branch
      const githubSaved = await writeGitHubState(payload);

      // 3. Fallback: try persisting to Vercel Blob (safely caught)
      let blobUrl: string | undefined;
      try {
        const blob = await put(STATE_PATH, JSON.stringify(payload), {
          access: 'public',
          addRandomSuffix: false,
          allowOverwrite: true,
        });
        blobUrl = blob.url;
      } catch (blobErr) {
        // Blob store suspended or quota reached, gracefully ignored
      }

      return res.status(200).json({
        success: true,
        persistedGitHub: githubSaved,
        url: blobUrl,
        updatedAt: payload.updatedAt,
        tasksCount: payload.tasks.length,
        employeesCount: payload.employees.length,
        scheduledCount: payload.scheduledMedia.length,
        data: payload,
      });
    }

    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (error: any) {
    console.error('API Sync Error:', error);
    // If anything fails, return in-memory state with 200 instead of crashing client
    if (globalThis.__drAbdelazizState) {
      return res.status(200).json(globalThis.__drAbdelazizState);
    }
    return res.status(200).json({
      success: false,
      warning: error.message,
      tasks: SEED_TASKS,
      employees: SEED_EMPLOYEES,
      scheduledMedia: [],
      mediaLibrary: [],
      updatedAt: new Date().toISOString(),
    });
  }
}
