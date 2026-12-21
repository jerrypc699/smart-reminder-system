import { Task, Employee, ScheduledMedia, PrayerSettings, AudioSettings, StoredMediaMeta, WhatsAppGlobalSettings, MasroufiCloudState } from '../types';
import type { MySystemsCloudState } from './mySystemsService';
import { upload } from '@vercel/blob/client';
import { getApiUrl } from '../config/api';

export interface CloudSyncPayload {
  tasks: Task[];
  employees?: Employee[];
  scheduledMedia: ScheduledMedia[];
  mediaLibrary?: StoredMediaMeta[];
  prayerSettings?: PrayerSettings;
  audioSettings?: AudioSettings;
  whatsappSettings?: WhatsAppGlobalSettings;
  dailySystem?: any;
  athkar?: any;
  masroufi?: MasroufiCloudState;
  mySystems?: MySystemsCloudState;
  updatedAt?: string;
  sourceDevice?: string;
  deletedTaskIds?: string[];
  deletedEmployeeIds?: string[];
  deletedScheduledIds?: string[];
  deletedHabitIds?: string[];
  deletedMediaIds?: string[];
  deletedAthkarVideoIds?: string[];
  deletedCustomAthkarIds?: string[];
  tombstones?: {
    taskIds?: string[];
    employeeIds?: string[];
    scheduledIds?: string[];
    habitIds?: string[];
    mediaIds?: string[];
    athkarVideoIds?: string[];
    customAthkarIds?: string[];
  };
  forceWipe?: boolean;
}

export interface SyncResult {
  success: boolean;
  uploadedMediaCount: number;
  tasksCount: number;
  employeesCount?: number;
  scheduledCount: number;
  error?: string;
}

class VercelCloudSyncService {
  private lastKnownUpdate: string = '';
  private lastPayload: CloudSyncPayload | null = null;
  private pollingInterval: any = null;
  private isFetching: boolean = false;
  private isPushing: boolean = false;
  private hasFetchedOnce: boolean = false;
  private listeners: Set<(payload: CloudSyncPayload) => void> = new Set();
  private pushQueue: Promise<any> = Promise.resolve();
  private localMutationSeq: number = 0;
  private hasDirtyLocalChanges: boolean = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const handleWakeup = () => {
        if (this.hasDirtyLocalChanges) {
          this.pushCurrentState().catch(console.warn);
        } else {
          this.fetchFromCloud(true);
        }
      };
      // Instant check on tab focus, visibility, reconnect, or native mobile resume (0 ms latency)
      window.addEventListener('focus', handleWakeup);
      window.addEventListener('online', handleWakeup);
      window.addEventListener('pageshow', handleWakeup);
      document.addEventListener('resume', handleWakeup);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          handleWakeup();
        }
      });
    }
  }

  private enqueuePush<T>(task: () => Promise<T>): Promise<T> {
    this.localMutationSeq++;
    const next = this.pushQueue.then(task, task);
    this.pushQueue = next.catch(() => {});
    return next;
  }

  public isAvailable(): boolean {
    return true;
  }

  public getIsSyncing(): boolean {
    return this.isFetching || this.isPushing;
  }

  public hasSyncedFromCloud(): boolean {
    return this.hasFetchedOnce;
  }

  public getLastKnownUpdate(): string {
    return this.lastKnownUpdate;
  }

  /**
   * Subscribe to ultra-fast real-time cloud updates (polls every 2.0 seconds for instant sync)
   */
  public subscribe(callback: (payload: CloudSyncPayload) => void): () => void {
    this.listeners.add(callback);

    // Deliver already cached cloud payload immediately to the new subscriber
    if (this.lastPayload) {
      try {
        callback(this.lastPayload);
      } catch (err) {
        console.warn('Initial subscriber callback error:', err);
      }
    }

    if (!this.pollingInterval && typeof window !== 'undefined') {
      // Immediate full fetch on mount
      this.fetchFromCloud(true);

      // Fast 3.5s D1 delta-polling (`?since=...` returns ~40 bytes when unchanged, instant sync when changed)
      this.pollingInterval = setInterval(() => {
        if (typeof document === 'undefined' || !document.hidden) {
          if (this.hasDirtyLocalChanges && !this.isPushing) {
            this.pushCurrentState().catch(console.warn);
          } else {
            this.fetchFromCloud(false);
          }
        }
      }, 3500);
    } else {
      this.fetchFromCloud(true);
    }

    return () => {
      this.listeners.delete(callback);
      if (this.listeners.size === 0 && this.pollingInterval) {
        clearInterval(this.pollingInterval);
        this.pollingInterval = null;
      }
    };
  }

  private async applyIncomingPayload(data: CloudSyncPayload, notifyEvenIfSameTimestamp = false): Promise<void> {
    if (!data) return;
    this.lastPayload = data;
    this.hasFetchedOnce = true;

    // Authoritative Tombstones Synchronization across all devices
    if (data.tombstones) {
      try {
        const { taskService } = await import('./taskService');
        const { audioStorageService } = await import('./audioStorageService');
        const { dailySystemService } = await import('./dailySystemService');
        const { athkarStorageService } = await import('./athkarStorageService');
        if (Array.isArray(data.tombstones.taskIds)) taskService.markMultipleTasksDeleted(data.tombstones.taskIds);
        if (Array.isArray(data.tombstones.employeeIds)) taskService.markMultipleEmployeesDeleted(data.tombstones.employeeIds);
        if (Array.isArray(data.tombstones.scheduledIds)) audioStorageService.markMultipleScheduledDeleted(data.tombstones.scheduledIds);
        if (Array.isArray(data.tombstones.mediaIds)) audioStorageService.markMultipleMediaDeleted(data.tombstones.mediaIds);
        if (Array.isArray(data.tombstones.habitIds)) dailySystemService.markMultipleHabitsDeleted(data.tombstones.habitIds);
        if (Array.isArray(data.tombstones.athkarVideoIds)) athkarStorageService.markAthkarVideosDeleted(data.tombstones.athkarVideoIds);
        if (Array.isArray(data.tombstones.customAthkarIds)) athkarStorageService.markCustomAthkarDeleted(data.tombstones.customAthkarIds);
      } catch (tombErr) {
        console.warn('Failed to apply cloud tombstones:', tombErr);
      }
    }

    // Sync Daily System State (field-level timestamp-aware merge)
    if (data.dailySystem) {
      try {
        const { dailySystemService } = await import('./dailySystemService');
        dailySystemService.mergeFromCloud(data.dailySystem);
      } catch (dailyErr) {
        console.warn('Failed to apply cloud dailySystem:', dailyErr);
      }
    }

    // Sync Athkar State
    if (data.athkar) {
      try {
        const { athkarStorageService } = await import('./athkarStorageService');
        athkarStorageService.importState(data.athkar);
      } catch (athkarErr) {
        console.warn('Failed to apply cloud athkar:', athkarErr);
      }
    }

    // Sync Masroufi (Custody & Expenses) State
    if (data.masroufi) {
      try {
        const { masroufiService } = await import('./masroufiService');
        masroufiService.mergeFromCloud(data.masroufi);
      } catch (masroufiErr) {
        console.warn('Failed to apply cloud masroufi:', masroufiErr);
      }
    }

    // Sync My Systems (linked external systems) State
    if (data.mySystems) {
      try {
        const { mySystemsService } = await import('./mySystemsService');
        mySystemsService.mergeFromCloud(data.mySystems);
      } catch (sysErr) {
        console.warn('Failed to apply cloud mySystems:', sysErr);
      }
    }

    // Update Native Filesystem Vault for offline survival across updates
    try {
      const { appPersistenceService } = await import('./appPersistenceService');
      appPersistenceService.triggerSave('cloud_fetch');
    } catch {}

    if (data.updatedAt && (notifyEvenIfSameTimestamp || data.updatedAt !== this.lastKnownUpdate)) {
      this.lastKnownUpdate = data.updatedAt;
      this.listeners.forEach((cb) => {
        try {
          cb(data);
        } catch (e) {
          console.warn('Error in cloud sync listener:', e);
        }
      });
    }
  }

  /**
   * Fetch current cloud state from Cloudflare D1 with zero-CORS-preflight clean GET
   */
  public async fetchFromCloud(forceFull = false): Promise<CloudSyncPayload | null> {
    if (this.isFetching || this.isPushing) return this.lastPayload;
    this.isFetching = true;
    const seqBeforeFetch = this.localMutationSeq;

    try {
      const sinceParam = !forceFull && this.lastKnownUpdate ? `&since=${encodeURIComponent(this.lastKnownUpdate)}` : '';
      const res = await fetch(getApiUrl(`/api/sync?t=${Date.now()}${sinceParam}`), {
        cache: 'no-store',
      });

      this.isFetching = false;
      if (!res.ok) return null;

      // Discard stale GET response if a local mutation/delete started while this fetch was in-flight
      if (this.localMutationSeq !== seqBeforeFetch) {
        return this.lastPayload;
      }

      const raw: any = await res.json();
      if (raw && raw.unchanged) {
        this.hasFetchedOnce = true;
        return this.lastPayload;
      }

      const data: CloudSyncPayload = raw;
      await this.applyIncomingPayload(data, forceFull && !this.lastPayload);
      return data;
    } catch (err) {
      this.isFetching = false;
      return null;
    }
  }

  /**
   * Push current state to Cloudflare D1 (strictly serialized via pushQueue so concurrent edits/deletes never race)
   */
  public pushToCloud(payload: Omit<CloudSyncPayload, 'updatedAt'>): Promise<boolean> {
    return this.enqueuePush(() => this._executePushToCloud(payload));
  }

  private async _executePushToCloud(payload: Omit<CloudSyncPayload, 'updatedAt'>): Promise<boolean> {
    // Guard against fresh install blowing away cloud data before first pull
    if (!this.hasFetchedOnce && typeof window !== 'undefined') {
      try {
        await this.fetchFromCloud();
      } catch (e) {
        // continue
      }
    }

    // Ultra-Safety Guard: Prevent accidental wipe if client has empty data but cloud has data
    if (!payload.forceWipe && this.lastPayload) {
      if ((this.lastPayload.tasks?.length || 0) > 0 && (!payload.tasks || payload.tasks.length === 0)) {
        console.warn('[CloudSync] Guarded push: Retaining existing cloud tasks.');
        payload.tasks = this.lastPayload.tasks;
      }
      if (this.lastPayload.dailySystem?.days && Object.keys(this.lastPayload.dailySystem.days).length > 0) {
        if (!payload.dailySystem || !payload.dailySystem.days || Object.keys(payload.dailySystem.days).length === 0) {
          console.warn('[CloudSync] Guarded push: Retaining existing cloud daily system.');
          payload.dailySystem = this.lastPayload.dailySystem;
        }
      }
    }

    this.isPushing = true;
    try {
      const res = await fetch(getApiUrl('/api/sync'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
        },
        body: JSON.stringify({
          ...payload,
          sourceDevice: typeof navigator !== 'undefined' && navigator.userAgent.includes('Mobile') ? 'Mobile' : 'PC',
        }),
      });

      this.isPushing = false;
      if (!res.ok) {
        this.hasDirtyLocalChanges = true;
        return false;
      }

      this.hasDirtyLocalChanges = false;
      const result = await res.json();
      if (result && result.data) {
        // Apply merged cloud response immediately so any tasks created on another device
        // right before this push are never missed!
        await this.applyIncomingPayload(result.data, true);
      } else if (result.updatedAt) {
        this.lastKnownUpdate = result.updatedAt;
      }

      // Automatically mirror state to permanent native filesystem and master vault
      try {
        const { appPersistenceService } = await import('./appPersistenceService');
        appPersistenceService.triggerSave('cloud_pushed');
      } catch {}

      return true;
    } catch (err) {
      console.warn('Vercel Cloud Push warning:', err);
      this.isPushing = false;
      this.hasDirtyLocalChanges = true;
      return false;
    }
  }

  /**
   * Fast, lightweight (~12 KB) delta push exclusively for Daily System changes (prayers, water, habits).
   * Avoids uploading 370+ KB of media thumbnails on every tap and completes in ~150ms.
   */
  public pushDailySystemDelta(
    dailySystemSnapshot?: any,
    deletedHabitIds?: string[]
  ): Promise<boolean> {
    if (typeof window === 'undefined') return Promise.resolve(false);
    return this.enqueuePush(async () => {
      if (!this.hasFetchedOnce) {
        try {
          await this.fetchFromCloud(true);
        } catch {}
      }

      try {
        const { dailySystemService } = await import('./dailySystemService');
        // Re-export AFTER any initial fetch merge so local newer timestamps + cloud days are unified
        const freshDaily = dailySystemService.exportForCloud() || dailySystemSnapshot;
        const freshDeletedHabits = Array.from(
          new Set([...(deletedHabitIds || []), ...dailySystemService.getDeletedHabitIds()])
        );

        this.isPushing = true;
        const res = await fetch(getApiUrl('/api/sync?compact=1'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
          },
          body: JSON.stringify({
            dailySystem: freshDaily,
            deletedHabitIds: freshDeletedHabits,
            sourceDevice:
              typeof navigator !== 'undefined' && navigator.userAgent.includes('Mobile') ? 'Mobile' : 'PC',
          }),
        });
        this.isPushing = false;

        if (!res.ok) {
          this.hasDirtyLocalChanges = true;
          return false;
        }
        this.hasDirtyLocalChanges = false;
        const result = await res.json();

        const returnedDaily = result?.dailySystem || result?.data?.dailySystem;
        if (returnedDaily) {
          dailySystemService.mergeFromCloud(returnedDaily);
          if (this.lastPayload) {
            this.lastPayload = {
              ...this.lastPayload,
              dailySystem: dailySystemService.exportForCloud(),
              updatedAt: result.updatedAt || this.lastPayload.updatedAt,
            };
          }
        }
        if (result?.updatedAt) {
          this.lastKnownUpdate = result.updatedAt;
        }

        try {
          const { appPersistenceService } = await import('./appPersistenceService');
          appPersistenceService.triggerSave('daily_delta_pushed');
        } catch {}

        return true;
      } catch (err) {
        this.isPushing = false;
        this.hasDirtyLocalChanges = true;
        console.warn('pushDailySystemDelta warning:', err);
        return false;
      }
    });
  }

  /**
   * Fast, lightweight (~1 KB) delta push exclusively for PrayerSettings changes
   * (e.g. custom Duha / Qiyam times, city, or reciter) so cloud never reverts them.
   */
  public pushPrayerSettingsDelta(prayerSettings: PrayerSettings): Promise<boolean> {
    if (typeof window === 'undefined') return Promise.resolve(false);
    return this.enqueuePush(async () => {
      if (!this.hasFetchedOnce) {
        try {
          await this.fetchFromCloud(true);
        } catch {}
      }

      try {
        const stamped: PrayerSettings = {
          ...prayerSettings,
          updatedAt: prayerSettings.updatedAt || new Date().toISOString(),
        };

        this.isPushing = true;
        const res = await fetch(getApiUrl('/api/sync?compact=1'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
          },
          body: JSON.stringify({
            prayerSettings: stamped,
            sourceDevice:
              typeof navigator !== 'undefined' && navigator.userAgent.includes('Mobile') ? 'Mobile' : 'PC',
          }),
        });
        this.isPushing = false;

        if (!res.ok) {
          this.hasDirtyLocalChanges = true;
          return false;
        }
        this.hasDirtyLocalChanges = false;
        const result = await res.json();

        if (this.lastPayload) {
          this.lastPayload = {
            ...this.lastPayload,
            prayerSettings: result?.prayerSettings || result?.data?.prayerSettings || stamped,
            updatedAt: result?.updatedAt || this.lastPayload.updatedAt,
          };
        }
        if (result?.updatedAt) {
          this.lastKnownUpdate = result.updatedAt;
        }

        try {
          const { appPersistenceService } = await import('./appPersistenceService');
          appPersistenceService.triggerSave('prayer_settings_pushed');
        } catch {}

        return true;
      } catch (err) {
        this.isPushing = false;
        this.hasDirtyLocalChanges = true;
        console.warn('pushPrayerSettingsDelta warning:', err);
        return false;
      }
    });
  }

  /**
   * Fast, lightweight (~1 KB) delta push exclusively for My Systems links
   */
  public pushMySystemsDelta(mySystemsSnapshot?: MySystemsCloudState): Promise<boolean> {
    if (typeof window === 'undefined') return Promise.resolve(false);
    return this.enqueuePush(async () => {
      if (!this.hasFetchedOnce) {
        try {
          await this.fetchFromCloud(true);
        } catch {}
      }

      try {
        const { mySystemsService } = await import('./mySystemsService');
        const freshSystems = mySystemsSnapshot || mySystemsService.exportForCloud();

        this.isPushing = true;
        const res = await fetch(getApiUrl('/api/sync?compact=1'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
          },
          body: JSON.stringify({
            mySystems: freshSystems,
            sourceDevice:
              typeof navigator !== 'undefined' && navigator.userAgent.includes('Mobile') ? 'Mobile' : 'PC',
          }),
        });
        this.isPushing = false;

        if (!res.ok) {
          this.hasDirtyLocalChanges = true;
          return false;
        }
        this.hasDirtyLocalChanges = false;
        const result = await res.json();

        const returnedSystems = result?.mySystems || result?.data?.mySystems;
        if (returnedSystems) {
          mySystemsService.mergeFromCloud(returnedSystems);
          if (this.lastPayload) {
            this.lastPayload = {
              ...this.lastPayload,
              mySystems: mySystemsService.exportForCloud(),
              updatedAt: result.updatedAt || this.lastPayload.updatedAt,
            };
          }
        }
        if (result?.updatedAt) {
          this.lastKnownUpdate = result.updatedAt;
        }
        return true;
      } catch (err) {
        this.isPushing = false;
        this.hasDirtyLocalChanges = true;
        console.warn('pushMySystemsDelta warning:', err);
        return false;
      }
    });
  }

  /**
   * Push the entire unified state (tasks, employees, scheduledMedia, dailySystem, etc.)
   * safely gathered from local stores, preventing any partial overwrite.
   */
  public async pushCurrentState(partial?: Partial<CloudSyncPayload>): Promise<boolean> {
    if (typeof window === 'undefined') return false;

    // Guard: Always ensure cloud data has been loaded at least once before pushing
    if (!this.hasFetchedOnce) {
      await this.fetchFromCloud();
    }

    try {
      const { taskService } = await import('./taskService');
      const { audioStorageService } = await import('./audioStorageService');
      const { dailySystemService } = await import('./dailySystemService');
      const { athkarStorageService } = await import('./athkarStorageService');
      const { whatsappService } = await import('./whatsappService');
      const { masroufiService } = await import('./masroufiService');
      const { mySystemsService } = await import('./mySystemsService');
      const { prayerService } = await import('./prayerService');

      const tasks = partial?.tasks || taskService.getTasks();
      const employees = partial?.employees || taskService.getEmployees();
      const scheduledMedia = partial?.scheduledMedia || audioStorageService.getScheduledMedias();
      const mediaLibrary = partial?.mediaLibrary || audioStorageService.getMetaRegistry();
      const dailySystem = partial?.dailySystem || dailySystemService.exportForCloud();
      const athkar = partial?.athkar || athkarStorageService.exportState();
      const whatsappSettings = partial?.whatsappSettings || whatsappService.getSettings();
      const masroufi = partial?.masroufi || masroufiService.exportForCloud();
      const mySystems = partial?.mySystems || mySystemsService.exportForCloud();
      const currentPrayerSettings = partial?.prayerSettings || prayerService.getSettings();
      let currentAudioSettings = partial?.audioSettings;
      if (!currentAudioSettings) {
        try {
          const aRaw = localStorage.getItem('smart_reminder_audio_settings_v1');
          if (aRaw) currentAudioSettings = JSON.parse(aRaw);
        } catch {}
      }

      const deletedTaskIds = Array.from(
        new Set([...(partial?.deletedTaskIds || []), ...taskService.getDeletedTaskIds()])
      );
      const deletedEmployeeIds = Array.from(
        new Set([...(partial?.deletedEmployeeIds || []), ...taskService.getDeletedEmployeeIds()])
      );
      const deletedScheduledIds = Array.from(
        new Set([...(partial?.deletedScheduledIds || []), ...audioStorageService.getDeletedScheduledIds()])
      );
      const deletedMediaIds = Array.from(
        new Set([...(partial?.deletedMediaIds || []), ...audioStorageService.getDeletedMediaIds()])
      );
      const deletedHabitIds = Array.from(
        new Set([...(partial?.deletedHabitIds || []), ...dailySystemService.getDeletedHabitIds()])
      );
      const deletedAthkarVideoIds = Array.from(
        new Set([...(partial?.deletedAthkarVideoIds || []), ...athkarStorageService.getDeletedAthkarVideoIds()])
      );
      const deletedCustomAthkarIds = Array.from(
        new Set([...(partial?.deletedCustomAthkarIds || []), ...athkarStorageService.getDeletedCustomAthkarIds()])
      );

      return await this.pushToCloud({
        tasks,
        employees,
        scheduledMedia,
        mediaLibrary,
        dailySystem,
        athkar,
        masroufi,
        mySystems,
        whatsappSettings,
        prayerSettings: currentPrayerSettings,
        audioSettings: currentAudioSettings,
        deletedTaskIds,
        deletedEmployeeIds,
        deletedScheduledIds,
        deletedMediaIds,
        deletedHabitIds,
        deletedAthkarVideoIds,
        deletedCustomAthkarIds,
        forceWipe: partial?.forceWipe,
      });
    } catch (err) {
      console.warn('pushCurrentState warning:', err);
      return false;
    }
  }

  /**
   * Upload any file (video, audio, PDF, image, Word, Excel, etc.) to Vercel Blob Cloud Storage.
   */
  public async uploadMediaFile(
    file: File | Blob, 
    filename: string, 
    onProgress?: (percent: number) => void,
    folder: string = 'media'
  ): Promise<string> {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    const isVideo = file.type.startsWith('video') || ['mp4', 'mov', 'webm', 'mkv', 'avi'].includes(ext);
    const isAudio = file.type.startsWith('audio') || ['mp3', 'wav', 'ogg', 'm4a', 'aac'].includes(ext);
    const fallbackExt = isVideo ? 'mp4' : isAudio ? 'mp3' : 'bin';
    const safeExt = ext || fallbackExt;
    const safeFilename = filename.includes('.') ? filename : `${filename}.${safeExt}`;

    // 1. Primary upload: Direct binary upload to Cloudflare Workers KV (/api/upload)
    try {
      onProgress?.(25);
      const res = await fetch(getApiUrl('/api/upload'), {
        method: 'POST',
        headers: {
          'x-filename': encodeURIComponent(safeFilename),
          'x-content-type': file.type || (isVideo ? 'video/mp4' : isAudio ? 'audio/mpeg' : 'application/octet-stream'),
        },
        body: file,
      });

      if (res.ok) {
        onProgress?.(100);
        const data = await res.json();
        return data.url;
      }
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || 'فشل رفع الملف إلى السحابة');
    } catch (directErr) {
      console.warn('Primary /api/upload failed, attempting legacy blob fallback...', directErr);
    }

    // 2. Legacy fallback: Vercel Blob client upload
    try {
      const newBlob = await upload(`dr-abdelaziz/${folder}/${Date.now()}_${safeFilename}`, file, {
        access: 'public',
        handleUploadUrl: getApiUrl('/api/blob-upload'),
        onUploadProgress: (progress) => {
          onProgress?.(Math.round(progress.percentage));
        },
      });
      return newBlob.url;
    } catch (err: any) {
      console.warn('All upload methods failed:', err);
      throw err;
    }
  }

  /**
   * Full Synchronous Push of All Local Tasks, Employees and Media Blobs to Cloud
   */
  public async syncAllLocalToCloud(
    onStatus?: (msg: string) => void
  ): Promise<SyncResult> {
    if (typeof window === 'undefined') {
      return { success: false, uploadedMediaCount: 0, tasksCount: 0, scheduledCount: 0 };
    }

    // Always fetch latest cloud state first before syncing local changes
    if (!this.hasFetchedOnce) {
      await this.fetchFromCloud();
    }

    this.isPushing = true;
    try {
      onStatus?.('جاري فحص البيانات المحلية...');

      const { audioStorageService } = await import('./audioStorageService');
      const { taskService } = await import('./taskService');

      const tasks = taskService.getTasks();
      const employees = taskService.getEmployees();
      const scheduledMedia = audioStorageService.getScheduledMedias();

      onStatus?.(`جاري فحص ملفات الوسائط (${scheduledMedia.length} مجدول)...`);
      let uploadedCount = 0;

      // Upload any scheduled media files that don't have cloudUrl yet
      for (let i = 0; i < scheduledMedia.length; i++) {
        const item = scheduledMedia[i];
        if (!item.cloudUrl) {
          onStatus?.(`جاري رفع الفيديو إلى السحابة: ${item.mediaName}...`);
          try {
            const blob = await audioStorageService.getMediaBlob(item.mediaId);
            if (blob) {
              const url = await this.uploadMediaFile(blob, item.mediaName);
              item.cloudUrl = url;
              uploadedCount++;
            }
          } catch (err) {
            console.warn(`Failed to upload ${item.mediaName}:`, err);
          }
        }
      }

      if (uploadedCount > 0) {
        audioStorageService.saveScheduledMedias(scheduledMedia);
      }

      // Also upload any task file attachments without cloudUrl yet
      const { taskAttachmentService } = await import('./taskAttachmentService');
      let uploadedTaskFilesCount = 0;
      for (const t of tasks) {
        if (t.attachments && t.attachments.length > 0) {
          for (const att of t.attachments) {
            if (!att.cloudUrl) {
              try {
                const blob = await taskAttachmentService.getAttachmentBlob(att.id);
                if (blob) {
                  att.cloudUrl = await this.uploadMediaFile(blob, att.name, undefined, 'attachments');
                  uploadedTaskFilesCount++;
                }
              } catch (err) {
                console.warn(`Failed to upload task attachment ${att.name}:`, err);
              }
            }
          }
        }
      }
      if (uploadedTaskFilesCount > 0) {
        taskService.saveTasks(tasks);
      }

      // Also upload any Masroufi expense invoice attachments without cloudUrl yet
      const { masroufiService } = await import('./masroufiService');
      const masroufiTxs = masroufiService.getTransactions();
      for (const tx of masroufiTxs) {
        if (tx.attachments && tx.attachments.length > 0) {
          let txAttUpdated = false;
          const updatedAtts = tx.attachments.map((a) => ({ ...a }));
          for (const att of updatedAtts) {
            if (!att.cloudUrl) {
              try {
                const blob = await taskAttachmentService.getAttachmentBlob(att.id);
                if (blob) {
                  att.cloudUrl = await this.uploadMediaFile(blob, att.name, undefined, 'invoices');
                  txAttUpdated = true;
                }
              } catch (err) {
                console.warn(`Failed to upload masroufi attachment ${att.name}:`, err);
              }
            }
          }
          if (txAttUpdated) {
            masroufiService.updateTransaction(tx.id, { attachments: updatedAtts });
          }
        }
      }

      onStatus?.('جاري تحديث السحابة المركزية...');

      const mediaLibrary = audioStorageService.getMetaRegistry();
      const { whatsappService } = await import('./whatsappService');
      const { dailySystemService } = await import('./dailySystemService');
      const { athkarStorageService } = await import('./athkarStorageService');
      const { mySystemsService } = await import('./mySystemsService');
      const { prayerService } = await import('./prayerService');

      // Also upload any Athkar videos that don't have a cloudUrl yet (e.g. added offline on mobile)
      const athkarVideos = athkarStorageService.getAthkarVideos();
      for (const vid of athkarVideos) {
        if (!vid.cloudUrl && vid.mediaId && !athkarStorageService.getDeletedAthkarVideoIds().includes(vid.id)) {
          try {
            const blob = await audioStorageService.getMediaBlob(vid.mediaId);
            if (blob) {
              const url = await this.uploadMediaFile(blob, vid.name || vid.id, undefined, 'media');
              if (url && !athkarStorageService.getDeletedAthkarVideoIds().includes(vid.id)) {
                athkarStorageService.updateAthkarVideo(vid.id, { cloudUrl: url });
                uploadedCount++;
              }
            }
          } catch (err) {
            console.warn(`Failed to upload athkar video ${vid.name}:`, err);
          }
        }
      }

      let currentAudioSettings: AudioSettings | undefined;
      try {
        const aRaw = localStorage.getItem('smart_reminder_audio_settings_v1');
        if (aRaw) currentAudioSettings = JSON.parse(aRaw);
      } catch {}

      const deletedTaskIds = taskService.getDeletedTaskIds();
      const deletedEmployeeIds = taskService.getDeletedEmployeeIds();
      const deletedScheduledIds = audioStorageService.getDeletedScheduledIds();
      const deletedMediaIds = audioStorageService.getDeletedMediaIds();
      const deletedHabitIds = dailySystemService.getDeletedHabitIds();
      const deletedAthkarVideoIds = athkarStorageService.getDeletedAthkarVideoIds();
      const deletedCustomAthkarIds = athkarStorageService.getDeletedCustomAthkarIds();

      const pushed = await this.pushToCloud({
        tasks: tasks.filter((t) => !taskService.isTaskDeleted(t.id)),
        employees: employees.filter((e) => !taskService.isEmployeeDeleted(e.id)),
        scheduledMedia: scheduledMedia.filter((m) => !audioStorageService.isScheduledDeleted(m.id)),
        mediaLibrary: mediaLibrary.filter((m) => !audioStorageService.isMediaDeleted(m.id)),
        whatsappSettings: whatsappService.getSettings(),
        prayerSettings: prayerService.getSettings(),
        audioSettings: currentAudioSettings,
        dailySystem: dailySystemService.exportForCloud(),
        athkar: athkarStorageService.exportState(),
        masroufi: masroufiService.exportForCloud(),
        mySystems: mySystemsService.exportForCloud(),
        deletedTaskIds,
        deletedEmployeeIds,
        deletedScheduledIds,
        deletedMediaIds,
        deletedHabitIds,
        deletedAthkarVideoIds,
        deletedCustomAthkarIds,
      });

      this.isPushing = false;

      if (pushed) {
        onStatus?.('تمت المزامنة بنجاح!');
        return {
          success: true,
          uploadedMediaCount: uploadedCount,
          tasksCount: tasks.length,
          employeesCount: employees.length,
          scheduledCount: scheduledMedia.length,
        };
      } else {
        throw new Error('فشل إرسال البيانات إلى السحابة');
      }
    } catch (err: any) {
      this.isPushing = false;
      onStatus?.(`خطأ أثناء المزامنة: ${err.message}`);
      return {
        success: false,
        uploadedMediaCount: 0,
        tasksCount: 0,
        scheduledCount: 0,
        error: err.message,
      };
    }
  }
}

export const vercelCloudSync = new VercelCloudSyncService();
