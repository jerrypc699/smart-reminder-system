import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Calendar,
  CheckCircle2,
  Award,
  Sparkles,
  BookOpen,
  Activity,
  GraduationCap,
  Moon,
  Droplets,
  Utensils,
  Scale,
  Briefcase,
  Flame,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  DownloadCloud,
  Check,
  TrendingUp,
  AlertTriangle,
  FileText,
  Compass,
  Paperclip,
  ExternalLink,
  Image as ImageIcon,
  Cloud,
  CheckSquare,
  Plus,
  Trash2,
  Edit3,
  Zap,
  X,
  Clock,
  Volume2,
  Bell,
  Settings2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Layers,
  ListFilter,
  Film,
  Video,
  Play,
  UploadCloud,
  FolderPlus,
} from 'lucide-react';
import { Task, StoredMediaMeta } from '../types';
import {
  dailySystemService,
  DailyRecord,
  DailySettings,
  HabitSubTaskDef,
  SportVideoItem,
  MonthlyReview,
  calculateScore,
  isMinDay,
  formatDateKey,
  parseDateKey,
  addDaysToDateKey,
  padZero,
  getHeatmapColor,
  calculateMonthStats,
  calculatePeriodStats,
  PeriodStats,
  PRAYERS_LIST,
  ADHKAR_LIST,
  CATEGORIES_LIST,
} from '../services/dailySystemService';
import { audioService } from '../services/audioService';
import { taskAttachmentService, formatAttachmentSize } from '../services/taskAttachmentService';
import { audioStorageService } from '../services/audioStorageService';
import { vercelCloudSync } from '../services/vercelCloudSync';
import { VideoPlayerModal, VideoPreviewData } from './VideoPlayerModal';
import { PdfExportModal } from './PdfExportModal';
import { ImageLightboxModal } from './ImageLightboxModal';

interface DailySystemViewProps {
  tasks: Task[];
  onOpenAthkar?: () => void;
  onToggleTask?: (taskId: string) => void;
  onOpenTasksTab?: () => void;
}

const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const AR_MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

const BUILT_IN_LABELS: Record<string, string> = {
  card_prayer: 'قسم الصلاة والعبادات بالكامل',
  card_adhkar: 'قسم الأذكار والدعاء بالكامل',
  card_qss: 'قسم القرآن والرياضة والتعلّم بالكامل',
  card_health: 'قسم الصحة والراحة بالكامل',
  card_work: 'قسم الشغل ومهام اليوم بالكامل',
  card_all_tasks: 'قسم سجل مهام العمل الشامل',
  card_notes: 'قسم مراجعة آخر اليوم بالكامل',
  prayer_fajr: 'صلاة الفجر',
  prayer_duha: 'صلاة الضحى',
  prayer_dhuhr: 'صلاة الظهر',
  prayer_asr: 'صلاة العصر',
  prayer_maghrib: 'صلاة المغرب',
  prayer_isha: 'صلاة العشاء',
  prayer_qiyam: 'قيام الليل',
  prayer_witr: 'صلاة الوتر',
  prayer_sunan: 'السنن الرواتب',
  adhkar_sabah: 'أذكار الصباح',
  adhkar_masaa: 'أذكار المساء',
  adhkar_nawm: 'أذكار النوم',
  adhkar_dua: 'دعاء / ورد أدعية',
  item_quran: 'ورد القرآن',
  item_sport: 'رياضة وحركة',
  item_study: 'تعلّم / مذاكرة',
  item_sleep: 'النوم',
  item_water: 'شرب الماء',
  item_food: 'أكل نضيف ومنتظم',
  item_weight: 'الوزن',
  note_good: 'سؤال: إيه اللي نجح النهارده؟',
  note_block: 'سؤال: إيه اللي عطّلني؟',
  note_tomorrow: 'سؤال: أهم حاجة لبكرة',
};

export const DailySystemView: React.FC<DailySystemViewProps> = ({
  tasks,
  onOpenAthkar,
  onToggleTask,
  onOpenTasksTab,
}) => {
  const [activeTab, setActiveTab] = useState<'day' | 'month' | 'settings'>('day');
  const [todayKey, setTodayKey] = useState<string>(() => formatDateKey(new Date()));
  const [currentDateKey, setCurrentDateKey] = useState<string>(() => formatDateKey(new Date()));
  const [currentMonthKey, setCurrentMonthKey] = useState<string>(() => formatDateKey(new Date()).slice(0, 7));
  const lastTodayKeyRef = useRef<string>(todayKey);

  // Automatically advance currentDateKey across midnight (e.g. waking up for Qiyam / Fajr while app remained open)
  useEffect(() => {
    const checkMidnightRollover = () => {
      const freshToday = formatDateKey(new Date());
      if (freshToday !== lastTodayKeyRef.current) {
        const prevToday = lastTodayKeyRef.current;
        lastTodayKeyRef.current = freshToday;
        setTodayKey(freshToday);
        setCurrentDateKey((curr) => (curr === prevToday ? freshToday : curr));
        setCurrentMonthKey(freshToday.slice(0, 7));
      }
    };

    const interval = setInterval(checkMidnightRollover, 20000);
    window.addEventListener('focus', checkMidnightRollover);
    const onVis = () => {
      if (!document.hidden) checkMidnightRollover();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', checkMidnightRollover);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // State from service
  const [dayRecord, setDayRecord] = useState<DailyRecord>(dailySystemService.getDay(currentDateKey));
  const [allDays, setAllDays] = useState<Record<string, DailyRecord>>(dailySystemService.getAllDays());
  const [settings, setSettings] = useState<DailySettings>(dailySystemService.getSettings());
  const [monthReview, setMonthReview] = useState<MonthlyReview>(dailySystemService.getMonthReview(currentMonthKey));

  // Customization, Add/Delete Mode, Auto-Import & PDF states
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [quickDailyTaskTitle, setQuickDailyTaskTitle] = useState<string>('');
  const [addModalKind, setAddModalKind] = useState<null | 'habit' | 'prayer' | 'adhkar' | 'note' | 'task'>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [newScheduledTime, setNewScheduledTime] = useState<string>('');
  const [newEnableVoiceAlert, setNewEnableVoiceAlert] = useState<boolean>(true);
  const [newVoiceMessage, setNewVoiceMessage] = useState<string>('');
  const [builtInScheduleModal, setBuiltInScheduleModal] = useState<{ key: string; label: string } | null>(null);
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemPoints, setNewItemPoints] = useState(5);
  const [newHabitKind, setNewHabitKind] = useState<'toggle' | 'counter'>('toggle');
  const [newHabitTarget, setNewHabitTarget] = useState(1);
  const [newHabitStep, setNewHabitStep] = useState(1);
  const [newHabitUnit, setNewHabitUnit] = useState('مرة');

  // Work tasks & PDF report states
  const [dayTasksMode, setDayTasksMode] = useState<'all' | 'day'>('all');
  const [reportTasksFilter, setReportTasksFilter] = useState<'all' | 'month' | 'completed' | 'pending' | 'urgent'>('all');
  const [isPdfModalOpen, setIsPdfModalOpen] = useState<boolean>(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);

  // Custom Reports & Date Range States
  const [reportViewMode, setReportViewMode] = useState<'range' | 'day' | 'month'>('range');
  const [customReportDay, setCustomReportDay] = useState<string>(() => formatDateKey(new Date()));
  const [customReportStart, setCustomReportStart] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return formatDateKey(d);
  });
  const [customReportEnd, setCustomReportEnd] = useState<string>(() => formatDateKey(new Date()));
  const [customReportPreset, setCustomReportPreset] = useState<'last7' | 'last14' | 'this_week' | 'this_month' | 'last_month' | 'custom'>('last7');
  const [pdfModalScope, setPdfModalScope] = useState<'comprehensive' | 'daily_and_tasks' | 'tasks_only' | 'specific_day' | 'date_range'>('date_range');
  const [pdfModalStartDate, setPdfModalStartDate] = useState<string>('');
  const [pdfModalEndDate, setPdfModalEndDate] = useState<string>('');

  // Sports Videos States (Just like Media!)
  const [activeSportVideo, setActiveSportVideo] = useState<VideoPreviewData | null>(null);
  const [isUploadingSportVideo, setIsUploadingSportVideo] = useState<boolean>(false);
  const [sportVideoUploadMsg, setSportVideoUploadMsg] = useState<string | null>(null);
  const [isPickMediaModalOpen, setIsPickMediaModalOpen] = useState<boolean>(false);
  const [editingSportVideoId, setEditingSportVideoId] = useState<string | null>(null);
  const [renameSportVideoInput, setRenameSportVideoInput] = useState<string>('');
  const [isSportVideosExpanded, setIsSportVideosExpanded] = useState<boolean>(true);
  const sportVideoFileInputRef = useRef<HTMLInputElement>(null);

  // Toast feedback
  const [toastMsg, setToastMsg] = useState<string>('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 1800);
  };

  const openPdfForDay = (dayKey: string) => {
    setCustomReportDay(dayKey);
    setPdfModalScope('specific_day');
    setIsPdfModalOpen(true);
  };

  const openPdfForRange = (s: string, e: string) => {
    setPdfModalScope('date_range');
    setPdfModalStartDate(s);
    setPdfModalEndDate(e);
    setIsPdfModalOpen(true);
  };

  const handleApplyReportPreset = (preset: 'last7' | 'last14' | 'this_week' | 'this_month' | 'last_month') => {
    const today = new Date();
    const todayStr = formatDateKey(today);
    let s = todayStr;
    let e = todayStr;

    if (preset === 'last7') {
      const past = new Date(today);
      past.setDate(past.getDate() - 6);
      s = formatDateKey(past);
    } else if (preset === 'last14') {
      const past = new Date(today);
      past.setDate(past.getDate() - 13);
      s = formatDateKey(past);
    } else if (preset === 'this_week') {
      const off = (today.getDay() + 1) % 7;
      const sat = new Date(today);
      sat.setDate(sat.getDate() - off);
      s = formatDateKey(sat);
    } else if (preset === 'this_month') {
      s = `${todayStr.slice(0, 7)}-01`;
    } else if (preset === 'last_month') {
      const [y, m] = todayStr.split('-').map(Number);
      const prevM = m === 1 ? 12 : m - 1;
      const prevY = m === 1 ? y - 1 : y;
      const daysInPrev = new Date(prevY, prevM, 0).getDate();
      s = `${prevY}-${String(prevM).padStart(2, '0')}-01`;
      e = `${prevY}-${String(prevM).padStart(2, '0')}-${String(daysInPrev).padStart(2, '0')}`;
    }

    setCustomReportStart(s);
    setCustomReportEnd(e);
    setCustomReportPreset(preset);
  };

  // Subscribe to service updates & refresh immediately when date/month changes
  useEffect(() => {
    setDayRecord(dailySystemService.getDay(currentDateKey));
    setAllDays(dailySystemService.getAllDays());
    setSettings(dailySystemService.getSettings());
    setMonthReview(dailySystemService.getMonthReview(currentMonthKey));

    const unsub = dailySystemService.subscribe(() => {
      setDayRecord(dailySystemService.getDay(currentDateKey));
      setAllDays(dailySystemService.getAllDays());
      setSettings(dailySystemService.getSettings());
      setMonthReview(dailySystemService.getMonthReview(currentMonthKey));
    });
    return unsub;
  }, [currentDateKey, currentMonthKey]);

  // Active tasks only in Daily System (completed and archived tasks are removed)
  const activeTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'completed' && !t.isArchived),
    [tasks]
  );

  // Automatic Task Sync whenever date, tasks, or auto-import setting changes
  useEffect(() => {
    dailySystemService.autoSyncWorkTasksForDay(activeTasks, currentDateKey);
    setDayRecord(dailySystemService.getDay(currentDateKey));
  }, [currentDateKey, activeTasks, settings.autoImportTasks, settings.autoImportIncludePendingPrevious]);

  // Keep monthReview in sync when month changes
  useEffect(() => {
    setMonthReview(dailySystemService.getMonthReview(currentMonthKey));
  }, [currentMonthKey]);

  const updateCurrentDay = (updates: Partial<DailyRecord>) => {
    const updated = dailySystemService.updateDayFields(currentDateKey, updates);
    setDayRecord(updated);
    setAllDays(dailySystemService.getAllDays());
  };

  const hiddenSet = new Set(settings.hiddenBuiltIns || []);

  // Score computation
  const scoreResult = calculateScore(dayRecord, settings);
  const minDayAchieved = isMinDay(dayRecord, settings);

  // Vertical Menu State & Active Section Focus
  const [selectedSection, setSelectedSection] = useState<string>('all');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);

  // Live Section Stats for Vertical Menu Badges
  const sectionStats = useMemo(() => {
    // 1. Prayers
    const visiblePrayers = PRAYERS_LIST.filter(([k]) => !hiddenSet.has(`prayer_${k}`));
    const completedPrayers = visiblePrayers.filter(([k]) => (dayRecord.prayers[k] || 0) > 0).length;
    const prayerPts = scoreResult.c?.prayer || 0;
    const prayerMax = scoreResult.maxByCat?.prayer || 25;

    // 2. Adhkar
    const visibleAdhkar = ADHKAR_LIST.filter(([k]) => !hiddenSet.has(`adhkar_${k}`));
    const completedAdhkar = visibleAdhkar.filter(([k]) => Boolean(dayRecord.adhkar[k])).length;
    const adhkarPts = scoreResult.c?.adhkar || 0;
    const adhkarMax = scoreResult.maxByCat?.adhkar || 20;

    // 3. QSS (Quran, Sport, Study)
    let qssTotal = 0;
    let qssDone = 0;
    if (!hiddenSet.has('item_quran')) { qssTotal++; if ((dayRecord.quran || 0) >= (settings.quran || 5)) qssDone++; }
    if (!hiddenSet.has('item_sport')) { qssTotal++; if ((dayRecord.sport || 0) >= (settings.sport || 30)) qssDone++; }
    if (!hiddenSet.has('item_study')) { qssTotal++; if ((dayRecord.study || 0) >= (settings.study || 60)) qssDone++; }
    const qssPts = scoreResult.c?.qss || 0;
    const qssMax = scoreResult.maxByCat?.qss || 20;

    // 4. Health
    let healthTotal = 0;
    let healthDone = 0;
    if (!hiddenSet.has('item_sleep')) { healthTotal++; if ((dayRecord.sleep || 0) >= (settings.sleep || 7)) healthDone++; }
    if (!hiddenSet.has('item_water')) { healthTotal++; if ((dayRecord.water || 0) >= (settings.water || 8)) healthDone++; }
    if (!hiddenSet.has('item_food')) { healthTotal++; if (dayRecord.food) healthDone++; }
    if (!hiddenSet.has('item_weight')) { healthTotal++; if (Boolean(dayRecord.weight && dayRecord.weight.trim())) healthDone++; }
    const healthPts = scoreResult.c?.health || 0;
    const healthMax = scoreResult.maxByCat?.health || 15;

    // 5. Work (Today's tasks)
    const todayTasks = dayRecord.tasks || [];
    const completedWork = todayTasks.filter((t) => t.d).length;
    const workTotal = todayTasks.length;

    // 6. All Active Work Tasks
    const allTasksCount = activeTasks.length;
    const allCompletedTasks = 0; // Completed & archived tasks are hidden from Daily System

    // 7. Evening Notes
    const notesFilled = Boolean(dayRecord.notes?.good?.trim() || dayRecord.notes?.tomorrow?.trim() || dayRecord.notes?.block?.trim());

    return {
      prayer: { done: completedPrayers, total: visiblePrayers.length, pts: prayerPts, max: prayerMax },
      adhkar: { done: completedAdhkar, total: visibleAdhkar.length, pts: adhkarPts, max: adhkarMax },
      qss: { done: qssDone, total: qssTotal, pts: qssPts, max: qssMax },
      health: { done: healthDone, total: healthTotal, pts: healthPts, max: healthMax },
      work: { done: completedWork, total: workTotal },
      all_tasks: { done: allCompletedTasks, total: allTasksCount },
      notes: { filled: notesFilled },
    };
  }, [dayRecord, hiddenSet, scoreResult, settings, tasks]);

  // System Sections List for the Vertical Navigation Menu
  const systemSections = useMemo(() => [
    {
      id: 'all',
      label: 'كافة أقسام النظام (شامل)',
      shortLabel: 'كل النظام',
      icon: Sparkles,
      badge: `${scoreResult.total}%`,
      badgeColor: 'emerald',
      desc: 'عرض كافة الأقسام والصلوات والمهام معاً في صفحة واحدة متكاملة',
    },
    {
      id: 'card_prayer',
      label: 'الصلاة والعبادات',
      shortLabel: 'الصلوات',
      icon: Compass,
      badge: `${sectionStats.prayer.done}/${sectionStats.prayer.total}`,
      badgeColor: sectionStats.prayer.done === sectionStats.prayer.total && sectionStats.prayer.total > 0 ? 'emerald' : 'amber',
      desc: 'الصلوات الخمس في وقتها، السنن، والعبادات المخصصة',
    },
    {
      id: 'card_adhkar',
      label: 'الأذكار والدعاء',
      shortLabel: 'الأذكار',
      icon: BookOpen,
      badge: `${sectionStats.adhkar.done}/${sectionStats.adhkar.total}`,
      badgeColor: sectionStats.adhkar.done === sectionStats.adhkar.total && sectionStats.adhkar.total > 0 ? 'emerald' : 'sky',
      desc: 'أذكار الصباح، المساء، النوم، وأوراد الأدعية اليومية',
    },
    {
      id: 'card_qss',
      label: 'القرآن والرياضة والتعلّم',
      shortLabel: 'القرآن والرياضة',
      icon: Award,
      badge: `${sectionStats.qss.done}/${sectionStats.qss.total}`,
      badgeColor: sectionStats.qss.done === sectionStats.qss.total && sectionStats.qss.total > 0 ? 'emerald' : 'indigo',
      desc: 'ورد التلاوة القرآني، الرياضة والحركة، وتطوير الذات',
    },
    {
      id: 'card_health',
      label: 'الصحة والراحة',
      shortLabel: 'الصحة',
      icon: Activity,
      badge: `${sectionStats.health.pts} نقطة`,
      badgeColor: 'teal',
      desc: 'ساعات النوم، شرب الماء بانتظام، الأكل الصحي والوزن',
    },
    {
      id: 'card_work',
      label: 'مهام اليوم التنفيذية',
      shortLabel: 'مهام اليوم',
      icon: Briefcase,
      badge: `${sectionStats.work.done}/${sectionStats.work.total}`,
      badgeColor: sectionStats.work.done === sectionStats.work.total && sectionStats.work.total > 0 ? 'emerald' : 'amber',
      desc: 'قائمة مهام العمل الخاصة باليوم ومواعيد التنبيه',
    },
    {
      id: 'card_all_tasks',
      label: 'سجل مهام العمل الشامل',
      shortLabel: 'سجل المهام',
      icon: CheckSquare,
      badge: `${sectionStats.all_tasks.total} مهمة`,
      badgeColor: 'blue',
      desc: 'كافة مهام العمل والمواعيد والموظفين والمرفقات',
    },
    {
      id: 'card_notes',
      label: 'مراجعة وتأملات آخر اليوم',
      shortLabel: 'المراجعة',
      icon: Edit3,
      badge: sectionStats.notes.filled ? 'مكتملة ✓' : 'في الانتظار',
      badgeColor: sectionStats.notes.filled ? 'emerald' : 'slate',
      desc: 'إنجازات اليوم، المعوقات والمشتتات، وأولويات الغد',
    },
  ].filter((s) => s.id === 'all' || !hiddenSet.has(s.id)), [hiddenSet, scoreResult.total, sectionStats]);

  const shouldShowSection = (cardKey: string) => {
    if (hiddenSet.has(cardKey)) return false;
    if (selectedSection === 'all') return true;
    return selectedSection === cardKey;
  };

  const handleNextSection = () => {
    const currentIndex = systemSections.findIndex((s) => s.id === selectedSection);
    const nextIndex = (currentIndex + 1) % systemSections.length;
    setSelectedSection(systemSections[nextIndex].id);
  };

  const handlePrevSection = () => {
    const currentIndex = systemSections.findIndex((s) => s.id === selectedSection);
    const prevIndex = (currentIndex - 1 + systemSections.length) % systemSections.length;
    setSelectedSection(systemSections[prevIndex].id);
  };

  const handleAddDailyTask = (
    titleText: string,
    scheduledTime?: string,
    enableVoiceAlert?: boolean,
    voiceMessage?: string
  ) => {
    const trimmed = titleText.trim();
    if (!trimmed) return;
    const newTask = {
      id: `dt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      t: trimmed,
      d: false,
      scheduledTime: scheduledTime?.trim() || undefined,
      enableVoiceAlert: Boolean(scheduledTime?.trim()) ? enableVoiceAlert !== false : false,
      voiceMessage: voiceMessage?.trim() || undefined,
    };
    updateCurrentDay({ tasks: [...dayRecord.tasks, newTask] });
    setQuickDailyTaskTitle('');
    showToast('تمت إضافة المهمة لليوم ✓');
  };

  const handleDeleteDailyTask = (idx: number) => {
    const target = dayRecord.tasks[idx];
    const nextTasks = dayRecord.tasks.filter((_, i) => i !== idx);
    const nextDismissed = target?.sourceTaskId
      ? Array.from(new Set([...(dayRecord.dismissedTaskIds || []), target.sourceTaskId]))
      : dayRecord.dismissedTaskIds;
    updateCurrentDay({ tasks: nextTasks, dismissedTaskIds: nextDismissed });
    showToast('تم حذف المهمة من نظام اليوم');
  };

  const handleOpenAddModal = (kind: 'habit' | 'prayer' | 'adhkar' | 'note' | 'task') => {
    setEditingItemId(null);
    setAddModalKind(kind);
    setNewItemLabel('');
    setNewItemPoints(kind === 'adhkar' ? 2 : kind === 'prayer' ? 3 : 5);
    setNewHabitKind('toggle');
    setNewHabitTarget(1);
    setNewHabitStep(1);
    setNewHabitUnit('مرة');
    setNewScheduledTime('');
    setNewEnableVoiceAlert(true);
    setNewVoiceMessage('');
  };

  const handleOpenEditHabit = (h: any) => {
    setEditingItemId(h.id);
    setAddModalKind('habit');
    setNewItemLabel(h.label);
    setNewItemPoints(h.points || 5);
    setNewHabitKind(h.kind || 'toggle');
    setNewHabitTarget(h.target || 1);
    setNewHabitStep(h.step || 1);
    setNewHabitUnit(h.unit || 'مرة');
    setNewScheduledTime(h.scheduledTime || '');
    setNewEnableVoiceAlert(h.enableVoiceAlert !== false);
    setNewVoiceMessage(h.voiceMessage || '');
  };

  const handleOpenEditPrayer = (cp: any) => {
    setEditingItemId(cp.id);
    setAddModalKind('prayer');
    setNewItemLabel(cp.label);
    setNewItemPoints(cp.points || 3);
    setNewScheduledTime(cp.scheduledTime || '');
    setNewEnableVoiceAlert(cp.enableVoiceAlert !== false);
    setNewVoiceMessage(cp.voiceMessage || '');
  };

  const handleOpenEditAdhkar = (ca: any) => {
    setEditingItemId(ca.id);
    setAddModalKind('adhkar');
    setNewItemLabel(ca.label);
    setNewItemPoints(ca.points || 2);
    setNewScheduledTime(ca.scheduledTime || '');
    setNewEnableVoiceAlert(ca.enableVoiceAlert !== false);
    setNewVoiceMessage(ca.voiceMessage || '');
  };

  const handleOpenBuiltInSchedule = (key: string, label: string) => {
    const sched = dailySystemService.getBuiltInSchedule(key);
    setBuiltInScheduleModal({ key, label });
    setNewScheduledTime(sched?.scheduledTime || '');
    setNewEnableVoiceAlert(sched?.enableVoiceAlert !== false);
    setNewVoiceMessage(sched?.voiceMessage || `يا دكتور عبد العزيز، حان الآن موعد ${label}.`);
  };

  const handleSaveBuiltInSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!builtInScheduleModal) return;
    const timeVal = newScheduledTime.trim();
    if (!timeVal) {
      dailySystemService.setBuiltInSchedule(builtInScheduleModal.key, null);
      showToast(`تم إلغاء التنبيه الصوتي لـ ${builtInScheduleModal.label}`);
    } else {
      dailySystemService.setBuiltInSchedule(builtInScheduleModal.key, {
        scheduledTime: timeVal,
        enableVoiceAlert: newEnableVoiceAlert,
        voiceMessage: newVoiceMessage.trim() || `يا دكتور عبد العزيز، حان الآن موعد ${builtInScheduleModal.label}.`,
      });
      showToast(`✓ تم ضبط توقيت وتنبيه صوتي لـ ${builtInScheduleModal.label} عند ${timeVal}`);
    }
    setBuiltInScheduleModal(null);
  };

  const handlePreviewVoice = (messageText: string) => {
    const text = messageText.trim() || `يا دكتور عبد العزيز، حان الآن موعد ${newItemLabel || 'البند'}.`;
    audioService.initAudioContext();
    audioService.playChime('pre_azan', 0.4);
    setTimeout(() => {
      audioService.speakAlert(text, { volume: 1.0 });
    }, 600);
  };

  // ── Habit Sub-Tasks & Internal Scheduled Tasks State ──────────────
  const [subTaskModal, setSubTaskModal] = useState<{
    habitKey: string;
    habitLabel: string;
    subTask?: HabitSubTaskDef;
  } | null>(null);
  const [subTaskTitle, setSubTaskTitle] = useState('');
  const [subTaskTime, setSubTaskTime] = useState('');
  const [subTaskEnableVoice, setSubTaskEnableVoice] = useState(true);
  const [subTaskVoiceMessage, setSubTaskVoiceMessage] = useState('');
  const [expandedSubTasks, setExpandedSubTasks] = useState<Record<string, boolean>>({
    item_water: true,
    item_quran: true,
    item_sport: false,
    item_study: false,
    item_sleep: false,
  });

  const handleOpenAddSubTask = (habitKey: string, habitLabel: string) => {
    setSubTaskModal({ habitKey, habitLabel });
    setSubTaskTitle('');
    setSubTaskTime('');
    setSubTaskEnableVoice(true);
    setSubTaskVoiceMessage(`يا دكتور عبد العزيز، حان الآن موعد ${habitLabel}.`);
  };

  const handleOpenEditSubTask = (habitKey: string, habitLabel: string, st: HabitSubTaskDef) => {
    setSubTaskModal({ habitKey, habitLabel, subTask: st });
    setSubTaskTitle(st.title);
    setSubTaskTime(st.scheduledTime || '');
    setSubTaskEnableVoice(st.enableVoiceAlert !== false);
    setSubTaskVoiceMessage(st.voiceMessage || `يا دكتور عبد العزيز، حان الآن موعد ${habitLabel} - ${st.title}.`);
  };

  const handleSaveSubTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subTaskModal) return;
    const titleVal = subTaskTitle.trim();
    if (!titleVal) return;

    if (subTaskModal.subTask) {
      dailySystemService.updateSubTaskInHabit(subTaskModal.habitKey, subTaskModal.subTask.id, {
        title: titleVal,
        scheduledTime: subTaskTime.trim() || undefined,
        enableVoiceAlert: subTaskEnableVoice,
        voiceMessage: subTaskVoiceMessage.trim() || undefined,
      });
      showToast(`✓ تم تحديث المهمة الداخلية «${titleVal}» بنجاح`);
    } else {
      dailySystemService.addSubTaskToHabit(subTaskModal.habitKey, {
        title: titleVal,
        scheduledTime: subTaskTime.trim() || undefined,
        enableVoiceAlert: subTaskEnableVoice,
        voiceMessage: subTaskVoiceMessage.trim() || undefined,
      });
      showToast(`✓ تمت إضافة المهمة الداخلية «${titleVal}» بنجاح`);
    }
    setSubTaskModal(null);
  };

  const handleToggleSubTask = (habitKey: string, subTaskId: string) => {
    const isNowDone = dailySystemService.toggleSubTaskCompletion(currentDateKey, habitKey, subTaskId);
    if (isNowDone) {
      audioService.playChime('click', 0.4);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(35);
      }
    }
  };

  const handleGenerateWaterSchedule = () => {
    const defs = dailySystemService.generateDefaultWaterSchedule(settings.water || 8);
    dailySystemService.setSubTasksForHabit('item_water', defs);
    showToast(`✓ تم توليد مواعيد الـ ${defs.length} أكواب بنجاح وتوزيعها على مدار اليوم!`);
    audioService.playChime('success', 0.5);
  };

  const handleGenerateHealthRulesSchedule = () => {
    const defs = dailySystemService.generateDefaultHealthRulesSchedule();
    dailySystemService.setSubTasksForHabit('item_food', defs);
    showToast('✓ تم استعادة القواعد الصحية والتنبيهات الصوتية بنجاح (ممنوع العيش بعد ٨، ممنوع السكريات)!');
    audioService.playChime('success', 0.5);
  };

  const toggleExpandSubTasks = (habitKey: string) => {
    setExpandedSubTasks((prev) => ({ ...prev, [habitKey]: !prev[habitKey] }));
  };

  const renderHabitSubTasks = (
    habitKey: string,
    habitLabel: string,
    accentColor: 'cyan' | 'indigo' | 'emerald' | 'amber' | 'purple'
  ) => {
    const subTasks = dailySystemService.getSubTasksForHabit(habitKey);
    const dayCompletions = dayRecord.habitSubTaskCompletions?.[habitKey] || {};
    const doneCount = subTasks.filter((st) => Boolean(dayCompletions[st.id])).length;
    const isExpanded = expandedSubTasks[habitKey] !== false;

    const colorClasses = {
      cyan: {
        border: 'border-cyan-500/30',
        bg: 'bg-cyan-950/20',
        badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
        activeCheck: 'bg-cyan-500 text-slate-950 border-cyan-400 font-black',
        text: 'text-cyan-400',
      },
      indigo: {
        border: 'border-indigo-500/30',
        bg: 'bg-indigo-950/20',
        badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
        activeCheck: 'bg-indigo-500 text-white border-indigo-400 font-black',
        text: 'text-indigo-400',
      },
      emerald: {
        border: 'border-emerald-500/30',
        bg: 'bg-emerald-950/20',
        badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
        activeCheck: 'bg-emerald-500 text-slate-950 border-emerald-400 font-black',
        text: 'text-emerald-400',
      },
      amber: {
        border: 'border-amber-500/30',
        bg: 'bg-amber-950/20',
        badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
        activeCheck: 'bg-amber-500 text-slate-950 border-amber-400 font-black',
        text: 'text-amber-400',
      },
      purple: {
        border: 'border-purple-500/30',
        bg: 'bg-purple-950/20',
        badge: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
        activeCheck: 'bg-purple-500 text-white border-purple-400 font-black',
        text: 'text-purple-400',
      },
    }[accentColor];

    return (
      <div className={`mt-2.5 rounded-2xl border ${colorClasses.border} ${colorClasses.bg} p-3 space-y-2`}>
        {/* Sub-Tasks Header */}
        <div className="flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => toggleExpandSubTasks(habitKey)}
            className="flex items-center gap-1.5 font-bold text-white hover:text-slate-200 cursor-pointer"
          >
            <span className="font-mono text-sm">{isExpanded ? '▾' : '▸'}</span>
            <span>
              {habitKey === 'item_food'
                ? 'قواعد وممنوعات غذائية بتنبيه صوتي 🔊'
                : 'المهام والمواعيد الداخلية المجدولة'}
            </span>
            {subTasks.length > 0 && (
              <span className={`text-[10px] px-2 py-0.5 rounded-full border font-mono font-black ${colorClasses.badge}`}>
                {doneCount} / {subTasks.length} منجز
              </span>
            )}
          </button>

          <div className="flex items-center gap-1.5">
            {habitKey === 'item_water' && (
              <button
                type="button"
                onClick={handleGenerateWaterSchedule}
                className="text-[10px] px-2.5 py-1 rounded-xl bg-cyan-600/25 hover:bg-cyan-600/40 text-cyan-300 border border-cyan-500/40 font-bold flex items-center gap-1 cursor-pointer transition-all"
                title="توزيع أوقات الـ 8 أكواب تلقائياً على مدار ساعات اليوم"
              >
                <span>⚡ توزيع الـ 8 أكواب</span>
              </button>
            )}
            {habitKey === 'item_food' && (
              <button
                type="button"
                onClick={handleGenerateHealthRulesSchedule}
                className="text-[10px] px-2.5 py-1 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/40 font-bold flex items-center gap-1 cursor-pointer transition-all"
                title="استعادة أمثلة القواعد الصحية (ممنوع العيش بعد الساعة ٨ وممنوع السكريات)"
              >
                <span>⚡ استعادة الأمثلة الصحية</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleOpenAddSubTask(habitKey, habitLabel)}
              className="text-[10px] px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold flex items-center gap-1 cursor-pointer transition-all"
              title={`إضافة موعد / مهمة داخلية لـ ${habitLabel}`}
            >
              <span>+ إضافة موعد</span>
            </button>
          </div>
        </div>

        {/* Sub-Tasks List */}
        {isExpanded && (
          <div className="space-y-1.5 pt-1">
            {subTasks.length === 0 ? (
              <div className="text-center py-2 text-[11px] text-slate-400">
                لا توجد مواعيد داخلية مخصصة بعد. اضغط «+ إضافة موعد» لتحديد وقت وتنبيه لكل جزء أو كوب.
              </div>
            ) : (
              subTasks.map((st) => {
                const isCompleted = Boolean(dayCompletions[st.id]);
                return (
                  <div
                    key={st.id}
                    className={`flex items-center justify-between p-2 rounded-xl transition-all border ${
                      isCompleted
                        ? 'bg-emerald-950/30 border-emerald-500/30 text-slate-300'
                        : 'bg-slate-900/80 border-slate-800 text-white'
                    }`}
                  >
                    {/* Checkbox & Title */}
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleToggleSubTask(habitKey, st.id)}
                        className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer transition-all text-xs ${
                          isCompleted
                            ? colorClasses.activeCheck
                            : 'border-slate-600 bg-slate-800 text-transparent hover:border-slate-400'
                        }`}
                        title={isCompleted ? 'إلغاء الإتمام' : 'تم الإنجاز'}
                      >
                        ✓
                      </button>

                      <span
                        onClick={() => handleToggleSubTask(habitKey, st.id)}
                        className={`text-xs font-semibold cursor-pointer truncate ${
                          isCompleted ? 'line-through text-slate-400' : 'text-slate-100'
                        }`}
                      >
                        {st.title}
                      </span>
                    </div>

                    {/* Time Badge & Controls */}
                    <div className="flex items-center gap-1 shrink-0">
                      {st.scheduledTime && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 font-mono font-bold flex items-center gap-1" dir="ltr">
                          <Clock className="w-2.5 h-2.5 text-slate-400" />
                          <span>{st.scheduledTime}</span>
                          {st.enableVoiceAlert !== false && <span>🔊</span>}
                        </span>
                      )}

                      {st.scheduledTime && (
                        <button
                          type="button"
                          onClick={() =>
                            handlePreviewVoice(
                              st.voiceMessage || `يا دكتور عبد العزيز، حان الآن موعد ${habitLabel} - ${st.title}.`
                            )
                          }
                          className="p-1 rounded-lg text-purple-400 hover:bg-purple-500/20 cursor-pointer"
                          title="تجربة التنبيه الصوتي"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleOpenEditSubTask(habitKey, habitLabel, st)}
                        className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                        title="تعديل الموعد والتنبيه"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>

                      <button
                        type="button"
                        onClick={() => dailySystemService.deleteSubTaskFromHabit(habitKey, st.id)}
                        className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        title="حذف هذا الموعد"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    );
  };

  // --- Sports Videos Helpers & Section ---
  const formatVideoDuration = (seconds?: number): string => {
    if (!seconds || seconds <= 0) return '00:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleUploadSportVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingSportVideo(true);
    setSportVideoUploadMsg('جاري حفظ ملف الفيديو واستخراج الخصائص...');

    try {
      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      const meta = await audioStorageService.saveMediaFile(file, cleanName, 'custom');

      const added = dailySystemService.addSportVideo({
        id: meta.id,
        name: meta.name,
        mediaId: meta.id,
        cloudUrl: meta.cloudUrl,
        duration: meta.duration,
        size: meta.size,
        thumbnail: meta.thumbnail,
        createdAt: meta.createdAt,
      });

      // Background upload to Vercel Cloud Sync for multi-device sync
      vercelCloudSync
        .uploadMediaFile(file, meta.name, undefined, 'media')
        .then((cloudUrl) => {
          if (cloudUrl) {
            dailySystemService.updateSportVideo(added.id, { cloudUrl });
          }
        })
        .catch((err) => {
          console.warn('Sport video background cloud sync skipped/failed:', err);
        });

      showToast(`✓ تم حفظ فيديو التمرين "${meta.name}" بنجاح!`);
      audioService.playChime('success', 0.5);
    } catch (err: any) {
      console.error('Error uploading sport video:', err);
      showToast('تعذر حفظ الفيديو، يرجى المحاولة مرة أخرى.');
      audioService.playChime('click', 0.5);
    } finally {
      setIsUploadingSportVideo(false);
      setSportVideoUploadMsg(null);
      if (e.target) e.target.value = '';
    }
  };

  const handlePickMediaVideo = (media: StoredMediaMeta) => {
    const list = dailySystemService.getSportVideos();
    const already = list.find((v) => v.mediaId === media.id);
    if (already) {
      showToast('هذا الفيديو مضاف بالفعل في قائمة الرياضة');
      return;
    }

    dailySystemService.addSportVideo({
      id: `sport_vid_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: media.name,
      mediaId: media.id,
      cloudUrl: media.cloudUrl,
      duration: media.duration,
      size: media.size,
      thumbnail: media.thumbnail,
      createdAt: new Date().toISOString(),
    });

    showToast(`✓ تمت إضافة "${media.name}" من مكتبة الوسائط بنجاح!`);
    audioService.playChime('click', 0.4);
    setIsPickMediaModalOpen(false);
  };

  const handlePlaySportVideo = async (video: SportVideoItem) => {
    let playUrl: string | null = video.cloudUrl || null;
    if (video.mediaId) {
      try {
        const objUrl = await audioStorageService.getMediaObjectUrl(video.mediaId, video.cloudUrl);
        if (objUrl) playUrl = objUrl;
      } catch (e) {
        console.warn('Error loading media object url:', e);
      }
    }

    if (!playUrl) {
      showToast('عذراً، لم نتمكن من تشغيل هذا الفيديو (الملف غير متاح حالياً)');
      audioService.playChime('click', 0.4);
      return;
    }

    setActiveSportVideo({
      url: playUrl,
      title: video.name,
      size: video.size,
    });
  };

  const handleDeleteSportVideo = (video: SportVideoItem) => {
    dailySystemService.deleteSportVideo(video.id);
    showToast(`تم حذف فيديو "${video.name}" من قائمة الرياضة`);
    audioService.playChime('click', 0.3);
  };

  const handleSaveRenameSportVideo = (id: string) => {
    const newName = renameSportVideoInput.trim();
    if (newName) {
      dailySystemService.updateSportVideo(id, { name: newName });
      showToast('✓ تم تعديل اسم الفيديو');
      audioService.playChime('click', 0.3);
    }
    setEditingSportVideoId(null);
  };

  const handleAddVideoTimeToSport = (video: SportVideoItem) => {
    const mins = Math.max(5, Math.ceil((video.duration || 600) / 60));
    handleStep('sport', 1, mins);
    showToast(`✓ تم احتساب ${mins} دقيقة تمرين في سجلك اليومي! أحسنت يا دكتور! 💪`);
    audioService.playChime('success', 0.6);
  };

  const renderSportVideosSection = () => {
    const sportVideos = dailySystemService.getSportVideos();

    return (
      <div className="mt-3 rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-[#0c3830] via-[#082620] to-[#041512] p-4 space-y-3.5 shadow-lg relative overflow-hidden text-white transition-all">
        {/* Soft Specular Reflection Highlight */}
        <div className="absolute top-0 right-0 left-0 h-10 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 flex-wrap relative z-10">
          <button
            type="button"
            onClick={() => setIsSportVideosExpanded((prev) => !prev)}
            className="flex items-center gap-2.5 text-right group cursor-pointer"
          >
            <div className="icon-squircle-gold w-9 h-9 shrink-0 shadow-sm group-hover:scale-105 transition-transform">
              <Film className="w-4 h-4 text-[#F5D77F]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-black text-white">
                  فيديوهات التمارين والرياضة
                </span>
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#F5D77F] border border-[#D4AF37]/40 font-mono font-bold shadow-sm">
                  {sportVideos.length} فيديو
                </span>
              </div>
              <span className="text-[11px] text-emerald-200/70 block font-medium">
                تدرّب مع مقاطعك مباشرة واحتسب وقتها تلقائياً باليوم
              </span>
            </div>
            <div className="text-[#F5D77F] mr-1">
              {isSportVideosExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </div>
          </button>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 mr-auto">
            <label
              className={`px-3 py-1.5 rounded-xl btn-lux-gold text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-md transition-all ${
                isUploadingSportVideo ? 'opacity-60 pointer-events-none' : ''
              }`}
            >
              <UploadCloud className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>{isUploadingSportVideo ? 'جاري الرفع...' : 'رفع فيديو'}</span>
              <input
                ref={sportVideoFileInputRef}
                type="file"
                accept="video/*"
                onChange={handleUploadSportVideo}
                className="hidden"
                disabled={isUploadingSportVideo}
              />
            </label>

            <button
              type="button"
              onClick={() => setIsPickMediaModalOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-emerald-200 border border-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all shadow-sm"
              title="اختيار من مقاطع الفيديو الموجودة في مكتبة الوسائط"
            >
              <FolderPlus className="w-3.5 h-3.5 text-[#F5D77F]" />
              <span>من الوسائط</span>
            </button>
          </div>
        </div>

        {/* Upload Status Feedback */}
        {isUploadingSportVideo && sportVideoUploadMsg && (
          <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 text-xs flex items-center gap-2 animate-pulse">
            <div className="w-4 h-4 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin shrink-0" />
            <span>{sportVideoUploadMsg}</span>
          </div>
        )}

        {/* Video Cards Grid */}
        {isSportVideosExpanded && (
          <div className="space-y-2 pt-1">
            {sportVideos.length === 0 ? (
              <div className="text-center py-5 px-3 rounded-xl border border-dashed border-emerald-500/20 bg-slate-950/40">
                <Video className="w-8 h-8 text-emerald-400/40 mx-auto mb-1.5" />
                <p className="text-xs text-slate-300 font-bold mb-0.5">
                  لا توجد فيديوهات تمارين مضافة بعد
                </p>
                <p className="text-[11px] text-slate-500 max-w-sm mx-auto mb-3">
                  يمكنك رفع مقاطع تمارينك المفضلة مباشرة أو إدراجها من مكتبة الوسائط لتشغيلها والتدرب معها!
                </p>
                <button
                  type="button"
                  onClick={() => sportVideoFileInputRef.current?.click()}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-200 border border-emerald-500/40 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>رفع أول فيديو تمرين</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {sportVideos.map((vid) => {
                  const estMins = Math.max(5, Math.ceil((vid.duration || 600) / 60));
                  const isEditingThis = editingSportVideoId === vid.id;

                  return (
                    <div
                      key={vid.id}
                      className="p-3.5 rounded-2xl bg-black/40 border border-emerald-500/25 hover:border-[#D4AF37]/50 transition-all flex flex-col justify-between gap-3 shadow-md relative overflow-hidden group"
                    >
                      {/* Top Info */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => handlePlaySportVideo(vid)}
                            className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#D4AF37] to-[#8C5D14] border border-[#FFF4C2] hover:scale-105 flex items-center justify-center text-slate-950 shrink-0 cursor-pointer transition-transform shadow-md"
                            title="تشغيل الفيديو"
                          >
                            <Play className="w-4 h-4 fill-slate-950 ml-0.5" />
                          </button>

                          <div className="min-w-0 flex-1">
                            {isEditingThis ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={renameSportVideoInput}
                                  onChange={(e) => setRenameSportVideoInput(e.target.value)}
                                  className="w-full px-2.5 py-1 text-xs rounded-xl bg-black/60 border border-[#D4AF37] text-white focus:outline-none"
                                  autoFocus
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveRenameSportVideo(vid.id);
                                    if (e.key === 'Escape') setEditingSportVideoId(null);
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveRenameSportVideo(vid.id)}
                                  className="px-2 py-1 rounded-lg bg-[#D4AF37] text-slate-950 font-black text-[11px]"
                                >
                                  حفظ
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs sm:text-sm font-black text-white truncate block group-hover:text-[#F5D77F] transition-colors">
                                  {vid.name}
                                </span>
                              </div>
                            )}

                            <div className="flex items-center gap-2 text-[10px] text-emerald-200/70 mt-0.5 font-mono">
                              {vid.duration ? (
                                <span className="font-bold text-[#F5D77F]">
                                  ⏱️ {formatVideoDuration(vid.duration)}
                                </span>
                              ) : null}
                              {vid.size ? (
                                <>
                                  <span>•</span>
                                  <span>{formatAttachmentSize(vid.size)}</span>
                                </>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        {/* Edit & Delete actions */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditingThis) {
                                handleSaveRenameSportVideo(vid.id);
                              } else {
                                setEditingSportVideoId(vid.id);
                                setRenameSportVideoInput(vid.name);
                              }
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#F5D77F] hover:bg-white/10 transition-colors"
                            title="إعادة تسمية الفيديو"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSportVideo(vid)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                            title="حذف هذا الفيديو من قائمة الرياضة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Bottom Quick Actions with Symmetrical Polish */}
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-emerald-500/20">
                        <button
                          type="button"
                          onClick={() => handlePlaySportVideo(vid)}
                          className="flex-1 py-1.5 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/40 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-sm"
                        >
                          <Play className="w-3.5 h-3.5 fill-emerald-200" />
                          <span>تشغيل وتمرين</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleAddVideoTimeToSport(vid)}
                          className="py-1.5 px-3 rounded-xl bg-[#D4AF37]/20 hover:bg-[#D4AF37]/30 text-[#F5D77F] border border-[#D4AF37]/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-sm"
                          title="إضافة مدة هذا التمرين إلى هدف الرياضة اليومي"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>+ احتساب ({estMins} د)</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const handleSaveCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newItemLabel.trim();
    if (!label || !addModalKind) return;

    const timeValue = newScheduledTime.trim() || undefined;
    const voiceMsgValue = newVoiceMessage.trim() || undefined;

    if (editingItemId) {
      if (addModalKind === 'habit') {
        dailySystemService.updateCustomHabit(editingItemId, {
          label,
          points: Math.max(1, newItemPoints),
          kind: newHabitKind,
          target: newHabitKind === 'toggle' ? 1 : Math.max(1, newHabitTarget),
          step: newHabitKind === 'toggle' ? 1 : Math.max(1, newHabitStep),
          unit: newHabitKind === 'toggle' ? '' : newHabitUnit.trim() || 'مرة',
          scheduledTime: timeValue,
          enableVoiceAlert: Boolean(timeValue) ? newEnableVoiceAlert : false,
          voiceMessage: voiceMsgValue,
        });
        showToast(`✓ تم تحديث عادة "${label}"`);
      } else if (addModalKind === 'prayer') {
        dailySystemService.updateCustomPrayer(editingItemId, {
          label,
          points: Math.max(1, newItemPoints),
          scheduledTime: timeValue,
          enableVoiceAlert: Boolean(timeValue) ? newEnableVoiceAlert : false,
          voiceMessage: voiceMsgValue,
        });
        showToast(`✓ تم تحديث عبادة "${label}"`);
      } else if (addModalKind === 'adhkar') {
        dailySystemService.updateCustomAdhkar(editingItemId, {
          label,
          points: Math.max(1, newItemPoints),
          scheduledTime: timeValue,
          enableVoiceAlert: Boolean(timeValue) ? newEnableVoiceAlert : false,
          voiceMessage: voiceMsgValue,
        });
        showToast(`✓ تم تحديث ذكر "${label}"`);
      }
    } else {
      if (addModalKind === 'task') {
        handleAddDailyTask(label, timeValue, newEnableVoiceAlert, voiceMsgValue);
      } else if (addModalKind === 'prayer') {
        dailySystemService.addCustomPrayer(label, Math.max(1, newItemPoints), {
          scheduledTime: timeValue,
          enableVoiceAlert: Boolean(timeValue) ? newEnableVoiceAlert : false,
          voiceMessage: voiceMsgValue,
        });
        showToast(`تمت إضافة "${label}" مع التنبيه الصوتي ✓`);
      } else if (addModalKind === 'adhkar') {
        dailySystemService.addCustomAdhkar(label, Math.max(1, newItemPoints), {
          scheduledTime: timeValue,
          enableVoiceAlert: Boolean(timeValue) ? newEnableVoiceAlert : false,
          voiceMessage: voiceMsgValue,
        });
        showToast(`تمت إضافة "${label}" مع التنبيه الصوتي ✓`);
      } else if (addModalKind === 'note') {
        dailySystemService.addCustomNotePrompt(label, 'اكتب ملاحظاتك هنا...');
        showToast(`تمت إضافة سؤال المراجعة "${label}" ✓`);
      } else if (addModalKind === 'habit') {
        dailySystemService.addCustomHabit({
          label,
          kind: newHabitKind,
          target: newHabitKind === 'toggle' ? 1 : Math.max(1, newHabitTarget),
          step: newHabitKind === 'toggle' ? 1 : Math.max(1, newHabitStep),
          unit: newHabitKind === 'toggle' ? '' : newHabitUnit.trim() || 'مرة',
          points: Math.max(1, newItemPoints),
          scheduledTime: timeValue,
          enableVoiceAlert: Boolean(timeValue) ? newEnableVoiceAlert : false,
          voiceMessage: voiceMsgValue,
        });
        showToast(`تمت إضافة العادة "${label}" مع التنبيه الصوتي ✓`);
      }
    }

    setAddModalKind(null);
    setEditingItemId(null);
    setNewItemLabel('');
  };

  // Date navigation
  const navigateDay = (offset: number) => {
    const nextKey = addDaysToDateKey(currentDateKey, offset);
    setCurrentDateKey(nextKey);
    setCurrentMonthKey(nextKey.slice(0, 7));
  };

  const navigateMonth = (offset: number) => {
    const [y, m] = currentMonthKey.split('-').map(Number);
    const d = new Date(y, m - 1 + offset, 1);
    const newMonthKey = `${d.getFullYear()}-${padZero(d.getMonth() + 1)}`;
    setCurrentMonthKey(newMonthKey);
  };

  const currentDateObj = parseDateKey(currentDateKey);
  const relativeDateLabel =
    currentDateKey === todayKey
      ? 'النهارده'
      : currentDateKey === addDaysToDateKey(todayKey, -1)
        ? 'امبارح'
        : currentDateKey === addDaysToDateKey(todayKey, 1)
          ? 'بكرة'
          : '';

  // Prayer click handler: 0 (none) -> 2 (on time) -> 1 (late) -> 0 (none)
  const handlePrayerClick = (prayerKey: keyof DailyRecord['prayers']) => {
    const latestDay = dailySystemService.getDay(currentDateKey);
    const currentStatus = Number(latestDay.prayers[prayerKey]) || 0;
    const nextStatus = currentStatus === 0 ? 2 : currentStatus === 2 ? 1 : 0;
    const updatedPrayers = { ...latestDay.prayers, [prayerKey]: nextStatus };
    updateCurrentDay({ prayers: updatedPrayers });

    if (nextStatus === 2) {
      audioService.playChime('success', 0.4);
      showToast('في وقتها (+5 نقط)');
    } else if (nextStatus === 1) {
      audioService.playChime('click', 0.4);
      showToast('متأخرة (+2 نقطة)');
    }
  };

  // Stepper helper
  const handleStep = (
    field: 'quran' | 'sport' | 'study' | 'sleep' | 'water',
    dir: number,
    stepSize: number
  ) => {
    const latestDay = dailySystemService.getDay(currentDateKey);
    const currentVal = Number(latestDay[field]) || 0;
    const nextVal = Math.max(0, Math.round((currentVal + dir * stepSize) * 10) / 10);
    updateCurrentDay({ [field]: nextVal });
    audioService.playChime('click', 0.2);
  };

  // Month stats
  const monthStats = calculateMonthStats(currentMonthKey, allDays, settings);

  // Work tasks integration across Daily System & Reports (Active tasks only)
  const dayWorkTasks = useMemo(
    () => activeTasks.filter((t) => t.dueDate === currentDateKey),
    [activeTasks, currentDateKey]
  );

  const monthWorkTasks = useMemo(
    () => activeTasks.filter((t) => (t.dueDate || '').startsWith(currentMonthKey)),
    [activeTasks, currentMonthKey]
  );

  const reportFilteredTasks = useMemo(() => {
    switch (reportTasksFilter) {
      case 'month':
        return monthWorkTasks;
      case 'completed':
        return tasks.filter((t) => t.status === 'completed');
      case 'pending':
        return tasks.filter((t) => t.status !== 'completed');
      case 'urgent':
        return tasks.filter((t) => t.priority === 'urgent');
      default:
        return tasks;
    }
  }, [tasks, monthWorkTasks, reportTasksFilter]);

  const totalWorkCompleted = tasks.filter((t) => t.status === 'completed').length;
  const totalWorkPending = tasks.filter((t) => t.status !== 'completed').length;
  const totalWorkUrgent = tasks.filter((t) => t.priority === 'urgent' && t.status !== 'completed').length;
  const totalWorkAttachments = tasks.reduce((acc, t) => acc + (t.attachments?.length || 0), 0);

  const renderWorkTaskRow = (task: Task) => {
    const isCompleted = task.status === 'completed';
    const isUrgent = task.priority === 'urgent';
    return (
      <div
        key={task.id}
        className={`p-3.5 rounded-2xl border transition-all ${
          isCompleted
            ? 'bg-slate-950/40 border-slate-800/70 opacity-75'
            : isUrgent
            ? 'bg-slate-950/80 border-rose-500/40'
            : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            {onToggleTask ? (
              <button
                type="button"
                onClick={() => onToggleTask(task.id)}
                className={`mt-0.5 w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                  isCompleted
                    ? 'bg-emerald-500 border-emerald-400 text-white'
                    : 'bg-slate-900 border-slate-600 hover:border-emerald-500 text-transparent'
                }`}
                title={isCompleted ? 'تحديد كقيد الانتظار' : 'تحديد كمكتملة'}
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            ) : (
              <div
                className={`mt-0.5 w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${
                  isCompleted
                    ? 'bg-emerald-500 border-emerald-400 text-white'
                    : 'bg-slate-900 border-slate-700 text-transparent'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`text-xs sm:text-sm font-bold ${
                    isCompleted ? 'line-through text-slate-500' : 'text-white'
                  }`}
                >
                  {task.title}
                </span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                    task.priority === 'urgent'
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      : task.priority === 'high'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      : 'bg-blue-500/15 text-blue-300 border border-blue-500/30'
                  }`}
                >
                  {task.priority === 'urgent'
                    ? 'عاجل'
                    : task.priority === 'high'
                    ? 'مرتفع'
                    : task.priority === 'medium'
                    ? 'متوسط'
                    : 'منخفض'}
                </span>
              </div>

              {task.description && (
                <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-2">
                  {task.description}
                </p>
              )}

              {/* Task Attached Files */}
              {task.attachments && task.attachments.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {task.attachments.map((att) => {
                    const isImg = att.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(att.name);
                    return (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() =>
                          taskAttachmentService.openAttachment(att, (url, title) =>
                            setPreviewImage({ url, title })
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/30 border border-indigo-500/35 text-indigo-200 text-[10px] font-semibold transition-colors cursor-pointer"
                        title="فتح / معاينة الملف"
                      >
                        {isImg ? (
                          <ImageIcon className="w-3 h-3 text-indigo-300 shrink-0" />
                        ) : (
                          <Paperclip className="w-3 h-3 text-indigo-300 shrink-0" />
                        )}
                        <span className="max-w-[120px] truncate">{att.name}</span>
                        <span className="text-indigo-300/70 font-mono">
                          ({formatAttachmentSize(att.size)})
                        </span>
                        {att.cloudUrl && <Cloud className="w-2.5 h-2.5 text-emerald-400 shrink-0" />}
                        <ExternalLink className="w-2.5 h-2.5 opacity-75 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="text-left font-mono text-[10px] text-slate-400 shrink-0">
            <div className="font-bold text-slate-300">{task.dueTime}</div>
            <div>{task.dueDate}</div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12 max-w-6xl mx-auto" dir="rtl">
      {/* Toast */}
      {toastMsg && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-emerald-600 text-white text-xs font-bold shadow-xl border border-emerald-400 animate-bounce">
          {toastMsg}
        </div>
      )}

      {/* Header & Sub-Tabs */}
      <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0c3830] via-[#082620] to-[#041512] border border-emerald-500/30 shadow-[0_15px_45px_rgba(4,21,18,0.5)] relative overflow-hidden text-white">
        {/* Soft Specular Reflection Highlight */}
        <div className="absolute top-0 right-0 left-0 h-16 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />

        <div className="flex flex-col gap-4 border-b border-emerald-500/20 pb-5 relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="icon-squircle-gold w-12 h-12 shrink-0 shadow-md">
                <Award className="w-6 h-6 text-[#F5D77F]" strokeWidth={1.75} />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-[#F5D77F] flex flex-wrap items-center gap-2 tracking-wide drop-shadow-[0_2px_10px_rgba(245,215,127,0.25)] font-serif">
                  نظامي اليومي
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#F5D77F] border border-[#D4AF37]/40 shadow-sm font-sans">
                    متابعة وتقارير تنفيذية
                  </span>
                </h1>
                <p className="text-xs text-emerald-200/80 mt-0.5 font-medium">
                  تتبع الصلوات، الأذكار، القرآن، الرياضة، الصحة، وكافة مهام العمل مع استوديو تقارير PDF
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (activeTab === 'day') {
                  setPdfModalScope('specific_day');
                  setCustomReportDay(currentDateKey);
                } else if (activeTab === 'month') {
                  if (reportViewMode === 'range') {
                    setPdfModalScope('date_range');
                    setPdfModalStartDate(customReportStart);
                    setPdfModalEndDate(customReportEnd);
                  } else if (reportViewMode === 'day') {
                    setPdfModalScope('specific_day');
                    setCustomReportDay(customReportDay);
                  } else if (reportViewMode === 'month') {
                    setPdfModalScope('comprehensive');
                  }
                } else {
                  setPdfModalScope('comprehensive');
                }
                setIsPdfModalOpen(true);
              }}
              className="btn-lux-gold flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-black cursor-pointer shrink-0 shadow-lg"
            >
              <FileText className="w-4 h-4" strokeWidth={2} />
              <span>تصدير تقرير PDF</span>
            </button>
          </div>

          {/* Navigation Sub-Tabs */}
          <div className="grid grid-cols-3 p-1.5 rounded-2xl bg-black/40 border border-emerald-500/20 gap-1.5">
            <button
              onClick={() => setActiveTab('day')}
              className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                activeTab === 'day'
                  ? 'bg-gradient-to-r from-[#D4AF37] via-[#ECC86D] to-[#D4AF37] text-slate-950 shadow-lg shadow-amber-500/25 border border-[#FFF2B2]'
                  : 'text-emerald-200/70 hover:text-white hover:bg-white/5'
              }`}
            >
              <Calendar className="w-4 h-4" strokeWidth={1.85} />
              <span>اليوم</span>
            </button>

            <button
              onClick={() => setActiveTab('month')}
              className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                activeTab === 'month'
                  ? 'bg-gradient-to-r from-[#D4AF37] via-[#ECC86D] to-[#D4AF37] text-slate-950 shadow-lg shadow-amber-500/25 border border-[#FFF2B2]'
                  : 'text-emerald-200/70 hover:text-white hover:bg-white/5'
              }`}
            >
              <TrendingUp className="w-4 h-4" strokeWidth={1.85} />
              <span>التقارير والإحصائيات</span>
            </button>

            <button
              onClick={() => setActiveTab('settings')}
              className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-gradient-to-r from-[#D4AF37] via-[#ECC86D] to-[#D4AF37] text-slate-950 shadow-lg shadow-amber-500/25 border border-[#FFF2B2]'
                  : 'text-emerald-200/70 hover:text-white hover:bg-white/5'
              }`}
            >
              <Award className="w-4 h-4" strokeWidth={1.85} />
              <span>الأهداف والتخصيص</span>
            </button>
          </div>
        </div>

        {/* ======================================================== */}
        {/* VIEW 1: DAY VIEW */}
        {/* ======================================================== */}
        {activeTab === 'day' && (
          <div className="mt-5 space-y-5">
            {/* Date Bar */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-black/40 border border-emerald-500/30 shadow-md">
              <button
                onClick={() => navigateDay(-1)}
                className="p-2 sm:px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-colors shadow-sm"
                title="اليوم السابق"
              >
                <ArrowRight className="w-4 h-4" />
                <span className="hidden sm:inline">السابق</span>
              </button>

              <div className="text-center">
                <div className="text-base sm:text-lg font-black text-white flex items-center justify-center gap-2">
                  <Calendar className="w-4 h-4 text-[#F5D77F]" />
                  <span>
                    {AR_DAYS[currentDateObj.getDay()]}، {currentDateObj.getDate()} {AR_MONTHS[currentDateObj.getMonth()]}
                  </span>
                  {relativeDateLabel && (
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#F5D77F] border border-[#D4AF37]/40 shadow-sm">
                      {relativeDateLabel}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-emerald-300/80 font-mono font-bold">
                  {currentDateObj.getFullYear()} م
                </span>
              </div>

              <div className="flex items-center gap-2">
                {currentDateKey !== todayKey && (
                  <button
                    onClick={() => {
                      setCurrentDateKey(todayKey);
                      setCurrentMonthKey(todayKey.slice(0, 7));
                    }}
                    className="p-2 sm:px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold cursor-pointer transition-colors shadow-sm"
                    title="الرجوع إلى اليوم"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">النهارده</span>
                  </button>
                )}

                <button
                  onClick={() => navigateDay(1)}
                  className="p-2 sm:px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-colors shadow-sm"
                  title="اليوم التالي"
                >
                  <span className="hidden sm:inline">التالي</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick System Customization Bar */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => handleOpenAddModal('habit')}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/40 text-xs font-bold transition-all cursor-pointer shadow-sm hover:scale-[1.01]"
              >
                <Plus className="w-4 h-4 text-emerald-300" />
                <span>إضافة بند جديد</span>
              </button>

              <button
                type="button"
                onClick={() => setIsEditMode((v) => !v)}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl border text-xs font-bold transition-all cursor-pointer shadow-sm hover:scale-[1.01] ${
                  isEditMode
                    ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D77F] text-slate-950 border-[#FFF2B2] font-black shadow-lg shadow-amber-500/25 ring-1 ring-amber-400'
                    : 'bg-white/10 hover:bg-white/15 text-slate-200 border-white/15'
                }`}
              >
                <Edit3 className="w-4 h-4" />
                <span>{isEditMode ? '✓ تم الحفظ والخروج' : 'تعديل وحذف البنود'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (confirm(`هل تريد تفريغ ومسح كافة سجلات يوم ${currentDateKey}؟`)) {
                    dailySystemService.clearDay(currentDateKey);
                    showToast('تم تفريغ بيانات اليوم بنجاح');
                  }
                }}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold transition-all cursor-pointer shadow-sm hover:scale-[1.01]"
              >
                <Trash2 className="w-4 h-4" />
                <span>تفريغ اليوم</span>
              </button>
            </div>

            {hiddenSet.size > 0 && isEditMode && (
              <div className="p-3 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/35 flex items-center justify-between gap-3 text-xs">
                <span className="text-[#F5D77F] font-bold">
                  يوجد {hiddenSet.size} عنصر أو قسم تم حذفه/إخفاؤه من نظامك
                </span>
                <button
                  type="button"
                  onClick={() => {
                    dailySystemService.restoreAllBuiltIns();
                    showToast('تمت استعادة كافة العناصر الافتراضية ✓');
                  }}
                  className="px-3 py-1 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D77F] text-slate-950 font-black text-[11px] cursor-pointer shadow-sm"
                >
                  استعادة الكل ↺
                </button>
              </div>
            )}

            {/* Score Ring & Category Breakdown Banner */}
            <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0c3830] via-[#082620] to-[#041512] border border-emerald-500/30 shadow-[0_15px_45px_rgba(4,21,18,0.5)] relative overflow-hidden text-white">
              <div className="absolute top-0 right-0 left-0 h-16 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
              <div className="flex flex-col sm:flex-row items-center gap-6 relative z-10">
                {/* Circular Score Gauge with gold rim */}
                <div className="relative shrink-0 flex items-center justify-center">
                  <div
                    className="w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center transition-all shadow-[0_0_30px_rgba(212,175,55,0.3)]"
                    style={{
                      background: `conic-gradient(#D4AF37 ${scoreResult.total}%, #071c18 0%)`,
                    }}
                  >
                    <div className="w-18 h-18 sm:w-22 sm:h-22 rounded-full bg-[#041210] flex flex-col items-center justify-center border border-[#D4AF37]/40 shadow-inner">
                      <span className="text-2xl sm:text-3xl font-black text-[#F5D77F] font-mono drop-shadow-[0_0_10px_rgba(245,215,127,0.4)]">
                        {scoreResult.total}
                      </span>
                      <span className="text-[10px] text-emerald-300/80 font-bold -mt-0.5">من 100</span>
                    </div>
                  </div>
                </div>

                {/* Categories Horizontal Progress Bars */}
                <div className="flex-1 w-full space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5 text-xs">
                    {[
                      ...CATEGORIES_LIST,
                      ...(scoreResult.maxByCat?.custom > 0 ? [{ key: 'custom', label: 'مخصص', max: scoreResult.maxByCat.custom }] : []),
                    ].map(({ key, label, max }) => {
                      const effectiveMax = scoreResult.maxByCat?.[key] ?? max;
                      if (!effectiveMax || effectiveMax <= 0) return null;
                      const val = scoreResult.c[key] || 0;
                      const pct = Math.round((val / effectiveMax) * 100);
                      return (
                        <div key={key} className="flex items-center gap-2.5">
                          <span className="w-16 text-emerald-200/90 font-bold truncate text-[11px]">{label}</span>
                          <div className="flex-1 h-2.5 rounded-full bg-black/50 overflow-hidden border border-white/5">
                            <div
                              className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-[#F5D77F] rounded-full transition-all duration-500 shadow-sm"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-9 text-left font-mono font-black text-[#F5D77F] text-xs">
                            {pct}%
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Minimum Day Badge */}
                  <div className="pt-2">
                    <span
                      className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-2xl text-xs font-bold transition-all shadow-md ${
                        minDayAchieved
                          ? 'bg-emerald-500/20 text-[#5eead4] border border-emerald-400/40 shadow-emerald-950/40'
                          : 'bg-amber-500/15 text-[#F5D77F] border border-amber-400/40'
                      }`}
                    >
                      {minDayAchieved ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                          <span>✓ الحد الأدنى اتحقق بنجاح لليوم (صلوات + أذكار + قرآن + حركة)</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-4 h-4 text-[#F5D77F] shrink-0" />
                          <span>الحد الأدنى: الصلوات + الأذكار + صفحة قرآن + 10 دقائق حركة</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* ======================================================== */}
            {/* VERTICAL SECTIONS MENU (MOBILE & DESKTOP) + CARDS LAYOUT */}
            {/* ======================================================== */}
            <div className="flex flex-col lg:flex-row items-start gap-6 pt-2">
              {/* DESKTOP STICKY VERTICAL SIDEBAR + MOBILE VERTICAL ACCORDION */}
              <aside className="w-full lg:w-72 shrink-0 space-y-3 lg:sticky lg:top-20 z-20">
                {/* Mobile Toggle Button */}
                <div className="lg:hidden">
                  <button
                    type="button"
                    onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                    className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-850 to-slate-900 border border-emerald-500/30 flex items-center justify-between text-right shadow-lg cursor-pointer transition-all hover:border-emerald-500/50"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                        <Layers className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-xs font-black text-white flex items-center gap-2">
                          <span>قائمة أقسام النظام ({systemSections.length})</span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
                            {systemSections.find((s) => s.id === selectedSection)?.shortLabel || 'الكل'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400">اضغط للاختيار والفتح المباشر كالأذكار</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-slate-400">
                      {isMobileMenuOpen ? <ChevronUp className="w-5 h-5 text-emerald-400" /> : <ChevronDown className="w-5 h-5" />}
                    </div>
                  </button>

                  {/* Mobile Quick Horizontal Pills for 1-tap navigation */}
                  <div className="flex items-center gap-1.5 overflow-x-auto py-2 scrollbar-none">
                    {systemSections.map((sec) => {
                      const Icon = sec.icon;
                      const isActive = selectedSection === sec.id;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => {
                            setSelectedSection(sec.id);
                            setIsMobileMenuOpen(false);
                            document.getElementById('daily-system-content')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all border cursor-pointer ${
                            isActive
                              ? 'bg-emerald-500/25 text-emerald-200 border-emerald-500/50 shadow-md shadow-emerald-500/20'
                              : 'bg-slate-900/90 text-slate-400 border-slate-800 hover:text-white'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{sec.shortLabel}</span>
                          <span className="text-[10px] opacity-80">({sec.badge})</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Vertical Sections List (Always visible on Desktop, collapsible on Mobile) */}
                <div
                  className={`p-4 rounded-3xl bg-gradient-to-br from-[#0c332c] via-[#07241e] to-[#041411] border border-emerald-500/30 backdrop-blur-md space-y-2.5 shadow-xl ${
                    isMobileMenuOpen ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <div className="flex items-center justify-between px-2 pb-2.5 border-b border-emerald-500/20">
                    <div className="flex items-center gap-2 text-xs font-black text-white">
                      <ListFilter className="w-4 h-4 text-[#F5D77F]" />
                      <span>أقسام النظام اليومي</span>
                    </div>
                    <span className="text-[10px] font-mono font-black px-2.5 py-0.5 rounded-lg bg-emerald-500/20 text-[#F5D77F] border border-emerald-500/30">
                      {systemSections.length} أقسام
                    </span>
                  </div>

                  <div className="space-y-1.5 max-h-[70vh] lg:max-h-[calc(100vh-140px)] overflow-y-auto scrollbar-thin scrollbar-thumb-emerald-900/60 pr-0.5">
                    {systemSections.map((sec) => {
                      const Icon = sec.icon;
                      const isActive = selectedSection === sec.id;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => {
                            setSelectedSection(sec.id);
                            setIsMobileMenuOpen(false);
                            document.getElementById('daily-system-content')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className={`w-full text-right p-3 rounded-2xl transition-all cursor-pointer flex items-center justify-between gap-3 border ${
                            isActive
                              ? 'bg-gradient-to-r from-[#D4AF37]/25 via-emerald-500/15 to-transparent border-[#D4AF37]/50 text-white font-black shadow-md shadow-emerald-950/40 ring-1 ring-[#D4AF37]/40'
                              : 'bg-black/30 hover:bg-white/10 border-white/5 text-slate-300 hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border transition-all ${
                                isActive
                                  ? 'bg-[#D4AF37] text-slate-950 border-[#FFF2B2] shadow-sm'
                                  : 'bg-white/10 text-emerald-200 border-white/10'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <span className="text-xs font-bold block truncate">{sec.label}</span>
                              <span className="text-[10px] text-emerald-200/60 block truncate">{sec.desc}</span>
                            </div>
                          </div>

                          <div className="shrink-0">
                            <span
                              className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-lg border ${
                                isActive
                                  ? 'bg-[#D4AF37]/30 text-[#F5D77F] border-[#D4AF37]/50 font-black'
                                  : 'bg-black/40 text-slate-400 border-white/5'
                              }`}
                            >
                              {sec.badge}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {selectedSection !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setSelectedSection('all')}
                      className="w-full mt-2 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-[#F5D77F] text-xs font-bold border border-[#D4AF37]/30 flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>عرض كافة الأقسام معاً</span>
                    </button>
                  )}
                </div>
              </aside>

              {/* MAIN CONTENT AREA CONTAINING FOCUSED SECTION OR ALL CARDS */}
              <div id="daily-system-content" className="flex-1 w-full space-y-5 min-w-0">
                {/* Active Section Focus Banner when a single section is selected */}
                {selectedSection !== 'all' && (
                  <div className="p-4 rounded-3xl bg-gradient-to-r from-[#0c3830] via-[#082620] to-[#041512] border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3 shadow-lg text-white">
                    <div className="flex items-center gap-3">
                      <div className="icon-squircle-gold w-10 h-10 shrink-0 shadow-sm">
                        {React.createElement(systemSections.find((s) => s.id === selectedSection)?.icon || Award, {
                          className: 'w-5 h-5 text-[#F5D77F]',
                        })}
                      </div>
                      <div>
                        <div className="text-sm font-black text-white flex items-center gap-2">
                          <span>{systemSections.find((s) => s.id === selectedSection)?.label}</span>
                          <span className="text-[11px] font-mono font-black px-2.5 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#F5D77F] border border-[#D4AF37]/40 shadow-sm">
                            {systemSections.find((s) => s.id === selectedSection)?.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-emerald-200/70">
                          {systemSections.find((s) => s.id === selectedSection)?.desc}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handlePrevSection}
                        className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="القسم السابق"
                      >
                        <ChevronRight className="w-4 h-4" />
                        <span className="hidden sm:inline">السابق</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedSection('all')}
                        className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D77F] text-slate-950 border border-[#FFF2B2] text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-md"
                        title="عرض كافة الأقسام معاً"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>عرض الكل</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleNextSection}
                        className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="القسم التالي"
                      >
                        <span className="hidden sm:inline">التالي</span>
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* CARD 1: PRAYERS & CUSTOM WORSHIP */}
                {shouldShowSection('card_prayer') && (
              <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0c332c] via-[#07241e] to-[#041411] border border-emerald-500/30 shadow-[0_10px_35px_rgba(4,20,17,0.45)] relative overflow-hidden space-y-4 text-white">
                <div className="absolute top-0 right-0 left-0 h-12 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
                <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3 relative z-10">
                  <div className="flex items-center gap-2.5">
                    <div className="icon-squircle-gold w-9 h-9 shrink-0 shadow-sm">
                      <Compass className="w-4 h-4 text-[#F5D77F]" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-black text-white">الصلاة والعبادات</h3>
                      <p className="text-[11px] text-emerald-200/70">الصلوات المفروضة والسنن الرواتب</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenAddModal('prayer')}
                      className="text-xs px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#F5D77F] border border-[#D4AF37]/40 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة عبادة</span>
                    </button>
                    <span className="text-xs font-mono font-black px-2.5 py-1 rounded-xl bg-[#D4AF37]/20 text-[#F5D77F] border border-[#D4AF37]/40 shadow-sm">
                      {scoreResult.c.prayer} / {scoreResult.maxByCat.prayer} نقطة
                    </span>
                    {isEditMode && (
                      <button
                        type="button"
                        onClick={() => dailySystemService.hideBuiltInItem('card_prayer')}
                        className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                        title="حذف/إخفاء هذا القسم"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 sm:gap-3">
                  {PRAYERS_LIST.filter(([k]) => !hiddenSet.has(`prayer_${k}`)).map(([k, name]) => {
                    const status = dayRecord.prayers[k] || 0;
                    const isOntime = status === 2;
                    const isLate = status === 1;

                    return (
                      <div key={k} className="relative">
                        <button
                          type="button"
                          onClick={() => handlePrayerClick(k)}
                          className={`w-full p-3.5 rounded-2xl flex flex-col items-center justify-center transition-all cursor-pointer border ${isOntime
                              ? 'bg-gradient-to-r from-[#ECC86D] via-[#FFE59E] to-[#D4AF37] text-slate-950 font-black shadow-lg shadow-amber-500/25 border border-[#FFF2B2] ring-1 ring-amber-400/50 scale-[1.02]'
                              : isLate
                                ? 'bg-amber-500/20 text-[#F5D77F] border border-amber-500/40 shadow-sm'
                                : 'bg-black/35 text-slate-400 border border-emerald-500/15 hover:border-emerald-500/35 hover:text-white'
                            }`}
                        >
                          <span className={`text-xs sm:text-sm ${isOntime ? 'font-black' : 'font-bold'}`}>{name}</span>
                          <small className={`text-[10px] mt-1 font-semibold ${isOntime ? 'text-amber-950 font-black' : 'opacity-80'}`}>
                            {isOntime ? 'في وقتها 🌟' : isLate ? 'متأخرة ⏳' : 'لم تُصلّ —'}
                          </small>
                        </button>
                        {isEditMode && (
                          <button
                            type="button"
                            onClick={() => dailySystemService.hideBuiltInItem(`prayer_${k}`)}
                            className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow cursor-pointer"
                            title={`حذف ${name}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {(settings.customPrayers || []).map((cp) => {
                    const status = dayRecord.prayers[cp.id] || 0;
                    const isDone = status === 2;
                    return (
                      <div key={cp.id} className="relative group">
                        <button
                          type="button"
                          onClick={() => {
                            const nextVal = isDone ? 0 : 2;
                            updateCurrentDay({ prayers: { ...dayRecord.prayers, [cp.id]: nextVal } });
                            if (nextVal === 2) audioService.playChime('success', 0.4);
                          }}
                          className={`w-full p-3.5 rounded-2xl flex flex-col items-center justify-center transition-all cursor-pointer border ${isDone
                              ? 'bg-gradient-to-r from-[#ECC86D] via-[#FFE59E] to-[#D4AF37] text-slate-950 font-black shadow-lg shadow-amber-500/25 border border-[#FFF2B2] ring-1 ring-amber-400/50 scale-[1.02]'
                              : 'bg-black/35 text-slate-400 border border-emerald-500/15 hover:border-emerald-500/35 hover:text-white'
                            }`}
                        >
                          <span className="font-bold text-xs sm:text-sm truncate max-w-full">{cp.label}</span>
                          <small className="text-[10px] mt-0.5 font-semibold opacity-90">
                            {isDone ? `تم (${cp.points}ن) ✓` : `مضاف (${cp.points}ن)`}
                          </small>
                          {cp.scheduledTime && (
                            <span className="mt-1 text-[9px] px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-200 border border-teal-500/40 font-mono font-bold flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
                              <span>{cp.scheduledTime}</span>
                              {cp.enableVoiceAlert !== false && <span>🔊</span>}
                            </span>
                          )}
                        </button>
                        <div className="absolute -top-1.5 -left-1.5 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditPrayer(cp)}
                            className="w-5 h-5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 flex items-center justify-center shadow cursor-pointer"
                            title="تعديل العبادة والموعد"
                          >
                            <Edit3 className="w-2.5 h-2.5" />
                          </button>
                          {cp.scheduledTime && (
                            <button
                              type="button"
                              onClick={() =>
                                handlePreviewVoice(
                                  cp.voiceMessage || `يا دكتور عبد العزيز، حان الآن موعد ${cp.label}. تقبل الله طاعتكم.`
                                )
                              }
                              className="w-5 h-5 rounded-full bg-purple-700 hover:bg-purple-600 text-white flex items-center justify-center shadow cursor-pointer text-[10px]"
                              title="تجربة الصوت"
                            >
                              🔊
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => dailySystemService.removeCustomPrayer(cp.id)}
                            className="w-5 h-5 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow cursor-pointer"
                            title="حذف هذه العبادة"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-500">
                  💡 اضغط مرة = في وقتها، مرتين = متأخرة، ثالث مرة = إلغاء • يمكنك إضافة السنن أو حذف أي بند
                </p>
              </div>
            )}

            {/* CARD 2: ADHKAR & DUA */}
            {shouldShowSection('card_adhkar') && (
              <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0c332c] via-[#07241e] to-[#041411] border border-emerald-500/30 shadow-[0_10px_35px_rgba(4,20,17,0.45)] relative overflow-hidden space-y-4 text-white">
                <div className="absolute top-0 right-0 left-0 h-12 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/20 pb-3 relative z-10">
                  <div className="flex items-center gap-2.5">
                    <div className="icon-squircle-gold w-9 h-9 shrink-0 shadow-sm">
                      <Sparkles className="w-4 h-4 text-[#F5D77F]" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-black text-white">الأذكار والدعاء</h3>
                      <p className="text-[11px] text-emerald-200/70">أذكار الصباح والمساء والنوم والأدعية</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenAddModal('adhkar')}
                      className="text-xs px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#F5D77F] border border-[#D4AF37]/40 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة ذكر</span>
                    </button>
                    {onOpenAthkar && (
                      <button
                        type="button"
                        onClick={onOpenAthkar}
                        className="text-xs text-emerald-300 hover:text-[#F5D77F] flex items-center gap-1.5 cursor-pointer font-bold px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 transition-colors"
                      >
                        <span>قراءة الأذكار 📿</span>
                      </button>
                    )}
                    <span className="text-xs font-mono font-black px-2.5 py-1 rounded-xl bg-[#D4AF37]/20 text-[#F5D77F] border border-[#D4AF37]/40 shadow-sm">
                      {scoreResult.c.adhkar} / {scoreResult.maxByCat.adhkar} نقاط
                    </span>
                    {isEditMode && (
                      <button
                        type="button"
                        onClick={() => dailySystemService.hideBuiltInItem('card_adhkar')}
                        className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                        title="حذف هذا القسم"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {ADHKAR_LIST.filter(([k]) => !hiddenSet.has(`adhkar_${k}`)).map(([k, label, pts]) => {
                    const active = !!dayRecord.adhkar[k];
                    const sched = (settings.builtInSchedules || {})[`adhkar_${k}`];
                    return (
                      <div key={k} className="relative group">
                        <button
                          type="button"
                          onClick={() => {
                            const updated = { ...dayRecord.adhkar, [k]: !active };
                            updateCurrentDay({ adhkar: updated });
                            if (!active) audioService.playChime('click', 0.3);
                          }}
                          className={`w-full px-3.5 py-3 rounded-2xl text-xs font-bold flex flex-col items-start gap-1.5 transition-all cursor-pointer border ${active
                              ? 'bg-gradient-to-r from-[#0d4a41] via-[#09352e] to-[#0d4a41] text-emerald-100 border border-[#D4AF37]/50 shadow-md shadow-emerald-950/40 ring-1 ring-[#D4AF37]/30'
                              : 'bg-black/35 text-slate-400 border border-emerald-500/15 hover:border-emerald-500/35 hover:text-white'
                            }`}
                        >
                          <div className="flex items-center gap-2 w-full">
                            <div className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 border transition-all ${
                              active ? 'bg-[#D4AF37] text-slate-950 border-[#FFF2B2] shadow-sm' : 'border-white/10 bg-white/5 text-transparent'
                            }`}>
                              <Check className={`w-3.5 h-3.5 ${active ? 'opacity-100 stroke-[3]' : 'opacity-0'}`} />
                            </div>
                            <span className="truncate flex-1 text-right">{label}</span>
                            <span className="text-[10px] font-mono text-[#F5D77F]">({pts}ن)</span>
                          </div>
                          {sched?.scheduledTime && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-teal-500/20 text-teal-200 border border-teal-500/40 font-mono font-bold flex items-center gap-1 self-start">
                              <Clock className="w-2.5 h-2.5" />
                              <span>{sched.scheduledTime}</span>
                              {sched.enableVoiceAlert !== false && <span>🔊</span>}
                            </span>
                          )}
                        </button>
                        <div className="absolute -top-1.5 -left-1.5 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenBuiltInSchedule(`adhkar_${k}`, label)}
                            className="w-5 h-5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 flex items-center justify-center shadow cursor-pointer"
                            title="ضبط موعد وتنبيه صوتي"
                          >
                            <Clock className="w-2.5 h-2.5" />
                          </button>
                          {sched?.scheduledTime && (
                            <button
                              type="button"
                              onClick={() =>
                                handlePreviewVoice(
                                  sched.voiceMessage || `يا دكتور عبد العزيز، حان الآن موعد ${label}.`
                                )
                              }
                              className="w-5 h-5 rounded-full bg-purple-700 hover:bg-purple-600 text-white flex items-center justify-center shadow cursor-pointer text-[10px]"
                              title="تجربة الصوت"
                            >
                              🔊
                            </button>
                          )}
                          {isEditMode && (
                            <button
                              type="button"
                              onClick={() => dailySystemService.hideBuiltInItem(`adhkar_${k}`)}
                              className="w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow cursor-pointer"
                              title={`حذف ${label}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {(settings.customAdhkar || []).map((ca) => {
                    const active = !!dayRecord.adhkar[ca.id];
                    return (
                      <div key={ca.id} className="relative group">
                        <button
                          type="button"
                          onClick={() => {
                            const updated = { ...dayRecord.adhkar, [ca.id]: !active };
                            updateCurrentDay({ adhkar: updated });
                            if (!active) audioService.playChime('click', 0.3);
                          }}
                          className={`w-full px-3.5 py-3 rounded-2xl text-xs font-bold flex flex-col items-start gap-1.5 transition-all cursor-pointer border ${active
                              ? 'bg-gradient-to-r from-[#0d4a41] via-[#09352e] to-[#0d4a41] text-emerald-100 border border-[#D4AF37]/50 shadow-md shadow-emerald-950/40 ring-1 ring-[#D4AF37]/30'
                              : 'bg-black/35 text-slate-400 border border-emerald-500/15 hover:border-emerald-500/35 hover:text-white'
                            }`}
                        >
                          <div className="flex items-center gap-2 w-full">
                            <div className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 border transition-all ${
                              active ? 'bg-[#D4AF37] text-slate-950 border-[#FFF2B2] shadow-sm' : 'border-white/10 bg-white/5 text-transparent'
                            }`}>
                              <Check className={`w-3.5 h-3.5 ${active ? 'opacity-100 stroke-[3]' : 'opacity-0'}`} />
                            </div>
                            <span className="truncate flex-1 text-right">{ca.label}</span>
                            <span className="text-[10px] font-mono text-[#F5D77F]">({ca.points}ن)</span>
                          </div>
                          {ca.scheduledTime && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-teal-500/20 text-teal-200 border border-teal-500/40 font-mono font-bold flex items-center gap-1 self-start">
                              <Clock className="w-2.5 h-2.5" />
                              <span>{ca.scheduledTime}</span>
                              {ca.enableVoiceAlert !== false && <span>🔊</span>}
                            </span>
                          )}
                        </button>
                        <div className="absolute -top-1.5 -left-1.5 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditAdhkar(ca)}
                            className="w-5 h-5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 flex items-center justify-center shadow cursor-pointer"
                            title="تعديل الذكر والموعد"
                          >
                            <Edit3 className="w-2.5 h-2.5" />
                          </button>
                          {ca.scheduledTime && (
                            <button
                              type="button"
                              onClick={() =>
                                handlePreviewVoice(
                                  ca.voiceMessage || `يا دكتور عبد العزيز، حان الآن وقت ذكر ${ca.label}.`
                                )
                              }
                              className="w-5 h-5 rounded-full bg-purple-700 hover:bg-purple-600 text-white flex items-center justify-center shadow cursor-pointer text-[10px]"
                              title="تجربة الصوت"
                            >
                              🔊
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => dailySystemService.removeCustomAdhkar(ca.id)}
                            className="w-5 h-5 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow cursor-pointer"
                            title="حذف هذا الذكر"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* CARD 3: QURAN, SPORT, STUDY */}
            {shouldShowSection('card_qss') && (
              <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0c332c] via-[#07241e] to-[#041411] border border-emerald-500/30 shadow-[0_10px_35px_rgba(4,20,17,0.45)] relative overflow-hidden space-y-4 text-white">
                <div className="absolute top-0 right-0 left-0 h-12 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
                <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3 relative z-10">
                  <div className="flex items-center gap-2.5">
                    <div className="icon-squircle-gold w-9 h-9 shrink-0 shadow-sm">
                      <BookOpen className="w-4 h-4 text-[#F5D77F]" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-black text-white">القرآن والرياضة والتعلّم</h3>
                      <p className="text-[11px] text-emerald-200/70">ورد التلاوة والتمارين وتطوير الذات</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-black px-2.5 py-1 rounded-xl bg-[#D4AF37]/20 text-[#F5D77F] border border-[#D4AF37]/40 shadow-sm">
                      {Math.round(scoreResult.c.quran + scoreResult.c.sport + scoreResult.c.study)} / {scoreResult.maxByCat.quran + scoreResult.maxByCat.sport + scoreResult.maxByCat.study} نقطة
                    </span>
                    {isEditMode && (
                      <button
                        type="button"
                        onClick={() => dailySystemService.hideBuiltInItem('card_qss')}
                        className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                        title="حذف هذا القسم"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {!hiddenSet.has('item_quran') && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between p-3 rounded-2xl bg-black/40 border border-emerald-500/20">
                      <div className="flex items-center gap-3">
                        <div className="icon-squircle-gold w-9 h-9 shrink-0 shadow-sm">
                          <BookOpen className="w-4 h-4 text-[#F5D77F]" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs sm:text-sm font-black text-white block">ورد القرآن الكريم</span>
                            {settings.builtInSchedules?.item_quran?.scheduledTime && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-[#5eead4] border border-emerald-500/40 font-mono font-bold flex items-center gap-1">
                                <Clock className="w-2.5 h-2.5" />
                                <span>{settings.builtInSchedules.item_quran.scheduledTime}</span>
                                {settings.builtInSchedules.item_quran.enableVoiceAlert !== false && <span>🔊</span>}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-emerald-200/70">الهدف: {settings.quran} صفحات (10ن)</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleStep('quran', -1, 1)}
                          className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black text-base flex items-center justify-center border border-white/20 cursor-pointer transition-colors shadow-sm active:scale-95"
                        >
                          -
                        </button>
                        <span className="min-w-[56px] py-1 px-2.5 rounded-xl bg-black/60 border border-emerald-500/30 text-center font-mono font-black text-[#F5D77F] text-sm shadow-inner">
                          {dayRecord.quran} ص
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStep('quran', 1, 1)}
                          className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black text-base flex items-center justify-center border border-white/20 cursor-pointer transition-colors shadow-sm active:scale-95"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenBuiltInSchedule('item_quran', 'ورد القرآن')}
                          className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                            settings.builtInSchedules?.item_quran?.scheduledTime
                              ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                              : 'bg-slate-900 text-slate-500 hover:text-purple-300 border-slate-800'
                          }`}
                          title="ضبط موعد وتنبيه صوتي"
                        >
                          <Clock className="w-3.5 h-3.5" />
                        </button>
                        {settings.builtInSchedules?.item_quran?.scheduledTime && (
                          <button
                            type="button"
                            onClick={() =>
                              handlePreviewVoice(
                                settings.builtInSchedules?.item_quran?.voiceMessage ||
                                  'يا دكتور عبد العزيز، حان الآن موعد ورد القرآن الكريم.'
                              )
                            }
                            className="p-1.5 rounded-xl bg-purple-500/15 text-purple-300 hover:bg-purple-500/25 border border-purple-500/30 cursor-pointer"
                            title="تجربة الصوت التنبيهي"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isEditMode && (
                          <button
                            type="button"
                            onClick={() => dailySystemService.hideBuiltInItem('item_quran')}
                            className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    {renderHabitSubTasks('item_quran', 'ورد القرآن الكريم', 'indigo')}
                  </div>
                )}

                {!hiddenSet.has('item_sport') && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between p-3 rounded-2xl bg-black/40 border border-emerald-500/20">
                      <div className="flex items-center gap-3">
                        <div className="icon-squircle-gold w-9 h-9 shrink-0 shadow-sm">
                          <Activity className="w-4 h-4 text-[#F5D77F]" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs sm:text-sm font-black text-white block">رياضة وحركة</span>
                            {settings.builtInSchedules?.item_sport?.scheduledTime && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-[#5eead4] border border-emerald-500/40 font-mono font-bold flex items-center gap-1">
                                <Clock className="w-2.5 h-2.5" />
                                <span>{settings.builtInSchedules.item_sport.scheduledTime}</span>
                                {settings.builtInSchedules.item_sport.enableVoiceAlert !== false && <span>🔊</span>}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-emerald-200/70">الهدف: {settings.sport} دقيقة (10ن)</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleStep('sport', -1, 5)}
                          className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black text-base flex items-center justify-center border border-white/20 cursor-pointer transition-colors shadow-sm active:scale-95"
                        >
                          -
                        </button>
                        <span className="min-w-[56px] py-1 px-2.5 rounded-xl bg-black/60 border border-emerald-500/30 text-center font-mono font-black text-[#F5D77F] text-sm shadow-inner">
                          {dayRecord.sport} د
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStep('sport', 1, 5)}
                          className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black text-base flex items-center justify-center border border-white/20 cursor-pointer transition-colors shadow-sm active:scale-95"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenBuiltInSchedule('item_sport', 'الرياضة والحركة')}
                          className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                            settings.builtInSchedules?.item_sport?.scheduledTime
                              ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                              : 'bg-slate-900 text-slate-500 hover:text-purple-300 border-slate-800'
                          }`}
                          title="ضبط موعد وتنبيه صوتي"
                        >
                          <Clock className="w-3.5 h-3.5" />
                        </button>
                        {settings.builtInSchedules?.item_sport?.scheduledTime && (
                          <button
                            type="button"
                            onClick={() =>
                              handlePreviewVoice(
                                settings.builtInSchedules?.item_sport?.voiceMessage ||
                                  'يا دكتور عبد العزيز، حان الآن موعد ممارسة الرياضة والنشاط البدني.'
                              )
                            }
                            className="p-1.5 rounded-xl bg-purple-500/15 text-purple-300 hover:bg-purple-500/25 border border-purple-500/30 cursor-pointer"
                            title="تجربة الصوت التنبيهي"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isEditMode && (
                          <button
                            type="button"
                            onClick={() => dailySystemService.hideBuiltInItem('item_sport')}
                            className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    {renderHabitSubTasks('item_sport', 'الرياضة والحركة', 'emerald')}
                    {renderSportVideosSection()}
                  </div>
                )}

                {!hiddenSet.has('item_study') && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between p-3 rounded-2xl bg-black/40 border border-emerald-500/20">
                      <div className="flex items-center gap-3">
                        <div className="icon-squircle-gold w-9 h-9 shrink-0 shadow-sm">
                          <GraduationCap className="w-4 h-4 text-[#F5D77F]" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs sm:text-sm font-black text-white block">تعلّم / مذاكرة</span>
                            {settings.builtInSchedules?.item_study?.scheduledTime && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-[#5eead4] border border-emerald-500/40 font-mono font-bold flex items-center gap-1">
                                <Clock className="w-2.5 h-2.5" />
                                <span>{settings.builtInSchedules.item_study.scheduledTime}</span>
                                {settings.builtInSchedules.item_study.enableVoiceAlert !== false && <span>🔊</span>}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-emerald-200/70">الهدف: {settings.study} دقيقة (15ن)</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleStep('study', -1, 15)}
                          className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black text-base flex items-center justify-center border border-white/20 cursor-pointer transition-colors shadow-sm active:scale-95"
                        >
                          -
                        </button>
                        <span className="min-w-[56px] py-1 px-2.5 rounded-xl bg-black/60 border border-emerald-500/30 text-center font-mono font-black text-[#F5D77F] text-sm shadow-inner">
                          {dayRecord.study} د
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStep('study', 1, 15)}
                          className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black text-base flex items-center justify-center border border-white/20 cursor-pointer transition-colors shadow-sm active:scale-95"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenBuiltInSchedule('item_study', 'التعلّم والمذاكرة')}
                          className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                            settings.builtInSchedules?.item_study?.scheduledTime
                              ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                              : 'bg-slate-900 text-slate-500 hover:text-purple-300 border-slate-800'
                          }`}
                          title="ضبط موعد وتنبيه صوتي"
                        >
                          <Clock className="w-3.5 h-3.5" />
                        </button>
                        {settings.builtInSchedules?.item_study?.scheduledTime && (
                          <button
                            type="button"
                            onClick={() =>
                              handlePreviewVoice(
                                settings.builtInSchedules?.item_study?.voiceMessage ||
                                  'يا دكتور عبد العزيز، حان الآن موعد وقت التعلّم والمذاكرة.'
                              )
                            }
                            className="p-1.5 rounded-xl bg-purple-500/15 text-purple-300 hover:bg-purple-500/25 border border-purple-500/30 cursor-pointer"
                            title="تجربة الصوت التنبيهي"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isEditMode && (
                          <button
                            type="button"
                            onClick={() => dailySystemService.hideBuiltInItem('item_study')}
                            className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    {renderHabitSubTasks('item_study', 'التعلّم والمذاكرة', 'amber')}
                  </div>
                )}
              </div>
            )}

            {/* CARD 4: HEALTH */}
            {shouldShowSection('card_health') && (
              <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0c332c] via-[#07241e] to-[#041411] border border-emerald-500/30 shadow-[0_10px_35px_rgba(4,20,17,0.45)] relative overflow-hidden space-y-4 text-white">
                <div className="absolute top-0 right-0 left-0 h-12 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
                <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3 relative z-10">
                  <div className="flex items-center gap-2.5">
                    <div className="icon-squircle-gold w-9 h-9 shrink-0 shadow-sm">
                      <Droplets className="w-4 h-4 text-[#F5D77F]" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-black text-white">الصحة والراحة</h3>
                      <p className="text-[11px] text-emerald-200/70">ساعات النوم والماء والتغذية الصحية</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-black px-2.5 py-1 rounded-xl bg-[#D4AF37]/20 text-[#F5D77F] border border-[#D4AF37]/40 shadow-sm">
                      {Math.round(scoreResult.c.health)} / {scoreResult.maxByCat.health} نقاط
                    </span>
                    {isEditMode && (
                      <button
                        type="button"
                        onClick={() => dailySystemService.hideBuiltInItem('card_health')}
                        className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                        title="حذف هذا القسم"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {!hiddenSet.has('item_sleep') && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between p-3 rounded-2xl bg-black/40 border border-emerald-500/20">
                      <div className="flex items-center gap-3">
                        <div className="icon-squircle-gold w-9 h-9 shrink-0 shadow-sm">
                          <Moon className="w-4 h-4 text-[#F5D77F]" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs sm:text-sm font-black text-white block">النوم والراحة</span>
                            {settings.builtInSchedules?.item_sleep?.scheduledTime && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-[#5eead4] border border-emerald-500/40 font-mono font-bold flex items-center gap-1">
                                <Clock className="w-2.5 h-2.5" />
                                <span>{settings.builtInSchedules.item_sleep.scheduledTime}</span>
                                {settings.builtInSchedules.item_sleep.enableVoiceAlert !== false && <span>🔊</span>}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-emerald-200/70">الهدف: {settings.sleep} ساعات (4ن)</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleStep('sleep', -1, 0.5)}
                          className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black text-base flex items-center justify-center border border-white/20 cursor-pointer transition-colors shadow-sm active:scale-95"
                        >
                          -
                        </button>
                        <span className="min-w-[56px] py-1 px-2.5 rounded-xl bg-black/60 border border-emerald-500/30 text-center font-mono font-black text-[#F5D77F] text-sm shadow-inner">
                          {dayRecord.sleep} س
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStep('sleep', 1, 0.5)}
                          className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black text-base flex items-center justify-center border border-white/20 cursor-pointer transition-colors shadow-sm active:scale-95"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenBuiltInSchedule('item_sleep', 'موعد النوم والراحة')}
                          className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                            settings.builtInSchedules?.item_sleep?.scheduledTime
                              ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                              : 'bg-slate-900 text-slate-500 hover:text-purple-300 border-slate-800'
                          }`}
                          title="ضبط موعد وتنبيه صوتي للنوم"
                        >
                          <Clock className="w-3.5 h-3.5" />
                        </button>
                        {settings.builtInSchedules?.item_sleep?.scheduledTime && (
                          <button
                            type="button"
                            onClick={() =>
                              handlePreviewVoice(
                                settings.builtInSchedules?.item_sleep?.voiceMessage ||
                                  'يا دكتور عبد العزيز، حان الآن موعد النوم والراحة للحفاظ على صحتك ونشاطك.'
                              )
                            }
                            className="p-1.5 rounded-xl bg-purple-500/15 text-purple-300 hover:bg-purple-500/25 border border-purple-500/30 cursor-pointer"
                            title="تجربة الصوت التنبيهي"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isEditMode && (
                          <button
                            type="button"
                            onClick={() => dailySystemService.hideBuiltInItem('item_sleep')}
                            className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    {renderHabitSubTasks('item_sleep', 'النوم والراحة', 'purple')}
                  </div>
                )}

                {!hiddenSet.has('item_water') && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between p-3 rounded-2xl bg-black/40 border border-emerald-500/20">
                      <div className="flex items-center gap-3">
                        <div className="icon-squircle-gold w-9 h-9 shrink-0 shadow-sm">
                          <Droplets className="w-4 h-4 text-[#F5D77F]" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs sm:text-sm font-black text-white block">شرب الماء والترطيب</span>
                            {settings.builtInSchedules?.item_water?.scheduledTime && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-[#5eead4] border border-emerald-500/40 font-mono font-bold flex items-center gap-1">
                                <Clock className="w-2.5 h-2.5" />
                                <span>{settings.builtInSchedules.item_water.scheduledTime}</span>
                                {settings.builtInSchedules.item_water.enableVoiceAlert !== false && <span>🔊</span>}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-emerald-200/70">الهدف: {settings.water} أكواب (3ن)</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleStep('water', -1, 1)}
                          className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black text-base flex items-center justify-center border border-white/20 cursor-pointer transition-colors shadow-sm active:scale-95"
                        >
                          -
                        </button>
                        <span className="min-w-[56px] py-1 px-2.5 rounded-xl bg-black/60 border border-emerald-500/30 text-center font-mono font-black text-[#F5D77F] text-sm shadow-inner">
                          {dayRecord.water} كوب
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStep('water', 1, 1)}
                          className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white font-black text-base flex items-center justify-center border border-white/20 cursor-pointer transition-colors shadow-sm active:scale-95"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenBuiltInSchedule('item_water', 'شرب الماء والترطيب')}
                          className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                            settings.builtInSchedules?.item_water?.scheduledTime
                              ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                              : 'bg-slate-900 text-slate-500 hover:text-purple-300 border-slate-800'
                          }`}
                          title="ضبط موعد وتنبيه صوتي لشرب الماء"
                        >
                          <Clock className="w-3.5 h-3.5" />
                        </button>
                        {settings.builtInSchedules?.item_water?.scheduledTime && (
                          <button
                            type="button"
                            onClick={() =>
                              handlePreviewVoice(
                                settings.builtInSchedules?.item_water?.voiceMessage ||
                                  'يا دكتور عبد العزيز، تذكير لشرب كوب من الماء للحفاظ على ترطيب ونشاط جسمك.'
                              )
                            }
                            className="p-1.5 rounded-xl bg-purple-500/15 text-purple-300 hover:bg-purple-500/25 border border-purple-500/30 cursor-pointer"
                            title="تجربة الصوت التنبيهي"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isEditMode && (
                          <button
                            type="button"
                            onClick={() => dailySystemService.hideBuiltInItem('item_water')}
                            className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    {renderHabitSubTasks('item_water', 'شرب الماء والترطيب', 'cyan')}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {!hiddenSet.has('item_food') && (
                    <div className="relative flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateCurrentDay({ food: !dayRecord.food })}
                        className={`flex-1 p-3 rounded-2xl flex items-center justify-between transition-all cursor-pointer border ${dayRecord.food
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-sm'
                            : 'bg-slate-950/50 text-slate-400 border-slate-800 hover:border-slate-700'
                          }`}
                      >
                        <div className="flex items-center gap-2">
                          <Utensils className="w-4 h-4 text-emerald-400" />
                          <span className="text-xs font-bold">أكل نضيف ومنتظم (3ن)</span>
                          {settings.builtInSchedules?.item_food?.scheduledTime && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-[#5eead4] border border-emerald-500/40 font-mono font-bold">
                              {settings.builtInSchedules.item_food.scheduledTime} 🔊
                            </span>
                          )}
                        </div>
                        <div
                          className={`w-6 h-6 rounded-lg border flex items-center justify-center ${dayRecord.food ? 'bg-emerald-500 border-emerald-400 text-white' : 'border-slate-700'
                            }`}
                        >
                          {dayRecord.food && <Check className="w-4 h-4" />}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenBuiltInSchedule('item_food', 'الالتزام بالغذاء الصحي')}
                        className={`p-2 rounded-xl border transition-all cursor-pointer shrink-0 ${
                          settings.builtInSchedules?.item_food?.scheduledTime
                            ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                            : 'bg-slate-900 text-slate-500 hover:text-purple-300 border-slate-800'
                        }`}
                        title="ضبط موعد وتنبيه صوتي للغذاء الصحي"
                      >
                        <Clock className="w-3.5 h-3.5" />
                      </button>
                      {settings.builtInSchedules?.item_food?.scheduledTime && (
                        <button
                          type="button"
                          onClick={() =>
                            handlePreviewVoice(
                              settings.builtInSchedules?.item_food?.voiceMessage ||
                                'يا دكتور عبد العزيز، تذكير بالالتزام بالغذاء الصحي والنظيف اليوم.'
                            )
                          }
                          className="p-2 rounded-xl bg-purple-500/15 text-purple-300 hover:bg-purple-500/25 border border-purple-500/30 cursor-pointer shrink-0"
                          title="تجربة التنبيه الصوتي"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isEditMode && (
                        <button
                          type="button"
                          onClick={() => dailySystemService.hideBuiltInItem('item_food')}
                          className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}

                  {!hiddenSet.has('item_weight') && (
                    <div className="p-3 rounded-2xl bg-slate-950/50 border border-slate-800 flex items-center justify-between gap-3 relative">
                      <div className="flex items-center gap-2">
                        <Scale className="w-4 h-4 text-slate-400" />
                        <span className="text-xs font-bold text-slate-300">الوزن (اختياري)</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step="0.1"
                          value={dayRecord.weight}
                          onChange={(e) => updateCurrentDay({ weight: e.target.value })}
                          placeholder="0.0"
                          className="w-16 px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg text-white font-mono text-xs text-center focus:outline-none focus:border-cyan-500"
                        />
                        <span className="text-xs text-slate-400">كجم</span>
                      </div>
                      {isEditMode && (
                        <button
                          type="button"
                          onClick={() => dailySystemService.hideBuiltInItem('item_weight')}
                          className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Health & Dietary Voice Rules under الصحة والراحة (e.g. ممنوع العيش بعد الساعة ٨، ممنوع السكريات) */}
                {!hiddenSet.has('item_food') &&
                  renderHabitSubTasks('item_food', 'الالتزام الغذائي والقواعد الصحية', 'emerald')}
              </div>
            )}

            {/* CARD 4B: CUSTOM HABITS & ITEMS ADDED BY USER */}
            {((settings.customHabits || []).length > 0 || isEditMode) && (
              <div className="p-5 rounded-3xl bg-gradient-to-br from-purple-950/20 via-slate-900/90 to-slate-900/80 border border-purple-500/30 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-purple-400" />
                    <h3 className="text-sm font-bold text-white">بنود وعادات مخصصة</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenAddModal('habit')}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 border border-purple-500/40 font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة عادة / عدّاد</span>
                  </button>
                </div>

                {(settings.customHabits || []).length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-3">
                    يمكنك إضافة أي عادة يومية أو عدّاد خاص بك (مثل: قراءة كتاب، صدقة، جلسة علاج...) ليُحسب تلقائياً ضمن تقييم يومك!
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {(settings.customHabits || []).map((h) => {
                      const val = (dayRecord.customValues || {})[h.id] || 0;
                      const doneToggle = val > 0;
                      if (h.kind === 'toggle') {
                        return (
                          <div key={h.id} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const next = { ...(dayRecord.customValues || {}), [h.id]: doneToggle ? 0 : 1 };
                                updateCurrentDay({ customValues: next });
                                if (!doneToggle) audioService.playChime('click', 0.3);
                              }}
                              className={`flex-1 p-3 rounded-2xl flex items-center justify-between transition-all cursor-pointer border ${
                                doneToggle
                                  ? 'bg-purple-600/25 text-purple-200 border-purple-400/50'
                                  : 'bg-slate-950/60 text-slate-300 border-slate-800 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold">{h.label} ({h.points}ن)</span>
                                {h.scheduledTime && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-300 border border-purple-500/40 font-mono font-bold flex items-center gap-1">
                                    <Clock className="w-2.5 h-2.5" />
                                    <span>{h.scheduledTime}</span>
                                    {h.enableVoiceAlert !== false && <span>🔊</span>}
                                  </span>
                                )}
                              </div>
                              <div className={`w-6 h-6 rounded-lg border flex items-center justify-center ${
                                doneToggle ? 'bg-purple-500 border-purple-400 text-white' : 'border-slate-700'
                              }`}>
                                {doneToggle && <Check className="w-4 h-4" />}
                              </div>
                            </button>
                            {h.scheduledTime && (
                              <button
                                type="button"
                                onClick={() =>
                                  handlePreviewVoice(
                                    h.voiceMessage || `يا دكتور عبد العزيز، حان الآن وقت ممارسة عادة ${h.label}.`
                                  )
                                }
                                className="p-2.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/30 cursor-pointer"
                                title="تجربة الصوت التنبيهي"
                              >
                                <Volume2 className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenEditHabit(h)}
                              className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
                              title="تعديل العادة وموعد التنبيه"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => dailySystemService.removeCustomHabit(h.id)}
                              className="p-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 cursor-pointer"
                              title="حذف هذا البند"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div key={h.id} className="flex items-center justify-between p-2.5 rounded-2xl bg-slate-950/50 border border-slate-800 gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-white block">{h.label}</span>
                              {h.scheduledTime && (
                                <span className="text-[10px] px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-300 border border-purple-500/40 font-mono font-bold flex items-center gap-1">
                                  <Clock className="w-2.5 h-2.5" />
                                  <span>{h.scheduledTime}</span>
                                  {h.enableVoiceAlert !== false && <span>🔊</span>}
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400">
                              الهدف: {h.target} {h.unit} ({h.points}ن)
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const nextVal = Math.max(0, val - h.step);
                                updateCurrentDay({ customValues: { ...(dayRecord.customValues || {}), [h.id]: nextVal } });
                              }}
                              className="w-8 h-8 rounded-xl bg-slate-800 text-slate-300 hover:text-white font-bold flex items-center justify-center border border-slate-700 cursor-pointer"
                            >
                              -
                            </button>
                            <span className="min-w-[54px] text-center font-mono font-black text-white text-xs">
                              {val} {h.unit}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const nextVal = val + h.step;
                                updateCurrentDay({ customValues: { ...(dayRecord.customValues || {}), [h.id]: nextVal } });
                              }}
                              className="w-8 h-8 rounded-xl bg-slate-800 text-slate-300 hover:text-white font-bold flex items-center justify-center border border-slate-700 cursor-pointer"
                            >
                              +
                            </button>
                            {h.scheduledTime && (
                              <button
                                type="button"
                                onClick={() =>
                                  handlePreviewVoice(
                                    h.voiceMessage || `يا دكتور عبد العزيز، حان الآن وقت ممارسة عادة ${h.label}.`
                                  )
                                }
                                className="p-2 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/30 cursor-pointer"
                                title="تجربة الصوت التنبيهي"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenEditHabit(h)}
                              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
                              title="تعديل العادة وموعد التنبيه"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => dailySystemService.removeCustomHabit(h.id)}
                              className="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 cursor-pointer"
                              title="حذف هذا البند"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* CARD 5: WORK - UNLIMITED AUTO-IMPORTED & CUSTOM TASKS */}
            {shouldShowSection('card_work') && (
              <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0c332c] via-[#07241e] to-[#041411] border border-emerald-500/30 shadow-[0_10px_35px_rgba(4,20,17,0.45)] relative overflow-hidden space-y-4 text-white">
                <div className="absolute top-0 right-0 left-0 h-12 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-500/20 pb-3 relative z-10">
                  <div className="flex items-center gap-2.5">
                    <div className="icon-squircle-gold w-9 h-9 shrink-0 shadow-sm">
                      <Briefcase className="w-4 h-4 text-[#F5D77F]" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm sm:text-base font-black text-white">الشغل ومهام اليوم</h3>
                        {settings.autoImportTasks && (
                          <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#F5D77F] border border-[#D4AF37]/40 font-bold">
                            <Zap className="w-3 h-3 text-[#F5D77F]" />
                            استيراد تلقائي نشط
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-emerald-200/70">أولويات العمل والمهام التنفيذية</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        dailySystemService.importTasksFromWorkList(activeTasks, currentDateKey);
                        showToast('تمت مزامنة واستيراد كافة مهام اليوم تلقائياً ✓');
                      }}
                      className="px-2.5 py-1 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      title="استعادة ومزامنة مهام العمل لهذا اليوم"
                    >
                      <DownloadCloud className="w-3.5 h-3.5" />
                      <span>مزامنة الكل</span>
                    </button>

                    {dayRecord.tasks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm('هل تريد حذف كل مهام هذه القائمة لليوم؟')) {
                            updateCurrentDay({ tasks: [] });
                            showToast('تم مسح مهام اليوم');
                          }
                        }}
                        className="p-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 cursor-pointer"
                        title="مسح كافة المهام في هذه القائمة"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
                      {Math.round(scoreResult.c.work)} / {scoreResult.maxByCat.work} نقطة
                    </span>

                    {isEditMode && (
                      <button
                        type="button"
                        onClick={() => dailySystemService.hideBuiltInItem('card_work')}
                        className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Quick Add Task Row */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAddDailyTask(quickDailyTaskTitle);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={quickDailyTaskTitle}
                    onChange={(e) => setQuickDailyTaskTitle(e.target.value)}
                    placeholder="اكتب أي مهمة جديدة لإضافتها لنظام اليوم..."
                    className="flex-1 px-3.5 py-2 rounded-xl bg-slate-950/70 border border-slate-800 text-white text-xs placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة</span>
                  </button>
                </form>

                <div className="space-y-2">
                  {dayRecord.tasks.length === 0 ? (
                    <div className="text-center py-4 text-xs text-slate-500">
                      لا توجد مهام مسجلة لهذا اليوم بعد — سيتم استيراد أي مهمة تضاف تلقائياً هنا.
                    </div>
                  ) : (
                    dayRecord.tasks.map((task, idx) => (
                      <div
                        key={task.id || idx}
                        className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-slate-950/60 border border-slate-800"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const nextDone = !task.d;
                            const newTasks = [...dayRecord.tasks];
                            newTasks[idx] = { ...newTasks[idx], d: nextDone };
                            updateCurrentDay({ tasks: newTasks });
                            if (task.sourceTaskId && onToggleTask) {
                              onToggleTask(task.sourceTaskId);
                            }
                            if (nextDone) {
                              audioService.playChime('success', 0.4);
                            }
                          }}
                          className={`w-7 h-7 rounded-xl border flex items-center justify-center transition-all cursor-pointer shrink-0 ${task.d
                              ? 'bg-emerald-500 border-emerald-400 text-white shadow-md shadow-emerald-500/25'
                              : 'border-slate-700 bg-slate-900 hover:border-slate-600'
                            }`}
                        >
                          {task.d && <Check className="w-4 h-4" />}
                        </button>

                        <input
                          type="text"
                          value={task.t}
                          onChange={(e) => {
                            const newTasks = [...dayRecord.tasks];
                            newTasks[idx] = { ...newTasks[idx], t: e.target.value };
                            updateCurrentDay({ tasks: newTasks });
                          }}
                          placeholder={`المهمة ${idx + 1}...`}
                          className={`flex-1 bg-transparent border-none text-xs text-white focus:outline-none ${task.d ? 'line-through text-slate-500' : ''
                            }`}
                        />

                        {task.sourceTaskId && (
                          <span className="text-[9.5px] px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30 font-bold shrink-0">
                            تلقائي
                          </span>
                        )}

                        {task.scheduledTime && (
                          <span className="text-[9.5px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold shrink-0 flex items-center gap-1 font-mono">
                            <Clock className="w-2.5 h-2.5" />
                            <span>{task.scheduledTime}</span>
                            {task.enableVoiceAlert !== false && <span>🔊</span>}
                          </span>
                        )}

                        {task.scheduledTime && (
                          <button
                            type="button"
                            onClick={() =>
                              handlePreviewVoice(
                                task.voiceMessage || `يا دكتور عبد العزيز، حان الآن موعد تنفيذ مهمة ${task.t}.`
                              )
                            }
                            className="p-1 rounded-lg text-amber-400 hover:text-white cursor-pointer"
                            title="تجربة الصوت التنبيهي"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleDeleteDailyTask(idx)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer shrink-0"
                          title="حذف هذه المهمة من اليوم"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* CARD 5B: ALL WORK TASKS & ATTACHMENTS IN DAILY SYSTEM */}
            {shouldShowSection('card_all_tasks') && (
              <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0c332c] via-[#07241e] to-[#041411] border border-emerald-500/30 shadow-[0_10px_35px_rgba(4,20,17,0.45)] relative overflow-hidden space-y-4 text-white">
                <div className="absolute top-0 right-0 left-0 h-12 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-emerald-500/20 pb-3 relative z-10">
                  <div className="flex items-center gap-2.5">
                    <div className="icon-squircle-gold w-9 h-9 shrink-0 shadow-sm">
                      <CheckSquare className="w-4 h-4 text-[#F5D77F]" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm sm:text-base font-black text-white">سجل مهام العمل الشامل والمرفقات</h3>
                        <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#F5D77F] border border-[#D4AF37]/40">
                          {tasks.length} مهمة
                        </span>
                      </div>
                      <p className="text-[11px] text-emerald-200/70">كافة المهام التنفيذية والمرفقات والملفات</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center p-1 bg-slate-950/80 rounded-xl border border-slate-800 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setDayTasksMode('all')}
                        className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                          dayTasksMode === 'all' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        كل المهام ({tasks.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setDayTasksMode('day')}
                        className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                          dayTasksMode === 'day' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        مهام اليوم ({dayWorkTasks.length})
                      </button>
                    </div>

                    {onOpenTasksTab && (
                      <button
                        type="button"
                        onClick={onOpenTasksTab}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-[11px] font-bold border border-slate-700 cursor-pointer"
                      >
                        فتح المهام ↗
                      </button>
                    )}

                    {isEditMode && (
                      <button
                        type="button"
                        onClick={() => dailySystemService.hideBuiltInItem('card_all_tasks')}
                        className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {(dayTasksMode === 'all' ? activeTasks : dayWorkTasks).length === 0 ? (
                  <div className="text-center py-6 text-xs text-slate-400">
                    {dayTasksMode === 'all'
                      ? 'لا توجد مهام عمل نشطة مضافة حتى الآن.'
                      : `لا توجد مهام مجدولة بتاريخ ${currentDateKey}. يمكنك التبديل إلى "كل المهام".`}
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-0.5">
                    {(dayTasksMode === 'all' ? activeTasks : dayWorkTasks).map((t) => renderWorkTaskRow(t))}
                  </div>
                )}
              </div>
            )}

            {/* CARD 6: EVENING REVIEW / JOURNAL */}
            {shouldShowSection('card_notes') && (
              <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0c332c] via-[#07241e] to-[#041411] border border-emerald-500/30 shadow-[0_10px_35px_rgba(4,20,17,0.45)] relative overflow-hidden space-y-4 text-white">
                <div className="absolute top-0 right-0 left-0 h-12 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
                <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3 relative z-10">
                  <div className="flex items-center gap-2.5">
                    <div className="icon-squircle-gold w-9 h-9 shrink-0 shadow-sm">
                      <FileText className="w-4 h-4 text-[#F5D77F]" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-black text-white">مراجعة وتأملات آخر اليوم</h3>
                      <p className="text-[11px] text-emerald-200/70">تقييم الإنجاز، رصد المعوقات، وتحديد أولويات الغد</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenAddModal('note')}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>إضافة سؤال</span>
                    </button>
                    {isEditMode && (
                      <button
                        type="button"
                        onClick={() => dailySystemService.hideBuiltInItem('card_notes')}
                        className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  {!hiddenSet.has('note_good') && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-300">
                          ✨ إيه اللي نجح النهارده؟ (أبرز إنجازاتك)
                        </label>
                        {isEditMode && (
                          <button
                            type="button"
                            onClick={() => dailySystemService.hideBuiltInItem('note_good')}
                            className="text-rose-400 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={dayRecord.notes.good}
                        onChange={(e) =>
                          updateCurrentDay({ notes: { ...dayRecord.notes, good: e.target.value } })
                        }
                        placeholder="مثال: خلصت كشوفات العيادة، وصليت السنن في وقتها..."
                        className="w-full p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  )}

                  {!hiddenSet.has('note_block') && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-300">
                          🚧 إيه اللي عطّلني؟ (المعوقات والمشتتات)
                        </label>
                        {isEditMode && (
                          <button
                            type="button"
                            onClick={() => dailySystemService.hideBuiltInItem('note_block')}
                            className="text-rose-400 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={dayRecord.notes.block}
                        onChange={(e) =>
                          updateCurrentDay({ notes: { ...dayRecord.notes, block: e.target.value } })
                        }
                        placeholder="مثال: تصفح الهاتف بدون تركيز، تأخر موعد نوم الأمس..."
                        className="w-full p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  )}

                  {!hiddenSet.has('note_tomorrow') && (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-300">
                          🎯 أهم حاجة لازم أعملها بكرة؟ (أولوية الغد الأولى)
                        </label>
                        {isEditMode && (
                          <button
                            type="button"
                            onClick={() => dailySystemService.hideBuiltInItem('note_tomorrow')}
                            className="text-rose-400 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        value={dayRecord.notes.tomorrow}
                        onChange={(e) =>
                          updateCurrentDay({ notes: { ...dayRecord.notes, tomorrow: e.target.value } })
                        }
                        placeholder="مثال: إتمام التقرير الطبي ومقابلة الساعة 3..."
                        className="w-full p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  )}

                  {(settings.customNotePrompts || []).map((cp) => (
                    <div key={cp.id}>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-emerald-300">{cp.label}</label>
                        <button
                          type="button"
                          onClick={() => dailySystemService.removeCustomNotePrompt(cp.id)}
                          className="text-rose-400 hover:text-rose-300 cursor-pointer"
                          title="حذف هذا السؤال"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={(dayRecord.customNotes || {})[cp.id] || ''}
                        onChange={(e) =>
                          updateCurrentDay({
                            customNotes: { ...(dayRecord.customNotes || {}), [cp.id]: e.target.value },
                          })
                        }
                        placeholder={cp.placeholder || 'اكتب ملاحظاتك هنا...'}
                        className="w-full p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Footer Navigation Bar when viewing a single section */}
            {selectedSection !== 'all' && (
              <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2 shadow-lg">
                <button
                  type="button"
                  onClick={handlePrevSection}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-4 h-4 text-emerald-400" />
                  <span>القسم السابق</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedSection('all')}
                  className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>عرض كامل النظام</span>
                </button>

                <button
                  type="button"
                  onClick={handleNextSection}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span>القسم التالي</span>
                  <ChevronLeft className="w-4 h-4 text-emerald-400" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    )}

        {/* ======================================================== */}
        {/* VIEW 2: MONTH & CUSTOM REPORTS VIEW */}
        {/* ======================================================== */}
        {activeTab === 'month' && (
          <div className="mt-5 space-y-5">
            {/* Reports Studio Control Center */}
            <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0c3830] via-[#082620] to-[#041512] border border-emerald-500/30 shadow-[0_15px_45px_rgba(4,21,18,0.5)] relative overflow-hidden text-white space-y-4">
              {/* Soft Specular Reflection Highlight */}
              <div className="absolute top-0 right-0 left-0 h-16 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-emerald-500/20 pb-4 relative z-10">
                <div className="flex items-center gap-3">
                  <div className="icon-squircle-gold w-11 h-11 shrink-0 shadow-md">
                    <FileText className="w-5 h-5 text-[#F5D77F]" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-[#F5D77F] tracking-wide">
                      استوديو استخراج وتخصيص التقارير
                    </h3>
                    <p className="text-[11px] text-emerald-200/80">
                      اختر يوماً معيناً أو حدد فترة زمنية مخصصة لعرض إحصائياتها وتصدير تقرير PDF تنفيذي
                    </p>
                  </div>
                </div>

                {/* Sub-modes Toggle */}
                <div className="flex items-center p-1.5 bg-black/40 border border-emerald-500/20 rounded-2xl gap-1.5">
                  <button
                    type="button"
                    onClick={() => setReportViewMode('range')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                      reportViewMode === 'range'
                        ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D77F] text-slate-950 shadow-md border border-[#FFF2B2]'
                        : 'text-emerald-200/70 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>فترة مخصصة</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setReportViewMode('day')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                      reportViewMode === 'day'
                        ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D77F] text-slate-950 shadow-md border border-[#FFF2B2]'
                        : 'text-emerald-200/70 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>يوم محدد</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setReportViewMode('month')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                      reportViewMode === 'month'
                        ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D77F] text-slate-950 shadow-md border border-[#FFF2B2]'
                        : 'text-emerald-200/70 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>خريطة الشهر</span>
                  </button>
                </div>
              </div>

              {/* MODE 1: CUSTOM DATE RANGE REPORT */}
              {reportViewMode === 'range' && (
                <div className="space-y-4 animate-fade-in">
                  {/* Presets and Date Inputs */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-bold text-indigo-300">
                        فترات سريعة جاهزة:
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {[
                          { id: 'last7', label: 'آخر 7 أيام' },
                          { id: 'last14', label: 'آخر 14 يوماً' },
                          { id: 'this_week', label: 'هذا الأسبوع' },
                          { id: 'this_month', label: 'هذا الشهر' },
                          { id: 'last_month', label: 'الشهر الماضي' },
                        ].map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleApplyReportPreset(p.id as any)}
                            className={`px-2.5 py-1 text-xs rounded-xl font-bold border transition-all cursor-pointer ${
                              customReportPreset === p.id
                                ? 'bg-indigo-600 text-white border-indigo-400 shadow-sm'
                                : 'bg-slate-900/90 text-slate-400 border-slate-800 hover:text-white hover:border-slate-700'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800">
                        <label className="block text-[11px] font-bold text-slate-400 mb-1.5">
                          من تاريخ:
                        </label>
                        <input
                          type="date"
                          value={customReportStart}
                          onChange={(e) => {
                            if (e.target.value) {
                              setCustomReportStart(e.target.value);
                              setCustomReportPreset('custom');
                            }
                          }}
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-indigo-500/30 text-white text-xs font-mono font-bold focus:outline-none focus:border-indigo-400"
                        />
                      </div>

                      <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800">
                        <label className="block text-[11px] font-bold text-slate-400 mb-1.5">
                          إلى تاريخ:
                        </label>
                        <input
                          type="date"
                          value={customReportEnd}
                          onChange={(e) => {
                            if (e.target.value) {
                              setCustomReportEnd(e.target.value);
                              setCustomReportPreset('custom');
                            }
                          }}
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-indigo-500/30 text-white text-xs font-mono font-bold focus:outline-none focus:border-indigo-400"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Period Live KPIs & Table */}
                  {(() => {
                    const pStats = dailySystemService.getPeriodStats(customReportStart, customReportEnd);

                    return (
                      <div className="space-y-3 pt-1">
                        {/* KPI Cards Row with Executive Luxury Glow */}
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3">
                          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#0c3830] via-[#082620] to-[#041512] border border-emerald-500/30 text-center shadow-md">
                            <div className="text-xl font-black text-[#5eead4] font-mono drop-shadow-[0_0_8px_rgba(94,234,212,0.3)]">
                              {Math.round(pStats.avg)}%
                            </div>
                            <div className="text-[10px] text-emerald-200/80 font-bold mt-0.5">متوسط الالتزام</div>
                          </div>

                          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#122b3b] via-[#0c1e2b] to-[#06121b] border border-indigo-400/30 text-center shadow-md">
                            <div className="text-xl font-black text-[#F5D77F] font-mono drop-shadow-[0_0_8px_rgba(245,215,127,0.3)]">
                              {pStats.quran} ص
                            </div>
                            <div className="text-[10px] text-indigo-200/80 font-bold mt-0.5">إجمالي القرآن</div>
                          </div>

                          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#0c3830] via-[#082620] to-[#041512] border border-teal-500/30 text-center shadow-md">
                            <div className="text-xl font-black text-[#5eead4] font-mono drop-shadow-[0_0_8px_rgba(94,234,212,0.3)]">
                              {pStats.sportMin} د
                            </div>
                            <div className="text-[10px] text-teal-200/80 font-bold mt-0.5">إجمالي الرياضة</div>
                          </div>

                          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#231a38] via-[#171026] to-[#0d0917] border border-purple-400/30 text-center shadow-md">
                            <div className="text-xl font-black text-[#F5D77F] font-mono drop-shadow-[0_0_8px_rgba(245,215,127,0.3)]">
                              {Math.round(pStats.onTime)}%
                            </div>
                            <div className="text-[10px] text-purple-200/80 font-bold mt-0.5">صلوات بوقتها</div>
                          </div>

                          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#2e230d] via-[#1f1708] to-[#120d04] border border-[#D4AF37]/40 text-center shadow-md col-span-2 sm:col-span-1">
                            <div className="text-xl font-black text-[#F5D77F] font-mono drop-shadow-[0_0_8px_rgba(245,215,127,0.3)]">
                              {pStats.n} / {pStats.totalDays}
                            </div>
                            <div className="text-[10px] text-amber-200/80 font-bold mt-0.5">أيام مسجلة</div>
                          </div>
                        </div>

                        {/* Detailed Days Table for the period */}
                        {pStats.logged.length > 0 && (
                          <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2">
                            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                              <span>تفاصيل أيام الفترة ({pStats.logged.length} يوم مسجل):</span>
                              <span className="text-[11px] text-slate-500 font-normal">من الأحدث للأقدم</span>
                            </div>

                            <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                              {pStats.logged.map(({ id, d, s }) => {
                                const dt = parseDateKey(id);
                                const dayName = dt.toLocaleDateString('ar-EG', { weekday: 'short' });
                                return (
                                  <div
                                    key={id}
                                    className="p-2 rounded-xl bg-slate-900/80 border border-slate-800/80 flex items-center justify-between gap-2 text-xs"
                                  >
                                    <div className="flex items-center gap-2">
                                      <span className="font-bold text-white font-mono">{id}</span>
                                      <span className="text-slate-400 text-[11px]">({dayName})</span>
                                    </div>

                                    <div className="flex items-center gap-3 text-[11px]">
                                      <span className="font-black text-emerald-400">{s.total}/100</span>
                                      <span className="text-indigo-300">{d.quran}ص</span>
                                      <span className="text-teal-300">{d.sport}د</span>
                                      <button
                                        type="button"
                                        onClick={() => openPdfForDay(id)}
                                        className="text-xs text-indigo-400 hover:text-indigo-300 underline cursor-pointer"
                                        title="تصدير تقرير PDF لهذا اليوم تحديداً"
                                      >
                                        تقرير اليوم
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Export Action Button */}
                        <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-950/70 border border-slate-800 flex-wrap">
                          <div className="text-xs text-slate-300">
                            تقرير فترة: <span className="font-bold text-white font-mono">{pStats.startDate}</span> إلى <span className="font-bold text-white font-mono">{pStats.endDate}</span> ({pStats.totalDays} يوم)
                          </div>
                          <button
                            type="button"
                            onClick={() => openPdfForRange(pStats.startDate, pStats.endDate)}
                            className="px-5 py-2.5 rounded-2xl btn-lux-gold text-slate-950 text-xs font-black shadow-lg flex items-center gap-2 cursor-pointer transition-all shrink-0"
                          >
                            <FileText className="w-4 h-4 stroke-[2]" />
                            <span>تصدير تقرير PDF لهذه الفترة</span>
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* MODE 2: SPECIFIC DAY REPORT */}
              {reportViewMode === 'day' && (
                <div className="space-y-4 animate-fade-in">
                  <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                        <Calendar className="w-4 h-4" />
                        <span>اختر التاريخ المطلوب:</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        {[
                          { label: 'اليوم', offset: 0 },
                          { label: 'أمس', offset: -1 },
                          { label: 'أول أمس', offset: -2 },
                        ].map((btn) => {
                          const d = new Date();
                          d.setDate(d.getDate() + btn.offset);
                          const k = formatDateKey(d);
                          const isSelected = customReportDay === k;
                          return (
                            <button
                              key={btn.label}
                              type="button"
                              onClick={() => setCustomReportDay(k)}
                              className={`px-3 py-1 text-xs rounded-xl font-bold border transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black'
                                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                              }`}
                            >
                              {btn.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <input
                        type="date"
                        value={customReportDay}
                        onChange={(e) => {
                          if (e.target.value) setCustomReportDay(e.target.value);
                        }}
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-emerald-500/30 text-white text-xs font-mono font-bold focus:outline-none focus:border-emerald-400"
                      />
                    </div>
                  </div>

                  {/* Day Performance Card */}
                  {(() => {
                    const dayRec = dailySystemService.getDay(customReportDay);
                    const daySc = calculateScore(dayRec, settings);
                    const dt = parseDateKey(customReportDay);
                    const dayName = dt.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

                    return (
                      <div className="p-4 rounded-2xl bg-emerald-950/20 border border-emerald-500/30 space-y-3">
                        <div className="flex items-center justify-between gap-2 border-b border-emerald-500/20 pb-2.5">
                          <div>
                            <span className="text-sm font-black text-white block">{dayName}</span>
                            <span className="text-[11px] text-emerald-300 font-mono">{customReportDay}</span>
                          </div>
                          <div className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-black text-sm">
                            النتيجة: {daySc.total} / 100
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-center">
                            <span className="text-xs font-bold text-slate-400 block">ورد القرآن</span>
                            <span className="text-sm font-black text-indigo-400">{dayRec.quran} صفحة</span>
                          </div>
                          <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-center">
                            <span className="text-xs font-bold text-slate-400 block">الرياضة</span>
                            <span className="text-sm font-black text-emerald-400">{dayRec.sport} دقيقة</span>
                          </div>
                          <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-center">
                            <span className="text-xs font-bold text-slate-400 block">التعلّم والمذاكرة</span>
                            <span className="text-sm font-black text-purple-400">{dayRec.study} دقيقة</span>
                          </div>
                          <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-center">
                            <span className="text-xs font-bold text-slate-400 block">النوم والماء</span>
                            <span className="text-sm font-black text-cyan-400">{dayRec.sleep}س • {dayRec.water} كوب</span>
                          </div>
                        </div>

                        {/* Export Action */}
                        <div className="flex items-center justify-between gap-3 pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              setCurrentDateKey(customReportDay);
                              setActiveTab('day');
                            }}
                            className="text-xs text-emerald-400 hover:underline font-bold"
                          >
                            فتح هذا اليوم للتعديل أو المتابعة ←
                          </button>
                          <button
                            type="button"
                            onClick={() => openPdfForDay(customReportDay)}
                            className="px-5 py-2.5 rounded-2xl btn-lux-gold text-slate-950 text-xs font-black shadow-lg flex items-center gap-2 cursor-pointer transition-all shrink-0"
                          >
                            <FileText className="w-4 h-4 stroke-[2]" />
                            <span>تصدير تقرير PDF لهذا اليوم</span>
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            {/* MODE 3 / MONTHLY VIEW: Month Navigator, Heatmap & Monthly Review */}
            {(reportViewMode === 'month' || reportViewMode === 'range') && (
              <>
                {/* Month Navigator */}
                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-black/40 border border-emerald-500/30 shadow-md">
              <button
                onClick={() => navigateMonth(-1)}
                className="p-2 sm:px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-colors shadow-sm"
                title="الشهر السابق"
              >
                <ArrowRight className="w-4 h-4" />
                <span className="hidden sm:inline">الشهر السابق</span>
              </button>

              <div className="text-center">
                <span className="text-base sm:text-lg font-black text-white block font-serif text-[#F5D77F]">
                  {AR_MONTHS[parseInt(currentMonthKey.split('-')[1], 10) - 1]} {currentMonthKey.split('-')[0]} م
                </span>
                <span className="text-[11px] text-emerald-300/80 font-bold">التقرير الشهري الشامل</span>
              </div>

              <button
                onClick={() => navigateMonth(1)}
                className="p-2 sm:px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-colors shadow-sm"
                title="الشهر التالي"
              >
                <span className="hidden sm:inline">الشهر التالي</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>

            {/* Heatmap Calendar */}
            <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0c332c] via-[#07241e] to-[#041411] border border-emerald-500/30 shadow-[0_10px_35px_rgba(4,20,17,0.45)] relative overflow-hidden space-y-4 text-white">
              <div className="absolute top-0 right-0 left-0 h-12 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
              <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3 relative z-10">
                <div className="flex items-center gap-2.5">
                  <div className="icon-squircle-gold w-9 h-9 shrink-0 shadow-sm">
                    <Flame className="w-4 h-4 text-[#F5D77F]" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-white">خريطة الالتزام الشهري</h3>
                    <p className="text-[11px] text-emerald-200/70">سجل إنجاز ونقاط كل يوم على مدار الشهر</p>
                  </div>
                </div>
                <span className="text-xs font-bold text-[#F5D77F] px-2.5 py-1 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 shadow-sm">
                  اضغط على أي يوم لفتحه 👆
                </span>
              </div>

              {/* Saturday-First Grid Header */}
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2 text-center text-xs font-black border-b border-emerald-500/15 pb-2">
                <div className="text-[#F5D77F]">سبت</div>
                <div className="text-[#F5D77F]">أحد</div>
                <div className="text-[#F5D77F]">اثنين</div>
                <div className="text-[#F5D77F]">ثلاثاء</div>
                <div className="text-[#F5D77F]">أربعاء</div>
                <div className="text-[#F5D77F]">خميس</div>
                <div className="text-emerald-400 font-extrabold">جمعة</div>
              </div>

              {/* Heatmap Grid Cells */}
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                {(() => {
                  const [y, mo] = currentMonthKey.split('-').map(Number);
                  const firstDay = new Date(y, mo - 1, 1);
                  // Saturday start offset
                  const lead = (firstDay.getDay() + 1) % 7;
                  const cells = [];

                  // Empty lead cells
                  for (let i = 0; i < lead; i++) {
                    cells.push(<div key={`lead-${i}`} className="aspect-square" />);
                  }

                  // Month day cells
                  monthStats.ids.forEach((id) => {
                    const loggedEntry = monthStats.logged.find((l) => l.id === id);
                    const score = loggedEntry ? loggedEntry.s.total : null;
                    const minMet = loggedEntry && isMinDay(loggedEntry.d);
                    const dayNum = parseInt(id.slice(8), 10);
                    const isToday = id === todayKey;

                    cells.push(
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setCurrentDateKey(id);
                          setActiveTab('day');
                        }}
                        className={`aspect-square rounded-xl p-1 flex flex-col items-center justify-center transition-all cursor-pointer relative border ${minMet ? 'ring-2 ring-emerald-400/80 ring-offset-1 ring-offset-slate-900' : ''
                          } ${isToday ? 'border-amber-400/80' : 'border-slate-800/60 hover:scale-105'}`}
                        style={{
                          backgroundColor: getHeatmapColor(score),
                          color: score !== null && score >= 40 ? '#ffffff' : '#94a3b8',
                        }}
                      >
                        <span className="text-xs font-black">{dayNum}</span>
                        {score !== null && (
                          <span className="text-[9px] font-mono font-bold opacity-90">{score}</span>
                        )}
                      </button>
                    );
                  });

                  return cells;
                })()}
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 pt-2 border-t border-slate-800">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-emerald-500" />
                  <span>85+ ممتاز</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-teal-600" />
                  <span>65-84 جيد جداً</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-amber-600" />
                  <span>40-64 متوسط</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-rose-600" />
                  <span>أقل من 40</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded ring-2 ring-emerald-400" />
                  <span>إطار = الحد الأدنى ✓</span>
                </span>
              </div>
            </div>

            {/* Monthly KPIs */}
            {monthStats.n === 0 ? (
              <div className="p-8 rounded-3xl bg-slate-900/80 border border-slate-800 text-center text-slate-400 space-y-2">
                <FileText className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-sm font-bold">لا توجد أيام مسجلة بعد في هذا الشهر.</p>
                <p className="text-xs">سجّل يومك من تبويب "اليوم" وسيتم تحديث الخريطة والإحصائيات تلقائياً.</p>
              </div>
            ) : (
              <>
                {/* Month Average Ring & Categories */}
                <div className="p-5 rounded-3xl bg-slate-900/80 border border-slate-800">
                  <div className="flex flex-col sm:flex-row items-center gap-6">
                    <div className="relative shrink-0 flex items-center justify-center">
                      <div
                        className="w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center transition-all shadow-xl"
                        style={{
                          background: `conic-gradient(#10b981 ${Math.round(monthStats.avg)}%, #1e293b 0%)`,
                        }}
                      >
                        <div className="w-18 h-18 sm:w-22 sm:h-22 rounded-full bg-slate-900 flex flex-col items-center justify-center border border-slate-800">
                          <span className="text-2xl sm:text-3xl font-black text-white font-mono">
                            {Math.round(monthStats.avg)}
                          </span>
                          <span className="text-[10px] text-slate-400 font-bold -mt-1">متوسط الشهر</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex-1 w-full space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
                        {CATEGORIES_LIST.map(({ key, label }) => {
                          const pct = Math.round(monthStats.cats[key] || 0);
                          return (
                            <div key={key} className="flex items-center gap-2">
                              <span className="w-12 text-slate-400 font-semibold truncate">{label}</span>
                              <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                                <div
                                  className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="w-8 text-left font-mono font-bold text-slate-300">
                                {pct}%
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-slate-500 pt-1">
                        متوسط نقاط {monthStats.n} يوم مسجل من أصل {monthStats.ids.length} يوم في الشهر
                      </p>
                    </div>
                  </div>
                </div>

                {/* 10 KPIs Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                    <span className="text-2xl font-black font-mono text-emerald-400 block">
                      {Math.round(monthStats.onTime)}%
                    </span>
                    <span className="text-xs text-slate-400">صلوات في وقتها</span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                    <span className="text-2xl font-black font-mono text-teal-400 block">
                      {Math.round(monthStats.prayed)}%
                    </span>
                    <span className="text-xs text-slate-400">صلوات مؤداة (أي وقت)</span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                    <span className="text-2xl font-black font-mono text-cyan-400 block">
                      {Math.round(monthStats.adhkarPct)}%
                    </span>
                    <span className="text-xs text-slate-400">أذكار الصباح والمساء</span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                    <span className="text-2xl font-black font-mono text-indigo-400 block">
                      {monthStats.quran} ص
                    </span>
                    <span className="text-xs text-slate-400">
                      قرآن ≈ {(monthStats.quran / 20).toFixed(1)} جزء
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                    <span className="text-2xl font-black font-mono text-amber-400 block">
                      {monthStats.sportDays} يوم
                    </span>
                    <span className="text-xs text-slate-400">
                      رياضة ({(monthStats.sportMin / 60).toFixed(1)} ساعة)
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                    <span className="text-2xl font-black font-mono text-purple-400 block">
                      {monthStats.studyH.toFixed(1)} س
                    </span>
                    <span className="text-xs text-slate-400">ساعات تعلّم / مذاكرة</span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                    <span className="text-2xl font-black font-mono text-slate-200 block">
                      {monthStats.sleep.toFixed(1)} س
                    </span>
                    <span className="text-xs text-slate-400">متوسط ساعات النوم</span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                    <span className="text-2xl font-black font-mono text-emerald-400 block">
                      {monthStats.tasks} / {monthStats.tasksAll}
                    </span>
                    <span className="text-xs text-slate-400">مهام شغل أُنجزت</span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
                    <span className="text-2xl font-black font-mono text-orange-400 block">
                      {monthStats.minDays} يوم
                    </span>
                    <span className="text-xs text-slate-400">
                      أيام الحد الأدنى (أطول سلسلة: {monthStats.streak} 🔥)
                    </span>
                  </div>

                  {monthStats.w0 !== null && monthStats.w1 !== null && (
                    <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 col-span-2 sm:col-span-1">
                      <span className="text-2xl font-black font-mono text-cyan-400 block">
                        {monthStats.w1} كجم
                      </span>
                      <span className="text-xs text-slate-400">
                        الوزن ({monthStats.w1 - monthStats.w0 >= 0 ? '+' : ''}
                        {(monthStats.w1 - monthStats.w0).toFixed(1)} من أول الشهر)
                      </span>
                    </div>
                  )}
                </div>

                {/* Weekly Performance Table */}
                {monthStats.weeks.length > 0 && (
                  <div className="p-5 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-3">
                    <h3 className="text-sm font-bold text-white">متوسط أداء الأسابيع</h3>
                    <div className="divide-y divide-slate-800 text-xs">
                      {monthStats.weeks.map((w, idx) => {
                        const d = parseDateKey(w.k);
                        return (
                          <div key={idx} className="flex items-center justify-between py-2">
                            <span className="text-slate-300 font-semibold">
                              الأسبوع من {AR_DAYS[d.getDay()]} {d.getDate()} {AR_MONTHS[d.getMonth()]}
                            </span>
                            <div className="flex items-center gap-3">
                              <span className="text-slate-400">{w.n} أيام</span>
                              <span className="font-mono font-black text-emerald-400 text-sm">
                                {Math.round(w.avg)} نقطة
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {monthStats.best && monthStats.worst && (
                      <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-800">
                        🌟 أفضل يوم: <strong>{monthStats.best.id} ({monthStats.best.s.total}ن)</strong> •
                        ⚠️ أقل يوم: <strong>{monthStats.worst.id} ({monthStats.worst.s.total}ن)</strong>
                      </p>
                    )}
                  </div>
                )}

                {/* Blockers History */}
                {monthStats.blocks.length > 0 && (
                  <div className="p-5 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-3">
                    <h3 className="text-sm font-bold text-rose-300 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-400" />
                      <span>أبرز الحاجات اللي عطّلتك خلال الشهر</span>
                    </h3>
                    <div className="space-y-2">
                      {monthStats.blocks.map((b, idx) => (
                        <div key={idx} className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-xs flex items-center justify-between">
                          <span className="text-slate-200">{b.t}</span>
                          <span className="text-[10px] text-slate-500 font-mono">{b.id}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Monthly Review Form */}
            <div className="p-5 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                <Award className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-bold text-white">مراجعة الشهر وتقييم الأداء</h3>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    🏆 أهم ٣ إنجازات في الشغل هذا الشهر
                  </label>
                  <textarea
                    rows={2}
                    value={monthReview.wins}
                    onChange={(e) => {
                      const updated = { ...monthReview, wins: e.target.value };
                      setMonthReview(updated);
                      dailySystemService.setMonthReview(currentMonthKey, updated);
                    }}
                    placeholder="1. إتمام النظام الجديد... 2. انتظام مواعيد العيادة..."
                    className="w-full p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    💡 الدرس اللي اتعلمته
                  </label>
                  <textarea
                    rows={2}
                    value={monthReview.lesson}
                    onChange={(e) => {
                      const updated = { ...monthReview, lesson: e.target.value };
                      setMonthReview(updated);
                      dailySystemService.setMonthReview(currentMonthKey, updated);
                    }}
                    placeholder="أهم درس مستفاد في الإنتاجية أو إدارة الوقت..."
                    className="w-full p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    🔄 تعديل واحد بس للشهر الجاي
                  </label>
                  <textarea
                    rows={2}
                    value={monthReview.change}
                    onChange={(e) => {
                      const updated = { ...monthReview, change: e.target.value };
                      setMonthReview(updated);
                      dailySystemService.setMonthReview(currentMonthKey, updated);
                    }}
                    placeholder="عادة واحدة سأبدأ بها أو سأتوقف عنها الشهر القادم..."
                    className="w-full p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    🎯 هدف الشهر الجاي الرئيسي
                  </label>
                  <textarea
                    rows={2}
                    value={monthReview.goal}
                    onChange={(e) => {
                      const updated = { ...monthReview, goal: e.target.value };
                      setMonthReview(updated);
                      dailySystemService.setMonthReview(currentMonthKey, updated);
                    }}
                    placeholder="الهدف الأساسي الذي سأركز عليه في الشهر القادم..."
                    className="w-full p-2.5 bg-slate-950/70 border border-slate-800 rounded-xl text-white text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            </div>

            {/* COMPREHENSIVE WORK TASKS REPORT SECTION IN MONTHLY SYSTEM REPORT */}
            <div className="p-5 rounded-3xl bg-slate-900/80 border border-indigo-500/30 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <Briefcase className="w-5 h-5 text-indigo-400" />
                  <div>
                    <h3 className="text-sm font-bold text-white">تقرير مهام العمل الشامل والمرفقات</h3>
                    <p className="text-[11px] text-slate-400">عرض كافة مهام العمل وملفاتها المرفقة مع إمكانية المتابعة وتصدير PDF</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsPdfModalOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md shadow-indigo-500/20 cursor-pointer shrink-0"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>تصدير PDF مع اختيار المهام</span>
                </button>
              </div>

              {/* Work Tasks KPI Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
                  <div className="text-lg font-black font-mono text-white">{tasks.length}</div>
                  <div className="text-[11px] text-slate-400">إجمالي مهام العمل</div>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-950/30 border border-emerald-500/25">
                  <div className="text-lg font-black font-mono text-emerald-400">
                    {totalWorkCompleted} ({tasks.length > 0 ? Math.round((totalWorkCompleted / tasks.length) * 100) : 0}%)
                  </div>
                  <div className="text-[11px] text-slate-400">المهام المنجزة</div>
                </div>
                <div className="p-3 rounded-2xl bg-amber-950/25 border border-amber-500/25">
                  <div className="text-lg font-black font-mono text-amber-400">
                    {totalWorkPending} {totalWorkUrgent > 0 ? `(${totalWorkUrgent} عاجل)` : ''}
                  </div>
                  <div className="text-[11px] text-slate-400">قيد الانتظار</div>
                </div>
                <div className="p-3 rounded-2xl bg-indigo-950/30 border border-indigo-500/25">
                  <div className="text-lg font-black font-mono text-indigo-300">{totalWorkAttachments}</div>
                  <div className="text-[11px] text-slate-400">ملفات ومرفقات العمل</div>
                </div>
              </div>

              {/* Filter Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: `كافة المهام (${tasks.length})` },
                  { id: 'month', label: `مهام هذا الشهر (${monthWorkTasks.length})` },
                  { id: 'completed', label: `مكتملة (${totalWorkCompleted})` },
                  { id: 'pending', label: `قيد الانتظار (${totalWorkPending})` },
                  { id: 'urgent', label: `عاجلة (${tasks.filter((t) => t.priority === 'urgent').length})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setReportTasksFilter(f.id as any)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                      reportTasksFilter === f.id
                        ? 'bg-indigo-600 text-white border-indigo-500'
                        : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Tasks Rows */}
              {reportFilteredTasks.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-500">
                  لا توجد مهام مطابقة للتصفية الحالية.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-0.5">
                  {reportFilteredTasks.map((t) => renderWorkTaskRow(t))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    )}

        {/* ======================================================== */}
        {/* VIEW 3: SETTINGS & GOALS */}
        {/* ======================================================== */}
        {activeTab === 'settings' && (
          <div className="mt-5 space-y-5">
            <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-br from-[#0c332c] via-[#07241e] to-[#041411] border border-emerald-500/30 shadow-[0_10px_35px_rgba(4,20,17,0.45)] relative overflow-hidden space-y-4 text-white">
              <div className="absolute top-0 right-0 left-0 h-12 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
              <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3 relative z-10">
                <div className="flex items-center gap-2.5">
                  <div className="icon-squircle-gold w-9 h-9 shrink-0 shadow-sm">
                    <Award className="w-4 h-4 text-[#F5D77F]" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-white">أهدافك اليومية المخصصة</h3>
                    <p className="text-[11px] text-emerald-200/70">تحديد المستهدفات اليومية ومواعيد التنبيه الصوتي</p>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-950/60 border border-slate-800">
                  <div>
                    <span className="text-xs font-bold text-white block">ورد القرآن</span>
                    <span className="text-[10px] text-slate-400">عدد الصفحات المستهدفة يومياً (ختمة كل شهر = 20 صفحة)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenBuiltInSchedule('item_quran', 'ورد القرآن')}
                      className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                        settings.builtInSchedules?.item_quran?.scheduledTime
                          ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                          : 'bg-slate-900 text-slate-500 hover:text-purple-300 border-slate-800'
                      }`}
                      title="ضبط موعد وتنبيه صوتي"
                    >
                      <Clock className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={settings.quran}
                      onChange={(e) => dailySystemService.updateSettings({ quran: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                      className="w-20 px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-white font-mono text-xs text-center font-bold"
                    />
                    <span className="text-xs text-slate-400">صفحة</span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-950/60 border border-slate-800">
                  <div>
                    <span className="text-xs font-bold text-white block">الرياضة والحركة</span>
                    <span className="text-[10px] text-slate-400">عدد دقائق الرياضة أو المشي اليومية</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenBuiltInSchedule('item_sport', 'الرياضة والحركة')}
                      className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                        settings.builtInSchedules?.item_sport?.scheduledTime
                          ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                          : 'bg-slate-900 text-slate-500 hover:text-purple-300 border-slate-800'
                      }`}
                      title="ضبط موعد وتنبيه صوتي"
                    >
                      <Clock className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={5}
                      step={5}
                      value={settings.sport}
                      onChange={(e) => dailySystemService.updateSettings({ sport: Math.max(5, parseInt(e.target.value, 10) || 5) })}
                      className="w-20 px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-white font-mono text-xs text-center font-bold"
                    />
                    <span className="text-xs text-slate-400">دقيقة</span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-950/60 border border-slate-800">
                  <div>
                    <span className="text-xs font-bold text-white block">التعلّم / المذاكرة</span>
                    <span className="text-[10px] text-slate-400">وقت القراءة وتطوير المهارات بالدقائق</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenBuiltInSchedule('item_study', 'التعلّم والمذاكرة')}
                      className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                        settings.builtInSchedules?.item_study?.scheduledTime
                          ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                          : 'bg-slate-900 text-slate-500 hover:text-purple-300 border-slate-800'
                      }`}
                      title="ضبط موعد وتنبيه صوتي"
                    >
                      <Clock className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={10}
                      step={10}
                      value={settings.study}
                      onChange={(e) => dailySystemService.updateSettings({ study: Math.max(10, parseInt(e.target.value, 10) || 10) })}
                      className="w-20 px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-white font-mono text-xs text-center font-bold"
                    />
                    <span className="text-xs text-slate-400">دقيقة</span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-950/60 border border-slate-800">
                  <div>
                    <span className="text-xs font-bold text-white block">ساعات النوم</span>
                    <span className="text-[10px] text-slate-400">الهدف المثالي لساعات النوم ليلاً</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenBuiltInSchedule('item_sleep', 'موعد النوم والراحة')}
                      className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                        settings.builtInSchedules?.item_sleep?.scheduledTime
                          ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                          : 'bg-slate-900 text-slate-500 hover:text-purple-300 border-slate-800'
                      }`}
                      title="ضبط موعد وتنبيه صوتي"
                    >
                      <Clock className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={4}
                      max={12}
                      step={0.5}
                      value={settings.sleep}
                      onChange={(e) => dailySystemService.updateSettings({ sleep: Math.max(4, parseFloat(e.target.value) || 4) })}
                      className="w-20 px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-white font-mono text-xs text-center font-bold"
                    />
                    <span className="text-xs text-slate-400">ساعة</span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-950/60 border border-slate-800">
                  <div>
                    <span className="text-xs font-bold text-white block">شرب الماء</span>
                    <span className="text-[10px] text-slate-400">الهدف اليومي لأكواب الماء</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenBuiltInSchedule('item_water', 'شرب الماء والترطيب')}
                      className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                        settings.builtInSchedules?.item_water?.scheduledTime
                          ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                          : 'bg-slate-900 text-slate-500 hover:text-purple-300 border-slate-800'
                      }`}
                      title="ضبط موعد وتنبيه صوتي"
                    >
                      <Clock className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={settings.water}
                      onChange={(e) => dailySystemService.updateSettings({ water: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                      className="w-20 px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-xl text-white font-mono text-xs text-center font-bold"
                    />
                    <span className="text-xs text-slate-400">أكواب</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Auto-Import Work Tasks Settings */}
            <div className="p-5 rounded-3xl bg-slate-900/80 border border-emerald-500/20 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Zap className="w-5 h-5 text-emerald-400" />
                  <span>الاستيراد التلقائي لمهام العمل في نظامي</span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    dailySystemService.importTasksFromWorkList(activeTasks, currentDateKey);
                    showToast('⚡ تمت مزامنة مهام اليوم تلقائياً');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold hover:bg-emerald-500/25 transition-all"
                >
                  مزامنة مهام اليوم الآن ⚡
                </button>
              </div>

              <div className="space-y-3">
                <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 cursor-pointer hover:border-emerald-500/30 transition-all">
                  <div>
                    <div className="text-sm font-bold text-slate-100">
                      استيراد مهام اليوم تلقائياً في نظامي
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      أي مهمة تضيفها أو تعدلها في تبويب «المهام» بتظهر وتتزامن تلقائياً داخل «الشغل ومهام اليوم»
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.autoImportTasks !== false}
                    onChange={(e) => {
                      const enabled = e.target.checked;
                      dailySystemService.updateSettings({ autoImportTasks: enabled });
                      if (enabled) {
                        dailySystemService.autoSyncWorkTasksForDay(activeTasks, currentDateKey);
                        showToast('✓ تم تفعيل الاستيراد التلقائي ومزامنة مهام اليوم');
                      } else {
                        showToast('تم إيقاف الاستيراد التلقائي للمهام');
                      }
                    }}
                    className="w-5 h-5 accent-emerald-500 rounded cursor-pointer shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 cursor-pointer hover:border-emerald-500/30 transition-all">
                  <div>
                    <div className="text-sm font-bold text-slate-100">
                      تضمين المهام المؤجلة/غير المنجزة من أيام سابقة
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      استيراد المهام المتأخرة التي لم تكتمل بعد تلقائياً مع مهام اليوم
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.autoImportIncludePendingPrevious !== false}
                    onChange={(e) => {
                      const enabled = e.target.checked;
                      dailySystemService.updateSettings({ autoImportIncludePendingPrevious: enabled });
                      if (settings.autoImportTasks !== false) {
                        dailySystemService.autoSyncWorkTasksForDay(activeTasks, currentDateKey);
                      }
                      showToast(enabled ? '✓ سيتم تضمين المهام غير المنجزة' : 'سيتم استيراد مهام تاريخ اليوم فقط');
                    }}
                    className="w-5 h-5 accent-emerald-500 rounded cursor-pointer shrink-0"
                  />
                </label>
              </div>
            </div>

            {/* Deleted / Hidden Built-in Items Recovery */}
            {(settings.hiddenBuiltIns || []).length > 0 && (
              <div className="p-5 rounded-3xl bg-slate-900/80 border border-rose-500/20 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Trash2 className="w-5 h-5 text-rose-400" />
                    <span>العناصر والأقسام المحذوفة / المخفية ({(settings.hiddenBuiltIns || []).length})</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      dailySystemService.restoreAllBuiltIns();
                      showToast('✓ تمت استعادة كل العناصر الافتراضية');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold hover:bg-emerald-500/25 transition-all"
                  >
                    استعادة كل العناصر الافتراضية ↻
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(settings.hiddenBuiltIns || []).map((key) => (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-950/70 border border-slate-800"
                    >
                      <span className="text-xs font-bold text-slate-200 truncate">
                        {BUILT_IN_LABELS[key] || key}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          dailySystemService.restoreBuiltInItem(key);
                          showToast(`✓ تمت استعادة: ${BUILT_IN_LABELS[key] || key}`);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold hover:bg-emerald-500/25 transition-all shrink-0"
                      >
                        استعادة ✓
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Points Distribution Breakdown */}
            <div className="p-5 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-3">
              <div className="border-b border-slate-800 pb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">توزيع الـ 100 نقطة اليومية</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    يُعاد توزيع المجموع تلقائياً إلى 100% عند إضافة بنود مخصصة أو إخفاء أي قسم
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-emerald-400">المجموع النهائي = 100 نقطة</span>
              </div>

              <div className="divide-y divide-slate-800 text-xs">
                <div className="flex items-center justify-between py-2.5">
                  <span className="font-bold text-white">الصلاة</span>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-400">5 نقاط لكل صلاة في وقتها، 2 لو متأخرة</span>
                    <span className="font-mono font-bold text-emerald-400 text-sm">25 ن</span>
                  </div>
                </div>

                <div className="flex items-center justify-between py-2.5">
                  <span className="font-bold text-white">الشغل</span>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-400">إنجاز أهم 3 مهام عمل (6.7 ن للمهمة)</span>
                    <span className="font-mono font-bold text-emerald-400 text-sm">20 ن</span>
                  </div>
                </div>

                <div className="flex items-center justify-between py-2.5">
                  <span className="font-bold text-white">التعلّم / المذاكرة</span>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-400">نسبة تحقيق هدف الدقائق المحدد</span>
                    <span className="font-mono font-bold text-emerald-400 text-sm">15 ن</span>
                  </div>
                </div>

                <div className="flex items-center justify-between py-2.5">
                  <span className="font-bold text-white">الأذكار والدعاء</span>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-400">صباح (3ن)، مساء (3ن)، نوم (2ن)، ورد دعاء (2ن)</span>
                    <span className="font-mono font-bold text-emerald-400 text-sm">10 ن</span>
                  </div>
                </div>

                <div className="flex items-center justify-between py-2.5">
                  <span className="font-bold text-white">ورد القرآن</span>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-400">نسبة تحقيق عدد الصفحات اليومية</span>
                    <span className="font-mono font-bold text-emerald-400 text-sm">10 ن</span>
                  </div>
                </div>

                <div className="flex items-center justify-between py-2.5">
                  <span className="font-bold text-white">الرياضة</span>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-400">نسبة تحقيق وقت الرياضة بالدقائق</span>
                    <span className="font-mono font-bold text-emerald-400 text-sm">10 ن</span>
                  </div>
                </div>

                <div className="flex items-center justify-between py-2.5">
                  <span className="font-bold text-white">الصحة العامة</span>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-400">نوم كافٍ (4ن) + شرب الماء (3ن) + أكل صحي (3ن)</span>
                    <span className="font-mono font-bold text-emerald-400 text-sm">10 ن</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Persistence & Cloud Info */}
            <div className="p-4 rounded-2xl bg-emerald-950/20 border border-emerald-500/20 text-xs text-emerald-300 flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>
                بياناتك وسجلاتك اليومية محفوظة ومزامنة تلقائياً بين جهاز الكمبيوتر وتطبيق الهاتف المحمول (Android & iOS).
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Add Custom Item / Habit Modal */}
      {addModalKind && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setAddModalKind(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-gradient-to-br from-[#0c3830] via-[#082620] to-[#041512] border border-emerald-500/40 shadow-2xl overflow-hidden text-white relative"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute top-0 right-0 left-0 h-10 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
            <div className="flex items-center justify-between p-5 border-b border-emerald-500/20 relative z-10">
              <div className="flex items-center gap-3">
                <div className="icon-squircle-gold w-10 h-10 shrink-0 shadow-sm">
                  {editingItemId ? <Edit3 className="w-5 h-5 text-[#F5D77F]" /> : <Plus className="w-5 h-5 text-[#F5D77F]" />}
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-white">
                    {editingItemId ? 'تعديل وتخصيص البند في نظامي' : 'إضافة بند جديد إلى نظامي'}
                  </h3>
                  <p className="text-[11px] text-emerald-200/70">خصّص عباداتك، أذكارك، عاداتك، وتوقيتات التنبيه الصوتي بحرية</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAddModalKind(null);
                  setEditingItemId(null);
                }}
                className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomItem} className="p-5 space-y-4">
              {/* Kind Switcher (only when adding new) */}
              {!editingItemId && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-2">نوع البند</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(
                      [
                        { k: 'habit', label: 'عادة / هدف مخصص' },
                        { k: 'prayer', label: 'عبادة / نافلة' },
                        { k: 'adhkar', label: 'ذكر / دعاء' },
                        { k: 'task', label: 'مهمة يومية' },
                        { k: 'note', label: 'سؤال مراجعة' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.k}
                        type="button"
                        onClick={() => {
                          setAddModalKind(opt.k);
                          if (!newItemLabel.trim()) {
                            setNewItemPoints(opt.k === 'adhkar' ? 2 : opt.k === 'prayer' ? 3 : 5);
                          }
                        }}
                        className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          addModalKind === opt.k
                            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 shadow-sm'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Name Input */}
              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1.5">
                  {addModalKind === 'note'
                    ? 'نص سؤال المراجعة'
                    : addModalKind === 'task'
                      ? 'عنوان المهمة'
                      : addModalKind === 'prayer'
                        ? 'اسم العبادة / الصلاة'
                        : addModalKind === 'adhkar'
                          ? 'اسم الذكر / الورد'
                          : 'اسم العادة أو البند'}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newItemLabel}
                  onChange={(e) => setNewItemLabel(e.target.value)}
                  placeholder={
                    addModalKind === 'prayer'
                      ? 'مثال: صلاة الضحى / الوتر'
                      : addModalKind === 'adhkar'
                        ? 'مثال: الاستغفار 100 مرة'
                        : addModalKind === 'task'
                          ? 'مثال: مراجعة بريد العمل'
                          : addModalKind === 'note'
                            ? 'مثال: أهم إنجاز فخور بيه اليوم؟'
                            : 'مثال: قراءة كتاب / تمارين تنفس'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Points Weight (for scored categories) */}
              {(addModalKind === 'habit' || addModalKind === 'prayer' || addModalKind === 'adhkar') && (
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1.5">
                    عدد النقاط (الوزن في التقييم اليومي)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={newItemPoints}
                    onChange={(e) => setNewItemPoints(Number(e.target.value) || 1)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              {/* Habit Specific Options */}
              {addModalKind === 'habit' && (
                <div className="space-y-3 p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1.5">طريقة الحساب</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setNewHabitKind('toggle')}
                        className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          newHabitKind === 'toggle'
                            ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300'
                            : 'bg-slate-900 border-slate-800 text-slate-400'
                        }`}
                      >
                        ✓ تم / لم يتم
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewHabitKind('counter')}
                        className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          newHabitKind === 'counter'
                            ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300'
                            : 'bg-slate-900 border-slate-800 text-slate-400'
                        }`}
                      >
                        + / - عداد برقم وهدف
                      </button>
                    </div>
                  </div>

                  {newHabitKind === 'counter' && (
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">الهدف اليومي</label>
                        <input
                          type="number"
                          min={1}
                          value={newHabitTarget}
                          onChange={(e) => setNewHabitTarget(Math.max(1, Number(e.target.value) || 1))}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">مقدار الزيادة</label>
                        <input
                          type="number"
                          min={1}
                          value={newHabitStep}
                          onChange={(e) => setNewHabitStep(Math.max(1, Number(e.target.value) || 1))}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400 mb-1">الوحدة</label>
                        <input
                          type="text"
                          value={newHabitUnit}
                          onChange={(e) => setNewHabitUnit(e.target.value)}
                          placeholder="مرة / دقيقة"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Scheduled Time & Voice Alert Section */}
              {(addModalKind === 'habit' || addModalKind === 'prayer' || addModalKind === 'adhkar' || addModalKind === 'task') && (
                <div className="space-y-3 p-3.5 rounded-2xl bg-purple-950/20 border border-purple-500/30">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-purple-400" />
                      <span className="text-xs font-bold text-purple-200">توقيت وتنبيه صوتي مجدول</span>
                    </div>
                    <span className="text-[10px] text-purple-300/80 font-medium">اختياري</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">
                        وقت التنبيه اليومي ⏰
                      </label>
                      <input
                        type="time"
                        value={newScheduledTime}
                        onChange={(e) => {
                          setNewScheduledTime(e.target.value);
                          if (e.target.value && !newVoiceMessage) {
                            setNewVoiceMessage(`يا دكتور عبد العزيز، حان الآن موعد ${newItemLabel || 'البند'}.`);
                          }
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-purple-500"
                      />
                    </div>

                    <div className="flex items-center justify-between sm:justify-start gap-3 pt-2 sm:pt-6">
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-200">
                        <input
                          type="checkbox"
                          checked={newEnableVoiceAlert}
                          onChange={(e) => setNewEnableVoiceAlert(e.target.checked)}
                          className="w-4 h-4 accent-purple-500 rounded"
                        />
                        <span>تفعيل التنبيه الصوتي 🔊</span>
                      </label>
                    </div>
                  </div>

                  {newScheduledTime && newEnableVoiceAlert && (
                    <div className="space-y-2 pt-2 border-t border-purple-500/20">
                      <label className="block text-[11px] font-bold text-slate-300">
                        الرسالة الصوتية المخصصة (النطق الآلي)
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newVoiceMessage}
                          onChange={(e) => setNewVoiceMessage(e.target.value)}
                          placeholder={`يا دكتور عبد العزيز، حان الآن موعد ${newItemLabel || 'البند'}.`}
                          className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs placeholder:text-slate-600 focus:outline-none focus:border-purple-500"
                        />
                        <button
                          type="button"
                          onClick={() => handlePreviewVoice(newVoiceMessage)}
                          className="px-3 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 border border-purple-500/40 text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer"
                          title="استمع إلى التنبيه الصوتي الآن"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>تجربة</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setAddModalKind(null);
                    setEditingItemId(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black shadow-lg shadow-emerald-500/20 transition-all"
                >
                  {editingItemId ? 'حفظ التعديلات ✓' : 'حفظ وإضافة إلى نظامي ✓'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Habit Sub-Task / Internal Scheduled Item Modal */}
      {subTaskModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setSubTaskModal(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-gradient-to-br from-[#0c3830] via-[#082620] to-[#041512] border border-emerald-500/40 shadow-2xl overflow-hidden text-white relative"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute top-0 right-0 left-0 h-10 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
            <div className="flex items-center justify-between p-5 border-b border-emerald-500/20 relative z-10">
              <div className="flex items-center gap-3">
                <div className="icon-squircle-gold w-10 h-10 shrink-0 shadow-sm">
                  <Clock className="w-5 h-5 text-[#F5D77F]" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-white">
                    {subTaskModal.subTask ? 'تعديل مهمة داخلية مجدولة' : 'إضافة مهمة داخلية مجدولة'}
                  </h3>
                  <p className="text-[11px] text-emerald-200/70">{subTaskModal.habitLabel}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubTaskModal(null)}
                className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSubTask} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1.5">
                  اسم المهمة الداخلية / الكوب *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={subTaskTitle}
                  onChange={(e) => setSubTaskTitle(e.target.value)}
                  placeholder={
                    subTaskModal.habitKey === 'item_water'
                      ? 'مثال: كوب 1 (عند الاستيقاظ والصباح الباكر)'
                      : subTaskModal.habitKey === 'item_quran'
                      ? 'مثال: ورد الفجر (سورة البقرة 5 صفحات)'
                      : subTaskModal.habitKey === 'item_sport'
                      ? 'مثال: المشي الرياضي الصباحي (20 دقيقة)'
                      : 'مثال: جلسة المذاكرة الأولى'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs placeholder:text-slate-600 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1.5">
                  وقت التنبيه اليومي ⏰
                </label>
                <input
                  type="time"
                  value={subTaskTime}
                  onChange={(e) => setSubTaskTime(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-500"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  حدد الوقت المخصص لهذه المهمة لتنبيهك في موعدها الدقيق بالصوت والمنبه.
                </p>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                <span className="text-xs font-bold text-slate-300">تفعيل التنبيه الصوتي للدكتور عبد العزيز 🔊</span>
                <input
                  type="checkbox"
                  checked={subTaskEnableVoice}
                  onChange={(e) => setSubTaskEnableVoice(e.target.checked)}
                  className="w-4 h-4 accent-cyan-500 rounded cursor-pointer"
                />
              </div>

              {subTaskEnableVoice && (
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1.5">
                    الرسالة الصوتية للتنبيه
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={subTaskVoiceMessage}
                      onChange={(e) => setSubTaskVoiceMessage(e.target.value)}
                      placeholder={`يا دكتور عبد العزيز، حان الآن موعد ${subTaskModal.habitLabel} - ${subTaskTitle || 'المهمة'}.`}
                      className="flex-1 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs placeholder:text-slate-600 focus:outline-none focus:border-cyan-500"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handlePreviewVoice(
                          subTaskVoiceMessage ||
                            `يا دكتور عبد العزيز، حان الآن موعد ${subTaskModal.habitLabel} - ${subTaskTitle}.`
                        )
                      }
                      className="px-3 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-500/40 text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer"
                      title="استمع إلى التنبيه الصوتي الآن"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>تجربة</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                {subTaskModal.subTask ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('هل ترغب حقاً في حذف هذه المهمة الداخلية؟')) {
                        dailySystemService.deleteSubTaskFromHabit(
                          subTaskModal.habitKey,
                          subTaskModal.subTask!.id
                        );
                        setSubTaskModal(null);
                        showToast(`تم حذف المهمة بنجاح`);
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold transition-all cursor-pointer"
                  >
                    حذف المهمة
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSubTaskModal(null)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white text-xs font-black shadow-lg shadow-cyan-500/20 transition-all cursor-pointer"
                  >
                    {subTaskModal.subTask ? 'تحديث المهمة ✓' : 'إضافة المهمة ✓'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Built-in Item Schedule & Voice Alert Modal */}
      {builtInScheduleModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setBuiltInScheduleModal(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-gradient-to-br from-[#0c3830] via-[#082620] to-[#041512] border border-emerald-500/40 shadow-2xl overflow-hidden text-white relative"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute top-0 right-0 left-0 h-10 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />
            <div className="flex items-center justify-between p-5 border-b border-emerald-500/20 relative z-10">
              <div className="flex items-center gap-3">
                <div className="icon-squircle-gold w-10 h-10 shrink-0 shadow-sm">
                  <Clock className="w-5 h-5 text-[#F5D77F]" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-white">ضبط موعد وتنبيه صوتي مجدول</h3>
                  <p className="text-[11px] text-emerald-200/70">{builtInScheduleModal.label}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBuiltInScheduleModal(null)}
                className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBuiltInSchedule} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1.5">
                  وقت التنبيه اليومي ⏰
                </label>
                <input
                  type="time"
                  value={newScheduledTime}
                  onChange={(e) => setNewScheduledTime(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm font-mono focus:outline-none focus:border-purple-500"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  اترك الحقل فارغاً لإلغاء التنبيه الصوتي لهذا البند.
                </p>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                <span className="text-xs font-bold text-slate-300">تشغيل تنبيه صوتي بصوت د. عبد العزيز 🔊</span>
                <input
                  type="checkbox"
                  checked={newEnableVoiceAlert}
                  onChange={(e) => setNewEnableVoiceAlert(e.target.checked)}
                  className="w-4 h-4 accent-purple-500 rounded"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1.5">
                  الرسالة الصوتية المخصصة
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newVoiceMessage}
                    onChange={(e) => setNewVoiceMessage(e.target.value)}
                    placeholder={`يا دكتور عبد العزيز، حان الآن موعد ${builtInScheduleModal.label}.`}
                    className="flex-1 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs placeholder:text-slate-600 focus:outline-none focus:border-purple-500"
                  />
                  <button
                    type="button"
                    onClick={() => handlePreviewVoice(newVoiceMessage)}
                    className="px-3 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 border border-purple-500/40 text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer"
                    title="استمع إلى التنبيه الصوتي الآن"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>تجربة</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                {dailySystemService.getBuiltInSchedule(builtInScheduleModal.key) ? (
                  <button
                    type="button"
                    onClick={() => {
                      dailySystemService.setBuiltInSchedule(builtInScheduleModal.key, null);
                      setBuiltInScheduleModal(null);
                      showToast(`تم إلغاء منبه ${builtInScheduleModal.label}`);
                    }}
                    className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold transition-all"
                  >
                    إلغاء المنبه
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBuiltInScheduleModal(null)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all"
                  >
                    إغلاق
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-black shadow-lg shadow-purple-500/20 transition-all"
                  >
                    حفظ التنبيه ✓
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PDF Report Export Studio Modal */}
      <PdfExportModal
        isOpen={isPdfModalOpen}
        onClose={() => {
          setIsPdfModalOpen(false);
          setPdfModalStartDate('');
          setPdfModalEndDate('');
        }}
        tasks={tasks}
        currentDateKey={pdfModalScope === 'specific_day' ? customReportDay : currentDateKey}
        currentMonthKey={currentMonthKey}
        defaultScope={pdfModalScope}
        initialStartDateKey={pdfModalStartDate || customReportStart}
        initialEndDateKey={pdfModalEndDate || customReportEnd}
      />

      {/* Lightbox Preview for Image Attachments */}
      <ImageLightboxModal image={previewImage} onClose={() => setPreviewImage(null)} />

      {/* Video Player Modal for Sports Videos */}
      <VideoPlayerModal video={activeSportVideo} onClose={() => setActiveSportVideo(null)} />

      {/* Pick Video from Media Library Modal */}
      {isPickMediaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-lg bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 border border-emerald-500/30 rounded-3xl p-5 shadow-2xl space-y-4 text-right">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-300">
                  <Film className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">إضافة فيديو من مكتبة الوسائط</h3>
                  <p className="text-[11px] text-slate-400">اختر فيديو تمرين من مقاطعك المحفوظة</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPickMediaModalOpen(false)}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto space-y-2 pr-1">
              {(() => {
                const storedVideos = audioStorageService.getMetaRegistry().filter((m: StoredMediaMeta) => m.mediaType === 'video');
                const existingMediaIds = new Set((dailySystemService.getSportVideos() || []).map((v) => v.mediaId));

                if (storedVideos.length === 0) {
                  return (
                    <div className="text-center py-8 px-4 rounded-2xl bg-slate-950/60 border border-slate-800">
                      <Film className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                      <p className="text-xs font-bold text-slate-300 mb-1">
                        لا توجد مقاطع فيديو في مكتبة الوسائط
                      </p>
                      <p className="text-[11px] text-slate-500 mb-3">
                        يمكنك رفع فيديو جديد مباشرة من قسم الرياضة
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPickMediaModalOpen(false);
                          sportVideoFileInputRef.current?.click();
                        }}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <UploadCloud className="w-3.5 h-3.5" />
                        <span>رفع فيديو الآن</span>
                      </button>
                    </div>
                  );
                }

                return storedVideos.map((m) => {
                  const isAlreadyAdded = existingMediaIds.has(m.id);
                  return (
                    <div
                      key={m.id}
                      className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 hover:border-emerald-500/40 flex items-center justify-between gap-2 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center justify-center shrink-0">
                          <Film className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-white block truncate">{m.name}</span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {formatVideoDuration(m.duration)} {m.size ? `• ${formatAttachmentSize(m.size)}` : ''}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isAlreadyAdded}
                        onClick={() => handlePickMediaVideo(m)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 flex items-center gap-1 transition-all ${
                          isAlreadyAdded
                            ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-md shadow-emerald-900/40'
                        }`}
                      >
                        {isAlreadyAdded ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>مضاف</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة للرياضة</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                });
              })()}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsPickMediaModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

