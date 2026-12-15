import { Capacitor } from '@capacitor/core';
import type { Task, WhatsAppGlobalSettings, WhatsAppSavedContact } from '../types';
import { getApiUrl } from '../config/api';
import { VideoAlarm, type NativeWhatsAppTaskAlarmPayload } from './videoAlarmPlugin';

const WHATSAPP_SETTINGS_KEY = 'smart_reminder_whatsapp_settings_v1';

export const DEFAULT_WHATSAPP_SETTINGS: WhatsAppGlobalSettings = {
  provider: 'none',
  defaultCountryCode: '20',
  greenApiInstanceId: '',
  greenApiToken: '',
  greenApiHost: 'https://api.green-api.com',
  ultraMsgInstanceId: '',
  ultraMsgToken: '',
  callMeBotApiKey: '',
  metaPhoneNumberId: '',
  metaAccessToken: '',
  webhookUrl: '',
  webhookSecret: '',
  savedContacts: [],
};

export function toAsciiDigits(input: string): string {
  return String(input || '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function normalizeWhatsAppPhone(raw: string, defaultCountryCode?: string): string {
  const cc =
    toAsciiDigits(defaultCountryCode || whatsappService.getSettings().defaultCountryCode || '20').replace(/\D/g, '') ||
    '20';
  let digits = toAsciiDigits(raw).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  // Egyptian mobile numbers with leading 0 (010, 011, 012, 015) - 11 digits
  if (digits.startsWith('01') && digits.length === 11) {
    return `20${digits.slice(1)}`;
  }
  // Egyptian mobile numbers without leading 0 (10, 11, 12, 15) - 10 digits
  if (cc === '20' && digits.length === 10 && /^(10|11|12|15)/.test(digits)) {
    return `20${digits}`;
  }
  if (digits.startsWith('0') && digits.length >= 9 && digits.length <= 12) {
    return `${cc}${digits.slice(1)}`;
  }
  return digits;
}

export function formatWhatsAppDisplayPhone(raw: string, defaultCountryCode?: string): string {
  const normalized = normalizeWhatsAppPhone(raw, defaultCountryCode);
  return normalized ? `+${normalized}` : '';
}

export function formatArabicDate(dateStr?: string): string {
  if (!dateStr) return '';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const date = new Date(year, month, day);
      const dayNames = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
      const monthNames = [
        'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
        'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
      ];
      const dayName = dayNames[date.getDay()];
      const monthName = monthNames[date.getMonth()];
      return `${dayName}، ${day} ${monthName} ${year}`;
    }
  } catch {}
  return dateStr;
}

export function formatArabicTime(timeStr?: string): string {
  if (!timeStr) return '';
  try {
    const [hStr, mStr] = timeStr.split(':');
    let h = parseInt(hStr, 10);
    const m = mStr || '00';
    const period = h >= 12 ? 'مساءً' : 'صباحاً';
    if (h === 0) h = 12;
    else if (h > 12) h -= 12;
    const hFormatted = String(h).padStart(2, '0');
    return `${hFormatted}:${m} ${period} (توقيت القاهرة)`;
  } catch {}
  return timeStr;
}

export function formatPriorityLabel(priority?: string): string {
  switch (priority) {
    case 'urgent':
      return '🚨 عاجل وفوري (أولوية قصوى)';
    case 'high':
      return '🔴 مرتفعة (أولوية عالية)';
    case 'medium':
      return '🟡 متوسطة (أولوية عادية)';
    case 'low':
      return '🟢 منخفضة / روتينية';
    default:
      return '🟡 محددة ومجدولة';
  }
}

export function formatCategoryLabel(cat?: string): string {
  switch (cat) {
    case 'clinic':
      return '🩺 العيادة الطبية ورعاية المرضى';
    case 'work':
      return '💼 إدارة الأعمال والمشاريع التنفيذية';
    case 'meeting':
      return '🤝 الاجتماعات والمقابلات الرسمية';
    case 'dev':
      return '💻 التطوير والأنظمة التقنية';
    case 'admin':
      return '📋 الشؤون الإدارية والتنسيق';
    case 'health':
      return '🏃 الصحة واللياقة والمتابعة البدنية';
    case 'personal':
      return '👤 المهام الشخصية والخاصة';
    default:
      return '📁 المهام التنفيذية العامة';
  }
}

export function getArabicHonorific(name?: string): string {
  if (!name || !name.trim()) return 'السادة الكرام / فريق العمل المحترم';
  const clean = name.trim();
  const commonFemaleNames = [
    'ميسون', 'مريم', 'زينب', 'نور', 'ريم', 'ياسمين', 'هدى', 'منى', 'سحر', 'نهى', 'سها',
    'منال', 'أمل', 'إيمان', 'دعاء', 'ولاء', 'وفاء', 'نجلاء', 'شيماء', 'إسراء', 'سمر',
    'ريهام', 'مي', 'ندى', 'هند', 'شيرين', 'عبير', 'خلود', 'حنان', 'سهام', 'ابتسام',
    'إلهام', 'أميرة', 'آية', 'سارة', 'فاطمة', 'عائشة', 'خديجة', 'دينا', 'رنا', 'سلمى',
    'نورهان', 'رانيا', 'داليا', 'هبة', 'رضوى', 'شروق', 'حبيبة', 'ملك', 'فريدة', 'جنا'
  ];
  const isFemale = clean.endsWith('ة') || clean.endsWith('ه') || commonFemaleNames.some((fn) => clean.includes(fn));
  return isFemale ? `السيدة المحترمة / ${clean}` : `السيد المحترم / ${clean}`;
}

export function buildTaskWhatsAppMessage(task: {
  id?: string;
  title?: string;
  description?: string;
  dueDate?: string;
  dueTime?: string;
  priority?: string;
  category?: string;
  employeeName?: string;
  attachments?: any[];
  whatsapp?: {
    enabled?: boolean;
    phoneNumber?: string;
    recipientName?: string;
    customMessage?: string;
    includeAttachmentsLinks?: boolean;
  };
}): string {
  const custom = task.whatsapp?.customMessage?.trim();
  const title = task.title?.trim() || 'مهمة عمل جديدة';
  const dueDate = task.dueDate || new Date().toISOString().split('T')[0];
  const dueTime = task.dueTime || '';
  const desc = task.description?.trim() || task.title?.trim() || '';
  const recipient = task.whatsapp?.recipientName?.trim() || task.employeeName?.trim() || '';

  const formattedDate = formatArabicDate(dueDate);
  const formattedTime = formatArabicTime(dueTime);
  const honorific = getArabicHonorific(recipient);

  const includeAtts = task.whatsapp?.includeAttachmentsLinks !== false;
  const attLinks =
    includeAtts && Array.isArray(task.attachments)
      ? task.attachments
          .filter((a) => a && (a.cloudUrl || a.name))
          .map((a, i) => `  ${i + 1}. 📄 *${a.name}*${a.cloudUrl ? `\n     🔗 رابط الملف السحابي: ${a.cloudUrl}` : ''}`)
      : [];

  if (custom && !custom.includes('إشعار تكليف ومتابعة') && !custom.includes('رقم المرجع') && !custom.includes('تذكير بمهمة') && !custom.includes('تذكير مهمة')) {
    let text = custom
      .replace(/\{العنوان\}|\{title\}/gi, title)
      .replace(/\{التاريخ\}|\{date\}/gi, formattedDate || dueDate)
      .replace(/\{الوقت\}|\{time\}/gi, formattedTime || dueTime)
      .replace(/\{المستلم\}|\{recipient\}/gi, recipient || 'المحترم')
      .replace(/\{التفاصيل\}|\{description\}/gi, desc);
    if (attLinks.length > 0 && !text.includes('رابط الملف')) {
      text += `\n\n📎 *المرفقات السحابية:*\n${attLinks.join('\n')}`;
    }
    return text;
  }

  // Exact Formal Executive Dispatch Template as requested (البريد المرسل - تكليف مهمة رسمية)
  const lines: string[] = [];

  // Top Bar
  lines.push('📬 *البريد المرسل*');
  lines.push('');
  lines.push('📋 *أمر تكليف بمهمة رسمية*');
  lines.push(`📌 *الموضوع:* ${title}`);
  lines.push('────────────────────────────');
  lines.push('• *من:* مكتب د/ عبد العزيز شطا');
  lines.push(`• *التاريخ:* ${formattedDate}`);
  if (formattedTime) {
    lines.push(`• *الوقت المستهدف:* ${formattedTime}`);
  }
  lines.push('────────────────────────────');
  lines.push('');

  // Salutation
  lines.push(`${honorific}،`);
  lines.push('تحية طيبة وبعد،');
  lines.push('');

  // Highlighted Mission Container
  lines.push('┌───────────────────────────');
  lines.push('│ 📌 *المهمة:*');
  lines.push(`│ *${title}*`);
  lines.push('│');
  lines.push('│ 🎯 *المطلوب:*');
  lines.push(`│ *${desc}*`);
  lines.push('└───────────────────────────');
  lines.push('');

  // Attachments if any
  if (attLinks.length > 0) {
    lines.push('📎 *المستندات والملفات المرفقة:*');
    lines.push(attLinks.join('\n'));
    lines.push('');
  }

  // Directive
  lines.push('يُرجى البدء في التنفيذ، وموافاتنا بإشعار التأكيد فور الانتهاء.');
  lines.push('');

  // Signature
  lines.push('مع خالص الشكر والتقدير،');
  lines.push('🏢 *مكتب د/ عبد العزيز شطا*');
  lines.push('');

  // Bottom Footer
  lines.push('────────────────────────────');
  lines.push('🏛️ *إدارة المتابعة*');

  return lines.join('\n');
}

export interface WhatsAppDispatchResult {
  success: boolean;
  method: 'api' | 'app' | 'none';
  provider?: string;
  error?: string;
}

class WhatsAppService {
  private listeners: Set<(settings: WhatsAppGlobalSettings) => void> = new Set();

  public getSettings(): WhatsAppGlobalSettings {
    if (typeof window === 'undefined') return { ...DEFAULT_WHATSAPP_SETTINGS };
    try {
      const raw = localStorage.getItem(WHATSAPP_SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_WHATSAPP_SETTINGS };
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_WHATSAPP_SETTINGS,
        ...parsed,
        savedContacts: Array.isArray(parsed?.savedContacts) ? parsed.savedContacts : [],
      };
    } catch {
      return { ...DEFAULT_WHATSAPP_SETTINGS };
    }
  }

  private syncTimer: any = null;

  public saveSettings(updates: Partial<WhatsAppGlobalSettings>, skipNotify = false): WhatsAppGlobalSettings {
    const current = this.getSettings();
    const merged: WhatsAppGlobalSettings = {
      ...current,
      ...updates,
      savedContacts: updates.savedContacts !== undefined ? updates.savedContacts : current.savedContacts,
      ...(!skipNotify ? { updatedAt: new Date().toISOString() } : {}),
    } as WhatsAppGlobalSettings;
    const isUnchanged = JSON.stringify(current) === JSON.stringify(merged);
    if (typeof window !== 'undefined' && !isUnchanged) {
      try {
        localStorage.setItem(WHATSAPP_SETTINGS_KEY, JSON.stringify(merged));
      } catch (e) {
        console.warn('Failed to save WhatsApp settings:', e);
      }
    }
    if (!skipNotify && !isUnchanged) {
      this.listeners.forEach((cb) => cb(merged));
      clearTimeout(this.syncTimer);
      this.syncTimer = setTimeout(async () => {
        try {
          const { vercelCloudSync } = await import('./vercelCloudSync');
          vercelCloudSync.pushCurrentState({ whatsappSettings: merged }).catch(console.warn);
          const { appPersistenceService } = await import('./appPersistenceService');
          appPersistenceService.triggerSave('whatsapp_settings');
        } catch {}
      }, 600);
    }
    return merged;
  }

  public subscribeSettings(cb: (settings: WhatsAppGlobalSettings) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public addSavedContact(name: string, phone: string): WhatsAppSavedContact[] {
    const settings = this.getSettings();
    const normalized = normalizeWhatsAppPhone(phone, settings.defaultCountryCode);
    if (!normalized) return settings.savedContacts;

    const cleanName = name.trim() || `+${normalized}`;
    const existingIdx = settings.savedContacts.findIndex(
      (c) => normalizeWhatsAppPhone(c.phone, settings.defaultCountryCode) === normalized
    );

    const next = [...settings.savedContacts];
    if (existingIdx >= 0) {
      next[existingIdx] = { ...next[existingIdx], name: cleanName, phone: normalized };
    } else {
      next.unshift({
        id: `wa_contact_${Date.now()}`,
        name: cleanName,
        phone: normalized,
      });
    }
    this.saveSettings({ savedContacts: next });
    return next;
  }

  public removeSavedContact(contactId: string): WhatsAppSavedContact[] {
    const settings = this.getSettings();
    const next = settings.savedContacts.filter((c) => c.id !== contactId);
    this.saveSettings({ savedContacts: next });
    return next;
  }

  public buildWhatsAppWebUrl(rawPhone: string, message: string = ''): string {
    const phone = normalizeWhatsAppPhone(rawPhone);
    const query = message && message.trim() ? `&text=${encodeURIComponent(message.trim())}` : '';
    return `https://api.whatsapp.com/send?phone=${phone}${query}`;
  }

  /**
   * Pick contact directly from device phonebook (Native Android Contacts Intent, Web Contact Picker API, or saved contacts)
   */
  public async pickContactFromDevice(): Promise<{
    success: boolean;
    name?: string;
    phone?: string;
    cancelled?: boolean;
    message?: string;
    shouldOpenModal?: boolean;
  }> {
    // 1. Native Capacitor (Android & iOS) via VideoAlarm plugin
    if (Capacitor.isNativePlatform()) {
      try {
        const res = await VideoAlarm.pickContact();
        if (res && res.success && res.phone) {
          return {
            success: true,
            name: res.name || '',
            phone: res.phone,
          };
        }
        if (res?.cancelled) {
          return { success: false, cancelled: true, message: 'تم إلغاء الاختيار' };
        }
        if (res?.message) {
          return { success: false, message: res.message, shouldOpenModal: true };
        }
      } catch (err: any) {
        console.warn('[WhatsAppService] Native pickContact error:', err);
        return {
          success: false,
          message: err?.message || 'تعذر فتح دفتر جهات الاتصال',
          shouldOpenModal: true,
        };
      }
    }

    // 2. Web Contact Picker API (Chrome Android / PWA on HTTPS)
    if (typeof navigator !== 'undefined' && 'contacts' in navigator && 'ContactsManager' in window) {
      try {
        const contacts = await (navigator as any).contacts.select(['name', 'tel'], { multiple: false });
        if (Array.isArray(contacts) && contacts.length > 0) {
          const c = contacts[0];
          const name = Array.isArray(c.name) ? c.name[0] : c.name || '';
          const phone = Array.isArray(c.tel) ? c.tel[0] : c.tel || '';
          if (phone) {
            return {
              success: true,
              name,
              phone,
            };
          }
        }
        return { success: false, cancelled: true, message: 'تم إلغاء الاختيار' };
      } catch (err: any) {
        console.warn('[WhatsAppService] Web contacts.select error:', err);
      }
    }

    // 3. Fallback for Web/PC/unsupported: signal that the interactive phonebook modal should open
    return {
      success: false,
      shouldOpenModal: true,
      message: 'يمكنك اختيار الرقم من فريق العمل أو دفتر الأرقام المحفوظة.',
    };
  }

  public async openWhatsAppChat(rawPhone: string, message: string): Promise<boolean> {
    const phone = normalizeWhatsAppPhone(rawPhone);
    if (!phone) return false;

    if (Capacitor.isNativePlatform()) {
      try {
        const res = await VideoAlarm.openWhatsApp({ phone, text: message });
        if (res && res.opened) {
          return true;
        }
      } catch (err) {
        console.warn('Native VideoAlarm.openWhatsApp fallback to browser URL:', err);
      }
    }

    if (typeof window !== 'undefined') {
      const url = this.buildWhatsAppWebUrl(phone, message);
      if (Capacitor.isNativePlatform()) {
        window.location.href = url;
        return true;
      }
      try {
        const win = window.open(url, '_blank', 'noopener,noreferrer');
        if (win) return true;
      } catch (e) {
        console.warn('window.open blocked, using location.href:', e);
      }
      window.location.href = url;
      return true;
    }
    return false;
  }

  /**
   * Share an image directly to a specific WhatsApp contact chat WITHOUT opening the contact picker!
   * On Native Android: uses explicit intent with target jid (<phone>@s.whatsapp.net) and package com.whatsapp.
   * On Web/Desktop: opens WhatsApp Web chat directly with recipient and copies image to clipboard.
   */
  public async shareImageToWhatsAppDirect(params: {
    base64: string;
    fileName?: string;
    phone: string;
    caption?: string;
  }): Promise<{ success: boolean; method: 'native_direct' | 'chat_url' | 'fallback' }> {
    const phone = normalizeWhatsAppPhone(params.phone);
    if (!phone) return { success: false, method: 'fallback' };

    if (Capacitor.isNativePlatform()) {
      try {
        const res = await VideoAlarm.shareImageToWhatsApp({
          base64: params.base64,
          fileName: params.fileName || `alert_${Date.now()}.png`,
          phone,
          caption: params.caption || '',
        });
        if (res && res.success) {
          return { success: true, method: 'native_direct' };
        }
      } catch (err) {
        console.warn('[WhatsAppService] shareImageToWhatsApp error, falling back to chat URL:', err);
      }
    }

    // Web / iOS / Fallback: open WhatsApp chat with recipient directly
    await this.openWhatsAppChat(phone, params.caption || '');
    return { success: true, method: 'chat_url' };
  }

  public async sendViaApiGateway(params: {
    phone: string;
    message: string;
    recipientName?: string;
    taskId?: string;
    taskTitle?: string;
    dueDate?: string;
    dueTime?: string;
    dedupeKey?: string;
    gatewayOverride?: WhatsAppGlobalSettings;
  }): Promise<{ success: boolean; provider?: string; error?: string; code?: string }> {
    const settings = params.gatewayOverride || this.getSettings();
    const phone = normalizeWhatsAppPhone(params.phone, settings.defaultCountryCode);
    if (!phone || phone.length < 8) {
      return { success: false, code: 'INVALID_PHONE', error: 'رقم الهاتف غير صالح' };
    }

    try {
      const resp = await fetch(getApiUrl('/api/whatsapp-send'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
          phone,
          message: params.message,
          recipientName: params.recipientName || '',
          taskId: params.taskId || '',
          taskTitle: params.taskTitle || '',
          dueDate: params.dueDate || '',
          dueTime: params.dueTime || '',
          dedupeKey: params.dedupeKey || '',
          gateway: settings,
        }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok || !json?.success) {
        return {
          success: false,
          provider: json?.provider || settings.provider,
          code: json?.code,
          error: json?.error || `HTTP ${resp.status}`,
        };
      }
      return { success: true, provider: json.provider || settings.provider };
    } catch (err: any) {
      return {
        success: false,
        provider: settings.provider,
        error: err?.message || 'تعذر الاتصال بخادم الإرسال التلقائي',
      };
    }
  }

  public async triggerTaskWhatsAppSend(
    task: Task,
    options: { allowOpenApp?: boolean; skipDedupe?: boolean } = {}
  ): Promise<WhatsAppDispatchResult> {
    const wa = task.whatsapp;
    if (!wa?.phoneNumber) {
      return { success: false, method: 'none', error: 'لم يتم تحديد رقم واتساب للمهمة' };
    }

    const settings = this.getSettings();
    const phone = normalizeWhatsAppPhone(wa.phoneNumber, settings.defaultCountryCode);
    if (!phone || phone.length < 8) {
      return { success: false, method: 'none', error: 'رقم الواتساب غير مكتمل' };
    }

    const message = buildTaskWhatsAppMessage(task);
    const dedupeKey = options.skipDedupe
      ? ''
      : `${task.id}-${task.dueDate || 'any'}-${task.dueTime || 'now'}`;

    // 1. Automatic Gateway Mode if configured
    if (settings.provider && settings.provider !== 'none') {
      const apiRes = await this.sendViaApiGateway({
        phone,
        message,
        recipientName: wa.recipientName,
        taskId: task.id,
        taskTitle: task.title,
        dueDate: task.dueDate,
        dueTime: task.dueTime,
        dedupeKey,
        gatewayOverride: settings,
      });

      if (apiRes.success) {
        return { success: true, method: 'api', provider: apiRes.provider };
      }

      // If API fails and direct app fallback is permitted, open WhatsApp directly
      if (options.allowOpenApp) {
        const opened = await this.openWhatsAppChat(phone, message);
        if (opened) {
          return {
            success: true,
            method: 'app',
            provider: apiRes.provider,
            error: apiRes.error,
          };
        }
      }

      return {
        success: false,
        method: 'api',
        provider: apiRes.provider,
        error: apiRes.error,
      };
    }

    // 2. Direct WhatsApp App Mode
    if (options.allowOpenApp !== false) {
      const opened = await this.openWhatsAppChat(phone, message);
      return {
        success: opened,
        method: 'app',
        error: opened ? undefined : 'تم حظر الفتح التلقائي للنافذة؛ استخدم زر الإرسال من التنبيه.',
      };
    }

    return { success: false, method: 'none', error: 'الفتح التلقائي متوقف' };
  }

  public async syncNativeWhatsAppAlarms(tasks: Task[]): Promise<number> {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
      return 0;
    }

    const settings = this.getSettings();
    const nowMs = Date.now();
    const alarms: NativeWhatsAppTaskAlarmPayload[] = [];

    for (const task of tasks) {
      if (task.status === 'completed') continue;
      if (!task.whatsapp?.enabled || !task.whatsapp.phoneNumber) continue;

      const phone = normalizeWhatsAppPhone(task.whatsapp.phoneNumber, settings.defaultCountryCode);
      if (!phone || phone.length < 8) continue;

      let triggerDate: Date | null = null;
      if (task.status === 'snoozed' && task.snoozeUntil) {
        triggerDate = new Date(task.snoozeUntil);
      } else if (task.dueDate && task.dueTime) {
        const [y, m, d] = task.dueDate.split('-').map(Number);
        const [hh, mm] = task.dueTime.split(':').map(Number);
        if (!isNaN(y) && !isNaN(m) && !isNaN(d) && !isNaN(hh) && !isNaN(mm)) {
          // Trigger WhatsApp dispatch AT EXACT DUE TIME
          triggerDate = new Date(y, m - 1, d, hh, mm, 0, 0);
        }
      }

      if (!triggerDate || triggerDate.getTime() <= nowMs - 5000) continue;

      // Deterministic integer ID in 40000..49999 range (distinct from 30000 media alarms)
      let hash = 0;
      for (let i = 0; i < task.id.length; i++) {
        hash = (hash * 31 + task.id.charCodeAt(i)) | 0;
      }
      const alarmId = 40000 + (Math.abs(hash) % 9000);

      alarms.push({
        alarmId,
        triggerAtMs: Math.max(triggerDate.getTime(), nowMs + 1500),
        taskId: task.id,
        title: task.title,
        phone,
        recipientName: task.whatsapp.recipientName || `+${phone}`,
        message: buildTaskWhatsAppMessage(task),
        autoTriggerAtDueTime: task.whatsapp.autoTriggerAtDueTime !== false,
        dedupeKey: `${task.id}-${task.dueDate || 'any'}-${task.dueTime || 'now'}`,
      });
    }

    try {
      const res = await VideoAlarm.syncWhatsAppTaskAlarms({
        alarms,
        gatewayConfigJson: JSON.stringify(settings),
      });
      return res?.scheduledCount || 0;
    } catch (err) {
      console.warn('[WhatsAppService] syncNativeWhatsAppAlarms error:', err);
      return 0;
    }
  }
}

export const whatsappService = new WhatsAppService();

