import { Task, TaskStatus, PrayerInfo, Employee } from '../types';

const STORAGE_KEY = 'smart_reminder_tasks_v2';
const EMPLOYEES_STORAGE_KEY = 'smart_reminder_employees_v1';
const DELETED_TASKS_KEY = 'dr_abdelaziz_deleted_tasks_v1';
const DELETED_EMPLOYEES_KEY = 'dr_abdelaziz_deleted_employees_v1';

export const INITIAL_EMPLOYEES: Employee[] = [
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

export const INITIAL_TASKS: Task[] = [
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
    voiceMessage: 'يا دكتور عبد العزيز، حان الآن موعد مهمة مراجعة التقرير الطبي والأسبوعي، يرجى مراجعة التقرير وتدقيق الأرقام قبل الاجتماع.',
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
    voiceMessage: 'يا دكتور عبد العزيز، حان الآن موعد مهمة اجتماع تنسيق فريق العمل عبر زووم، يرجى الاستعداد والانضمام.',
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
    voiceMessage: 'يا دكتور عبد العزيز، حان الآن موعد مهمة استراحة وتجديد النشاط وشرب الماء، تذكر شرب كوب ماء والابتعاد عن الشاشة قليلاً.',
    status: 'pending',
    repeat: 'daily',
    createdAt: new Date().toISOString(),
  },
];

export class TaskService {
  private taskListeners: Set<(tasks: Task[]) => void> = new Set();
  private employeeListeners: Set<(employees: Employee[]) => void> = new Set();
  private cloudSyncDebounce: any = null;

  public subscribeTasks(cb: (tasks: Task[]) => void): () => void {
    this.taskListeners.add(cb);
    return () => this.taskListeners.delete(cb);
  }

  public subscribeEmployees(cb: (employees: Employee[]) => void): () => void {
    this.employeeListeners.add(cb);
    return () => this.employeeListeners.delete(cb);
  }

  // --- Deletion Tombstones (Ensures deleted tasks/employees never resurrect) ---
  public getDeletedTaskIds(): string[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(DELETED_TASKS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  public markTaskDeleted(id: string): void {
    if (typeof window === 'undefined' || !id) return;
    try {
      const current = new Set(this.getDeletedTaskIds());
      current.add(id);
      localStorage.setItem(DELETED_TASKS_KEY, JSON.stringify(Array.from(current)));
    } catch (e) {
      console.warn('Failed to mark task as deleted:', e);
    }
  }

  public markMultipleTasksDeleted(ids: string[]): void {
    if (typeof window === 'undefined' || !Array.isArray(ids) || ids.length === 0) return;
    try {
      const current = new Set(this.getDeletedTaskIds());
      let changed = false;
      ids.forEach((id) => {
        if (id && !current.has(id)) {
          current.add(id);
          changed = true;
        }
      });
      if (changed) {
        localStorage.setItem(DELETED_TASKS_KEY, JSON.stringify(Array.from(current)));
      }
    } catch (e) {
      console.warn('Failed to mark multiple tasks as deleted:', e);
    }
  }

  public isTaskDeleted(id: string): boolean {
    if (typeof window === 'undefined' || !id) return false;
    return this.getDeletedTaskIds().includes(id);
  }

  public getDeletedEmployeeIds(): string[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(DELETED_EMPLOYEES_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  public markEmployeeDeleted(id: string): void {
    if (typeof window === 'undefined' || !id) return;
    try {
      const current = new Set(this.getDeletedEmployeeIds());
      current.add(id);
      localStorage.setItem(DELETED_EMPLOYEES_KEY, JSON.stringify(Array.from(current)));
    } catch (e) {
      console.warn('Failed to mark employee as deleted:', e);
    }
  }

  public markMultipleEmployeesDeleted(ids: string[]): void {
    if (typeof window === 'undefined' || !Array.isArray(ids) || ids.length === 0) return;
    try {
      const current = new Set(this.getDeletedEmployeeIds());
      let changed = false;
      ids.forEach((id) => {
        if (id && !current.has(id)) {
          current.add(id);
          changed = true;
        }
      });
      if (changed) {
        localStorage.setItem(DELETED_EMPLOYEES_KEY, JSON.stringify(Array.from(current)));
      }
    } catch (e) {
      console.warn('Failed to mark multiple employees as deleted:', e);
    }
  }

  public isEmployeeDeleted(id: string): boolean {
    if (typeof window === 'undefined' || !id) return false;
    return this.getDeletedEmployeeIds().includes(id);
  }

  public triggerCloudSync(): void {
    if (typeof window === 'undefined') return;
    clearTimeout(this.cloudSyncDebounce);
    this.cloudSyncDebounce = setTimeout(async () => {
      try {
        const { vercelCloudSync } = await import('./vercelCloudSync');
        vercelCloudSync.pushCurrentState().catch(console.warn);

        const { supabaseService } = await import('./supabaseService');
        if (supabaseService.isConfigured()) {
          supabaseService.syncAllLocalToSupabase().catch(console.warn);
        }

        const { cloudSyncService } = await import('./cloudSyncService');
        if (cloudSyncService.isAvailable()) {
          const currentTasks = this.getTasks();
          currentTasks.forEach((t) => cloudSyncService.syncTask(t).catch(() => { }));
        }
      } catch (e) {
        console.warn('Auto cloud sync failed:', e);
      }
    }, 400);
  }

  private getTimestamp(item?: { updatedAt?: string; completedAt?: string; createdAt?: string }): number {
    if (!item) return 0;
    const ts = Date.parse(item.updatedAt || item.completedAt || item.createdAt || '');
    return Number.isFinite(ts) ? ts : 0;
  }

  /**
   * Smart merge incoming cloud tasks with local state.
   * Uses modification timestamps so edits/completions on Web or App always win,
   * while preserving newly created local tasks that haven't synced yet.
   */
  public mergeTasksWithCloud(cloudTasks: Task[]): Task[] {
    const deletedIds = new Set(this.getDeletedTaskIds());
    const localTasks = this.getTasks();
    const map = new Map<string, Task>();

    // 1. Put valid cloud tasks
    if (Array.isArray(cloudTasks)) {
      for (const t of cloudTasks) {
        if (t && t.id && !deletedIds.has(t.id)) {
          map.set(t.id, t);
        }
      }
    }

    // 2. Merge non-deleted local tasks using newest timestamp
    for (const local of localTasks) {
      if (local && local.id && !deletedIds.has(local.id)) {
        if (!map.has(local.id)) {
          map.set(local.id, local);
        } else {
          const remote = map.get(local.id)!;
          const localTs = this.getTimestamp(local);
          const remoteTs = this.getTimestamp(remote);
          if (localTs > remoteTs) {
            map.set(local.id, { ...remote, ...local });
          } else {
            map.set(local.id, { ...local, ...remote });
          }
        }
      }
    }

    // Sort newest created first for consistent ordering across Web and App
    const merged = Array.from(map.values()).sort(
      (a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
    );
    this.saveTasks(merged, true);
    return merged;
  }

  /**
   * Smart merge incoming cloud employees with local state.
   * NEVER blows away locally added employees that haven't synced yet.
   */
  public mergeEmployeesWithCloud(cloudEmployees: Employee[]): Employee[] {
    const deletedIds = new Set(this.getDeletedEmployeeIds());
    const localEmployees = this.getEmployees();
    const map = new Map<string, Employee>();

    // 1. Put valid cloud employees
    if (Array.isArray(cloudEmployees)) {
      for (const emp of cloudEmployees) {
        if (emp && emp.id && !deletedIds.has(emp.id)) {
          map.set(emp.id, emp);
        }
      }
    }

    // 2. Merge non-deleted local employees using newest timestamp
    for (const local of localEmployees) {
      if (local && local.id && !deletedIds.has(local.id)) {
        if (!map.has(local.id)) {
          map.set(local.id, local);
        } else {
          const remote = map.get(local.id)!;
          const localTs = this.getTimestamp(local);
          const remoteTs = this.getTimestamp(remote);
          map.set(local.id, localTs > remoteTs ? { ...remote, ...local } : { ...local, ...remote });
        }
      }
    }

    const merged = Array.from(map.values());
    this.saveEmployees(merged, true);
    return merged;
  }

  /**
   * Load tasks from LocalStorage, always filtering out tombstoned deletions.
   * Includes automatic recovery fallback from Master Vault to guarantee zero data loss.
   */
  public getTasks(): Task[] {
    if (typeof window === 'undefined') return INITIAL_TASKS;
    try {
      const deletedIds = new Set(this.getDeletedTaskIds());
      const data = localStorage.getItem(STORAGE_KEY);
      if (!data) {
        // Fallback: check master vault in localStorage before falling back to INITIAL_TASKS
        const vaultRaw = localStorage.getItem('dr_abdelaziz_master_vault_v1');
        if (vaultRaw) {
          try {
            const vault = JSON.parse(vaultRaw);
            if (Array.isArray(vault.tasks) && vault.tasks.length > 0) {
              const fromVault = vault.tasks.filter((t: any) => t && t.id && !deletedIds.has(t.id));
              if (fromVault.length > 0) {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(fromVault));
                return fromVault;
              }
            }
          } catch { }
        }
        return INITIAL_TASKS.filter((t) => !deletedIds.has(t.id));
      }
      const parsed: Task[] = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length === 0) {
        // Safety recovery: If storage array was unexpectedly zeroed, check master vault
        const vaultRaw = localStorage.getItem('dr_abdelaziz_master_vault_v1');
        if (vaultRaw) {
          try {
            const vault = JSON.parse(vaultRaw);
            if (Array.isArray(vault.tasks) && vault.tasks.length > 0) {
              const fromVault = vault.tasks.filter((t: any) => t && t.id && !deletedIds.has(t.id));
              if (fromVault.length > 0) {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(fromVault));
                return fromVault;
              }
            }
          } catch { }
        }
      }
      return Array.isArray(parsed) ? parsed.filter((t) => t && t.id && !deletedIds.has(t.id)) : [];
    } catch {
      return INITIAL_TASKS;
    }
  }

  /**
   * Save tasks to LocalStorage and optionally push to central cloud.
   * Includes Anti-Data-Loss Shield to prevent empty array wipes.
   */
  public saveTasks(tasks: Task[], skipCloudSync = false, allowEmpty = false): void {
    if (typeof window === 'undefined') return;
    try {
      const deletedIds = new Set(this.getDeletedTaskIds());
      const filtered = Array.isArray(tasks) ? tasks.filter((t) => t && t.id && !deletedIds.has(t.id)) : [];

      // CRITICAL ANTI-DATA-LOSS SHIELD:
      // Never allow an empty array from network/background glitches to wipe out existing tasks
      // unless allowEmpty is explicitly set to true.
      if (filtered.length === 0 && !allowEmpty) {
        const existing = this.getTasks();
        if (existing.length > 0) {
          console.warn('[TaskService Shield] Blocked attempt to wipe all tasks with empty array');
          return;
        }
      }

      localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
      this.taskListeners.forEach((cb) => {
        try {
          cb(filtered);
        } catch (e) {
          console.warn('Task listener error:', e);
        }
      });
      if (!skipCloudSync) {
        this.triggerCloudSync();
      }
      import('./appPersistenceService').then(({ appPersistenceService }) => {
        appPersistenceService.triggerSave('tasks');
      }).catch(() => { });
    } catch (e) {
      console.error('Failed to save tasks', e);
    }
  }

  /**
   * Add a new task
   */
  public addTask(taskData: Omit<Task, 'id' | 'createdAt' | 'status'>): Task {
    const tasks = this.getTasks();
    const nowIso = new Date().toISOString();
    const newTask: Task = {
      ...taskData,
      id: `task-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    tasks.unshift(newTask);
    this.saveTasks(tasks);
    import('./vercelCloudSync').then(({ vercelCloudSync }) => {
      vercelCloudSync.pushCurrentState({ tasks }).catch(console.warn);
    }).catch(console.warn);
    return newTask;
  }

  /**
   * Update task
   */
  public updateTask(taskId: string, updates: Partial<Task>): Task[] {
    const nowIso = new Date().toISOString();
    const tasks = this.getTasks().map((t) => {
      if (t.id === taskId) {
        return { ...t, ...updates, updatedAt: nowIso };
      }
      return t;
    });
    this.saveTasks(tasks);
    return tasks;
  }

  /**
   * Toggle completion
   */
  public toggleTaskStatus(taskId: string): { tasks: Task[]; completed: boolean } {
    const tasks = this.getTasks();
    let completed = false;
    const nowIso = new Date().toISOString();

    const updated: Task[] = tasks.map((t) => {
      if (t.id === taskId) {
        const nextStatus: TaskStatus = t.status === 'completed' ? 'pending' : 'completed';
        completed = nextStatus === 'completed';
        return {
          ...t,
          status: nextStatus,
          completedAt: completed ? nowIso : undefined,
          updatedAt: nowIso,
        };
      }
      return t;
    });

    this.saveTasks(updated);
    return { tasks: updated, completed };
  }

  /**
   * Snooze a task
   */
  public snoozeTask(taskId: string, minutes: number = 10): Task[] {
    const snoozeTime = new Date(Date.now() + minutes * 60 * 1000).toISOString();
    return this.updateTask(taskId, {
      status: 'snoozed',
      snoozeUntil: snoozeTime,
    });
  }

  /**
   * Delete task permanently with tombstone tracking & dual-cloud synchronization
   */
  public deleteTask(taskId: string): Task[] {
    this.markTaskDeleted(taskId);
    const tasks = this.getTasks().filter((t) => t.id !== taskId);
    this.saveTasks(tasks, true);
    import('./vercelCloudSync').then(({ vercelCloudSync }) => {
      vercelCloudSync.pushCurrentState({
        tasks,
        deletedTaskIds: this.getDeletedTaskIds()
      }).catch(console.warn);
    }).catch(console.warn);
    import('./supabaseService').then(({ supabaseService }) => {
      if (supabaseService.isConfigured()) {
        supabaseService.deleteTask(taskId).catch(console.warn);
      }
    }).catch(console.warn);
    return tasks;
  }

  /**
   * Check if a task conflicts with any prayer times (within 15 minutes)
   */
  public checkPrayerConflict(
    taskDate: string,
    taskTime: string,
    prayers: PrayerInfo[]
  ): { hasConflict: boolean; prayer?: PrayerInfo; minutesDiff?: number } {
    if (!taskDate || !taskTime || !prayers || prayers.length === 0) {
      return { hasConflict: false };
    }

    try {
      const [hours, minutes] = taskTime.split(':').map(Number);
      const taskDateTime = new Date(`${taskDate}T00:00:00`);
      taskDateTime.setHours(hours, minutes, 0, 0);

      for (const prayer of prayers) {
        if (prayer.id === 'sunrise') continue; // Sunrise is not a prayer
        const diffMs = Math.abs(taskDateTime.getTime() - prayer.time.getTime());
        const diffMins = Math.floor(diffMs / (60 * 1000));

        if (diffMins <= 15) {
          return {
            hasConflict: true,
            prayer,
            minutesDiff: diffMins,
          };
        }
      }
    } catch {
      // Ignore date parsing errors
    }

    return { hasConflict: false };
  }

  /**
   * Get all Employees / Staff profiles, filtering out tombstoned deletions
   */
  public getEmployees(): Employee[] {
    if (typeof window === 'undefined') return INITIAL_EMPLOYEES;
    try {
      const deletedIds = new Set(this.getDeletedEmployeeIds());
      const data = localStorage.getItem(EMPLOYEES_STORAGE_KEY);
      if (!data) {
        return INITIAL_EMPLOYEES.filter((e) => !deletedIds.has(e.id));
      }
      const parsed: Employee[] = JSON.parse(data);
      return Array.isArray(parsed) ? parsed.filter((e) => e && e.id && !deletedIds.has(e.id)) : [];
    } catch {
      return INITIAL_EMPLOYEES;
    }
  }

  /**
   * Save Employees to LocalStorage and optionally push to central cloud
   */
  public saveEmployees(employees: Employee[], skipCloudSync = false): void {
    if (typeof window === 'undefined') return;
    try {
      const deletedIds = new Set(this.getDeletedEmployeeIds());
      const filtered = Array.isArray(employees) ? employees.filter((e) => e && e.id && !deletedIds.has(e.id)) : [];
      localStorage.setItem(EMPLOYEES_STORAGE_KEY, JSON.stringify(filtered));
      this.employeeListeners.forEach((cb) => {
        try {
          cb(filtered);
        } catch (e) {
          console.warn('Employee listener error:', e);
        }
      });
      if (!skipCloudSync) {
        this.triggerCloudSync();
      }
      import('./appPersistenceService').then(({ appPersistenceService }) => {
        appPersistenceService.triggerSave('tasks');
      }).catch(() => { });
    } catch (e) {
      console.error('Failed to save employees', e);
    }
  }

  /**
   * Add a new employee profile
   */
  public addEmployee(data: Omit<Employee, 'id' | 'createdAt'>): Employee {
    const list = this.getEmployees();
    const nowIso = new Date().toISOString();
    const newEmp: Employee = {
      ...data,
      id: `emp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    list.unshift(newEmp);
    this.saveEmployees(list);
    import('./vercelCloudSync').then(({ vercelCloudSync }) => {
      vercelCloudSync.pushCurrentState({ employees: list }).catch(console.warn);
    }).catch(console.warn);
    import('./supabaseService').then(({ supabaseService }) => {
      if (supabaseService.isConfigured()) {
        supabaseService.upsertEmployee(newEmp).catch(console.warn);
      }
    }).catch(console.warn);
    return newEmp;
  }

  /**
   * Update employee profile
   */
  public updateEmployee(id: string, updates: Partial<Employee>): Employee[] {
    const nowIso = new Date().toISOString();
    const list = this.getEmployees().map((emp) => {
      if (emp.id === id) {
        return { ...emp, ...updates, updatedAt: nowIso };
      }
      return emp;
    });
    this.saveEmployees(list);
    import('./vercelCloudSync').then(({ vercelCloudSync }) => {
      vercelCloudSync.pushCurrentState({ employees: list }).catch(console.warn);
    }).catch(console.warn);
    return list;
  }

  /**
   * Delete employee profile permanently with tombstone tracking & dual-cloud synchronization
   */
  public deleteEmployee(id: string): Employee[] {
    this.markEmployeeDeleted(id);
    const list = this.getEmployees().filter((emp) => emp.id !== id);
    this.saveEmployees(list, true);
    import('./vercelCloudSync').then(({ vercelCloudSync }) => {
      vercelCloudSync.pushCurrentState({
        employees: list,
        deletedEmployeeIds: this.getDeletedEmployeeIds()
      }).catch(console.warn);
    }).catch(console.warn);
    import('./supabaseService').then(({ supabaseService }) => {
      if (supabaseService.isConfigured()) {
        supabaseService.deleteEmployee(id).catch(console.warn);
      }
    }).catch(console.warn);
    return list;
  }

  /**
   * Calculate stats for an employee based on tasks
   */
  public getEmployeeStats(employeeId: string, customTasks?: Task[]) {
    const tasks = customTasks || this.getTasks();
    const assignedTasks = tasks.filter((t) => t.employeeId === employeeId);
    const total = assignedTasks.length;
    const completed = assignedTasks.filter((t) => t.status === 'completed').length;
    const pending = assignedTasks.filter((t) => t.status === 'pending' || t.status === 'in_progress').length;
    const urgent = assignedTasks.filter((t) => t.priority === 'urgent' && t.status !== 'completed').length;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
    const attachmentsCount = assignedTasks.reduce((acc, t) => acc + (t.attachments?.length || 0), 0);

    return {
      total,
      completed,
      pending,
      urgent,
      rate,
      attachmentsCount,
      tasks: assignedTasks,
    };
  }
}

export const taskService = new TaskService();
