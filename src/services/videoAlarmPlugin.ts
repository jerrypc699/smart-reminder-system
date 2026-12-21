import { registerPlugin, PluginListenerHandle } from '@capacitor/core';

export interface NativeScheduledAlarmPayload {
  alarmId: number;
  triggerAtMs: number;
  scheduledId: string;
  mediaId: string;
  mediaName: string;
  mediaType: 'video' | 'audio';
  title: string;
  description: string;
  cloudUrl: string;
  isVideo: boolean;
  isTestAlarm?: boolean;
  taskId?: string;
  attachmentId?: string;
  actionType?: string;
}

export interface ScheduledMediaLaunchEvent {
  scheduledId?: string;
  mediaId: string;
  mediaName?: string;
  mediaType?: 'video' | 'audio';
  title?: string;
  description?: string;
  cloudUrl?: string;
  isVideo?: boolean;
  isTestAlarm?: boolean;
  autoLaunchTimestamp?: number;
  taskId?: string;
  attachmentId?: string;
  actionType?: string;
}

export interface NativeWhatsAppTaskAlarmPayload {
  alarmId: number;
  triggerAtMs: number;
  taskId: string;
  title: string;
  phone: string;
  recipientName: string;
  message: string;
  autoTriggerAtDueTime: boolean;
  dedupeKey: string;
}

export interface AutoLaunchPermissionsStatus {
  overlayGranted: boolean;
  fullScreenGranted: boolean;
  exactAlarmGranted: boolean;
  batteryIgnored: boolean;
  sdkInt: number;
}

export interface VideoAlarmPluginInterface {
  syncVideoAlarms(options: { alarms: NativeScheduledAlarmPayload[] }): Promise<{ scheduledCount: number }>;
  scheduleSingleAlarm(options: { alarm: NativeScheduledAlarmPayload }): Promise<{ scheduled: boolean }>;
  getPendingLaunchMedia(): Promise<{ hasPending: boolean; media?: ScheduledMediaLaunchEvent }>;
  getAutoLaunchPermissions(): Promise<AutoLaunchPermissionsStatus>;
  requestOverlayPermission(): Promise<void>;
  requestFullScreenPermission(): Promise<void>;
  requestBatteryOptimizationExemption(): Promise<void>;
  requestExactAlarmPermission(): Promise<void>;
  openWhatsApp(options: { phone: string; text: string }): Promise<{ opened: boolean }>;
  shareImageToWhatsApp(options: {
    base64: string;
    fileName: string;
    phone: string;
    caption?: string;
  }): Promise<{ success: boolean; openedDirect: boolean; error?: string }>;
  syncWhatsAppTaskAlarms(options: {
    alarms: NativeWhatsAppTaskAlarmPayload[];
    gatewayConfigJson: string;
  }): Promise<{ scheduledCount: number }>;
  saveAndOpenFile(options: {
    base64: string;
    fileName: string;
    mimeType?: string;
    share?: boolean;
  }): Promise<{ success: boolean; savedToDownloads: boolean; fileName: string }>;
  boostVolumeForAlarm?(): Promise<void>;
  speakText?(options: { text: string; dedupeKey?: string; playChimeFirst?: boolean }): Promise<{ success: boolean }>;
  stopSpeech?(): Promise<void>;
  pickContact(): Promise<{
    success: boolean;
    name?: string;
    phone?: string;
    cancelled?: boolean;
    message?: string;
  }>;
  addListener(
    eventName: 'scheduledMediaLaunch',
    listenerFunc: (data: ScheduledMediaLaunchEvent) => void
  ): Promise<PluginListenerHandle>;
}

export const VideoAlarm = registerPlugin<VideoAlarmPluginInterface>('VideoAlarm');

