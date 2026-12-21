export interface LinkedSystemItem {
  id: string;
  name: string;
  url: string;
  description?: string;
  category?: string;
  icon?: 'shield' | 'globe' | 'grid';
  isDefault?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface MySystemsCloudState {
  items: LinkedSystemItem[];
  deletedIds?: string[];
  updatedAt?: string;
}

const STORAGE_KEY = 'smart_reminder_my_systems_v1';
const DELETED_KEY = 'smart_reminder_my_systems_deleted_v1';

export const DEFAULT_SYSTEMS: LinkedSystemItem[] = [
  {
    id: 'sys-digital-vault',
    name: 'خزنتى الرقمية',
    url: 'https://vault.walaahr.dpdns.org/',
    description: 'الخزنة الرقمية الخاصة لحفظ الملفات، المستندات، والبيانات الحساسة بشكل آمن ومنظم.',
    category: 'حماية وتخزين',
    icon: 'shield',
    isDefault: true,
    createdAt: '2026-12-21T00:00:00.000Z',
    updatedAt: '2026-12-21T00:00:00.000Z',
  },
  {
    id: 'sys-attendance',
    name: 'الحضور والانصراف',
    url: 'https://walaahr.dpdns.org/',
    description: 'نظام متابعة وإدارة الحضور والانصراف للموظفين ومواعيد العمل.',
    category: 'موارد بشرية',
    icon: 'grid',
    isDefault: true,
    createdAt: '2026-12-21T00:00:00.000Z',
    updatedAt: '2026-12-21T00:00:00.000Z',
  },
  {
    id: 'sys-inventory',
    name: 'نظام الجرد',
    url: 'https://inventory.walaahr.dpdns.org/',
    description: 'نظام الجرد المتكامل للفروع وإدارة المخزون والأصناف.',
    category: 'مخزون وجرد',
    icon: 'grid',
    isDefault: true,
    createdAt: '2026-12-21T00:00:00.000Z',
    updatedAt: '2026-12-21T00:00:00.000Z',
  },
];

function ensureDefaultSystems(items: LinkedSystemItem[]): LinkedSystemItem[] {
  const result = [...items];
  for (const def of DEFAULT_SYSTEMS) {
    const defHost = def.url.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const exists = result.some(
      (s) =>
        s &&
        (s.id === def.id ||
          (s.url || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '') === defHost)
    );
    if (!exists) {
      result.push(def);
    }
  }
  return result;
}

class MySystemsService {
  private listeners: Set<(items: LinkedSystemItem[]) => void> = new Set();

  private notify(items: LinkedSystemItem[]) {
    this.listeners.forEach((cb) => {
      try {
        cb(items);
      } catch (err) {
        console.warn('mySystemsService listener error:', err);
      }
    });
  }

  public subscribe(callback: (items: LinkedSystemItem[]) => void): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  public getDeletedIds(): string[] {
    try {
      const raw = localStorage.getItem(DELETED_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private saveDeletedIds(ids: string[]) {
    try {
      localStorage.setItem(DELETED_KEY, JSON.stringify(Array.from(new Set(ids))));
    } catch {
      // ignore
    }
  }

  public getSystems(): LinkedSystemItem[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return DEFAULT_SYSTEMS;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_SYSTEMS;
      const deleted = new Set(this.getDeletedIds());
      const cleaned = parsed.filter((s: LinkedSystemItem) => s && s.id && (s.isDefault || !deleted.has(s.id)));
      return ensureDefaultSystems(cleaned);
    } catch {
      return DEFAULT_SYSTEMS;
    }
  }

  private saveLocal(items: LinkedSystemItem[]) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore
    }
    this.notify(items);
  }

  private triggerCloudPush() {
    import('./vercelCloudSync')
      .then(({ vercelCloudSync }) => {
        vercelCloudSync.pushMySystemsDelta(this.exportForCloud()).catch(console.warn);
      })
      .catch(console.warn);
  }

  public addSystem(input: {
    name: string;
    url: string;
    description?: string;
    category?: string;
    icon?: 'shield' | 'globe' | 'grid';
  }): LinkedSystemItem {
    const now = new Date().toISOString();
    const newItem: LinkedSystemItem = {
      id: `sys-${Date.now()}`,
      name: input.name.trim(),
      url: input.url.trim(),
      description: input.description?.trim() || '',
      category: input.category?.trim() || 'نظام عمل',
      icon: input.icon || 'globe',
      createdAt: now,
      updatedAt: now,
    };
    const next = [...this.getSystems(), newItem];
    this.saveLocal(next);
    this.triggerCloudPush();
    return newItem;
  }

  public updateSystem(
    id: string,
    patch: Partial<Pick<LinkedSystemItem, 'name' | 'url' | 'description' | 'category' | 'icon'>>
  ): LinkedSystemItem[] {
    const now = new Date().toISOString();
    const next = this.getSystems().map((s) =>
      s.id === id
        ? {
            ...s,
            ...patch,
            updatedAt: now,
          }
        : s
    );
    this.saveLocal(next);
    this.triggerCloudPush();
    return next;
  }

  public deleteSystem(id: string): LinkedSystemItem[] {
    const current = this.getSystems();
    const target = current.find((s) => s.id === id);
    if (!target || target.isDefault) return current;

    const deleted = this.getDeletedIds();
    if (!deleted.includes(id)) {
      this.saveDeletedIds([...deleted, id]);
    }
    const next = current.filter((s) => s.id !== id);
    this.saveLocal(next);
    this.triggerCloudPush();
    return next;
  }

  public exportForCloud(): MySystemsCloudState {
    return {
      items: this.getSystems(),
      deletedIds: this.getDeletedIds(),
      updatedAt: new Date().toISOString(),
    };
  }

  public mergeFromCloud(cloudState?: MySystemsCloudState | null): LinkedSystemItem[] {
    if (!cloudState) return this.getSystems();

    const localItems = this.getSystems();
    const localDeleted = this.getDeletedIds();
    const cloudDeleted = Array.isArray(cloudState.deletedIds) ? cloudState.deletedIds : [];
    const allDeleted = Array.from(new Set([...localDeleted, ...cloudDeleted]));
    const deletedSet = new Set(allDeleted);
    this.saveDeletedIds(allDeleted);

    const cloudItems = Array.isArray(cloudState.items) ? cloudState.items : [];
    const map = new Map<string, LinkedSystemItem>();

    for (const item of localItems) {
      if (!item || !item.id) continue;
      if (!item.isDefault && deletedSet.has(item.id)) continue;
      map.set(item.id, item);
    }

    for (const item of cloudItems) {
      if (!item || !item.id) continue;
      if (!item.isDefault && deletedSet.has(item.id)) continue;
      const existing = map.get(item.id);
      if (!existing) {
        map.set(item.id, item);
      } else {
        const localTs = Date.parse(existing.updatedAt || existing.createdAt || '') || 0;
        const cloudTs = Date.parse(item.updatedAt || item.createdAt || '') || 0;
        if (cloudTs > localTs) {
          map.set(item.id, { ...existing, ...item });
        }
      }
    }

    const merged = ensureDefaultSystems(Array.from(map.values()));
    const prevJson = JSON.stringify(localItems);
    const nextJson = JSON.stringify(merged);
    if (prevJson !== nextJson) {
      this.saveLocal(merged);
    }
    return merged;
  }
}

export const mySystemsService = new MySystemsService();

