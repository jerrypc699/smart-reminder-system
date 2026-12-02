import type {
  CustodyRecord,
  MasroufiCategory,
  MasroufiCloudState,
  MasroufiTransaction,
  MasroufiTransactionType,
  TaskAttachment,
} from '../types';
import type { ParsedMasroufiVoiceCommand } from '../utils/masroufiVoiceParser';

const CUSTODIES_KEY = 'dr_abdelaziz_masroufi_custodies_v1';
const TRANSACTIONS_KEY = 'dr_abdelaziz_masroufi_transactions_v1';
const DELETED_CUSTODIES_KEY = 'dr_abdelaziz_deleted_custodies_v1';
const DELETED_TRANSACTIONS_KEY = 'dr_abdelaziz_deleted_transactions_v1';

export const MASROUFI_CATEGORY_LABELS: Record<MasroufiCategory, string> = {
  project: '🏗️ مشروع / عملية',
  task: '📋 مهمة عمل',
  transport: '🚗 انتقالات ووقود',
  supplies: '📦 مشتريات ومستلزمات',
  hospitality: '☕ ضيافة واجتماعات',
  maintenance: '🔧 صيانة وتشغيل',
  official: '🏛️ رسوم وتخليص رسمي',
  clinic: '🩺 عيادة ومستلزمات طبية',
  other: '💼 مصروفات متنوعة',
};

export interface CustodySummary {
  custody: CustodyRecord;
  receivedAmount: number;
  spentAmount: number;
  returnedAmount: number;
  remainingBalance: number; // received - spent - returned (negative means user paid extra out-of-pocket / deficit)
  burnPercent: number;
  transactions: MasroufiTransaction[];
}

export interface MasroufiPeriodReport {
  startDate?: string;
  endDate?: string;
  custodyFilterId?: string;
  totalCustodyReceived: number;
  totalSpent: number;
  totalReturned: number;
  netBalance: number; // >0 remaining with user, <0 user spent extra from own pocket
  transactions: MasroufiTransaction[];
  custodySummaries: CustodySummary[];
  byCategory: Array<{ category: MasroufiCategory; label: string; amount: number; percent: number }>;
}

class MasroufiService {
  private listeners: Set<() => void> = new Set();
  private syncDebounce: any = null;

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify(): void {
    this.listeners.forEach((cb) => {
      try {
        cb();
      } catch (e) {
        console.warn('Masroufi listener error:', e);
      }
    });
  }

  // --- Tombstones ---
  public getDeletedCustodyIds(): string[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(DELETED_CUSTODIES_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  public getDeletedTransactionIds(): string[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(DELETED_TRANSACTIONS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  public markMultipleDeleted(custodyIds: string[] = [], transactionIds: string[] = []): void {
    if (typeof window === 'undefined') return;
    try {
      if (custodyIds.length > 0) {
        const s = new Set(this.getDeletedCustodyIds());
        custodyIds.forEach((id) => id && s.add(id));
        localStorage.setItem(DELETED_CUSTODIES_KEY, JSON.stringify(Array.from(s)));
      }
      if (transactionIds.length > 0) {
        const s = new Set(this.getDeletedTransactionIds());
        transactionIds.forEach((id) => id && s.add(id));
        localStorage.setItem(DELETED_TRANSACTIONS_KEY, JSON.stringify(Array.from(s)));
      }
    } catch { }
  }

  private triggerCloudSync(): void {
    if (typeof window === 'undefined') return;
    clearTimeout(this.syncDebounce);
    this.syncDebounce = setTimeout(async () => {
      try {
        const { vercelCloudSync } = await import('./vercelCloudSync');
        vercelCloudSync.pushCurrentState({ masroufi: this.exportForCloud() }).catch(console.warn);
        const { appPersistenceService } = await import('./appPersistenceService');
        appPersistenceService.triggerSave('masroufi');
      } catch (e) {
        console.warn('Masroufi cloud sync warning:', e);
      }
    }, 300);
  }

  // --- Storage Getters & Setters ---
  public getCustodies(): CustodyRecord[] {
    if (typeof window === 'undefined') return [];
    try {
      const deleted = new Set(this.getDeletedCustodyIds());
      const raw = localStorage.getItem(CUSTODIES_KEY);
      if (!raw) return [];
      const list: CustodyRecord[] = JSON.parse(raw);
      return Array.isArray(list)
        ? list
          .filter((c) => c && c.id && !deleted.has(c.id))
          .sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0))
        : [];
    } catch {
      return [];
    }
  }

  public getTransactions(): MasroufiTransaction[] {
    if (typeof window === 'undefined') return [];
    try {
      const deleted = new Set(this.getDeletedTransactionIds());
      const raw = localStorage.getItem(TRANSACTIONS_KEY);
      if (!raw) return [];
      const list: MasroufiTransaction[] = JSON.parse(raw);
      return Array.isArray(list)
        ? list
          .filter((t) => t && t.id && !deleted.has(t.id))
          .sort((a, b) => {
            const dtA = `${a.date || ''}T${a.time || '00:00'}`;
            const dtB = `${b.date || ''}T${b.time || '00:00'}`;
            if (dtB !== dtA) return dtB.localeCompare(dtA);
            return (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0);
          })
        : [];
    } catch {
      return [];
    }
  }

  private saveAll(custodies: CustodyRecord[], transactions: MasroufiTransaction[], skipSync = false): void {
    if (typeof window === 'undefined') return;
    const delC = new Set(this.getDeletedCustodyIds());
    const delT = new Set(this.getDeletedTransactionIds());
    const cleanC = custodies.filter((c) => c && c.id && !delC.has(c.id));
    const cleanT = transactions.filter((t) => t && t.id && !delT.has(t.id));

    // Recalculate each custody's received amount from its custodies/topups so it never drifts
    for (const c of cleanC) {
      const topups = cleanT
        .filter((tx) => tx.custodyId === c.id && tx.type === 'topup')
        .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
      const base = Number(c.initialAmount ?? c.amount) || 0;
      c.initialAmount = base;
      c.amount = Math.round((base + topups) * 100) / 100;
    }

    localStorage.setItem(CUSTODIES_KEY, JSON.stringify(cleanC));
    localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(cleanT));
    this.notify();
    if (!skipSync) {
      this.triggerCloudSync();
    }
  }

  private nowTimeStr(): string {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }

  private todayDateStr(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  // --- CRUD Operations ---

  /**
   * Create a new Custody (عهدة جديدة) + log its initial `custody_in` transaction
   */
  public addCustody(params: {
    title: string;
    amount: number;
    source?: string;
    linkedTaskId?: string;
    linkedTaskTitle?: string;
    date?: string;
    notes?: string;
    createdViaVoice?: boolean;
    rawVoiceText?: string;
  }): { custody: CustodyRecord; transaction: MasroufiTransaction } {
    const nowIso = new Date().toISOString();
    const date = params.date || this.todayDateStr();
    const cleanTitle = params.title.trim() || 'عهدة أعمال';
    const cleanAmount = Math.max(0, Number(params.amount) || 0);

    const custody: CustodyRecord = {
      id: `cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      amount: cleanAmount,
      initialAmount: cleanAmount,
      currency: 'ج.م',
      source: params.source?.trim() || undefined,
      linkedTaskId: params.linkedTaskId || undefined,
      linkedTaskTitle: params.linkedTaskTitle || undefined,
      status: 'active',
      date,
      notes: params.notes?.trim() || undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const transaction: MasroufiTransaction = {
      id: `mtx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'custody_in',
      custodyId: custody.id,
      projectOrTaskName: cleanTitle,
      linkedTaskId: params.linkedTaskId || undefined,
      title: `استلام عهدة: ${cleanTitle}`,
      amount: cleanAmount,
      category: params.linkedTaskId ? 'task' : 'project',
      date,
      time: this.nowTimeStr(),
      notes: params.source ? `جهة الاستلام: ${params.source}` : params.notes?.trim() || undefined,
      createdViaVoice: params.createdViaVoice,
      rawVoiceText: params.rawVoiceText,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const custodies = [custody, ...this.getCustodies()];
    const transactions = [transaction, ...this.getTransactions()];
    this.saveAll(custodies, transactions);
    return { custody, transaction };
  }

  /**
   * Add an expense, top-up, or return settlement transaction
   */
  public addTransaction(params: {
    type: MasroufiTransactionType;
    custodyId?: string;
    projectOrTaskName?: string;
    linkedTaskId?: string;
    title: string;
    amount: number;
    category?: MasroufiCategory;
    date?: string;
    time?: string;
    notes?: string;
    attachments?: TaskAttachment[];
    createdViaVoice?: boolean;
    rawVoiceText?: string;
  }): MasroufiTransaction {
    // If type is custody_in without an existing custodyId, delegate to addCustody so a Custody card is created too
    if (params.type === 'custody_in' && !params.custodyId) {
      const res = this.addCustody({
        title: params.projectOrTaskName || params.title,
        amount: params.amount,
        linkedTaskId: params.linkedTaskId,
        date: params.date,
        notes: params.notes,
        createdViaVoice: params.createdViaVoice,
        rawVoiceText: params.rawVoiceText,
      });
      if (params.attachments && params.attachments.length > 0) {
        this.updateTransaction(res.transaction.id, { attachments: params.attachments });
        return this.getTransactions().find((t) => t.id === res.transaction.id) || res.transaction;
      }
      return res.transaction;
    }

    const nowIso = new Date().toISOString();
    const custodies = this.getCustodies();
    const matchedCustody = params.custodyId ? custodies.find((c) => c.id === params.custodyId) : undefined;
    const projectOrTaskName =
      params.projectOrTaskName?.trim() || matchedCustody?.title || 'مصروفات عامة';

    const tx: MasroufiTransaction = {
      id: `mtx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: params.type,
      custodyId: matchedCustody?.id || params.custodyId,
      projectOrTaskName,
      linkedTaskId: params.linkedTaskId || matchedCustody?.linkedTaskId,
      title: params.title.trim() || projectOrTaskName,
      amount: Math.max(0, Number(params.amount) || 0),
      category: params.category || 'other',
      date: params.date || this.todayDateStr(),
      time: params.time || this.nowTimeStr(),
      notes: params.notes?.trim() || undefined,
      attachments:
        params.attachments && params.attachments.length > 0 ? [...params.attachments] : undefined,
      createdViaVoice: params.createdViaVoice,
      rawVoiceText: params.rawVoiceText,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (matchedCustody) {
      matchedCustody.updatedAt = nowIso;
    }

    const transactions = [tx, ...this.getTransactions()];
    this.saveAll(custodies, transactions);
    return tx;
  }

  /**
   * Execute a parsed voice command automatically and return the saved transaction
   */
  public executeVoiceCommand(parsed: ParsedMasroufiVoiceCommand): {
    transaction: MasroufiTransaction;
    custody?: CustodyRecord;
    spokenFeedback: string;
  } {
    if (parsed.type === 'custody_in') {
      const res = this.addCustody({
        title: parsed.projectOrTaskName || parsed.title,
        amount: parsed.amount,
        source: parsed.source,
        linkedTaskId: parsed.matchedTaskId,
        date: parsed.date,
        createdViaVoice: true,
        rawVoiceText: parsed.rawTranscript,
      });
      return {
        transaction: res.transaction,
        custody: res.custody,
        spokenFeedback: `تم تسجيل عهدة بمبلغ ${parsed.amount} جنيه لـ ${res.custody.title}`,
      };
    }

    if (parsed.type === 'topup' && !parsed.matchedCustodyId) {
      const res = this.addCustody({
        title: parsed.projectOrTaskName || parsed.title,
        amount: parsed.amount,
        source: parsed.source,
        linkedTaskId: parsed.matchedTaskId,
        date: parsed.date,
        createdViaVoice: true,
        rawVoiceText: parsed.rawTranscript,
      });
      return {
        transaction: res.transaction,
        custody: res.custody,
        spokenFeedback: `تم فتح عهدة بمبلغ ${parsed.amount} جنيه لـ ${res.custody.title}`,
      };
    }

    const tx = this.addTransaction({
      type: parsed.type,
      custodyId: parsed.matchedCustodyId,
      projectOrTaskName: parsed.projectOrTaskName,
      linkedTaskId: parsed.matchedTaskId,
      title: parsed.title,
      amount: parsed.amount,
      category: parsed.category,
      date: parsed.date,
      createdViaVoice: true,
      rawVoiceText: parsed.rawTranscript,
    });

    const matchedCustody = parsed.matchedCustodyId
      ? this.getCustodies().find((c) => c.id === parsed.matchedCustodyId)
      : undefined;

    const spokenFeedback =
      parsed.type === 'topup'
        ? `تمت تغذية عهدة ${matchedCustody?.title || parsed.projectOrTaskName} بمبلغ ${parsed.amount} جنيه`
        : parsed.type === 'return_settlement'
          ? `تم تسجيل تسوية بمبلغ ${parsed.amount} جنيه`
          : matchedCustody
            ? `تم تسجيل مصروف ${parsed.amount} جنيه ${parsed.title} من عهدة ${matchedCustody.title}`
            : `تم تسجيل مصروف ${parsed.amount} جنيه ${parsed.title}`;

    return { transaction: tx, custody: matchedCustody, spokenFeedback };
  }

  public updateCustody(id: string, updates: Partial<CustodyRecord>): void {
    const nowIso = new Date().toISOString();
    const custodies = this.getCustodies().map((c) => {
      if (c.id !== id) return c;
      const nextInitial = updates.initialAmount !== undefined ? Number(updates.initialAmount) : c.initialAmount;
      return {
        ...c,
        ...updates,
        initialAmount: nextInitial,
        updatedAt: nowIso,
      };
    });
    const transactions = this.getTransactions().map((tx) => {
      if (tx.custodyId === id && tx.type === 'custody_in') {
        const target = custodies.find((c) => c.id === id);
        if (target) {
          return {
            ...tx,
            amount: target.initialAmount,
            projectOrTaskName: target.title,
            title: `استلام عهدة: ${target.title}`,
            updatedAt: nowIso,
          };
        }
      }
      return tx;
    });
    this.saveAll(custodies, transactions);
  }

  public toggleSettleCustody(id: string, recordReturnTx = false): void {
    const summary = this.getCustodySummary(id);
    if (!summary) return;
    const nowIso = new Date().toISOString();
    const nextStatus: 'active' | 'settled' = summary.custody.status === 'settled' ? 'active' : 'settled';

    if (nextStatus === 'settled' && recordReturnTx && summary.remainingBalance > 0) {
      this.addTransaction({
        type: 'return_settlement',
        custodyId: id,
        projectOrTaskName: summary.custody.title,
        title: `رد متبقي وتسوية عهدة: ${summary.custody.title}`,
        amount: summary.remainingBalance,
        category: 'official',
      });
    }

    const custodies = this.getCustodies().map((c) =>
      c.id === id
        ? {
          ...c,
          status: nextStatus,
          settledAt: nextStatus === 'settled' ? nowIso : undefined,
          updatedAt: nowIso,
        }
        : c
    );
    this.saveAll(custodies, this.getTransactions());
  }

  public deleteCustody(id: string): void {
    const txsToDelete = this.getTransactions()
      .filter((t) => t.custodyId === id)
      .map((t) => t.id);
    this.markMultipleDeleted([id], txsToDelete);
    const custodies = this.getCustodies().filter((c) => c.id !== id);
    const transactions = this.getTransactions().filter((t) => t.custodyId !== id);
    this.saveAll(custodies, transactions);
  }

  public updateTransaction(id: string, updates: Partial<MasroufiTransaction>): void {
    const nowIso = new Date().toISOString();
    let targetCustodyId: string | undefined;
    let updatedCustodyInAmount: number | undefined;

    const transactions = this.getTransactions().map((t) => {
      if (t.id !== id) return t;
      const merged = { ...t, ...updates, updatedAt: nowIso };
      if (merged.type === 'custody_in' && merged.custodyId) {
        targetCustodyId = merged.custodyId;
        updatedCustodyInAmount = Number(merged.amount) || 0;
      }
      return merged;
    });

    const custodies = this.getCustodies().map((c) => {
      if (targetCustodyId && c.id === targetCustodyId && updatedCustodyInAmount !== undefined) {
        return { ...c, initialAmount: updatedCustodyInAmount, updatedAt: nowIso };
      }
      return c;
    });

    this.saveAll(custodies, transactions);
  }

  public deleteTransaction(id: string): void {
    const target = this.getTransactions().find((t) => t.id === id);
    if (!target) return;

    // If deleting the root `custody_in` transaction and it has no other expenses, delete the custody too
    if (target.type === 'custody_in' && target.custodyId) {
      const otherTxs = this.getTransactions().filter((t) => t.custodyId === target.custodyId && t.id !== id);
      if (otherTxs.length === 0) {
        this.deleteCustody(target.custodyId);
        return;
      }
    }

    this.markMultipleDeleted([], [id]);
    const transactions = this.getTransactions().filter((t) => t.id !== id);
    this.saveAll(this.getCustodies(), transactions);
  }

  // --- Summaries & Reports ---
  public getCustodySummary(custodyId: string): CustodySummary | null {
    const custody = this.getCustodies().find((c) => c.id === custodyId);
    if (!custody) return null;
    const txs = this.getTransactions().filter((t) => t.custodyId === custodyId);
    const receivedAmount =
      Math.round(
        txs
          .filter((t) => t.type === 'custody_in' || t.type === 'topup')
          .reduce((s, t) => s + (Number(t.amount) || 0), 0) * 100
      ) / 100 || custody.amount;
    const spentAmount =
      Math.round(
        txs.filter((t) => t.type === 'expense').reduce((s, t) => s + (Number(t.amount) || 0), 0) * 100
      ) / 100;
    const returnedAmount =
      Math.round(
        txs.filter((t) => t.type === 'return_settlement').reduce((s, t) => s + (Number(t.amount) || 0), 0) * 100
      ) / 100;
    const remainingBalance = Math.round((receivedAmount - spentAmount - returnedAmount) * 100) / 100;
    const burnPercent = receivedAmount > 0 ? Math.min(100, Math.round((spentAmount / receivedAmount) * 100)) : 0;

    return {
      custody,
      receivedAmount,
      spentAmount,
      returnedAmount,
      remainingBalance,
      burnPercent,
      transactions: txs,
    };
  }

  public getAllCustodySummaries(): CustodySummary[] {
    return this.getCustodies()
      .map((c) => this.getCustodySummary(c.id)!)
      .filter(Boolean);
  }

  public getReport(options?: {
    startDate?: string;
    endDate?: string;
    custodyId?: string;
  }): MasroufiPeriodReport {
    const { startDate, endDate, custodyId } = options || {};
    let txs = this.getTransactions();

    if (custodyId && custodyId !== 'all') {
      txs = txs.filter((t) => t.custodyId === custodyId);
    }
    if (startDate) {
      txs = txs.filter((t) => !t.date || t.date >= startDate);
    }
    if (endDate) {
      txs = txs.filter((t) => !t.date || t.date <= endDate);
    }

    const totalCustodyReceived =
      Math.round(
        txs
          .filter((t) => t.type === 'custody_in' || t.type === 'topup')
          .reduce((s, t) => s + (Number(t.amount) || 0), 0) * 100
      ) / 100;

    const totalSpent =
      Math.round(
        txs.filter((t) => t.type === 'expense').reduce((s, t) => s + (Number(t.amount) || 0), 0) * 100
      ) / 100;

    const totalReturned =
      Math.round(
        txs.filter((t) => t.type === 'return_settlement').reduce((s, t) => s + (Number(t.amount) || 0), 0) * 100
      ) / 100;

    const netBalance = Math.round((totalCustodyReceived - totalSpent - totalReturned) * 100) / 100;

    const catTotals = new Map<MasroufiCategory, number>();
    for (const t of txs) {
      if (t.type !== 'expense') continue;
      const cat = t.category || 'other';
      catTotals.set(cat, (catTotals.get(cat) || 0) + (Number(t.amount) || 0));
    }

    const byCategory = Array.from(catTotals.entries())
      .map(([category, amount]) => ({
        category,
        label: MASROUFI_CATEGORY_LABELS[category] || 'أخرى',
        amount: Math.round(amount * 100) / 100,
        percent: totalSpent > 0 ? Math.round((amount / totalSpent) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    let custodySummaries = this.getAllCustodySummaries();
    if (custodyId && custodyId !== 'all') {
      custodySummaries = custodySummaries.filter((s) => s.custody.id === custodyId);
    }

    return {
      startDate,
      endDate,
      custodyFilterId: custodyId,
      totalCustodyReceived,
      totalSpent,
      totalReturned,
      netBalance,
      transactions: txs,
      custodySummaries,
      byCategory,
    };
  }

  // --- Cloud Synchronization ---
  public exportForCloud(): MasroufiCloudState {
    return {
      custodies: this.getCustodies(),
      transactions: this.getTransactions(),
      deletedCustodyIds: this.getDeletedCustodyIds(),
      deletedTransactionIds: this.getDeletedTransactionIds(),
      updatedAt: new Date().toISOString(),
    };
  }

  private getTs(item?: { updatedAt?: string; createdAt?: string }): number {
    if (!item) return 0;
    const ts = Date.parse(item.updatedAt || item.createdAt || '');
    return Number.isFinite(ts) ? ts : 0;
  }

  public mergeFromCloud(cloud?: MasroufiCloudState | null): void {
    if (!cloud) return;

    this.markMultipleDeleted(cloud.deletedCustodyIds || [], cloud.deletedTransactionIds || []);
    const delC = new Set(this.getDeletedCustodyIds());
    const delT = new Set(this.getDeletedTransactionIds());

    const cMap = new Map<string, CustodyRecord>();
    for (const rem of cloud.custodies || []) {
      if (rem && rem.id && !delC.has(rem.id)) cMap.set(rem.id, rem);
    }
    for (const loc of this.getCustodies()) {
      if (loc && loc.id && !delC.has(loc.id)) {
        const rem = cMap.get(loc.id);
        if (!rem) cMap.set(loc.id, loc);
        else cMap.set(loc.id, this.getTs(loc) > this.getTs(rem) ? { ...rem, ...loc } : { ...loc, ...rem });
      }
    }

    const tMap = new Map<string, MasroufiTransaction>();
    for (const rem of cloud.transactions || []) {
      if (rem && rem.id && !delT.has(rem.id)) tMap.set(rem.id, rem);
    }
    for (const loc of this.getTransactions()) {
      if (loc && loc.id && !delT.has(loc.id)) {
        const rem = tMap.get(loc.id);
        if (!rem) {
          tMap.set(loc.id, loc);
        } else {
          const mergedTx =
            this.getTs(loc) > this.getTs(rem) ? { ...rem, ...loc } : { ...loc, ...rem };
          // Preserve cloudUrl on attachments if either side already uploaded the blob
          if (Array.isArray(mergedTx.attachments) && mergedTx.attachments.length > 0) {
            const otherAtts = (this.getTs(loc) > this.getTs(rem) ? rem.attachments : loc.attachments) || [];
            const urlById = new Map<string, string>();
            otherAtts.forEach((a) => {
              if (a?.id && a.cloudUrl) urlById.set(a.id, a.cloudUrl);
            });
            mergedTx.attachments = mergedTx.attachments.map((a) =>
              a && !a.cloudUrl && urlById.has(a.id) ? { ...a, cloudUrl: urlById.get(a.id) } : a
            );
          }
          tMap.set(loc.id, mergedTx);
        }
      }
    }

    this.saveAll(Array.from(cMap.values()), Array.from(tMap.values()), true);
  }
}

export const masroufiService = new MasroufiService();
