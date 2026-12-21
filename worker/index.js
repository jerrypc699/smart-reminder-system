const PAGES_ORIGIN = 'https://jerrypc699.github.io/smart-reminder-system';
const STATE_KEY = 'state:dr-abdelaziz';
const PUSH_KEY = 'push:subscriptions';
const PUBLIC_VAPID_KEY =
  'BOw1BHKZUA1YRgFIf13ZVhMXk-P8OBZvOR2xrlL2Ft7XqE1IrK8zI85Jtf8H-mcuda3WBi8g20RlT60QgAK_Lmo';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Expose-Headers': '*',
};

const MIME_BY_EXT = {
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  txt: 'text/plain; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
  json: 'application/json',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip',
};

let d1SchemaReady = false;

async function ensureD1Schema(env) {
  if (d1SchemaReady || !env.SMART_REMINDER_DB) return;
  await env.SMART_REMINDER_DB.batch([
    env.SMART_REMINDER_DB.prepare(
      'CREATE TABLE IF NOT EXISTS sync_store (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)'
    ),
    env.SMART_REMINDER_DB.prepare(
      'CREATE TABLE IF NOT EXISTS media_meta (media_id TEXT PRIMARY KEY, content_type TEXT NOT NULL, filename TEXT NOT NULL, size INTEGER NOT NULL, created_at TEXT NOT NULL)'
    ),
    env.SMART_REMINDER_DB.prepare(
      'CREATE TABLE IF NOT EXISTS media_chunks (media_id TEXT NOT NULL, chunk_idx INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (media_id, chunk_idx))'
    ),
  ]);
  d1SchemaReady = true;
}

async function readStoreJson(env, key) {
  if (env.SMART_REMINDER_DB) {
    await ensureD1Schema(env);
    const row = await env.SMART_REMINDER_DB.prepare('SELECT value FROM sync_store WHERE key = ?')
      .bind(key)
      .first();
    if (row && row.value) {
      try {
        return JSON.parse(row.value);
      } catch {}
    }
  }
  if (env.SMART_REMINDER_KV) {
    const kvData = await env.SMART_REMINDER_KV.get(key, { type: 'json' });
    if (kvData && env.SMART_REMINDER_DB) {
      await env.SMART_REMINDER_DB.prepare(
        'INSERT OR REPLACE INTO sync_store (key, value, updated_at) VALUES (?, ?, ?)'
      )
        .bind(key, JSON.stringify(kvData), kvData.updatedAt || new Date().toISOString())
        .run()
        .catch(() => {});
    }
    return kvData;
  }
  return null;
}

async function readStoreUpdatedAt(env, key) {
  if (env.SMART_REMINDER_DB) {
    await ensureD1Schema(env);
    const row = await env.SMART_REMINDER_DB.prepare('SELECT updated_at FROM sync_store WHERE key = ?')
      .bind(key)
      .first();
    if (row && row.updated_at) return row.updated_at;
  }
  return null;
}

async function writeStoreJson(env, key, data) {
  const updatedAt = data?.updatedAt || new Date().toISOString();
  const serialized = JSON.stringify(data);
  if (env.SMART_REMINDER_DB) {
    await ensureD1Schema(env);
    await env.SMART_REMINDER_DB.prepare(
      'INSERT OR REPLACE INTO sync_store (key, value, updated_at) VALUES (?, ?, ?)'
    )
      .bind(key, serialized, updatedAt)
      .run();
    return 'cloudflare-d1';
  }
  if (env.SMART_REMINDER_KV) {
    await env.SMART_REMINDER_KV.put(key, serialized);
    return 'cloudflare-kv';
  }
  throw new Error('No storage binding available');
}

function uint8ToBase64(bytes) {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function base64ToUint8(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function getSeedState() {
  const now = new Date().toISOString();
  const today = now.split('T')[0];
  return {
    tombstones: { taskIds: [], employeeIds: [], scheduledIds: [], habitIds: [], mediaIds: [], athkarVideoIds: [], customAthkarIds: [] },
    tasks: [
      {
        id: 'task-1',
        title: 'مراجعة التقرير الطبي والأسبوعي',
        description: 'تدقيق مؤشرات الأداء ومراجعة الأرقام النهائية قبل الاجتماع الدوري',
        category: 'work',
        priority: 'high',
        employeeId: 'emp-1',
        dueDate: today,
        dueTime: '11:00',
        reminderMinutesBefore: 10,
        voiceMessage: 'يا دكتور عبد العزيز، تنبيه مهم: يرجى مراجعة التقرير وتدقيق الأرقام قبل الاجتماع.',
        status: 'pending',
        repeat: 'none',
        createdAt: now,
        updatedAt: now,
      },
    ],
    employees: [
      {
        id: 'emp-1',
        name: 'م. أحمد الشافعي',
        role: 'مساعد تنفيذي وتقني',
        department: 'المكتب التنفيذي والتقنية',
        phone: '01001234567',
        whatsappPhone: '201001234567',
        email: 'ahmed@smartreminder.clinic',
        notes: 'مسؤول الأنظمة التقنية وجداول الاجتماعات والتقارير التنفيذية.',
        createdAt: now,
        updatedAt: now,
      },
    ],
    scheduledMedia: [],
    mediaLibrary: [],
    whatsappSettings: {},
    dailySystem: null,
    athkar: null,
    updatedAt: now,
    seeded: true,
  };
}

function getItemTimestamp(item) {
  if (!item) return 0;
  const ts = Date.parse(item.updatedAt || item.completedAt || item.createdAt || '');
  return Number.isFinite(ts) ? ts : 0;
}

function mergeItemsById(existingList = [], incomingList = [], deletedIds = []) {
  const deletedSet = new Set(deletedIds || []);
  const map = new Map();
  if (Array.isArray(existingList)) {
    for (const item of existingList) {
      if (item && item.id && !deletedSet.has(item.id)) {
        map.set(item.id, item);
      }
    }
  }
  if (Array.isArray(incomingList)) {
    for (const item of incomingList) {
      if (item && item.id && !deletedSet.has(item.id)) {
        const prev = map.get(item.id);
        if (!prev) {
          map.set(item.id, item);
        } else {
          const prevTs = getItemTimestamp(prev);
          const incTs = getItemTimestamp(item);
          if (prevTs > incTs) {
            map.set(item.id, { ...item, ...prev });
          } else {
            map.set(item.id, { ...prev, ...item });
          }
        }
      }
    }
  }
  return Array.from(map.values());
}

function getEffectiveFieldTs(fieldMap, dayTs, clearTs, fieldKey, isNonDefault) {
  const explicit = Number(fieldMap && fieldMap[fieldKey]) || 0;
  const base = Math.max(explicit, clearTs);
  if (base > 0) return base;
  return isNonDefault ? Math.max(1, dayTs) : 0;
}

function mergeDailyDayRecord(existingRaw, incomingRaw, dateKey) {
  if (!existingRaw && !incomingRaw) return null;
  if (!existingRaw) return incomingRaw;
  if (!incomingRaw) return existingRaw;

  const a = existingRaw;
  const b = incomingRaw;
  const fa = a.fieldUpdatedAt && typeof a.fieldUpdatedAt === 'object' ? a.fieldUpdatedAt : {};
  const fb = b.fieldUpdatedAt && typeof b.fieldUpdatedAt === 'object' ? b.fieldUpdatedAt : {};
  const dayTsA = Date.parse(a.updatedAt || '') || 0;
  const dayTsB = Date.parse(b.updatedAt || '') || 0;
  const clearA = Number(a.clearedAt) || 0;
  const clearB = Number(b.clearedAt) || 0;

  const pick = (key, valA, valB, nonDefA, nonDefB) => {
    const tsA = getEffectiveFieldTs(fa, dayTsA, clearA, key, nonDefA);
    const tsB = getEffectiveFieldTs(fb, dayTsB, clearB, key, nonDefB);
    if (tsA > tsB) return valA;
    if (tsB > tsA) return valB;
    return valB !== undefined ? valB : valA;
  };

  const defaultPrayers = { fajr: 0, duha: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0, qiyam: 0, witr: 0, sunan: 0 };
  const mergedPrayers = { ...defaultPrayers };
  const prayerKeys = new Set([...Object.keys(defaultPrayers), ...Object.keys(a.prayers || {}), ...Object.keys(b.prayers || {})]);
  for (const k of prayerKeys) {
    const vA = Number(a.prayers?.[k]) || 0;
    const vB = Number(b.prayers?.[k]) || 0;
    mergedPrayers[k] = pick(`prayer:${k}`, vA, vB, vA > 0, vB > 0);
  }

  const defaultAdhkar = { sabah: false, masaa: false, nawm: false, dua: false };
  const mergedAdhkar = { ...defaultAdhkar };
  const adhkarKeys = new Set([...Object.keys(defaultAdhkar), ...Object.keys(a.adhkar || {}), ...Object.keys(b.adhkar || {})]);
  for (const k of adhkarKeys) {
    const vA = Boolean(a.adhkar?.[k]);
    const vB = Boolean(b.adhkar?.[k]);
    mergedAdhkar[k] = pick(`adhkar:${k}`, vA, vB, vA, vB);
  }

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

  const customValues = {};
  for (const k of new Set([...Object.keys(a.customValues || {}), ...Object.keys(b.customValues || {})])) {
    const vA = Number(a.customValues?.[k]) || 0;
    const vB = Number(b.customValues?.[k]) || 0;
    customValues[k] = pick(`customVal:${k}`, vA, vB, vA > 0, vB > 0);
  }

  const customNotes = {};
  for (const k of new Set([...Object.keys(a.customNotes || {}), ...Object.keys(b.customNotes || {})])) {
    const vA = a.customNotes?.[k] || '';
    const vB = b.customNotes?.[k] || '';
    customNotes[k] = pick(`customNote:${k}`, vA, vB, vA.trim().length > 0, vB.trim().length > 0);
  }

  const habitSubTaskCompletions = {};
  for (const hKey of new Set([...Object.keys(a.habitSubTaskCompletions || {}), ...Object.keys(b.habitSubTaskCompletions || {})])) {
    const mapA = a.habitSubTaskCompletions?.[hKey] || {};
    const mapB = b.habitSubTaskCompletions?.[hKey] || {};
    const mergedSub = {};
    for (const sId of new Set([...Object.keys(mapA), ...Object.keys(mapB)])) {
      const vA = Boolean(mapA[sId]);
      const vB = Boolean(mapB[sId]);
      mergedSub[sId] = pick(`sub:${hKey}:${sId}`, vA, vB, vA, vB);
    }
    habitSubTaskCompletions[hKey] = mergedSub;
  }

  const listA = Array.isArray(a.dismissedTaskIds) ? a.dismissedTaskIds : [];
  const listB = Array.isArray(b.dismissedTaskIds) ? b.dismissedTaskIds : [];
  const mergedDismissed =
    clearA > dayTsB ? [...listA] : clearB > dayTsA ? [...listB] : Array.from(new Set([...listA, ...listB]));
  const dismissedSet = new Set(mergedDismissed);

  const taskMap = new Map();
  const getTaskKey = (t, idx) => t?.sourceTaskId || t?.id || `dt_${dateKey}_${idx}`;
  (Array.isArray(a.tasks) ? a.tasks : []).forEach((t, idx) => {
    if (!t) return;
    const tk = getTaskKey(t, idx);
    if (!dismissedSet.has(tk) && (!t.id || !dismissedSet.has(t.id))) taskMap.set(tk, t);
  });
  (Array.isArray(b.tasks) ? b.tasks : []).forEach((t, idx) => {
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

  const mergedFieldUpdatedAt = {};
  for (const k of new Set([...Object.keys(fa), ...Object.keys(fb)])) {
    const maxTs = Math.max(Number(fa[k]) || 0, Number(fb[k]) || 0);
    if (maxTs > 0) mergedFieldUpdatedAt[k] = maxTs;
  }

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

function mergeDailyDaysMap(existingDays = {}, incomingDays = {}) {
  const out = {};
  const allKeys = new Set([...Object.keys(existingDays || {}), ...Object.keys(incomingDays || {})]);
  for (const dateKey of allKeys) {
    out[dateKey] = mergeDailyDayRecord(existingDays?.[dateKey], incomingDays?.[dateKey], dateKey);
  }
  return out;
}

function mergeDailyMonthsMap(existingMonths = {}, incomingMonths = {}) {
  const out = { ...(existingMonths || {}) };
  for (const [mKey, incM] of Object.entries(incomingMonths || {})) {
    const exM = out[mKey];
    if (!exM) {
      out[mKey] = incM;
    } else {
      const exTs = Date.parse(exM.updatedAt || '') || 0;
      const incTs = Date.parse(incM?.updatedAt || '') || 0;
      if (incTs >= exTs) out[mKey] = incM;
    }
  }
  return out;
}

function canonicalComparable(obj) {
  if (!obj) return '';
  const { updatedAt, sourceDevice, deletedTaskIds, deletedEmployeeIds, deletedScheduledIds, deletedHabitIds, deletedMediaIds, deletedAthkarVideoIds, deletedCustomAthkarIds, forceWipe, ...rest } = obj;
  return JSON.stringify(rest);
}

async function handleSync(request, env) {
  if (request.method === 'GET') {
    const url = new URL(request.url);
    const since = url.searchParams.get('since');
    const forceSeed = url.searchParams.get('seed') === '1' || url.searchParams.get('seed') === 'true';

    if (since && !forceSeed) {
      const currentUpdatedAt = await readStoreUpdatedAt(env, STATE_KEY);
      if (currentUpdatedAt && currentUpdatedAt === since) {
        return jsonResponse({ unchanged: true, updatedAt: currentUpdatedAt });
      }
    }

    let data = await readStoreJson(env, STATE_KEY);

    const tombstones = data?.tombstones || {
      taskIds: [],
      employeeIds: [],
      scheduledIds: [],
      habitIds: [],
      mediaIds: [],
      athkarVideoIds: [],
      customAthkarIds: [],
    };
    const hasTombstones =
      (tombstones.taskIds?.length || 0) > 0 ||
      (tombstones.employeeIds?.length || 0) > 0 ||
      (tombstones.mediaIds?.length || 0) > 0 ||
      (tombstones.athkarVideoIds?.length || 0) > 0 ||
      (tombstones.customAthkarIds?.length || 0) > 0;

    if ((!data && !hasTombstones) || forceSeed) {
      data = getSeedState();
      await writeStoreJson(env, STATE_KEY, data);
    } else if (data) {
      const taskTomb = new Set(tombstones.taskIds || []);
      const empTomb = new Set(tombstones.employeeIds || []);
      const schedTomb = new Set(tombstones.scheduledIds || []);
      const habitTomb = new Set(tombstones.habitIds || []);
      const mediaTomb = new Set(tombstones.mediaIds || []);
      const athkarVideoTomb = new Set([
        ...(tombstones.athkarVideoIds || []),
        ...(Array.isArray(data.athkar?.deletedAthkarVideoIds) ? data.athkar.deletedAthkarVideoIds : []),
      ]);
      const customAthkarTomb = new Set([
        ...(tombstones.customAthkarIds || []),
        ...(Array.isArray(data.athkar?.deletedCustomAthkarIds) ? data.athkar.deletedCustomAthkarIds : []),
      ]);

      if (Array.isArray(data.tasks)) data.tasks = data.tasks.filter((t) => t && t.id && !taskTomb.has(t.id));
      if (Array.isArray(data.employees)) data.employees = data.employees.filter((e) => e && e.id && !empTomb.has(e.id));
      if (Array.isArray(data.scheduledMedia)) data.scheduledMedia = data.scheduledMedia.filter((s) => s && s.id && !schedTomb.has(s.id));
      if (Array.isArray(data.mediaLibrary)) data.mediaLibrary = data.mediaLibrary.filter((m) => m && m.id && !mediaTomb.has(m.id));
      if (data.dailySystem?.settings) {
        if (Array.isArray(data.dailySystem.settings.customHabits)) {
          data.dailySystem.settings.customHabits = data.dailySystem.settings.customHabits.filter((h) => h && h.id && !habitTomb.has(h.id));
        }
        if (Array.isArray(data.dailySystem.settings.customPrayers)) {
          data.dailySystem.settings.customPrayers = data.dailySystem.settings.customPrayers.filter((p) => p && p.id && !habitTomb.has(p.id));
        }
        if (Array.isArray(data.dailySystem.settings.customAdhkar)) {
          data.dailySystem.settings.customAdhkar = data.dailySystem.settings.customAdhkar.filter((a) => a && a.id && !habitTomb.has(a.id));
        }
      }
      if (data.athkar) {
        if (Array.isArray(data.athkar.athkarVideos)) {
          data.athkar.athkarVideos = data.athkar.athkarVideos.filter(
            (v) => v && v.id && !athkarVideoTomb.has(v.id) && (!v.mediaId || !mediaTomb.has(v.mediaId))
          );
        }
        data.athkar.deletedAthkarVideoIds = Array.from(athkarVideoTomb);
        if (Array.isArray(data.athkar.customAthkar)) {
          data.athkar.customAthkar = data.athkar.customAthkar.filter((a) => a && a.id && !customAthkarTomb.has(a.id));
        }
        data.athkar.deletedCustomAthkarIds = Array.from(customAthkarTomb);
      }
      data.tombstones = {
        ...tombstones,
        athkarVideoIds: Array.from(athkarVideoTomb),
        customAthkarIds: Array.from(customAthkarTomb),
      };
    }
    return jsonResponse(data);
  }

  if (request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const existingData = (await readStoreJson(env, STATE_KEY)) || {};
    const existingTombstones = existingData.tombstones || {
      taskIds: [],
      employeeIds: [],
      scheduledIds: [],
      habitIds: [],
      mediaIds: [],
      athkarVideoIds: [],
      customAthkarIds: [],
    };

    const allDeletedTasks = Array.from(new Set([...(existingTombstones.taskIds || []), ...(Array.isArray(body.deletedTaskIds) ? body.deletedTaskIds : [])]));
    const allDeletedEmployees = Array.from(new Set([...(existingTombstones.employeeIds || []), ...(Array.isArray(body.deletedEmployeeIds) ? body.deletedEmployeeIds : [])]));
    const allDeletedScheduled = Array.from(new Set([...(existingTombstones.scheduledIds || []), ...(Array.isArray(body.deletedScheduledIds) ? body.deletedScheduledIds : [])]));
    const allDeletedHabits = Array.from(new Set([...(existingTombstones.habitIds || []), ...(Array.isArray(body.deletedHabitIds) ? body.deletedHabitIds : [])]));
    const allDeletedMedia = Array.from(new Set([...(existingTombstones.mediaIds || []), ...(Array.isArray(body.deletedMediaIds) ? body.deletedMediaIds : [])]));
    const allDeletedAthkarVideos = Array.from(new Set([
      ...(existingTombstones.athkarVideoIds || []),
      ...(Array.isArray(existingData.athkar?.deletedAthkarVideoIds) ? existingData.athkar.deletedAthkarVideoIds : []),
      ...(Array.isArray(body.deletedAthkarVideoIds) ? body.deletedAthkarVideoIds : []),
      ...(Array.isArray(body.athkar?.deletedAthkarVideoIds) ? body.athkar.deletedAthkarVideoIds : []),
    ]));
    const allDeletedCustomAthkar = Array.from(new Set([
      ...(existingTombstones.customAthkarIds || []),
      ...(Array.isArray(existingData.athkar?.deletedCustomAthkarIds) ? existingData.athkar.deletedCustomAthkarIds : []),
      ...(Array.isArray(body.deletedCustomAthkarIds) ? body.deletedCustomAthkarIds : []),
      ...(Array.isArray(body.athkar?.deletedCustomAthkarIds) ? body.athkar.deletedCustomAthkarIds : []),
    ]));

    const updatedTombstones = {
      taskIds: allDeletedTasks,
      employeeIds: allDeletedEmployees,
      scheduledIds: allDeletedScheduled,
      habitIds: allDeletedHabits,
      mediaIds: allDeletedMedia,
      athkarVideoIds: allDeletedAthkarVideos,
      customAthkarIds: allDeletedCustomAthkar,
    };

    const mergedTasks = body.forceWipe
      ? []
      : Array.isArray(body.tasks)
        ? mergeItemsById(existingData.tasks || [], body.tasks, allDeletedTasks)
        : (existingData.tasks || []).filter((t) => !allDeletedTasks.includes(t.id));

    const mergedEmployees = body.forceWipe
      ? []
      : Array.isArray(body.employees)
        ? mergeItemsById(existingData.employees || [], body.employees, allDeletedEmployees)
        : (existingData.employees || []).filter((e) => !allDeletedEmployees.includes(e.id));

    const mergedScheduledMedia = body.forceWipe
      ? []
      : Array.isArray(body.scheduledMedia)
        ? mergeItemsById(existingData.scheduledMedia || [], body.scheduledMedia, allDeletedScheduled)
        : (existingData.scheduledMedia || []).filter((m) => !allDeletedScheduled.includes(m.id));

    const mergedMediaLibrary = body.forceWipe
      ? []
      : Array.isArray(body.mediaLibrary)
        ? mergeItemsById(existingData.mediaLibrary || [], body.mediaLibrary, allDeletedMedia)
        : (existingData.mediaLibrary || []).filter((m) => !allDeletedMedia.includes(m.id));

    let mergedDailySystem = existingData.dailySystem || null;
    if (body.dailySystem) {
      const habitTombSet = new Set(allDeletedHabits);
      const exSet = mergedDailySystem?.settings || {};
      const inSet = body.dailySystem.settings || {};
      const exSetTs = Date.parse(exSet.updatedAt || '') || 0;
      const inSetTs = Date.parse(inSet.updatedAt || '') || 0;
      const baseSet = exSetTs > inSetTs ? inSet : exSet;
      const newerSet = exSetTs > inSetTs ? exSet : inSet;

      const cleanHabits = mergeItemsById(baseSet.customHabits || [], newerSet.customHabits || [], allDeletedHabits)
        .filter((h) => h && h.id && !habitTombSet.has(h.id));
      const cleanPrayers = mergeItemsById(baseSet.customPrayers || [], newerSet.customPrayers || [], allDeletedHabits)
        .filter((p) => p && p.id && !habitTombSet.has(p.id));
      const cleanAdhkar = mergeItemsById(baseSet.customAdhkar || [], newerSet.customAdhkar || [], allDeletedHabits)
        .filter((a) => a && a.id && !habitTombSet.has(a.id));

      mergedDailySystem = {
        ...(mergedDailySystem || {}),
        ...body.dailySystem,
        days: mergeDailyDaysMap(mergedDailySystem?.days || {}, body.dailySystem.days || {}),
        months: mergeDailyMonthsMap(mergedDailySystem?.months || {}, body.dailySystem.months || {}),
        settings: {
          ...baseSet,
          ...newerSet,
          customHabits: cleanHabits,
          customPrayers: cleanPrayers,
          customAdhkar: cleanAdhkar,
          builtInSchedules: {
            ...(baseSet.builtInSchedules || {}),
            ...(newerSet.builtInSchedules || {}),
          },
          habitSubTasks: {
            ...(baseSet.habitSubTasks || {}),
            ...(newerSet.habitSubTasks || {}),
          },
        },
      };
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
        const mediaTombSet = new Set(allDeletedMedia);
        const delAthkarVideos = allDeletedAthkarVideos;
        const delCustomAthkar = allDeletedCustomAthkar;
        const mergedHiddenIds = Array.from(
          new Set([
            ...(Array.isArray(prevA?.hiddenAthkarIds) ? prevA.hiddenAthkarIds : []),
            ...(Array.isArray(incA?.hiddenAthkarIds) ? incA.hiddenAthkarIds : []),
          ])
        );
        const mergedVideos = mergeItemsById(prevA?.athkarVideos || [], incA?.athkarVideos || [], delAthkarVideos)
          .filter((v) => v && v.id && (!v.mediaId || !mediaTombSet.has(v.mediaId)));
        const mergedCustomAthkar = mergeItemsById(prevA?.customAthkar || [], incA?.customAthkar || [], delCustomAthkar);
        const prevFavTs = Date.parse(prevA?.favoritesUpdatedAt || '') || 0;
        const incFavTs = Date.parse(incA?.favoritesUpdatedAt || '') || 0;
        const mergedFavorites =
          incFavTs > prevFavTs && Array.isArray(incA?.favorites)
            ? incA.favorites
            : prevFavTs > incFavTs && Array.isArray(prevA?.favorites)
              ? prevA.favorites
              : Array.from(new Set([...(Array.isArray(prevA?.favorites) ? prevA.favorites : []), ...(Array.isArray(incA?.favorites) ? incA.favorites : [])]));
        const mergedTotalTasbeeh = Math.max(Number(prevA?.totalTasbeeh) || 0, Number(incA?.totalTasbeeh) || 0);
        const prevDaily = prevA?.dailyTasbeeh;
        const incDaily = incA?.dailyTasbeeh;
        let mergedDaily = incDaily || prevDaily || { count: 0, date: new Date().toISOString().split('T')[0] };
        if (prevDaily && incDaily && prevDaily.date === incDaily.date) {
          mergedDaily = { date: prevDaily.date, count: Math.max(Number(prevDaily.count) || 0, Number(incDaily.count) || 0) };
        } else if (prevDaily && incDaily && (prevDaily.date || '') > (incDaily.date || '')) {
          mergedDaily = prevDaily;
        }
        return {
          ...(prevA || {}),
          ...(incA || {}),
          customAthkar: mergedCustomAthkar,
          deletedCustomAthkarIds: delCustomAthkar,
          favorites: mergedFavorites,
          favoritesUpdatedAt: incFavTs >= prevFavTs ? (incA?.favoritesUpdatedAt || prevA?.favoritesUpdatedAt) : prevA?.favoritesUpdatedAt,
          totalTasbeeh: mergedTotalTasbeeh,
          dailyTasbeeh: mergedDaily,
          athkarVideos: mergedVideos,
          deletedAthkarVideoIds: delAthkarVideos,
          hiddenAthkarIds: mergedHiddenIds,
          athkarOverrides: { ...(prevA?.athkarOverrides || {}), ...(incA?.athkarOverrides || {}) },
          categoryTitles: { ...(prevA?.categoryTitles || {}), ...(incA?.categoryTitles || {}) },
        };
      })(),
      masroufi: (() => {
        const prevM = existingData.masroufi || null;
        const incM = body.masroufi || null;
        if (!prevM && !incM) return null;
        if (body.forceWipe) {
          return { custodies: [], transactions: [], deletedCustodyIds: [], deletedTransactionIds: [] };
        }
        const delCust = Array.from(
          new Set([...(prevM?.deletedCustodyIds || []), ...(incM?.deletedCustodyIds || [])])
        );
        const delTx = Array.from(
          new Set([...(prevM?.deletedTransactionIds || []), ...(incM?.deletedTransactionIds || [])])
        );
        return {
          custodies: mergeItemsById(prevM?.custodies || [], incM?.custodies || [], delCust),
          transactions: mergeItemsById(prevM?.transactions || [], incM?.transactions || [], delTx),
          deletedCustodyIds: delCust,
          deletedTransactionIds: delTx,
        };
      })(),
      mySystems: (() => {
        const prevS = existingData.mySystems || null;
        const incS = body.mySystems || null;
        if (!prevS && !incS) return null;
        if (body.forceWipe) {
          return { items: [], deletedIds: [] };
        }
        const delSys = Array.from(
          new Set([...(prevS?.deletedIds || []), ...(incS?.deletedIds || [])])
        );
        return {
          items: mergeItemsById(prevS?.items || [], incS?.items || [], delSys),
          deletedIds: delSys,
        };
      })(),
      whatsappSettings: (() => {
        const exW = existingData.whatsappSettings || null;
        const inW = body.whatsappSettings || null;
        if (!exW) return inW;
        if (!inW) return exW;
        const exTs = Date.parse(exW.updatedAt || '') || 0;
        const inTs = Date.parse(inW.updatedAt || '') || 0;
        return exTs > inTs ? exW : inW;
      })(),
      prayerSettings: (() => {
        const exP = existingData.prayerSettings || null;
        const inP = body.prayerSettings || null;
        if (!exP) return inP;
        if (!inP) return exP;
        const exTs = Date.parse(exP.updatedAt || '') || 0;
        const inTs = Date.parse(inP.updatedAt || '') || 0;
        return exTs > inTs ? { ...inP, ...exP } : { ...exP, ...inP };
      })(),
      audioSettings: (() => {
        const exA = existingData.audioSettings || null;
        const inA = body.audioSettings || null;
        if (!exA) return inA;
        if (!inA) return exA;
        const exTs = Date.parse(exA.updatedAt || '') || 0;
        const inTs = Date.parse(inA.updatedAt || '') || 0;
        return exTs > inTs ? exA : inA;
      })(),
      updatedAt: new Date().toISOString(),
    };
    delete payload.deletedTaskIds;
    delete payload.deletedEmployeeIds;
    delete payload.deletedScheduledIds;
    delete payload.deletedHabitIds;
    delete payload.deletedMediaIds;
    delete payload.deletedAthkarVideoIds;
    delete payload.deletedCustomAthkarIds;
    delete payload.forceWipe;

    const isCompact = new URL(request.url).searchParams.get('compact') === '1';

    // Avoid unnecessary writes & ping-pong timestamp churn if canonical data did not change
    if (existingData.updatedAt && canonicalComparable(existingData) === canonicalComparable(payload)) {
      payload.updatedAt = existingData.updatedAt;
      if (isCompact) {
        return jsonResponse({
          success: true,
          unchanged: true,
          platform: env.SMART_REMINDER_DB ? 'cloudflare-d1' : 'cloudflare-kv',
          updatedAt: existingData.updatedAt,
          dailySystem: payload.dailySystem,
          prayerSettings: payload.prayerSettings,
          mySystems: payload.mySystems,
        });
      }
      return jsonResponse({
        success: true,
        unchanged: true,
        platform: env.SMART_REMINDER_DB ? 'cloudflare-d1' : 'cloudflare-kv',
        updatedAt: existingData.updatedAt,
        tasksCount: payload.tasks.length,
        employeesCount: payload.employees.length,
        scheduledCount: payload.scheduledMedia.length,
        data: payload,
      });
    }

    const platform = await writeStoreJson(env, STATE_KEY, payload);

    if (isCompact) {
      return jsonResponse({
        success: true,
        platform,
        updatedAt: payload.updatedAt,
        dailySystem: payload.dailySystem,
        prayerSettings: payload.prayerSettings,
        mySystems: payload.mySystems,
      });
    }

    return jsonResponse({
      success: true,
      platform,
      updatedAt: payload.updatedAt,
      tasksCount: payload.tasks.length,
      employeesCount: payload.employees.length,
      scheduledCount: payload.scheduledMedia.length,
      data: payload,
    });
  }

  return jsonResponse({ error: 'Method Not Allowed' }, 405);
}

async function handleTts(request) {
  const url = new URL(request.url);
  const text = (url.searchParams.get('text') || '').trim();
  const lang = (url.searchParams.get('lang') || 'ar').trim();
  if (!text) return jsonResponse({ error: 'Text query parameter is required' }, 400);

  const googleTtsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(lang)}&client=tw-ob&q=${encodeURIComponent(text)}`;
  const upstream = await fetch(googleTtsUrl, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    },
  });
  if (!upstream.ok) return jsonResponse({ error: 'Upstream TTS failed' }, upstream.status);

  const buf = await upstream.arrayBuffer();
  return new Response(buf, {
    status: 200,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Cache-Control': 'public, max-age=86400, s-maxage=604800',
      ...CORS_HEADERS,
    },
  });
}

async function handleUpload(request, env) {
  if (request.method !== 'POST') return jsonResponse({ error: 'Method Not Allowed' }, 405);

  const rawFilename = decodeURIComponent(request.headers.get('x-filename') || `media_${Date.now()}.mp4`);
  const requestedType = request.headers.get('x-content-type') || '';
  const ext = rawFilename.split('.').pop()?.toLowerCase() || '';
  const mime = requestedType || MIME_BY_EXT[ext] || 'application/octet-stream';

  const buf = await request.arrayBuffer();
  if (buf.byteLength > 24 * 1024 * 1024) {
    return jsonResponse({ error: 'حجم الملف يتجاوز الحد المسموح للسحابة (24 ميجابايت) — يُحفظ محلياً على جهازك.' }, 413);
  }

  const safeExt = ext || 'bin';
  const mediaId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${safeExt}`;

  let storedInKv = false;
  if (env.SMART_REMINDER_KV) {
    try {
      await env.SMART_REMINDER_KV.put(`media:${mediaId}`, buf, {
        metadata: { contentType: mime, filename: rawFilename, size: buf.byteLength },
      });
      storedInKv = true;
    } catch {}
  }

  if (!storedInKv && env.SMART_REMINDER_DB) {
    await ensureD1Schema(env);
    const bytes = new Uint8Array(buf);
    const chunkSize = 512 * 1024; // 512 KB binary (~683 KB base64, well under D1 1 MB statement limit)
    const statements = [
      env.SMART_REMINDER_DB.prepare(
        'INSERT OR REPLACE INTO media_meta (media_id, content_type, filename, size, created_at) VALUES (?, ?, ?, ?, ?)'
      ).bind(mediaId, mime, rawFilename, bytes.byteLength, new Date().toISOString()),
    ];
    let idx = 0;
    for (let offset = 0; offset < bytes.byteLength; offset += chunkSize) {
      const slice = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.byteLength));
      statements.push(
        env.SMART_REMINDER_DB.prepare(
          'INSERT OR REPLACE INTO media_chunks (media_id, chunk_idx, data) VALUES (?, ?, ?)'
        ).bind(mediaId, idx++, uint8ToBase64(slice))
      );
    }
    await env.SMART_REMINDER_DB.batch(statements);
  }

  const origin = new URL(request.url).origin;
  return jsonResponse({
    success: true,
    url: `${origin}/api/media/${mediaId}`,
    contentType: mime,
  });
}

async function handleGetMedia(mediaId, env) {
  if (env.SMART_REMINDER_KV) {
    const { value, metadata } = await env.SMART_REMINDER_KV.getWithMetadata(`media:${mediaId}`, {
      type: 'arrayBuffer',
    });
    if (value) {
      return new Response(value, {
        status: 200,
        headers: {
          'Content-Type': metadata?.contentType || 'application/octet-stream',
          'Cache-Control': 'public, max-age=31536000, immutable',
          'Accept-Ranges': 'bytes',
          ...CORS_HEADERS,
        },
      });
    }
  }

  if (env.SMART_REMINDER_DB) {
    await ensureD1Schema(env);
    const meta = await env.SMART_REMINDER_DB.prepare(
      'SELECT content_type, size FROM media_meta WHERE media_id = ?'
    )
      .bind(mediaId)
      .first();
    if (meta) {
      const chunksRes = await env.SMART_REMINDER_DB.prepare(
        'SELECT data FROM media_chunks WHERE media_id = ? ORDER BY chunk_idx ASC'
      )
        .bind(mediaId)
        .all();
      const rows = chunksRes?.results || [];
      const parts = rows.map((r) => base64ToUint8(r.data));
      const totalLen = parts.reduce((acc, p) => acc + p.byteLength, 0);
      const full = new Uint8Array(totalLen);
      let pos = 0;
      for (const p of parts) {
        full.set(p, pos);
        pos += p.byteLength;
      }
      return new Response(full.buffer, {
        status: 200,
        headers: {
          'Content-Type': meta.content_type || 'application/octet-stream',
          'Cache-Control': 'public, max-age=31536000, immutable',
          'Accept-Ranges': 'bytes',
          ...CORS_HEADERS,
        },
      });
    }
  }

  return jsonResponse({ error: 'Media not found' }, 404);
}

async function handlePushSubscribe(request, env) {
  if (request.method === 'GET') {
    return jsonResponse({ publicKey: PUBLIC_VAPID_KEY });
  }
  if (request.method === 'POST') {
    const subscription = await request.json().catch(() => null);
    if (!subscription || !subscription.endpoint) {
      return jsonResponse({ error: 'Invalid subscription object' }, 400);
    }
    let subs = (await readStoreJson(env, PUSH_KEY)) || [];
    const idx = subs.findIndex((s) => s.endpoint === subscription.endpoint);
    if (idx >= 0) {
      subs[idx] = { ...subscription, updatedAt: new Date().toISOString() };
    } else {
      subs.push({ ...subscription, createdAt: new Date().toISOString() });
    }
    if (subs.length > 50) subs = subs.slice(-50);
    await writeStoreJson(env, PUSH_KEY, subs);
    return jsonResponse({ success: true, message: 'تم تسجيل اشتراك الإشعارات بنجاح', count: subs.length });
  }
  return jsonResponse({ error: 'Method Not Allowed' }, 405);
}

async function proxyFrontend(request) {
  const url = new URL(request.url);
  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  const isHtmlOrManifest =
    path === '/index.html' ||
    path === '/sw.js' ||
    path === '/manifest.json' ||
    !path.includes('.');

  const cacheBust = isHtmlOrManifest ? `${url.search ? '&' : '?'}_cf=${Date.now()}` : '';
  const targetUrl = `${PAGES_ORIGIN}${path}${url.search}${cacheBust}`;

  let upstream = await fetch(targetUrl, {
    headers: { 'User-Agent': 'Cloudflare-Worker-SmartReminder' },
    cf: isHtmlOrManifest ? { cacheTtl: 0 } : { cacheEverything: true, cacheTtl: 86400 },
  });

  // SPA fallback to index.html for client-side routes
  if (upstream.status === 404 && !path.includes('.')) {
    upstream = await fetch(`${PAGES_ORIGIN}/index.html?_cf=${Date.now()}`, {
      headers: { 'User-Agent': 'Cloudflare-Worker-SmartReminder' },
      cf: { cacheTtl: 0 },
    });
  }

  const headers = new Headers(upstream.headers);
  headers.set('X-Powered-By', 'Cloudflare-Workers-DrAbdelaziz');
  if (isHtmlOrManifest) {
    headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    headers.delete('Expires');
    headers.delete('ETag');
  } else if (path.startsWith('/assets/')) {
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  }
  return new Response(upstream.body, {
    status: upstream.status,
    headers,
  });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const { pathname } = url;

    try {
      if (pathname === '/api/health') {
        return jsonResponse({
          ok: true,
          platform: 'cloudflare-workers-d1',
          d1: Boolean(env.SMART_REMINDER_DB),
          kv: Boolean(env.SMART_REMINDER_KV),
        });
      }
      if (pathname === '/api/sync') {
        return await handleSync(request, env);
      }
      if (pathname === '/api/tts') {
        return await handleTts(request);
      }
      if (pathname === '/api/upload') {
        return await handleUpload(request, env);
      }
      if (pathname.startsWith('/api/media/')) {
        const mediaId = pathname.slice('/api/media/'.length);
        return await handleGetMedia(mediaId, env);
      }
      if (pathname === '/api/push-subscribe') {
        return await handlePushSubscribe(request, env);
      }

      return await proxyFrontend(request);
    } catch (err) {
      return jsonResponse({ error: err?.message || 'Internal Worker Error' }, 500);
    }
  },
};
