import React, { useState, useEffect, useMemo } from 'react';
import {
  LayoutGrid,
  ExternalLink,
  Plus,
  Shield,
  Copy,
  Check,
  Search,
  Trash2,
  Edit3,
  Globe,
  X,
  Lock,
  Sparkles,
  Link2,
  Cloud,
} from 'lucide-react';
import { mySystemsService, type LinkedSystemItem } from '../services/mySystemsService';

export type { LinkedSystemItem };

function getHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function normalizeUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export const MySystemsView: React.FC = () => {
  const [systems, setSystems] = useState<LinkedSystemItem[]>(() => mySystemsService.getSystems());
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Add / Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formCategory, setFormCategory] = useState('نظام عمل');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    setSystems(mySystemsService.getSystems());
    return mySystemsService.subscribe((updated) => {
      setSystems(updated);
    });
  }, []);

  const filteredSystems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return systems;
    return systems.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q) ||
        (s.category || '').toLowerCase().includes(q) ||
        s.url.toLowerCase().includes(q)
    );
  }, [systems, searchQuery]);

  const openAddModal = () => {
    setEditingId(null);
    setFormName('');
    setFormUrl('');
    setFormDescription('');
    setFormCategory('نظام عمل');
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (item: LinkedSystemItem) => {
    setEditingId(item.id);
    setFormName(item.name);
    setFormUrl(item.url);
    setFormDescription(item.description || '');
    setFormCategory(item.category || 'نظام عمل');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const name = formName.trim();
    const url = normalizeUrl(formUrl);

    if (!name) {
      setFormError('يرجى إدخال اسم النظام');
      return;
    }
    if (!url) {
      setFormError('يرجى إدخال رابط النظام');
      return;
    }
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setFormError('يرجى إدخال رابط يبدأ بـ https:// أو http://');
        return;
      }
    } catch {
      setFormError('الرابط غير صحيح، يرجى التأكد من كتابته بشكل سليم');
      return;
    }

    if (editingId) {
      mySystemsService.updateSystem(editingId, {
        name,
        url,
        description: formDescription.trim(),
        category: formCategory.trim() || 'نظام عمل',
      });
    } else {
      mySystemsService.addSystem({
        name,
        url,
        description: formDescription.trim(),
        category: formCategory.trim() || 'نظام عمل',
        icon: 'globe',
      });
    }

    setIsModalOpen(false);
  };

  const handleDelete = (item: LinkedSystemItem) => {
    if (item.isDefault) return;
    if (!window.confirm(`هل أنت متأكد من حذف النظام "${item.name}"؟`)) return;
    mySystemsService.deleteSystem(item.id);
  };

  const handleCopyUrl = async (item: LinkedSystemItem) => {
    try {
      await navigator.clipboard.writeText(item.url);
      setCopiedId(item.id);
      setTimeout(() => {
        setCopiedId((current) => (current === item.id ? null : current));
      }, 2000);
    } catch {
      // Fallback
    }
  };

  const renderIcon = (item: LinkedSystemItem) => {
    if (item.icon === 'shield') {
      return <Shield className="w-6 h-6 text-[var(--lux-accent)]" strokeWidth={1.9} />;
    }
    if (item.icon === 'grid') {
      return <LayoutGrid className="w-6 h-6 text-[var(--lux-accent)]" strokeWidth={1.9} />;
    }
    return <Globe className="w-6 h-6 text-[var(--lux-accent)]" strokeWidth={1.9} />;
  };

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in">
      {/* Executive Section Header */}
      <section className="lux-card-emerald rounded-3xl p-5 sm:p-7 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -left-16 w-52 h-52 rounded-full bg-[var(--lux-accent)]/10 blur-3xl"
        />
        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5 sm:gap-4">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[var(--lux-accent-soft)] border border-[var(--lux-accent-border)] flex items-center justify-center shrink-0 shadow-sm">
              <LayoutGrid className="w-6 h-6 sm:w-7 sm:h-7 text-[var(--lux-accent)]" strokeWidth={1.9} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--lux-ink)]">
                  أنظمتي
                </h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--lux-gold-soft)] text-[var(--lux-gold)] border border-[var(--lux-gold-border)]">
                  <Sparkles className="w-3 h-3" strokeWidth={2} />
                  {systems.length} {systems.length === 1 ? 'نظام' : 'أنظمة'}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-500/12 text-emerald-500 border border-emerald-500/25">
                  <Cloud className="w-3 h-3" strokeWidth={2} />
                  متزامن سحابيًا
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[var(--lux-ink-muted)] mt-1 leading-relaxed">
                بوابة موحدة للوصول السريع إلى جميع أنظمتك الرقمية ومنصاتك المرتبطة ومزامنتها تلقائيًا بين كل أجهزتك.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="btn-lux-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold cursor-pointer shrink-0 shadow-md"
          >
            <Plus className="w-4 h-4" strokeWidth={2.2} />
            إضافة نظام جديد
          </button>
        </div>

        {/* Search bar if multiple systems */}
        {systems.length > 1 && (
          <div className="relative mt-5 max-w-md">
            <Search className="w-4 h-4 text-[var(--lux-ink-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث في أنظمتك..."
              className="w-full pr-10 pl-4 py-2.5 rounded-2xl text-xs sm:text-sm lux-well border border-[var(--lux-border)] focus:outline-none focus:border-[var(--lux-accent)] text-[var(--lux-ink)] placeholder:text-[var(--lux-ink-muted)]"
            />
          </div>
        )}
      </section>

      {/* Systems Grid */}
      {filteredSystems.length === 0 ? (
        <div className="lux-card rounded-3xl p-10 text-center">
          <Globe className="w-10 h-10 text-[var(--lux-ink-muted)] mx-auto mb-3 opacity-60" />
          <p className="text-sm font-bold text-[var(--lux-ink)]">لا توجد أنظمة مطابقة للبحث</p>
          <p className="text-xs text-[var(--lux-ink-muted)] mt-1">
            جرّب كلمة بحث أخرى أو أضف نظاماً جديداً.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filteredSystems.map((item) => {
            const isCopied = copiedId === item.id;
            const hostname = getHostname(item.url);

            return (
              <article
                key={item.id}
                className="lux-card-interactive rounded-3xl p-5 flex flex-col justify-between gap-4 relative group"
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-2xl bg-[var(--lux-accent-soft)] border border-[var(--lux-accent-border)] flex items-center justify-center shrink-0">
                        {renderIcon(item)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base sm:text-lg font-extrabold text-[var(--lux-ink)] truncate">
                          {item.name}
                        </h3>
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[var(--lux-gold)] bg-[var(--lux-gold-soft)] border border-[var(--lux-gold-border)] px-2 py-0.5 rounded-full mt-1">
                          {item.isDefault && <Lock className="w-2.5 h-2.5" strokeWidth={2.2} />}
                          {item.category || 'نظام عمل'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        title="تعديل النظام"
                        className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--lux-ink-muted)] hover:text-[var(--lux-accent)] hover:bg-[var(--lux-accent-soft)] transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" strokeWidth={1.8} />
                      </button>
                      {!item.isDefault && (
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          title="حذف النظام"
                          className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--lux-ink-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.8} />
                        </button>
                      )}
                    </div>
                  </div>

                  {item.description && (
                    <p className="text-xs sm:text-[13px] text-[var(--lux-ink-2)] leading-relaxed">
                      {item.description}
                    </p>
                  )}

                  {/* Link Pill */}
                  <div className="lux-well rounded-xl px-3 py-2 flex items-center justify-between gap-2 border border-[var(--lux-border)]">
                    <div className="flex items-center gap-2 min-w-0">
                      <Link2 className="w-3.5 h-3.5 text-[var(--lux-accent)] shrink-0" />
                      <span
                        dir="ltr"
                        className="text-[11.5px] font-mono font-semibold text-[var(--lux-ink-muted)] truncate"
                        title={item.url}
                      >
                        {hostname}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyUrl(item)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--lux-accent)] hover:underline cursor-pointer shrink-0"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          <span className="text-emerald-600">تم النسخ</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>نسخ</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Primary Launch Button */}
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-lux-primary w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold shadow-sm transition-transform active:scale-[0.98]"
                >
                  <span>فتح النظام</span>
                  <ExternalLink className="w-4 h-4" strokeWidth={2.1} />
                </a>
              </article>
            );
          })}

          {/* Add New System Placeholder Card */}
          <button
            type="button"
            onClick={openAddModal}
            className="rounded-3xl border-2 border-dashed border-[var(--lux-border-strong)] hover:border-[var(--lux-accent)] p-6 flex flex-col items-center justify-center gap-2.5 text-center transition-all cursor-pointer min-h-[210px] hover:bg-[var(--lux-accent-soft)]/30 group"
          >
            <div className="w-12 h-12 rounded-2xl lux-well flex items-center justify-center group-hover:scale-105 transition-transform">
              <Plus className="w-6 h-6 text-[var(--lux-accent)]" strokeWidth={2} />
            </div>
            <span className="text-sm font-extrabold text-[var(--lux-ink)]">إضافة نظام آخر</span>
            <span className="text-[11.5px] text-[var(--lux-ink-muted)] max-w-[200px]">
              أضف رابط أي نظام أو لوحة تحكم أخرى وتُزامن تلقائيًا مع كل أجهزتك
            </span>
          </button>
        </div>
      )}

      {/* Add / Edit System Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="lux-card rounded-3xl w-full max-w-md p-5 sm:p-6 shadow-2xl border border-[var(--lux-border-strong)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base sm:text-lg font-extrabold text-[var(--lux-ink)]">
                {editingId ? 'تعديل بيانات النظام' : 'إضافة نظام جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-[var(--lux-ink-muted)] hover:bg-[var(--lux-well)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[var(--lux-ink-2)] mb-1.5">
                  اسم النظام *
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="مثال: خزنتى الرقمية"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm lux-well border border-[var(--lux-border)] focus:outline-none focus:border-[var(--lux-accent)] text-[var(--lux-ink)]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--lux-ink-2)] mb-1.5">
                  رابط النظام (URL) *
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  placeholder="https://example.com/"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm font-mono lux-well border border-[var(--lux-border)] focus:outline-none focus:border-[var(--lux-accent)] text-[var(--lux-ink)] text-left"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--lux-ink-2)] mb-1.5">
                  التصنيف
                </label>
                <input
                  type="text"
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  placeholder="مثال: حماية وتخزين، إدارة، عيادة"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm lux-well border border-[var(--lux-border)] focus:outline-none focus:border-[var(--lux-accent)] text-[var(--lux-ink)]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[var(--lux-ink-2)] mb-1.5">
                  وصف مختصر (اختياري)
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="وصف بسيط لوظيفة النظام..."
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm lux-well border border-[var(--lux-border)] focus:outline-none focus:border-[var(--lux-accent)] text-[var(--lux-ink)] resize-none"
                />
              </div>

              {formError && (
                <p className="text-xs font-bold text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
                  {formError}
                </p>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  className="btn-lux-primary flex-1 py-2.5 rounded-xl text-sm font-bold cursor-pointer"
                >
                  {editingId ? 'حفظ التعديلات' : 'إضافة النظام'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-sm font-bold text-[var(--lux-ink-muted)] lux-well border border-[var(--lux-border)] cursor-pointer hover:text-[var(--lux-ink)]"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
