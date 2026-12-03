import { Coordinates, CalculationMethod, PrayerTimes, Madhab, Qibla } from 'adhan';
import { PrayerInfo, PrayerId, PrayerSettings, CityPreset } from '../types';

export const CITY_PRESETS: CityPreset[] = [
  // Egypt
  { name: 'القاهرة', country: 'مصر', latitude: 30.0444, longitude: 31.2357, method: 'Egyptian' },
  { name: 'الإسكندرية', country: 'مصر', latitude: 31.2001, longitude: 29.9187, method: 'Egyptian' },
  { name: 'الجيزة', country: 'مصر', latitude: 30.0131, longitude: 31.2089, method: 'Egyptian' },
  { name: 'المنصورة', country: 'مصر', latitude: 31.0409, longitude: 31.3785, method: 'Egyptian' },
  { name: 'أسيوط', country: 'مصر', latitude: 27.1809, longitude: 31.1837, method: 'Egyptian' },
  
  // Saudi Arabia
  { name: 'مكة المكرمة', country: 'السعودية', latitude: 21.4225, longitude: 39.8262, method: 'UmmAlQura' },
  { name: 'المدينة المنورة', country: 'السعودية', latitude: 24.4686, longitude: 39.6142, method: 'UmmAlQura' },
  { name: 'الرياض', country: 'السعودية', latitude: 24.7136, longitude: 46.6753, method: 'UmmAlQura' },
  { name: 'جدة', country: 'السعودية', latitude: 21.4858, longitude: 39.1925, method: 'UmmAlQura' },
  { name: 'الدمام', country: 'السعودية', latitude: 26.4207, longitude: 50.0888, method: 'UmmAlQura' },

  // UAE
  { name: 'دبي', country: 'الإمارات', latitude: 25.2048, longitude: 55.2708, method: 'Dubai' },
  { name: 'أبو ظبي', country: 'الإمارات', latitude: 24.4539, longitude: 54.3773, method: 'Dubai' },
  { name: 'الشارقة', country: 'الإمارات', latitude: 25.3573, longitude: 55.4033, method: 'Dubai' },

  // GCC & Levant
  { name: 'الدوحة', country: 'قطر', latitude: 25.2854, longitude: 51.531, method: 'Qatar' },
  { name: 'مدينة الكويت', country: 'الكويت', latitude: 29.3759, longitude: 47.9774, method: 'Kuwait' },
  { name: 'المنامة', country: 'البحرين', latitude: 26.2285, longitude: 50.586, method: 'UmmAlQura' },
  { name: 'مسقط', country: 'سلطنة عمان', latitude: 23.5859, longitude: 58.4059, method: 'MuslimWorldLeague' },
  { name: 'عمان', country: 'الأردن', latitude: 31.9454, longitude: 35.9284, method: 'MuslimWorldLeague' },
  { name: 'القدس الشريف', country: 'فلسطين', latitude: 31.7683, longitude: 35.2137, method: 'Egyptian' },
  { name: 'بيروت', country: 'لبنان', latitude: 33.8938, longitude: 35.5018, method: 'MuslimWorldLeague' },
  { name: 'دمشق', country: 'سوريا', latitude: 33.5138, longitude: 36.2765, method: 'MuslimWorldLeague' },
  { name: 'بغداد', country: 'العراق', latitude: 33.3152, longitude: 44.3661, method: 'MuslimWorldLeague' },

  // North Africa
  { name: 'الخرطوم', country: 'السودان', latitude: 15.5007, longitude: 32.5599, method: 'Egyptian' },
  { name: 'طرابلس', country: 'ليبيا', latitude: 32.8872, longitude: 13.1913, method: 'MuslimWorldLeague' },
  { name: 'تونس', country: 'تونس', latitude: 36.8065, longitude: 10.1815, method: 'MuslimWorldLeague' },
  { name: 'الجزائر', country: 'الجزائر', latitude: 36.7538, longitude: 3.0588, method: 'MuslimWorldLeague' },
  { name: 'الرباط', country: 'المغرب', latitude: 34.0209, longitude: -6.8416, method: 'MuslimWorldLeague' },

  // International
  { name: 'إسطنبول', country: 'تركيا', latitude: 41.0082, longitude: 28.9784, method: 'MuslimWorldLeague' },
  { name: 'لندن', country: 'بريطانيا', latitude: 51.5074, longitude: -0.1278, method: 'MuslimWorldLeague' },
  { name: 'نيويورك', country: 'أمريكا', latitude: 40.7128, longitude: -74.006, method: 'NorthAmerica' },
];

export const PRAYER_SETTINGS_KEY = 'smart_reminder_prayer_settings_v1';

export const DEFAULT_PRAYER_SETTINGS: PrayerSettings = {
  cityName: 'القاهرة',
  countryName: 'مصر',
  latitude: 30.0444,
  longitude: 31.2357,
  method: 'Egyptian',
  madhab: 'shafi',
  preAzanReminderMinutes: 10,
  enablePreAzanAlert: true,
  enableAzanAudio: true,
  azanReciter: 'mishary',
  enableDuaaAfterAzan: true,
};

export class PrayerService {
  /**
   * Get active prayer settings from localStorage or fallback to defaults
   */
  public getSettings(): PrayerSettings {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = localStorage.getItem(PRAYER_SETTINGS_KEY);
        if (saved) {
          return { ...DEFAULT_PRAYER_SETTINGS, ...JSON.parse(saved) };
        }
      }
    } catch (e) {
      console.warn('[PrayerService] getSettings error:', e);
    }
    return DEFAULT_PRAYER_SETTINGS;
  }

  /**
   * Save prayer settings to localStorage with authoritative updatedAt timestamp
   */
  public saveSettings(partial: Partial<PrayerSettings>, keepTimestamp = false): PrayerSettings {
    const current = this.getSettings();
    const updated: PrayerSettings = {
      ...current,
      ...partial,
      updatedAt: keepTimestamp && partial.updatedAt ? partial.updatedAt : new Date().toISOString(),
    };
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(PRAYER_SETTINGS_KEY, JSON.stringify(updated));
      }
    } catch (e) {
      console.warn('[PrayerService] saveSettings error:', e);
    }
    return updated;
  }

  /**
   * Timestamp-aware merge between local and cloud PrayerSettings so stale cloud settings
   * never wipe custom Duha / Qiyam times back to automatic mode.
   */
  public mergePrayerSettings(
    local: PrayerSettings,
    remote?: PrayerSettings | null
  ): { merged: PrayerSettings; localIsNewer: boolean } {
    if (!remote) {
      return { merged: local, localIsNewer: true };
    }
    const locTs = Date.parse(local?.updatedAt || '') || 0;
    const remTs = Date.parse(remote?.updatedAt || '') || 0;

    if (locTs > remTs) {
      return { merged: local, localIsNewer: true };
    }
    if (remTs > locTs) {
      return { merged: { ...DEFAULT_PRAYER_SETTINGS, ...remote }, localIsNewer: false };
    }

    // Both have no timestamp (legacy): preserve local if user configured custom Duha or Qiyam
    const localHasCustom =
      (local.duhaTimeMode === 'custom' && Boolean(local.duhaCustomTime)) ||
      (local.qiyamTimeMode === 'custom' && Boolean(local.qiyamCustomTime));
    const remoteHasCustom =
      (remote.duhaTimeMode === 'custom' && Boolean(remote.duhaCustomTime)) ||
      (remote.qiyamTimeMode === 'custom' && Boolean(remote.qiyamCustomTime));

    if (localHasCustom && !remoteHasCustom) {
      return {
        merged: { ...DEFAULT_PRAYER_SETTINGS, ...remote, ...local, updatedAt: new Date().toISOString() },
        localIsNewer: true,
      };
    }

    return { merged: { ...DEFAULT_PRAYER_SETTINGS, ...local, ...remote }, localIsNewer: false };
  }

  /**
   * Get Prayer Calculation Parameters based on settings
   */
  private getParameters(settings: PrayerSettings) {
    let params;
    switch (settings.method) {
      case 'Egyptian':
        params = CalculationMethod.Egyptian();
        break;
      case 'UmmAlQura':
        params = CalculationMethod.UmmAlQura();
        break;
      case 'Dubai':
        params = CalculationMethod.Dubai();
        break;
      case 'Qatar':
        params = CalculationMethod.Qatar();
        break;
      case 'Kuwait':
        params = CalculationMethod.Kuwait();
        break;
      case 'NorthAmerica':
        params = CalculationMethod.NorthAmerica();
        break;
      case 'Karachi':
        params = CalculationMethod.Karachi();
        break;
      case 'MuslimWorldLeague':
      default:
        params = CalculationMethod.MuslimWorldLeague();
        break;
    }

    if (settings.madhab === 'hanafi') {
      params.madhab = Madhab.Hanafi;
    } else {
      params.madhab = Madhab.Shafi;
    }

    return params;
  }

  /**
   * Calculate prayer times for today (Including Duha & Qiyam Al-Layl)
   */
  public getPrayerTimes(date: Date = new Date(), customSettings?: PrayerSettings) {
    const settings = customSettings || this.getSettings();
    const coordinates = new Coordinates(settings.latitude, settings.longitude);
    const params = this.getParameters(settings);
    const prayerTimes = new PrayerTimes(coordinates, date, params);

    const now = new Date();

    // 1. Calculate Duha time: custom time if set by user, otherwise ~20 minutes after Sunrise
    let duhaTime: Date;
    if (settings.duhaTimeMode === 'custom' && settings.duhaCustomTime) {
      const [dhH, dhM] = settings.duhaCustomTime.split(':').map((n) => parseInt(n, 10));
      duhaTime = new Date(date);
      duhaTime.setHours(isNaN(dhH) ? 7 : dhH, isNaN(dhM) ? 0 : dhM, 0, 0);
    } else {
      duhaTime = new Date(prayerTimes.sunrise.getTime() + 20 * 60 * 1000);
    }

    // 2. Calculate Tomorrow's Fajr for tonight's Qiyam Al-Layl (last third of the night)
    const tomorrow = new Date(date);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowPrayerTimes = new PrayerTimes(coordinates, tomorrow, params);
    const tomorrowFajr = tomorrowPrayerTimes.fajr;

    let tonightQiyam: Date;
    let todayEarlyQiyam: Date;
    if (settings.qiyamTimeMode === 'custom' && settings.qiyamCustomTime) {
      const [qhH, qhM] = settings.qiyamCustomTime.split(':').map((n) => parseInt(n, 10));
      const hours = isNaN(qhH) ? 2 : qhH;
      const mins = isNaN(qhM) ? 30 : qhM;

      if (hours < 12) {
        tonightQiyam = new Date(tomorrow);
        tonightQiyam.setHours(hours, mins, 0, 0);

        todayEarlyQiyam = new Date(date);
        todayEarlyQiyam.setHours(hours, mins, 0, 0);
      } else {
        tonightQiyam = new Date(date);
        tonightQiyam.setHours(hours, mins, 0, 0);

        todayEarlyQiyam = new Date(date);
        todayEarlyQiyam.setHours(0, 0, 0, 0);
      }
    } else {
      const tonightDuration = tomorrowFajr.getTime() - prayerTimes.maghrib.getTime();
      tonightQiyam = new Date(prayerTimes.maghrib.getTime() + Math.round(tonightDuration * (2 / 3)));

      const yesterday = new Date(date);
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayPrayerTimes = new PrayerTimes(coordinates, yesterday, params);
      const lastNightDuration = prayerTimes.fajr.getTime() - yesterdayPrayerTimes.maghrib.getTime();
      todayEarlyQiyam = new Date(yesterdayPrayerTimes.maghrib.getTime() + Math.round(lastNightDuration * (2 / 3)));
    }

    const prayers: { id: PrayerId; arabicName: string; time: Date }[] = [
      { id: 'fajr', arabicName: 'الفجر', time: prayerTimes.fajr },
      { id: 'sunrise', arabicName: 'الشروق', time: prayerTimes.sunrise },
      { id: 'duha', arabicName: 'صلاة الضحى', time: duhaTime },
      { id: 'dhuhr', arabicName: 'الظهر', time: prayerTimes.dhuhr },
      { id: 'asr', arabicName: 'العصر', time: prayerTimes.asr },
      { id: 'maghrib', arabicName: 'المغرب', time: prayerTimes.maghrib },
      { id: 'isha', arabicName: 'العشاء', time: prayerTimes.isha },
      { id: 'qiyam', arabicName: 'قيام الليل', time: tonightQiyam },
    ];

    // Find next prayer
    let nextPrayerIndex = -1;
    // Early morning before Fajr when early Qiyam has not yet arrived
    const isEarlyMorningQiyam = now < prayerTimes.fajr && now < todayEarlyQiyam;

    if (!isEarlyMorningQiyam) {
      for (let i = 0; i < prayers.length; i++) {
        if (prayers[i].time > now) {
          nextPrayerIndex = i;
          break;
        }
      }
    }

    const prayerInfos: PrayerInfo[] = prayers.map((p, index) => {
      const isCurrentQiyam = isEarlyMorningQiyam && p.id === 'qiyam';
      const displayTime = isCurrentQiyam ? todayEarlyQiyam : p.time;
      const isPassed = isCurrentQiyam ? false : displayTime <= now;
      const isNext = isCurrentQiyam || (!isEarlyMorningQiyam && index === nextPrayerIndex);

      return {
        id: p.id,
        arabicName: p.arabicName,
        time: displayTime,
        timeString: this.formatTime24h(displayTime),
        formatted12h: this.formatTime12h(displayTime),
        isNext,
        isPassed,
      };
    });

    let nextPrayer: PrayerInfo;
    if (isEarlyMorningQiyam) {
      nextPrayer = {
        id: 'qiyam',
        arabicName: 'قيام الليل',
        time: todayEarlyQiyam,
        timeString: this.formatTime24h(todayEarlyQiyam),
        formatted12h: this.formatTime12h(todayEarlyQiyam),
        isNext: true,
        isPassed: false,
      };
    } else if (nextPrayerIndex !== -1) {
      nextPrayer = prayerInfos[nextPrayerIndex];
    } else {
      // If all passed tonight (after tonightQiyam), next is tomorrow Fajr
      nextPrayer = {
        id: 'fajr' as PrayerId,
        arabicName: 'الفجر (غداً)',
        time: tomorrowFajr || new Date(),
        timeString: this.formatTime24h(tomorrowFajr || new Date()),
        formatted12h: this.formatTime12h(tomorrowFajr || new Date()),
        isNext: true,
        isPassed: false,
      };
    }

    // Calculate time remaining to next prayer
    const diffMs = Math.max(0, nextPrayer.time.getTime() - now.getTime());
    const totalSeconds = Math.floor(diffMs / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return {
      prayers: prayerInfos,
      nextPrayer,
      remaining: {
        hours,
        minutes,
        seconds,
        totalSeconds,
        formatted: `${this.pad(hours)}:${this.pad(minutes)}:${this.pad(seconds)}`,
      },
      qiblaDirection: Math.round(Qibla(coordinates)),
    };
  }

  /**
   * Format Hijri Date
   */
  public getHijriDate(date: Date = new Date()): string {
    try {
      const formatter = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      return formatter.format(date);
    } catch {
      // Fallback
      return date.toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    }
  }

  /**
   * Format Gregorian Date in Arabic
   */
  public getGregorianDate(date: Date = new Date()): string {
    return date.toLocaleDateString('ar-EG', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }

  public formatTime12h(date: Date): string {
    let hours = date.getHours();
    const minutes = date.getMinutes();
    const isPm = hours >= 12;
    hours = hours % 12;
    if (hours === 0) hours = 12;
    const period = isPm ? 'م' : 'ص';
    return `${this.pad(hours)}:${this.pad(minutes)} ${period}`;
  }

  public formatTime24h(date: Date): string {
    return `${this.pad(date.getHours())}:${this.pad(date.getMinutes())}`;
  }

  private pad(n: number): string {
    return n < 10 ? `0${n}` : `${n}`;
  }
}

export const prayerService = new PrayerService();
