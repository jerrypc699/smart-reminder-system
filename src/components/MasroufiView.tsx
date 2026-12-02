import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Wallet,
  Mic,
  MicOff,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  FileText,
  Download,
  Share2,
  CheckCircle2,
  Trash2,
  Edit3,
  Search,
  Sparkles,
  RotateCcw,
  Calendar,
  X,
  Check,
  AlertCircle,
  TrendingUp,
  Layers,
  ChevronDown,
  ChevronUp,
  PlusCircle,
  MessageCircle,
  Zap,
  Link2,
  Paperclip,
  UploadCloud,
  Camera,
  Image as ImageIcon,
  ExternalLink,
  Cloud,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas-pro';
import type {
  CustodyRecord,
  MasroufiCategory,
  MasroufiTransaction,
  MasroufiTransactionType,
  Task,
  TaskAttachment,
} from '../types';
import {
  masroufiService,
  MASROUFI_CATEGORY_LABELS,
  type CustodySummary,
} from '../services/masroufiService';
import {
  parseMasroufiVoiceCommand,
  type ParsedMasroufiVoiceCommand,
} from '../utils/masroufiVoiceParser';
import { universalSpeechService } from '../services/speechRecognitionService';
import { audioService } from '../services/audioService';
import { getLocalDateStr, NativeAlarmService } from '../services/nativeAlarmService';
import { VideoAlarm } from '../services/videoAlarmPlugin';
import { taskAttachmentService, formatAttachmentSize } from '../services/taskAttachmentService';
import { ImageLightboxModal } from './ImageLightboxModal';
import { VideoPlayerModal, type VideoPreviewData } from './VideoPlayerModal';

interface MasroufiViewProps {
  tasks: Task[];
  masterVolume?: number;
  enableTts?: boolean;
}

function formatMoney(val: number): string {
  return (Number(val) || 0).toLocaleString('en-US', {
    minimumFractionDigits: val % 1 !== 0 ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

function escapeHtml(text: string | undefined | null): string {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const MasroufiView: React.FC<MasroufiViewProps> = ({
  tasks,
  masterVolume = 0.85,
  enableTts = true,
}) => {
  const todayStr = getLocalDateStr();

  // Data state
  const [custodies, setCustodies] = useState<CustodyRecord[]>(() => masroufiService.getCustodies());
  const [transactions, setTransactions] = useState<MasroufiTransaction[]>(() =>
    masroufiService.getTransactions()
  );

  useEffect(() => {
    const refresh = () => {
      setCustodies(masroufiService.getCustodies());
      setTransactions(masroufiService.getTransactions());
    };
    refresh();
    return masroufiService.subscribe(refresh);
  }, []);

  // Sub-navigation: 'custodies' | 'transactions' | 'reports'
  const [subTab, setSubTab] = useState<'custodies' | 'transactions' | 'reports'>('custodies');

  // Filters
  const [custodyStatusFilter, setCustodyStatusFilter] = useState<'all' | 'active' | 'settled'>('all');
  const [expandedCustodyId, setExpandedCustodyId] = useState<string | null>(null);
  const [txSearch, setTxSearch] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState<'all' | MasroufiTransactionType>('all');
  const [txCustodyFilter, setTxCustodyFilter] = useState<string>('all');

  // Report Filters
  const [reportRangeMode, setReportRangeMode] = useState<'today' | 'week' | 'month' | 'all' | 'custom'>('month');
  const [reportStartDate, setReportStartDate] = useState<string>(() => `${todayStr.slice(0, 7)}-01`);
  const [reportEndDate, setReportEndDate] = useState<string>(todayStr);
  const [reportCustodyId, setReportCustodyId] = useState<string>('all');
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  // Voice & Quick Natural Command State
  const [autoSaveVoice, setAutoSaveVoice] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('dr_masroufi_autosave_voice');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [isStartingMic, setIsStartingMic] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceParsed, setVoiceParsed] = useState<ParsedMasroufiVoiceCommand | null>(null);
  const [voiceError, setVoiceError] = useState('');
  const [quickCommandText, setQuickCommandText] = useState('');
  const [toastBanner, setToastBanner] = useState<{
    message: string;
    txId?: string;
    custodyId?: string;
  } | null>(null);

  const pressStartRef = useRef<number>(0);
  const isHoldingRef = useRef<boolean>(false);
  const silenceAutoCommitTimerRef = useRef<any>(null);
  const latestTranscriptRef = useRef<string>('');
  const hasCommittedCurrentSessionRef = useRef<boolean>(false);

  // Custody Modal State
  const [isCustodyModalOpen, setIsCustodyModalOpen] = useState(false);
  const [editingCustody, setEditingCustody] = useState<CustodyRecord | null>(null);
  const [custTitle, setCustTitle] = useState('');
  const [custAmount, setCustAmount] = useState('');
  const [custSource, setCustSource] = useState('');
  const [custLinkedTaskId, setCustLinkedTaskId] = useState('');
  const [custDate, setCustDate] = useState(todayStr);
  const [custNotes, setCustNotes] = useState('');

  // Transaction (Expense / Top-up / Return) Modal State
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<MasroufiTransaction | null>(null);
  const [txModalType, setTxModalType] = useState<MasroufiTransactionType>('expense');
  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txCustodyId, setTxCustodyId] = useState('');
  const [txProjectName, setTxProjectName] = useState('');
  const [txCategory, setTxCategory] = useState<MasroufiCategory>('transport');
  const [txDate, setTxDate] = useState(todayStr);
  const [txNotes, setTxNotes] = useState('');
  const [txAttachments, setTxAttachments] = useState<TaskAttachment[]>([]);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  const [attachmentStatusMsg, setAttachmentStatusMsg] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);
  const [previewVideo, setPreviewVideo] = useState<VideoPreviewData | null>(null);
  const quickAttachTxIdRef = useRef<string | null>(null);
  const quickAttachInputRef = useRef<HTMLInputElement>(null);

  const showBanner = (message: string, txId?: string, custodyId?: string) => {
    setToastBanner({ message, txId, custodyId });
    setTimeout(() => {
      setToastBanner((prev) => (prev?.message === message ? null : prev));
    }, 8000);
  };

  useEffect(() => {
    return () => {
      if (silenceAutoCommitTimerRef.current) clearTimeout(silenceAutoCommitTimerRef.current);
      universalSpeechService.stopListening().catch(() => {});
    };
  }, []);

  const activeCustodies = useMemo(
    () => custodies.filter((c) => c.status === 'active'),
    [custodies]
  );

  const custodySummaries = useMemo(() => {
    return custodies
      .map((c) => masroufiService.getCustodySummary(c.id))
      .filter((s): s is CustodySummary => Boolean(s));
  }, [custodies, transactions]);

  const overallReport = useMemo(() => masroufiService.getReport(), [custodies, transactions]);

  const activeReportDates = useMemo(() => {
    const now = new Date();
    if (reportRangeMode === 'today') {
      return { startDate: todayStr, endDate: todayStr, label: `تقرير اليوم (${todayStr})` };
    }
    if (reportRangeMode === 'week') {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      const sKey = getLocalDateStr(start);
      return { startDate: sKey, endDate: todayStr, label: `تقرير آخر 7 أيام (${sKey} إلى ${todayStr})` };
    }
    if (reportRangeMode === 'month') {
      const sKey = `${todayStr.slice(0, 7)}-01`;
      return { startDate: sKey, endDate: todayStr, label: `تقرير الشهر الحالي (${todayStr.slice(0, 7)})` };
    }
    if (reportRangeMode === 'custom') {
      return {
        startDate: reportStartDate || undefined,
        endDate: reportEndDate || undefined,
        label: `تقرير الفترة (${reportStartDate || 'البداية'} إلى ${reportEndDate || 'اليوم'})`,
      };
    }
    return { startDate: undefined, endDate: undefined, label: 'التقرير الشامل لكافة الفترات' };
  }, [reportRangeMode, reportStartDate, reportEndDate, todayStr]);

  const filteredReport = useMemo(() => {
    return masroufiService.getReport({
      startDate: activeReportDates.startDate,
      endDate: activeReportDates.endDate,
      custodyId: reportCustodyId,
    });
  }, [custodies, transactions, activeReportDates, reportCustodyId]);

  // --- Voice Command Execution ---
  const commitVoiceCommandText = (rawText: string) => {
    const clean = rawText.trim();
    if (!clean) return false;
    const parsed = parseMasroufiVoiceCommand(clean, activeCustodies, tasks);
    setVoiceParsed(parsed);
    if (!parsed.isValid) {
      setVoiceError(parsed.confidenceNote);
      return false;
    }

    const result = masroufiService.executeVoiceCommand(parsed);
    audioService.initAudioContext();
    audioService.playChime('success', masterVolume);
    if (enableTts) {
      setTimeout(() => {
        audioService.speakAlert(`يا دكتور عبد العزيز، ${result.spokenFeedback}`, {
          volume: masterVolume,
          rate: 1.0,
        });
      }, 250);
    }

    showBanner(`✓ ${result.spokenFeedback}`, result.transaction.id, result.custody?.id);
    setVoiceTranscript('');
    setVoiceParsed(null);
    latestTranscriptRef.current = '';
    return true;
  };

  const stopVoiceSession = async (shouldAutoCommit: boolean) => {
    if (silenceAutoCommitTimerRef.current) {
      clearTimeout(silenceAutoCommitTimerRef.current);
      silenceAutoCommitTimerRef.current = null;
    }
    setIsStartingMic(false);
    setIsListening(false);
    await universalSpeechService.stopListening();

    const finalSpoken = latestTranscriptRef.current.trim();
    if (shouldAutoCommit && !hasCommittedCurrentSessionRef.current && finalSpoken) {
      const parsed = parseMasroufiVoiceCommand(finalSpoken, activeCustodies, tasks);
      if (parsed.isValid && autoSaveVoice) {
        hasCommittedCurrentSessionRef.current = true;
        commitVoiceCommandText(finalSpoken);
      } else {
        setVoiceParsed(parsed);
        if (!parsed.isValid) setVoiceError(parsed.confidenceNote);
      }
    }
  };

  const startVoiceSession = async () => {
    if (isStartingMic) return;
    if (isListening) {
      await stopVoiceSession(true);
      return;
    }

    setIsStartingMic(true);
    setVoiceError('');
    setVoiceTranscript('');
    setVoiceParsed(null);
    latestTranscriptRef.current = '';
    hasCommittedCurrentSessionRef.current = false;

    try {
      await universalSpeechService.startListening({
        onStart: () => {
          setIsListening(true);
          setIsStartingMic(false);
          setVoiceError('');
        },
        onResult: (text: string) => {
          latestTranscriptRef.current = text;
          setVoiceTranscript(text);
          if (text.trim()) {
            const parsed = parseMasroufiVoiceCommand(text, activeCustodies, tasks);
            setVoiceParsed(parsed);

            // Hands-free auto-save after 1.7s of silence in tap-to-talk mode (when not holding button)
            if (silenceAutoCommitTimerRef.current) {
              clearTimeout(silenceAutoCommitTimerRef.current);
            }
            if (autoSaveVoice && !isHoldingRef.current && parsed.isValid) {
              silenceAutoCommitTimerRef.current = setTimeout(() => {
                if (!hasCommittedCurrentSessionRef.current && latestTranscriptRef.current.trim()) {
                  hasCommittedCurrentSessionRef.current = true;
                  stopVoiceSession(false);
                  commitVoiceCommandText(latestTranscriptRef.current);
                }
              }, 1700);
            }
          }
        },
        onError: (err: string) => {
          setIsListening(false);
          setIsStartingMic(false);
          setVoiceError(err);
        },
        onEnd: () => {
          setIsListening(false);
          setIsStartingMic(false);
        },
      });
    } catch (e: any) {
      setIsListening(false);
      setIsStartingMic(false);
      setVoiceError(e?.message || 'تعذر تشغيل الميكروفون');
    }
  };

  const handleMicPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pressStartRef.current = Date.now();
    isHoldingRef.current = true;
    if (!isListening && !isStartingMic) {
      startVoiceSession();
    }
  };

  const handleMicPointerUp = () => {
    const elapsed = Date.now() - pressStartRef.current;
    const wasHolding = isHoldingRef.current;
    isHoldingRef.current = false;
    if (wasHolding && elapsed >= 400 && (isListening || isStartingMic)) {
      stopVoiceSession(true);
    }
  };

  const handleQuickCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCommandText.trim()) return;
    const ok = commitVoiceCommandText(quickCommandText);
    if (ok) {
      setQuickCommandText('');
      setVoiceError('');
    }
  };

  // --- Modals Handlers ---
  const openNewCustodyModal = () => {
    setEditingCustody(null);
    setCustTitle('');
    setCustAmount('');
    setCustSource('');
    setCustLinkedTaskId('');
    setCustDate(todayStr);
    setCustNotes('');
    setIsCustodyModalOpen(true);
  };

  const openEditCustodyModal = (c: CustodyRecord) => {
    setEditingCustody(c);
    setCustTitle(c.title);
    setCustAmount(String(c.initialAmount ?? c.amount));
    setCustSource(c.source || '');
    setCustLinkedTaskId(c.linkedTaskId || '');
    setCustDate(c.date || todayStr);
    setCustNotes(c.notes || '');
    setIsCustodyModalOpen(true);
  };

  const handleSaveCustody = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(custAmount);
    if (!custTitle.trim() || isNaN(num) || num <= 0) return;

    const linkedTask = custLinkedTaskId ? tasks.find((t) => t.id === custLinkedTaskId) : undefined;

    if (editingCustody) {
      masroufiService.updateCustody(editingCustody.id, {
        title: custTitle.trim(),
        initialAmount: num,
        source: custSource.trim() || undefined,
        linkedTaskId: linkedTask?.id,
        linkedTaskTitle: linkedTask?.title,
        date: custDate || todayStr,
        notes: custNotes.trim() || undefined,
      });
      showBanner(`✓ تم تحديث العهدة «${custTitle.trim()}»`);
    } else {
      const res = masroufiService.addCustody({
        title: custTitle.trim(),
        amount: num,
        source: custSource.trim() || undefined,
        linkedTaskId: linkedTask?.id,
        linkedTaskTitle: linkedTask?.title,
        date: custDate || todayStr,
        notes: custNotes.trim() || undefined,
      });
      showBanner(`✓ تم استلام وتسجيل عهدة «${res.custody.title}» بمبلغ ${formatMoney(num)} ج.م`, res.transaction.id, res.custody.id);
    }
    setIsCustodyModalOpen(false);
  };

  const openNewTxModal = (type: MasroufiTransactionType = 'expense', preselectedCustodyId = '') => {
    setEditingTx(null);
    setTxModalType(type);
    setTxTitle('');
    setTxAmount('');
    const fallbackCustody = preselectedCustodyId || (activeCustodies.length === 1 ? activeCustodies[0].id : '');
    setTxCustodyId(fallbackCustody);
    const matched = custodies.find((c) => c.id === fallbackCustody);
    setTxProjectName(matched?.title || '');
    setTxCategory(type === 'topup' ? 'project' : type === 'return_settlement' ? 'official' : 'transport');
    setTxDate(todayStr);
    setTxNotes('');
    setTxAttachments([]);
    setAttachmentStatusMsg(null);
    setIsTxModalOpen(true);
  };

  const openEditTxModal = (tx: MasroufiTransaction) => {
    setEditingTx(tx);
    setTxModalType(tx.type);
    setTxTitle(tx.title);
    setTxAmount(String(tx.amount));
    setTxCustodyId(tx.custodyId || '');
    setTxProjectName(tx.projectOrTaskName || '');
    setTxCategory(tx.category || 'other');
    setTxDate(tx.date || todayStr);
    setTxNotes(tx.notes || '');
    setTxAttachments(tx.attachments ? [...tx.attachments] : []);
    setAttachmentStatusMsg(null);
    setIsTxModalOpen(true);
  };

  const handleUploadModalAttachments = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setIsUploadingAttachment(true);
    try {
      const uploaded: TaskAttachment[] = [];
      for (const file of files) {
        setAttachmentStatusMsg(`جاري رفع وإرفاق "${file.name}"...`);
        const meta = await taskAttachmentService.saveAttachment(file, (pct) => {
          setAttachmentStatusMsg(`جاري رفع "${file.name}": ${pct}%`);
        });
        uploaded.push(meta);
      }
      setTxAttachments((prev) => [...prev, ...uploaded]);
      setAttachmentStatusMsg(`✓ تم إرفاق ${uploaded.length} ملف بنجاح`);
    } catch (err: any) {
      setAttachmentStatusMsg(`تعذر رفع الملف: ${err?.message || 'خطأ غير متوقع'}`);
    } finally {
      setIsUploadingAttachment(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleRemoveModalAttachment = async (attId: string) => {
    setTxAttachments((prev) => prev.filter((a) => a.id !== attId));
    await taskAttachmentService.deleteAttachment(attId);
  };

  const triggerQuickAttach = (txId: string) => {
    quickAttachTxIdRef.current = txId;
    quickAttachInputRef.current?.click();
  };

  const handleQuickAttachFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const targetTxId = quickAttachTxIdRef.current;
    const files = Array.from(e.target.files || []);
    if (!targetTxId || files.length === 0) return;

    const existing = masroufiService.getTransactions().find((t) => t.id === targetTxId);
    if (!existing) return;

    try {
      showBanner(`⏳ جاري رفع وإرفاق الفاتورة (${files.length} ملف)...`);
      const added: TaskAttachment[] = [];
      for (const file of files) {
        const meta = await taskAttachmentService.saveAttachment(file);
        added.push(meta);
      }
      const nextAtts = [...(existing.attachments || []), ...added];
      masroufiService.updateTransaction(targetTxId, { attachments: nextAtts });
      showBanner(`✓ تم إرفاق الفاتورة بنجاح في «${existing.title}»`);
    } catch (err: any) {
      showBanner(`تعذر إرفاق الفاتورة: ${err?.message || ''}`);
    } finally {
      quickAttachTxIdRef.current = null;
      if (e.target) e.target.value = '';
    }
  };

  const handleOpenAttachment = (att: TaskAttachment) => {
    taskAttachmentService.openAttachment(
      att,
      (url, title) => setPreviewImage({ url, title }),
      (url, title) => setPreviewVideo({ url, title, size: att.size })
    );
  };

  const renderAttachmentPills = (atts?: TaskAttachment[]) => {
    if (!atts || atts.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
        {atts.map((att) => {
          const isImg = (att.type && att.type.startsWith('image/')) || /\.(png|jpe?g|webp|gif)$/i.test(att.name);
          const isPdf = att.type === 'application/pdf' || /\.pdf$/i.test(att.name);
          return (
            <button
              key={att.id}
              type="button"
              onClick={() => handleOpenAttachment(att)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/12 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 text-[10.5px] font-bold transition-colors cursor-pointer"
              title="فتح / معاينة الفاتورة المرفقة"
            >
              {isImg ? (
                <ImageIcon className="w-3 h-3 text-amber-300 shrink-0" />
              ) : isPdf ? (
                <FileText className="w-3 h-3 text-rose-300 shrink-0" />
              ) : (
                <Paperclip className="w-3 h-3 text-sky-300 shrink-0" />
              )}
              <span className="max-w-[140px] truncate">{att.name}</span>
              <span className="text-slate-400 font-mono text-[9.5px]">
                ({formatAttachmentSize(att.size)})
              </span>
              {att.cloudUrl && <Cloud className="w-2.5 h-2.5 text-emerald-400 shrink-0" />}
              <ExternalLink className="w-2.5 h-2.5 opacity-75 shrink-0" />
            </button>
          );
        })}
      </div>
    );
  };

  const handleSaveTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploadingAttachment) return;
    const num = parseFloat(txAmount);
    if (isNaN(num) || num <= 0) return;

    const chosenCustody = txCustodyId ? custodies.find((c) => c.id === txCustodyId) : undefined;
    const finalTitle =
      txTitle.trim() ||
      (txModalType === 'topup'
        ? `تغذية عهدة: ${chosenCustody?.title || txProjectName || 'عام'}`
        : txModalType === 'return_settlement'
          ? `رد وتسوية عهدة: ${chosenCustody?.title || txProjectName || 'عام'}`
          : MASROUFI_CATEGORY_LABELS[txCategory].replace(/^[^\s]+\s/, ''));

    if (editingTx) {
      masroufiService.updateTransaction(editingTx.id, {
        type: txModalType,
        title: finalTitle,
        amount: num,
        custodyId: txCustodyId || undefined,
        projectOrTaskName: chosenCustody?.title || txProjectName.trim() || 'عام',
        category: txCategory,
        date: txDate || todayStr,
        notes: txNotes.trim() || undefined,
        attachments: txAttachments.length > 0 ? txAttachments : [],
      });
      showBanner('✓ تم تحديث الحركة بنجاح');
    } else {
      const created = masroufiService.addTransaction({
        type: txModalType,
        title: finalTitle,
        amount: num,
        custodyId: txCustodyId || undefined,
        projectOrTaskName: chosenCustody?.title || txProjectName.trim() || 'عام',
        category: txCategory,
        date: txDate || todayStr,
        notes: txNotes.trim() || undefined,
        attachments: txAttachments.length > 0 ? txAttachments : undefined,
      });
      showBanner(`✓ تم تسجيل «${created.title}» (${formatMoney(num)} ج.م)`, created.id);
    }
    setIsTxModalOpen(false);
  };

  // --- Filtered Lists ---
  const visibleCustodySummaries = useMemo(() => {
    return custodySummaries.filter((s) => {
      if (custodyStatusFilter === 'active') return s.custody.status === 'active';
      if (custodyStatusFilter === 'settled') return s.custody.status === 'settled';
      return true;
    });
  }, [custodySummaries, custodyStatusFilter]);

  const visibleTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return transactions.filter((t) => {
      if (txTypeFilter !== 'all' && t.type !== txTypeFilter) return false;
      if (txCustodyFilter !== 'all' && t.custodyId !== txCustodyFilter) return false;
      if (q) {
        const hay = `${t.title} ${t.projectOrTaskName} ${t.notes || ''} ${t.amount}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, txTypeFilter, txCustodyFilter, txSearch]);

  // --- Official PDF Export & WhatsApp Statement ---
  const handleShareReportWhatsApp = () => {
    const rep = filteredReport;
    const selectedCust =
      reportCustodyId !== 'all' ? custodies.find((c) => c.id === reportCustodyId) : undefined;

    const lines: string[] = [
      '🏛️ *مكتب د/ عبد العزيز شطا*',
      '📊 *كشف حساب العُهد والمصروفات (مصروفي)*',
      `📅 *النطاق:* ${activeReportDates.label}`,
      ...(selectedCust ? [`🏗️ *العهدة / المشروع:* ${selectedCust.title}`] : []),
      '────────────────────────',
      `💰 *إجمالي العُهد المستلمة:* ${formatMoney(rep.totalCustodyReceived)} ج.م`,
      `💸 *إجمالي المنصرف الفعلي:* ${formatMoney(rep.totalSpent)} ج.م`,
      ...(rep.totalReturned > 0 ? [`🔄 *إجمالي المسوّى / المردود:* ${formatMoney(rep.totalReturned)} ج.م`] : []),
      rep.netBalance >= 0
        ? `✅ *الرصيد المتبقي في العهدة:* ${formatMoney(rep.netBalance)} ج.م`
        : `⚠️ *عجز منصرف بالزيادة (مستحق):* ${formatMoney(Math.abs(rep.netBalance))} ج.م`,
      '────────────────────────',
    ];

    if (rep.transactions.length > 0) {
      lines.push('📋 *تفاصيل الحركات:*');
      rep.transactions.slice(0, 25).forEach((tx, i) => {
        const sign = tx.type === 'expense' || tx.type === 'return_settlement' ? '➖' : '➕';
        const attCount = tx.attachments?.length || 0;
        const firstCloudLink = tx.attachments?.find((a) => a.cloudUrl)?.cloudUrl;
        const attSuffix =
          attCount > 0
            ? firstCloudLink
              ? ` 📎 فاتورة: ${firstCloudLink}`
              : ` [📎 ${attCount} مرفق]`
            : '';
        lines.push(
          `${i + 1}. ${sign} *${formatMoney(tx.amount)} ج.م* — ${tx.title} (${tx.projectOrTaskName}) [${tx.date}]${attSuffix}`
        );
      });
      if (rep.transactions.length > 25) {
        lines.push(`... وعدد (${rep.transactions.length - 25}) حركة أخرى.`);
      }
    }

    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(lines.join('\n'))}`;
    window.open(url, '_blank');
  };

  const handleExportPdf = async (mode: 'open' | 'share' = 'open') => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);

    const host = document.createElement('div');
    host.style.cssText = 'position: fixed; left: -99999px; top: 0; z-index: -1; pointer-events: none;';
    document.body.appendChild(host);

    try {
      const rep = filteredReport;
      const selectedCust =
        reportCustodyId !== 'all' ? custodies.find((c) => c.id === reportCustodyId) : undefined;

      const rowsPerPage = 18;
      const txList = rep.transactions;
      const chunks: MasroufiTransaction[][] = [];
      if (txList.length === 0) {
        chunks.push([]);
      } else {
        for (let i = 0; i < txList.length; i += rowsPerPage) {
          chunks.push(txList.slice(i, i + rowsPerPage));
        }
      }

      const pageNodes: HTMLElement[] = [];
      const totalPages = chunks.length;

      chunks.forEach((batch, pageIdx) => {
        const isFirst = pageIdx === 0;
        const pageEl = document.createElement('div');
        pageEl.style.cssText =
          'width: 794px; min-height: 1122px; padding: 32px 36px 52px 36px; box-sizing: border-box; background: #ffffff; color: #0f172a; font-family: "Cairo", "Tajawal", sans-serif; direction: rtl; text-align: right; position: relative;';

        const headerHtml = `
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom: 3px solid #B7810C; padding-bottom: 14px; margin-bottom: 18px;">
            <div>
              <div style="font-size: 11px; font-weight: 800; color: #B7810C; margin-bottom: 2px;">مكتب د. عبد العزيز شطا — الإدارة المالية والتنفيذية</div>
              <div style="font-size: 20px; font-weight: 900; color: #0f172a;">كشف حساب العُهد والمصروفات (مصروفي)</div>
              <div style="font-size: 11.5px; color: #475569; margin-top: 3px;">
                ${escapeHtml(activeReportDates.label)}${selectedCust ? ` • العهدة: ${escapeHtml(selectedCust.title)}` : ''}
              </div>
            </div>
            <div style="text-align:left; font-size: 10.5px; color: #64748b;">
              <div>تاريخ الإصدار: <strong>${todayStr}</strong></div>
              <div>إجمالي الحركات: <strong>${txList.length}</strong></div>
            </div>
          </div>
        `;

        const kpiHtml = isFirst
          ? `
          <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px;">
            <div style="padding: 12px; border-radius: 12px; background: #eff6ff; border: 1px solid #bfdbfe;">
              <div style="font-size: 10.5px; color: #1e40af; font-weight: 700;">إجمالي العُهد المستلمة</div>
              <div style="font-size: 17px; font-weight: 900; color: #0f172a; margin-top: 4px;">${formatMoney(rep.totalCustodyReceived)} ج.م</div>
            </div>
            <div style="padding: 12px; border-radius: 12px; background: #fff1f2; border: 1px solid #fecdd3;">
              <div style="font-size: 10.5px; color: #be123c; font-weight: 700;">إجمالي المنصرف الفعلي</div>
              <div style="font-size: 17px; font-weight: 900; color: #be123c; margin-top: 4px;">${formatMoney(rep.totalSpent)} ج.م</div>
            </div>
            <div style="padding: 12px; border-radius: 12px; background: #fef9c3; border: 1px solid #fde047;">
              <div style="font-size: 10.5px; color: #854d0e; font-weight: 700;">المسوّى / المردود</div>
              <div style="font-size: 17px; font-weight: 900; color: #713f12; margin-top: 4px;">${formatMoney(rep.totalReturned)} ج.م</div>
            </div>
            <div style="padding: 12px; border-radius: 12px; background: ${rep.netBalance >= 0 ? '#ecfdf5' : '#fef2f2'}; border: 1px solid ${rep.netBalance >= 0 ? '#a7f3d0' : '#fecaca'};">
              <div style="font-size: 10.5px; color: ${rep.netBalance >= 0 ? '#047857' : '#b91c1c'}; font-weight: 700;">
                ${rep.netBalance >= 0 ? 'المتبقي في العهدة' : 'عجز منصرف بالزيادة'}
              </div>
              <div style="font-size: 17px; font-weight: 900; color: ${rep.netBalance >= 0 ? '#065f46' : '#991b1b'}; margin-top: 4px;">
                ${formatMoney(Math.abs(rep.netBalance))} ج.م
              </div>
            </div>
          </div>
        `
          : '';

        const custodyTableHtml =
          isFirst && rep.custodySummaries.length > 0
            ? `
          <div style="margin-bottom: 18px;">
            <div style="font-size: 13px; font-weight: 800; color: #0f172a; margin-bottom: 8px;">ملخص موقف العُهد والمشاريع</div>
            <table style="width:100%; border-collapse: collapse; font-size: 10.5px;">
              <thead>
                <tr style="background:#f1f5f9; color:#334155;">
                  <th style="padding:7px 8px; border:1px solid #cbd5e1; text-align:right;">العهدة / المشروع</th>
                  <th style="padding:7px 8px; border:1px solid #cbd5e1;">المستلم</th>
                  <th style="padding:7px 8px; border:1px solid #cbd5e1;">المنصرف</th>
                  <th style="padding:7px 8px; border:1px solid #cbd5e1;">المتبقي / الصافي</th>
                  <th style="padding:7px 8px; border:1px solid #cbd5e1;">الحالة</th>
                </tr>
              </thead>
              <tbody>
                ${rep.custodySummaries
                  .slice(0, 8)
                  .map(
                    (cs) => `
                  <tr>
                    <td style="padding:6px 8px; border:1px solid #e2e8f0; font-weight:700;">${escapeHtml(cs.custody.title)}</td>
                    <td style="padding:6px 8px; border:1px solid #e2e8f0; text-align:center;">${formatMoney(cs.receivedAmount)} ج.م</td>
                    <td style="padding:6px 8px; border:1px solid #e2e8f0; text-align:center; color:#be123c;">${formatMoney(cs.spentAmount)} ج.م</td>
                    <td style="padding:6px 8px; border:1px solid #e2e8f0; text-align:center; font-weight:800; color:${cs.remainingBalance >= 0 ? '#047857' : '#b91c1c'};">
                      ${formatMoney(Math.abs(cs.remainingBalance))} ج.م ${cs.remainingBalance < 0 ? '(عجز)' : ''}
                    </td>
                    <td style="padding:6px 8px; border:1px solid #e2e8f0; text-align:center;">${cs.custody.status === 'settled' ? 'مسوّاة ✓' : 'نشطة'}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `
            : '';

        const rowsHtml =
          batch.length === 0
            ? `<tr><td colspan="6" style="padding:20px; text-align:center; color:#64748b; border:1px solid #e2e8f0;">لا توجد حركات مسجلة في هذه الفترة</td></tr>`
            : batch
                .map((tx, idx) => {
                  const rowNum = pageIdx * rowsPerPage + idx + 1;
                  const typeLabel =
                    tx.type === 'custody_in'
                      ? 'استلام عهدة'
                      : tx.type === 'topup'
                        ? 'تغذية عهدة'
                        : tx.type === 'return_settlement'
                          ? 'تسوية / رد'
                          : 'مصروف';
                  const color =
                    tx.type === 'custody_in' || tx.type === 'topup' ? '#047857' : '#be123c';
                  const sign = tx.type === 'custody_in' || tx.type === 'topup' ? '+' : '-';
                  const attBadge =
                    tx.attachments && tx.attachments.length > 0
                      ? `<span style="display:inline-block; margin-right:6px; font-size:9px; padding:1px 5px; border-radius:6px; background:#fef3c7; color:#92400e; font-weight:700;">📎 مرفق (${tx.attachments.length})</span>`
                      : '';
                  return `
                    <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
                      <td style="padding:6px 8px; border:1px solid #e2e8f0; text-align:center;">${rowNum}</td>
                      <td style="padding:6px 8px; border:1px solid #e2e8f0;">${escapeHtml(tx.date)}</td>
                      <td style="padding:6px 8px; border:1px solid #e2e8f0; font-weight:700;">${escapeHtml(tx.title)}${attBadge}</td>
                      <td style="padding:6px 8px; border:1px solid #e2e8f0;">${escapeHtml(tx.projectOrTaskName)}</td>
                      <td style="padding:6px 8px; border:1px solid #e2e8f0; text-align:center;">${typeLabel}</td>
                      <td style="padding:6px 8px; border:1px solid #e2e8f0; text-align:left; font-weight:800; color:${color}; direction:ltr;">
                        ${sign}${formatMoney(tx.amount)} EGP
                      </td>
                    </tr>
                  `;
                })
                .join('');

        pageEl.innerHTML = `
          ${headerHtml}
          ${kpiHtml}
          ${custodyTableHtml}
          <div>
            <div style="font-size: 13px; font-weight: 800; color: #0f172a; margin-bottom: 8px;">
              ${isFirst ? 'سجل الحركات والمصروفات التفصيلي' : 'تابع سجل الحركات والمصروفات'}
            </div>
            <table style="width:100%; border-collapse: collapse; font-size: 10.5px;">
              <thead>
                <tr style="background:#0f172a; color:#ffffff;">
                  <th style="padding:7px 8px; border:1px solid #0f172a; width:34px;">#</th>
                  <th style="padding:7px 8px; border:1px solid #0f172a; width:82px;">التاريخ</th>
                  <th style="padding:7px 8px; border:1px solid #0f172a; text-align:right;">البيان / البند</th>
                  <th style="padding:7px 8px; border:1px solid #0f172a; text-align:right;">المشروع / العهدة</th>
                  <th style="padding:7px 8px; border:1px solid #0f172a; width:82px;">النوع</th>
                  <th style="padding:7px 8px; border:1px solid #0f172a; width:105px;">المبلغ</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
          <div style="position: absolute; bottom: 20px; left: 36px; right: 36px; border-top: 1px solid #e2e8f0; padding-top: 8px; display: flex; align-items: center; justify-content: space-between; font-size: 9.5px; color: #64748b;">
            <span>صادر من نظام المتابعة الذكي — د. عبد العزيز (قسم مصروفي)</span>
            <span style="font-weight: 700;">صفحة ${pageIdx + 1} من ${totalPages}</span>
          </div>
        `;

        host.appendChild(pageEl);
        pageNodes.push(pageEl);
      });

      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      const pageWidthMm = doc.internal.pageSize.getWidth();
      const pageHeightMm = doc.internal.pageSize.getHeight();

      for (let i = 0; i < pageNodes.length; i++) {
        if (i > 0) doc.addPage();
        const canvas = await html2canvas(pageNodes[i], {
          scale: 2,
          useCORS: true,
          backgroundColor: '#ffffff',
          logging: false,
          windowWidth: 794,
        });
        const imgData = canvas.toDataURL('image/jpeg', 0.94);
        const ratio = canvas.height / canvas.width;
        const renderedH = Math.min(pageHeightMm, pageWidthMm * ratio);
        doc.addImage(imgData, 'JPEG', 0, 0, pageWidthMm, renderedH, undefined, 'FAST');
      }

      const fileName = `كشف_حساب_مصروفي_${todayStr}.pdf`;
      if (NativeAlarmService.isAndroidNative()) {
        const dataUri = doc.output('datauristring');
        const base64 = dataUri.split(',')[1] || '';
        await VideoAlarm.saveAndOpenFile({
          base64,
          fileName,
          mimeType: 'application/pdf',
          share: mode === 'share',
        });
      } else {
        doc.save(fileName);
      }
      showBanner(`✓ تم تصدير التقرير الرسمي (${fileName}) بنجاح`);
    } catch (err: any) {
      console.error('Masroufi PDF error:', err);
      showBanner(`تعذر إنشاء ملف PDF: ${err?.message || 'خطأ غير متوقع'}`);
    } finally {
      if (host.parentNode) host.parentNode.removeChild(host);
      setIsExportingPdf(false);
    }
  };

  const overallBurnPercent =
    overallReport.totalCustodyReceived > 0
      ? Math.min(100, Math.round((overallReport.totalSpent / overallReport.totalCustodyReceived) * 100))
      : 0;

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in pb-12" dir="rtl">
      {/* Hidden Global Quick-Attach File Input */}
      <input
        ref={quickAttachInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.zip,*/*"
        onChange={handleQuickAttachFiles}
        className="hidden"
      />

      {/* Toast Feedback with Quick Invoice Attach & Undo */}
      {toastBanner && (
        <div className="rounded-2xl lux-card-gold p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 border border-amber-500/40 shadow-lg">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-extrabold text-white">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>{toastBanner.message}</span>
          </div>
          <div className="flex items-center gap-2">
            {toastBanner.txId && !toastBanner.custodyId && (
              <button
                type="button"
                onClick={() => triggerQuickAttach(toastBanner.txId!)}
                className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs font-bold hover:bg-amber-500/25 cursor-pointer flex items-center gap-1"
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span>إرفاق فاتورة</span>
              </button>
            )}
            {toastBanner.txId && (
              <button
                type="button"
                onClick={() => {
                  if (toastBanner.custodyId) {
                    masroufiService.deleteCustody(toastBanner.custodyId);
                  } else if (toastBanner.txId) {
                    masroufiService.deleteTransaction(toastBanner.txId);
                  }
                  setToastBanner(null);
                }}
                className="px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-xs font-bold hover:bg-rose-500/25 cursor-pointer flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>تراجع</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setToastBanner(null)}
              className="btn-lux-icon !w-7 !h-7"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Executive Header & Action Buttons */}
      <div className="rounded-3xl lux-card-gold p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="icon-squircle-gold w-12 h-12 sm:w-14 sm:h-14 shrink-0">
              <Wallet className="w-6 h-6 sm:w-7 sm:h-7" strokeWidth={1.85} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-2xl font-black text-white">مصروفي — العُهد والمصروفات</h2>
                <span className="text-[10.5px] px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                  أوامر صوتية ذكية 🎙️
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                تتبع دقيق للعُهد المستلمة للمشاريع والمهام، والمنصرف الفعلي، والمتبقي، وكشوف الحساب الرسمية
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openNewCustodyModal}
              className="btn-lux-gold px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={2.3} />
              <span>استلام عهدة جديدة</span>
            </button>
            <button
              type="button"
              onClick={() => openNewTxModal('expense')}
              className="btn-lux-primary px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-2 cursor-pointer"
            >
              <ArrowUpRight className="w-4 h-4" strokeWidth={2.3} />
              <span>تسجيل مصروف</span>
            </button>
          </div>
        </div>

        {/* 4 KPI Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="rounded-2xl lux-well p-3.5 sm:p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>إجمالي العُهد المستلمة</span>
              <ArrowDownLeft className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-lg sm:text-2xl font-black text-white mt-1.5 tabular-nums">
              {formatMoney(overallReport.totalCustodyReceived)}{' '}
              <span className="text-xs font-bold text-slate-400">ج.م</span>
            </div>
            <div className="text-[11px] text-emerald-300 mt-1 font-semibold">
              {activeCustodies.length} عهدة نشطة حالياً
            </div>
          </div>

          <div className="rounded-2xl lux-well p-3.5 sm:p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>إجمالي المنصرف الفعلي</span>
              <ArrowUpRight className="w-4 h-4 text-rose-400" />
            </div>
            <div className="text-lg sm:text-2xl font-black text-rose-400 mt-1.5 tabular-nums">
              {formatMoney(overallReport.totalSpent)}{' '}
              <span className="text-xs font-bold text-slate-400">ج.م</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1 font-semibold">
              نسبة الصرف {overallBurnPercent}% من العُهد
            </div>
          </div>

          <div className="rounded-2xl lux-well p-3.5 sm:p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>{overallReport.netBalance >= 0 ? 'المتبقي في العُهد' : 'عجز منصرف لك'}</span>
              <Wallet className="w-4 h-4 text-amber-400" />
            </div>
            <div
              className={`text-lg sm:text-2xl font-black mt-1.5 tabular-nums ${
                overallReport.netBalance >= 0 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {formatMoney(Math.abs(overallReport.netBalance))}{' '}
              <span className="text-xs font-bold text-slate-400">ج.م</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1 font-semibold">
              {overallReport.netBalance >= 0 ? 'رصيد متاح تحت يدك' : 'صرفت زيادة عن العهدة'}
            </div>
          </div>

          <div className="rounded-2xl lux-well p-3.5 sm:p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
              <span>إجمالي الحركات المسجلة</span>
              <TrendingUp className="w-4 h-4 text-sky-400" />
            </div>
            <div className="text-lg sm:text-2xl font-black text-white mt-1.5 tabular-nums">
              {transactions.length}{' '}
              <span className="text-xs font-bold text-slate-400">عملية</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1 font-semibold">
              متزامنة سحابياً بين الويب والهاتف
            </div>
          </div>
        </div>
      </div>

      {/* SMART AUTOMATIC VOICE COMMAND HUB */}
      <div className="rounded-3xl lux-card-emerald p-4 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-black text-white">
                <Sparkles className="w-4 h-4 text-amber-400" />
                التسجيل الصوتي التلقائي الفوري (قل جملتك وتتسجل أوتوماتيك)
              </span>
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full lux-well text-[11px] font-bold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoSaveVoice}
                  onChange={(e) => {
                    const v = e.target.checked;
                    setAutoSaveVoice(v);
                    try {
                      localStorage.setItem('dr_masroufi_autosave_voice', String(v));
                    } catch {}
                  }}
                  className="accent-[#0071E3] rounded"
                />
                <Zap className="w-3 h-3 text-amber-400" />
                <span>حفظ أوتوماتيك فور انتهاء الكلام</span>
              </label>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              أمثلة صوتية: <strong className="text-white">«أنا أخدت 1000 لمشروع الضبعة»</strong> •{' '}
              <strong className="text-white">«أخدت ألفين لمهمة صيانة السيارات»</strong> •{' '}
              <strong className="text-white">«صرفت 250 مواصلات لمشروع الضبعة»</strong>
            </p>
          </div>

          {/* Push-to-talk / Tap-to-talk Mic Button */}
          <div className="flex items-center gap-3 self-start md:self-center">
            <button
              type="button"
              onPointerDown={handleMicPointerDown}
              onPointerUp={handleMicPointerUp}
              onPointerCancel={() => {
                if (isHoldingRef.current) {
                  isHoldingRef.current = false;
                  if (isListening) stopVoiceSession(true);
                }
              }}
              onClick={() => {
                const elapsed = Date.now() - pressStartRef.current;
                if (elapsed < 400) {
                  if (isListening) stopVoiceSession(true);
                  else startVoiceSession();
                }
              }}
              disabled={isStartingMic}
              className={`relative px-5 py-3.5 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2.5 shadow-lg transition-all cursor-pointer select-none touch-none ${
                isListening
                  ? 'bg-rose-600 text-white ring-4 ring-rose-500/30 scale-[1.02]'
                  : 'btn-lux-primary'
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="w-5 h-5 animate-pulse" />
                  <span>جاري الاستماع... اضغط أو توقف للحفظ</span>
                </>
              ) : (
                <>
                  <Mic className="w-5 h-5" />
                  <span>{isStartingMic ? 'جاري فتح الميكروفون...' : 'تحدث الآن لتسجيل عهدة أو مصروف 🎙️'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Quick Smart Text Input (Same NLP Engine for fast typing without mic) */}
        <form onSubmit={handleQuickCommandSubmit} className="mt-3.5 flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={quickCommandText}
            onChange={(e) => {
              const val = e.target.value;
              setQuickCommandText(val);
              if (val.trim()) {
                setVoiceParsed(parseMasroufiVoiceCommand(val, activeCustodies, tasks));
                setVoiceError('');
              } else {
                setVoiceParsed(null);
              }
            }}
            placeholder="أو اكتب جملة ذكية هنا مباشرة: مثلاً «انا اخدت 1000 لمشروع الضبعة» أو «صرفت 300 بنزين لمهمة كذا» واضغط تسجيل..."
            className="flex-1 px-4 py-2.5 rounded-xl lux-input text-xs sm:text-sm font-semibold"
          />
          <button
            type="submit"
            disabled={!quickCommandText.trim()}
            className="btn-lux-gold px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-50 shrink-0 flex items-center justify-center gap-1.5"
          >
            <Check className="w-4 h-4" strokeWidth={2.4} />
            <span>تحليل وتسجيل فوري</span>
          </button>
        </form>

        {/* Live Voice Transcript & Parsed Preview */}
        {(voiceTranscript || voiceParsed || voiceError) && (
          <div className="mt-3.5 rounded-2xl lux-well p-3.5 space-y-2.5">
            {voiceTranscript && (
              <div className="text-xs sm:text-sm font-bold text-white">
                🗣️ ما تم سماعه: <span className="text-emerald-300">«{voiceTranscript}»</span>
              </div>
            )}

            {voiceError && (
              <div className="flex items-center gap-2 text-xs text-rose-400 font-bold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{voiceError}</span>
              </div>
            )}

            {voiceParsed && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-700/40">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span
                    className={`px-2.5 py-1 rounded-lg ${
                      voiceParsed.type === 'custody_in' || voiceParsed.type === 'topup'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                    }`}
                  >
                    {voiceParsed.type === 'custody_in'
                      ? '➕ عهدة جديدة'
                      : voiceParsed.type === 'topup'
                        ? '➕ تغذية عهدة'
                        : voiceParsed.type === 'return_settlement'
                          ? '🔄 تسوية / رد'
                          : '➖ مصروف'}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 tabular-nums">
                    المبلغ: {formatMoney(voiceParsed.amount)} ج.م
                  </span>
                  <span className="text-slate-300">{voiceParsed.confidenceNote}</span>
                </div>

                {voiceParsed.isValid && !autoSaveVoice && voiceTranscript && (
                  <button
                    type="button"
                    onClick={() => commitVoiceCommandText(voiceTranscript)}
                    className="btn-lux-gold px-3.5 py-1.5 rounded-xl text-xs font-black cursor-pointer flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>اعتماد وحفظ الآن</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sub-Navigation Pills */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl lux-well">
        <button
          type="button"
          onClick={() => setSubTab('custodies')}
          className={`flex-1 min-w-[120px] py-2.5 px-4 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            subTab === 'custodies' ? 'btn-lux-primary' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>العُهد والمشاريع ({custodies.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('transactions')}
          className={`flex-1 min-w-[120px] py-2.5 px-4 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            subTab === 'transactions' ? 'btn-lux-primary' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>سجل الحركات والمصروفات ({transactions.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('reports')}
          className={`flex-1 min-w-[120px] py-2.5 px-4 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
            subTab === 'reports' ? 'btn-lux-primary' : 'text-slate-400 hover:text-white'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>التقارير وكشف الحساب (PDF)</span>
        </button>
      </div>

      {/* ==================== TAB 1: CUSTODIES TRACKER ==================== */}
      {subTab === 'custodies' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(['all', 'active', 'settled'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setCustodyStatusFilter(st)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                    custodyStatusFilter === st
                      ? 'btn-lux-primary'
                      : 'lux-well text-slate-400 hover:text-white'
                  }`}
                >
                  {st === 'all' ? 'الكل' : st === 'active' ? 'العُهد النشطة' : 'المسوّاة (المغلقة)'}
                </button>
              ))}
            </div>
          </div>

          {visibleCustodySummaries.length === 0 ? (
            <div className="rounded-3xl lux-card p-8 sm:p-12 text-center space-y-3">
              <div className="icon-squircle-gold w-14 h-14 mx-auto">
                <Wallet className="w-7 h-7" />
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                لا توجد عُهد مسجلة في هذا التصنيف بعد
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
                اضغط على الزر الصوتي بالأعلى وقل مثلاً: «أنا أخدت 1000 لمشروع كذا» أو اضغط استلام عهدة جديدة.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {visibleCustodySummaries.map((summary) => {
                const { custody, receivedAmount, spentAmount, remainingBalance, burnPercent, transactions: cTxs } =
                  summary;
                const isExpanded = expandedCustodyId === custody.id;
                const isDeficit = remainingBalance < 0;

                return (
                  <div
                    key={custody.id}
                    className={`rounded-3xl lux-card p-4 sm:p-5 space-y-4 transition-all ${
                      custody.status === 'settled' ? 'opacity-80' : ''
                    }`}
                  >
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base sm:text-lg font-black text-white truncate">
                            {custody.title}
                          </h3>
                          <span
                            className={`text-[10.5px] px-2.5 py-0.5 rounded-full font-bold ${
                              custody.status === 'settled'
                                ? 'bg-slate-500/20 text-slate-300 border border-slate-500/30'
                                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            }`}
                          >
                            {custody.status === 'settled' ? '✓ تمت التسوية' : '● عهدة نشطة'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 mt-1">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {custody.date}
                          </span>
                          {custody.source && <span>• من: {custody.source}</span>}
                          {custody.linkedTaskTitle && (
                            <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                              <Link2 className="w-3 h-3" />
                              مرتبطة بمهمة: {custody.linkedTaskTitle}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditCustodyModal(custody)}
                          title="تعديل العهدة"
                          className="btn-lux-icon !w-8 !h-8 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`حذف العهدة «${custody.title}» وكافة حركاتها؟`)) {
                              masroufiService.deleteCustody(custody.id);
                            }
                          }}
                          title="حذف العهدة"
                          className="btn-lux-icon !w-8 !h-8 text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* 3 Numbers */}
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-2xl lux-well p-2.5">
                        <div className="text-[10.5px] text-slate-400 font-bold">المستلم</div>
                        <div className="text-sm sm:text-base font-black text-white tabular-nums mt-0.5">
                          {formatMoney(receivedAmount)}
                        </div>
                      </div>
                      <div className="rounded-2xl lux-well p-2.5">
                        <div className="text-[10.5px] text-slate-400 font-bold">المنصرف</div>
                        <div className="text-sm sm:text-base font-black text-rose-400 tabular-nums mt-0.5">
                          {formatMoney(spentAmount)}
                        </div>
                      </div>
                      <div className="rounded-2xl lux-well p-2.5">
                        <div className="text-[10.5px] text-slate-400 font-bold">
                          {isDeficit ? 'عجز (لك)' : 'المتبقي'}
                        </div>
                        <div
                          className={`text-sm sm:text-base font-black tabular-nums mt-0.5 ${
                            isDeficit ? 'text-amber-400' : 'text-emerald-400'
                          }`}
                        >
                          {formatMoney(Math.abs(remainingBalance))}
                        </div>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
                        <span>معدل استهلاك العهدة</span>
                        <span className="tabular-nums">{burnPercent}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[var(--lux-track-bg)] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isDeficit
                              ? 'bg-rose-500'
                              : burnPercent >= 85
                                ? 'bg-amber-500'
                                : 'bg-[#0071E3]'
                          }`}
                          style={{ width: `${Math.min(100, burnPercent)}%` }}
                        />
                      </div>
                    </div>

                    {/* Quick Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {custody.status === 'active' && (
                        <>
                          <button
                            type="button"
                            onClick={() => openNewTxModal('expense', custody.id)}
                            className="btn-lux-primary px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>صرف من العهدة</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openNewTxModal('topup', custody.id)}
                            className="btn-lux-secondary px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <PlusCircle className="w-3.5 h-3.5 text-emerald-400" />
                            <span>تغذية العهدة</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (custody.status === 'active' && remainingBalance > 0) {
                            const shouldReturn = window.confirm(
                              `يتبقى في العهدة ${formatMoney(remainingBalance)} ج.م — هل تريد تسجيل رد المتبقي وإغلاق العهدة كمسوّاة؟ (اضغط إلغاء لإغلاقها بدون حركة رد)`
                            );
                            masroufiService.toggleSettleCustody(custody.id, shouldReturn);
                          } else {
                            masroufiService.toggleSettleCustody(custody.id, false);
                          }
                        }}
                        className="btn-lux-secondary px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />
                        <span>{custody.status === 'settled' ? 'إعادة فتح العهدة' : 'تسوية وإغلاق'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setReportCustodyId(custody.id);
                          setReportRangeMode('all');
                          setSubTab('reports');
                        }}
                        className="btn-lux-secondary px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-sky-400" />
                        <span>كشف حساب</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedCustodyId(isExpanded ? null : custody.id)}
                        className="mr-auto text-xs font-bold text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                      >
                        <span>الحركات ({cTxs.length})</span>
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>

                    {/* Mini Statement inside Card */}
                    {isExpanded && (
                      <div className="pt-3 border-t border-slate-800 space-y-2 max-h-60 overflow-y-auto">
                        {cTxs.map((tx) => {
                          const isPositive = tx.type === 'custody_in' || tx.type === 'topup';
                          return (
                            <div
                              key={tx.id}
                              className="p-2.5 rounded-xl lux-well text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-bold text-white truncate">{tx.title}</div>
                                  <div className="text-[10.5px] text-slate-400">
                                    {tx.date} • {MASROUFI_CATEGORY_LABELS[tx.category]}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span
                                    className={`font-black tabular-nums ${
                                      isPositive ? 'text-emerald-400' : 'text-rose-400'
                                    }`}
                                  >
                                    {isPositive ? '+' : '-'}
                                    {formatMoney(tx.amount)} ج.م
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => triggerQuickAttach(tx.id)}
                                    className="btn-lux-icon !w-7 !h-7 text-amber-300 cursor-pointer"
                                    title="إرفاق فاتورة (صورة أو PDF أو ملف)"
                                  >
                                    <Paperclip className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                              {renderAttachmentPills(tx.attachments)}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: TRANSACTIONS LEDGER ==================== */}
      {subTab === 'transactions' && (
        <div className="space-y-4">
          {/* Filter Strip */}
          <div className="rounded-2xl lux-card p-3.5 sm:p-4 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="ابحث في المصروفات أو العُهد أو المشاريع..."
                className="w-full pr-10 pl-3 py-2 rounded-xl lux-input text-xs sm:text-sm"
              />
            </div>

            <select
              value={txTypeFilter}
              onChange={(e) => setTxTypeFilter(e.target.value as any)}
              className="px-3 py-2 rounded-xl lux-input text-xs font-bold"
            >
              <option value="all">كل أنواع الحركات</option>
              <option value="custody_in">➕ استلام عهدة</option>
              <option value="expense">➖ المصروفات</option>
              <option value="topup">➕ تغذية عهدة</option>
              <option value="return_settlement">🔄 التسويات والرد</option>
            </select>

            <select
              value={txCustodyFilter}
              onChange={(e) => setTxCustodyFilter(e.target.value)}
              className="px-3 py-2 rounded-xl lux-input text-xs font-bold"
            >
              <option value="all">كل العُهد والمشاريع</option>
              {custodies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          {visibleTransactions.length === 0 ? (
            <div className="rounded-3xl lux-card p-10 text-center text-sm text-slate-400 font-bold">
              لا توجد حركات مطابقة للبحث الحالي
            </div>
          ) : (
            <div className="rounded-3xl lux-card divide-y divide-slate-800 overflow-hidden">
              {visibleTransactions.map((tx) => {
                const isPositive = tx.type === 'custody_in' || tx.type === 'topup';
                return (
                  <div
                    key={tx.id}
                    className="p-3.5 sm:p-4 flex items-center justify-between gap-3 hover:bg-slate-500/5 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isPositive
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                        }`}
                      >
                        {isPositive ? (
                          <ArrowDownLeft className="w-5 h-5" />
                        ) : (
                          <ArrowUpRight className="w-5 h-5" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                            {tx.title}
                          </span>
                          {tx.createdViaVoice && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                              🎙️ صوتي
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                          <span className="font-bold text-slate-300">{tx.projectOrTaskName}</span>
                          <span>•</span>
                          <span>{MASROUFI_CATEGORY_LABELS[tx.category]}</span>
                          <span>•</span>
                          <span className="tabular-nums">
                            {tx.date} {tx.time ? `(${tx.time})` : ''}
                          </span>
                        </div>
                        {tx.notes && (
                          <div className="text-[11px] text-slate-400 mt-0.5">{tx.notes}</div>
                        )}
                        {renderAttachmentPills(tx.attachments)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                      <span
                        className={`text-sm sm:text-base font-black tabular-nums ${
                          isPositive ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isPositive ? '+' : '-'}
                        {formatMoney(tx.amount)} <span className="text-[11px] font-bold">ج.م</span>
                      </span>

                      <button
                        type="button"
                        onClick={() => triggerQuickAttach(tx.id)}
                        className="btn-lux-icon !w-8 !h-8 text-amber-300 cursor-pointer"
                        title="إرفاق صورة فاتورة أو ملف PDF"
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditTxModal(tx)}
                        className="btn-lux-icon !w-8 !h-8 cursor-pointer"
                        title="تعديل"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`حذف الحركة «${tx.title}»؟`)) {
                            masroufiService.deleteTransaction(tx.id);
                          }
                        }}
                        className="btn-lux-icon !w-8 !h-8 text-rose-400 cursor-pointer"
                        title="حذف"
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

      {/* ==================== TAB 3: REPORTS & OFFICIAL STATEMENT ==================== */}
      {subTab === 'reports' && (
        <div className="space-y-5">
          {/* Report Controls */}
          <div className="rounded-3xl lux-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['today', 'اليوم'],
                    ['week', 'آخر 7 أيام'],
                    ['month', 'هذا الشهر'],
                    ['all', 'شامل (الكل)'],
                    ['custom', 'فترة مخصصة'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setReportRangeMode(key)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${
                      reportRangeMode === key
                        ? 'btn-lux-primary'
                        : 'lux-well text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={reportCustodyId}
                  onChange={(e) => setReportCustodyId(e.target.value)}
                  className="px-3.5 py-2 rounded-xl lux-input text-xs font-bold"
                >
                  <option value="all">كل العُهد والمشاريع</option>
                  {custodies.map((c) => (
                    <option key={c.id} value={c.id}>
                      عهدة: {c.title}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={() => handleExportPdf('open')}
                  className="btn-lux-gold px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>{isExportingPdf ? 'جاري التجهيز...' : 'تحميل كشف PDF رسمي'}</span>
                </button>

                {NativeAlarmService.isAndroidNative() && (
                  <button
                    type="button"
                    disabled={isExportingPdf}
                    onClick={() => handleExportPdf('share')}
                    className="btn-lux-secondary px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>مشاركة PDF</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleShareReportWhatsApp}
                  className="px-4 py-2 rounded-xl bg-green-600 hover:bg-green-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>إرسال واتساب</span>
                </button>
              </div>
            </div>

            {reportRangeMode === 'custom' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">من تاريخ:</label>
                  <input
                    type="date"
                    value={reportStartDate}
                    onChange={(e) => setReportStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl lux-input text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">إلى تاريخ:</label>
                  <input
                    type="date"
                    value={reportEndDate}
                    onChange={(e) => setReportEndDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl lux-input text-xs font-bold"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Report Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl lux-card p-4">
              <div className="text-xs text-slate-400 font-bold">العُهد المستلمة بالفترة</div>
              <div className="text-xl font-black text-emerald-400 mt-1 tabular-nums">
                {formatMoney(filteredReport.totalCustodyReceived)} ج.م
              </div>
            </div>
            <div className="rounded-2xl lux-card p-4">
              <div className="text-xs text-slate-400 font-bold">المنصرف الفعلي بالفترة</div>
              <div className="text-xl font-black text-rose-400 mt-1 tabular-nums">
                {formatMoney(filteredReport.totalSpent)} ج.م
              </div>
            </div>
            <div className="rounded-2xl lux-card p-4">
              <div className="text-xs text-slate-400 font-bold">المردود / المسوّى</div>
              <div className="text-xl font-black text-amber-300 mt-1 tabular-nums">
                {formatMoney(filteredReport.totalReturned)} ج.م
              </div>
            </div>
            <div className="rounded-2xl lux-card p-4">
              <div className="text-xs text-slate-400 font-bold">
                {filteredReport.netBalance >= 0 ? 'صافي المتبقي' : 'صافي العجز المستحق لك'}
              </div>
              <div
                className={`text-xl font-black mt-1 tabular-nums ${
                  filteredReport.netBalance >= 0 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {formatMoney(Math.abs(filteredReport.netBalance))} ج.م
              </div>
            </div>
          </div>

          {/* Category Breakdown + Custody Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-3xl lux-card p-5 space-y-3.5">
              <h3 className="text-sm sm:text-base font-black text-white">توزيع المصروفات حسب البند</h3>
              {filteredReport.byCategory.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">لا توجد مصروفات في هذه الفترة</p>
              ) : (
                <div className="space-y-3">
                  {filteredReport.byCategory.map((item) => (
                    <div key={item.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-white">{item.label}</span>
                        <span className="text-slate-300 tabular-nums">
                          {formatMoney(item.amount)} ج.م ({item.percent}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--lux-track-bg)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0071E3]"
                          style={{ width: `${item.percent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-3xl lux-card p-5 space-y-3.5">
              <h3 className="text-sm sm:text-base font-black text-white">ملخص أرصدة العُهد</h3>
              {filteredReport.custodySummaries.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">لا توجد عُهد مسجلة بعد</p>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto">
                  {filteredReport.custodySummaries.map((cs) => (
                    <div
                      key={cs.custody.id}
                      className="p-3 rounded-2xl lux-well flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold text-white truncate">{cs.custody.title}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                          مستلم: {formatMoney(cs.receivedAmount)} • منصرف: {formatMoney(cs.spentAmount)}
                        </div>
                      </div>
                      <div className="text-left shrink-0">
                        <div
                          className={`font-black tabular-nums ${
                            cs.remainingBalance >= 0 ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {formatMoney(Math.abs(cs.remainingBalance))} ج.م
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {cs.remainingBalance >= 0 ? 'متبقي' : 'عجز لك'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: ADD / EDIT CUSTODY ==================== */}
      {isCustodyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in">
          <form
            onSubmit={handleSaveCustody}
            className="w-full max-w-lg rounded-3xl lux-modal p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto"
            dir="rtl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="icon-squircle-gold w-10 h-10">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white">
                    {editingCustody ? 'تعديل بيانات العهدة' : 'استلام عهدة مالية جديدة'}
                  </h3>
                  <p className="text-[11px] text-slate-400">سجّل المبلغ والغرض أو اربطها بمهمة عمل</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCustodyModalOpen(false)}
                className="btn-lux-icon !w-8 !h-8 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                اسم المشروع / المهمة / غرض العهدة *
              </label>
              <input
                type="text"
                required
                value={custTitle}
                onChange={(e) => setCustTitle(e.target.value)}
                placeholder="مثال: مشروع الضبعة / صيانة السيارات / مصروفات المكتب"
                className="w-full px-3.5 py-2.5 rounded-xl lux-input text-xs sm:text-sm font-bold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">مبلغ العهدة (ج.م) *</label>
                <input
                  type="number"
                  step="any"
                  min="1"
                  required
                  value={custAmount}
                  onChange={(e) => setCustAmount(e.target.value)}
                  placeholder="1000"
                  className="w-full px-3.5 py-2.5 rounded-xl lux-input text-sm font-black tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">تاريخ الاستلام</label>
                <input
                  type="date"
                  value={custDate}
                  onChange={(e) => setCustDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl lux-input text-xs font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  جهة التسليم / المصدر (اختياري)
                </label>
                <input
                  type="text"
                  value={custSource}
                  onChange={(e) => setCustSource(e.target.value)}
                  placeholder="مثال: الإدارة المالية / الخزينة"
                  className="w-full px-3.5 py-2.5 rounded-xl lux-input text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  ربط بمهمة من مهام العمل (اختياري)
                </label>
                <select
                  value={custLinkedTaskId}
                  onChange={(e) => {
                    const tid = e.target.value;
                    setCustLinkedTaskId(tid);
                    const found = tasks.find((t) => t.id === tid);
                    if (found && !custTitle.trim()) {
                      setCustTitle(found.title);
                    }
                  }}
                  className="w-full px-3 py-2.5 rounded-xl lux-input text-xs font-semibold"
                >
                  <option value="">— بدون ربط بمهمة محددة —</option>
                  {tasks
                    .filter((t) => t.status !== 'completed')
                    .slice(0, 40)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">ملاحظات (اختياري)</label>
              <textarea
                rows={2}
                value={custNotes}
                onChange={(e) => setCustNotes(e.target.value)}
                placeholder="أي تفاصيل إضافية عن العهدة..."
                className="w-full px-3.5 py-2 rounded-xl lux-input text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsCustodyModalOpen(false)}
                className="btn-lux-secondary px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="btn-lux-gold px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>{editingCustody ? 'حفظ التعديلات' : 'اعتماد واستلام العهدة'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== MODAL: ADD / EDIT TRANSACTION (EXPENSE / TOPUP) ==================== */}
      {isTxModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in">
          <form
            onSubmit={handleSaveTransaction}
            className="w-full max-w-lg rounded-3xl lux-modal p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto"
            dir="rtl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-black text-white">
                {editingTx
                  ? 'تعديل بيانات الحركة'
                  : txModalType === 'topup'
                    ? 'تغذية عهدة بمبلغ إضافي'
                    : txModalType === 'return_settlement'
                      ? 'رد مبلغ متبقي / تسوية'
                      : 'تسجيل مصروف جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setIsTxModalOpen(false)}
                className="btn-lux-icon !w-8 !h-8 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Type Selector */}
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['expense', '➖ مصروف'],
                  ['topup', '➕ تغذية عهدة'],
                  ['return_settlement', '🔄 رد / تسوية'],
                ] as const
              ).map(([tKey, tLabel]) => (
                <button
                  key={tKey}
                  type="button"
                  onClick={() => setTxModalType(tKey)}
                  className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                    txModalType === tKey ? 'btn-lux-primary' : 'lux-well text-slate-400'
                  }`}
                >
                  {tLabel}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">المبلغ (ج.م) *</label>
                <input
                  type="number"
                  step="any"
                  min="0.5"
                  required
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  placeholder="250"
                  className="w-full px-3.5 py-2.5 rounded-xl lux-input text-sm font-black tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">التاريخ</label>
                <input
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl lux-input text-xs font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">البيان / وصف المصروف *</label>
              <input
                type="text"
                required
                value={txTitle}
                onChange={(e) => setTxTitle(e.target.value)}
                placeholder="مثال: انتقالات وبنزين / شراء مستلزمات / رسوم..."
                className="w-full px-3.5 py-2.5 rounded-xl lux-input text-xs sm:text-sm font-bold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">خصم من عهدة</label>
                <select
                  value={txCustodyId}
                  onChange={(e) => {
                    const cid = e.target.value;
                    setTxCustodyId(cid);
                    const c = custodies.find((item) => item.id === cid);
                    if (c) setTxProjectName(c.title);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl lux-input text-xs font-bold"
                >
                  <option value="">— مصروف عام (بدون عهدة محددة) —</option>
                  {custodies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.status === 'settled' ? 'مسوّاة' : 'نشطة'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">بند المصروف</label>
                <select
                  value={txCategory}
                  onChange={(e) => setTxCategory(e.target.value as MasroufiCategory)}
                  className="w-full px-3 py-2.5 rounded-xl lux-input text-xs font-bold"
                >
                  {Object.entries(MASROUFI_CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!txCustodyId && (
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  اسم المشروع / المهمة (اختياري)
                </label>
                <input
                  type="text"
                  value={txProjectName}
                  onChange={(e) => setTxProjectName(e.target.value)}
                  placeholder="مثال: مشروع الضبعة / عام"
                  className="w-full px-3.5 py-2 rounded-xl lux-input text-xs font-semibold"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">ملاحظات (اختياري)</label>
              <input
                type="text"
                value={txNotes}
                onChange={(e) => setTxNotes(e.target.value)}
                placeholder="رقم إيصال / اسم المستلم..."
                className="w-full px-3.5 py-2 rounded-xl lux-input text-xs"
              />
            </div>

            {/* Optional Invoice / Receipt Attachment Upload (Image, PDF, Word, Excel, etc.) */}
            <div className="rounded-2xl lux-well p-3.5 space-y-2.5 border border-slate-700/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-extrabold text-white flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-amber-400" />
                    <span>مرفق الفاتورة / الإيصال</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-700/60 text-slate-300 font-bold">
                      اختياري
                    </span>
                  </label>
                  <p className="text-[10.5px] text-slate-400 mt-0.5">
                    يدعم الصور (JPG, PNG)، ملفات PDF، Word، Excel، وأي مستند آخر
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <label
                    className={`px-3 py-1.5 rounded-xl btn-lux-secondary text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
                      isUploadingAttachment ? 'opacity-60 pointer-events-none' : ''
                    }`}
                  >
                    <UploadCloud className="w-3.5 h-3.5 text-sky-400" />
                    <span>رفع صورة / PDF / ملف</span>
                    <input
                      type="file"
                      multiple
                      accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.zip,*/*"
                      onChange={handleUploadModalAttachments}
                      disabled={isUploadingAttachment}
                      className="hidden"
                    />
                  </label>

                  <label
                    className={`px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
                      isUploadingAttachment ? 'opacity-60 pointer-events-none' : ''
                    }`}
                    title="تصوير الفاتورة مباشرة بالكاميرا"
                  >
                    <Camera className="w-3.5 h-3.5 text-amber-300" />
                    <span>تصوير الفاتورة</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleUploadModalAttachments}
                      disabled={isUploadingAttachment}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {attachmentStatusMsg && (
                <div className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
                  {isUploadingAttachment && (
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin inline-block" />
                  )}
                  <span>{attachmentStatusMsg}</span>
                </div>
              )}

              {txAttachments.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {txAttachments.map((att) => {
                    const isImg =
                      (att.type && att.type.startsWith('image/')) ||
                      /\.(png|jpe?g|webp|gif)$/i.test(att.name);
                    const isPdf = att.type === 'application/pdf' || /\.pdf$/i.test(att.name);
                    return (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-700/60 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => handleOpenAttachment(att)}
                          className="flex items-center gap-2 min-w-0 flex-1 text-right hover:text-amber-300 cursor-pointer"
                          title="معاينة الملف"
                        >
                          {isImg ? (
                            <ImageIcon className="w-4 h-4 text-amber-300 shrink-0" />
                          ) : isPdf ? (
                            <FileText className="w-4 h-4 text-rose-400 shrink-0" />
                          ) : (
                            <Paperclip className="w-4 h-4 text-sky-300 shrink-0" />
                          )}
                          <span className="font-bold text-white truncate">{att.name}</span>
                          <span className="text-[10.5px] text-slate-400 font-mono shrink-0">
                            ({formatAttachmentSize(att.size)})
                          </span>
                          {att.cloudUrl && (
                            <span title="مرفوع سحابياً" className="inline-flex shrink-0">
                              <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                            </span>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveModalAttachment(att.id)}
                          className="p-1 rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer shrink-0"
                          title="إزالة المرفق"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsTxModalOpen(false)}
                className="btn-lux-secondary px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isUploadingAttachment}
                className="btn-lux-primary px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                <span>{isUploadingAttachment ? 'جاري رفع المرفق...' : 'حفظ الحركة'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Invoice Image & Video Preview Modals */}
      <ImageLightboxModal image={previewImage} onClose={() => setPreviewImage(null)} />
      <VideoPlayerModal video={previewVideo} onClose={() => setPreviewVideo(null)} />
    </div>
  );
};

