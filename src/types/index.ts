export type TaskCategory = 'clinic' | 'work' | 'meeting' | 'dev' | 'admin' | 'personal' | 'health';
export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low';
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'snoozed';
export type TaskRepeat = 'none' | 'daily' | 'workdays' | 'weekly';

export type TaskAudioMode = 'tts' | 'chime' | 'attachment' | 'custom' | 'record' | 'none';
export type MediaType = 'audio' | 'video';

export interface TaskAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  createdAt: string;
  cloudUrl?: string;
}

export type WhatsAppGatewayProvider = 'none' | 'greenapi' | 'ultramsg' | 'callmebot' | 'meta_cloud' | 'webhook';

export interface Employee {
  id: string;
  name: string;
  role?: string;
  department?: string;
  phone?: string;
  whatsappPhone?: string;
  email?: string;
  avatar?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface WhatsAppSavedContact {
  id: string;
  name: string;
  phone: string;
  employeeId?: string;
}

export interface WhatsAppGlobalSettings {
  provider: WhatsAppGatewayProvider;
  defaultCountryCode: string;
  greenApiInstanceId?: string;
  greenApiToken?: string;
  greenApiHost?: string;
  ultraMsgInstanceId?: string;
  ultraMsgToken?: string;
  callMeBotApiKey?: string;
  metaPhoneNumberId?: string;
  metaAccessToken?: string;
  webhookUrl?: string;
  webhookSecret?: string;
  savedContacts: WhatsAppSavedContact[];
  updatedAt?: string;
}

export interface WhatsAppRecipient {
  id?: string;
  name: string;
  phone: string;
  role?: string;
  employeeId?: string;
}

export interface WhatsAppReminderConfig {
  enabled: boolean;
  phoneNumber: string;
  recipientName?: string;
  customMessage?: string;
  autoTriggerAtDueTime?: boolean;
  includeAttachmentsLinks?: boolean;
  lastSentAt?: string;
  lastSendStatus?: 'sent_api' | 'opened_app' | 'failed';
  lastSendError?: string;
  // Multi-recipient & Group dispatch
  recipients?: WhatsAppRecipient[];
  isGroupDispatch?: boolean;
  groupName?: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  category: TaskCategory;
  priority: TaskPriority;
  dueDate: string; // YYYY-MM-DD
  dueTime: string; // HH:mm
  reminderMinutesBefore: number; // 0, 5, 10, 15, 30
  voiceMessage?: string;
  audioMode?: TaskAudioMode;
  customAudioId?: string;
  customAudioName?: string;
  customMediaType?: MediaType;
  attachments?: TaskAttachment[];
  whatsapp?: WhatsAppReminderConfig;
  status: TaskStatus;
  repeat: TaskRepeat;
  createdAt: string;
  updatedAt?: string;
  completedAt?: string;
  snoozeUntil?: string; // ISO string
  lastRemindedAt?: string;
  lastDueAlarmAt?: string;
  cloudUrl?: string;
  isArchived?: boolean;
  archivedAt?: string;
  // Employee dossier link
  employeeId?: string;
  employeeName?: string;
  // Multiple assignees
  assignees?: WhatsAppRecipient[];
}

export type MasroufiCategory =
  | 'project'
  | 'task'
  | 'transport'
  | 'supplies'
  | 'hospitality'
  | 'maintenance'
  | 'official'
  | 'clinic'
  | 'other';

export type MasroufiTransactionType = 'custody_in' | 'expense' | 'topup' | 'return_settlement';

export interface CustodyRecord {
  id: string;
  title: string;
  amount: number; // Initial + top-ups total received
  initialAmount: number;
  currency: string;
  source?: string;
  linkedTaskId?: string;
  linkedTaskTitle?: string;
  status: 'active' | 'settled';
  date: string; // YYYY-MM-DD
  settledAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MasroufiTransaction {
  id: string;
  type: MasroufiTransactionType;
  custodyId?: string;
  projectOrTaskName: string;
  linkedTaskId?: string;
  title: string;
  amount: number;
  category: MasroufiCategory;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  notes?: string;
  attachments?: TaskAttachment[];
  createdViaVoice?: boolean;
  rawVoiceText?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MasroufiCloudState {
  custodies: CustodyRecord[];
  transactions: MasroufiTransaction[];
  deletedCustodyIds?: string[];
  deletedTransactionIds?: string[];
  updatedAt?: string;
}

export interface StoredMediaMeta {
  id: string;
  name: string;
  size: number;
  type: string;
  mediaType: MediaType;
  duration?: number;
  thumbnail?: string;
  createdAt: string;
  category?: 'task' | 'azan' | 'scheduled' | 'custom';
  cloudUrl?: string;
}

// Backward compatibility alias
export type StoredAudioMeta = StoredMediaMeta;

export interface ScheduledMedia {
  id: string;
  title: string;
  description?: string;
  mediaId: string;
  mediaName: string;
  mediaType: MediaType;
  duration?: number;
  thumbnail?: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:mm
  repeat: TaskRepeat;
  volume: number; // 0 to 1
  enabled: boolean;
  createdAt: string;
  lastPlayedAt?: string;
  cloudUrl?: string;
  // Aliases for compatibility
  audioId?: string;
  audioName?: string;
  audioDuration?: number;
}

// Backward compatibility alias
export type ScheduledAudio = ScheduledMedia;

export type PrayerId = 'fajr' | 'sunrise' | 'duha' | 'dhuhr' | 'asr' | 'maghrib' | 'isha' | 'qiyam';

export interface PrayerInfo {
  id: PrayerId;
  arabicName: string;
  time: Date;
  timeString: string;
  formatted12h: string;
  isNext: boolean;
  isPassed: boolean;
}

export interface CityPreset {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
  method: string;
}

export interface PrayerSettings {
  cityName: string;
  countryName: string;
  latitude: number;
  longitude: number;
  method: 'Egyptian' | 'UmmAlQura' | 'MuslimWorldLeague' | 'Dubai' | 'Qatar' | 'Kuwait' | 'NorthAmerica' | 'Karachi';
  madhab: 'shafi' | 'hanafi';
  preAzanReminderMinutes: number; // 5, 10, 15
  enablePreAzanAlert: boolean;
  enableAzanAudio: boolean;
  azanReciter: 'takbeerat' | 'mishary' | 'abdulbasit' | 'makkah' | 'custom';
  customAzanAudioId?: string;
  customAzanName?: string;
  enableDuaaAfterAzan: boolean;
  duhaTimeMode?: 'auto' | 'custom';
  duhaCustomTime?: string;
  qiyamTimeMode?: 'auto' | 'custom';
  qiyamCustomTime?: string;
  updatedAt?: string;
}

export interface AudioSettings {
  masterVolume: number; // 0 to 1
  enableTts: boolean;
  ttsVoiceURI: string;
  ttsRate: number; // 0.7 to 1.3
  ttsPitch: number;
  chimeSound: 'modern' | 'bell' | 'marimba' | 'soft';
  enableSoundEffects: boolean;
  soundMuted: boolean;
  updatedAt?: string;
}

export interface ActiveAlert {
  id: string;
  type: 'task' | 'azan' | 'pre_azan' | 'scheduled_audio' | 'scheduled_media';
  title: string;
  message: string;
  priority?: TaskPriority;
  timestamp: string;
  taskId?: string;
  prayerId?: PrayerId;
  scheduledAudioId?: string;
  scheduledMediaId?: string;
  audioName?: string;
  mediaName?: string;
  mediaType?: MediaType;
  videoUrl?: string;
  audioUrl?: string;
  isCustomAudio?: boolean;
  canSnooze?: boolean;
  whatsappPhone?: string;
  whatsappRecipientName?: string;
  whatsappMessage?: string;
  whatsappAutoSentStatus?: 'sent_api' | 'opened_app' | 'pending_open' | 'failed';
  whatsappAutoSentError?: string;
}

export type AthkarCategory =
  | 'all'
  | 'morning'
  | 'evening'
  | 'prayer'
  | 'sleep'
  | 'wake'
  | 'ruqyah'
  | 'work'
  | 'distress'
  | 'quranic'
  | 'custom'
  | 'favorites';

export interface AthkarVideoItem {
  id: string;
  name: string;
  mediaId: string;
  cloudUrl?: string;
  duration?: number;
  size?: number;
  thumbnail?: string;
  category?: AthkarCategory;
  createdAt: string;
  updatedAt?: string;
}

export interface AthkarItem {
  id: string;
  category: 'morning' | 'evening' | 'prayer' | 'sleep' | 'wake' | 'ruqyah' | 'work' | 'distress' | 'quranic' | 'custom';
  title?: string;
  text: string;
  count: number;
  reward?: string;
  reference?: string;
  audioUrl?: string;
  videoMediaId?: string;
  videoCloudUrl?: string;
  videoName?: string;
  videoDuration?: number;
  videoSize?: number;
  mood?: 'anxiety' | 'distress' | 'gratitude' | 'fatigue' | 'guidance';
  isCustom?: boolean;
}
