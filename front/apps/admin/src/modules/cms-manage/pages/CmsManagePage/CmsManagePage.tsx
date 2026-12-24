import React, { useCallback, useEffect, useState } from 'react';
import { Button, Badge, Modal, ConfirmModal, resolveMediaUrl } from '@toursales/ui';
import { Plus, Trash2, Edit3, PauseCircle, PlayCircle, AlertCircle, RefreshCw } from 'lucide-react';
import { DataTable } from '../../../../shared/components/DataTable/DataTable';
import { cmsManageApi } from '../../cmsManageApi';
import { BlogPost, FAQItem, Ad } from '@toursales/types';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { formatAzDate, getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './CmsManagePage.css';

type DeleteTarget =
  | { kind: 'blog'; id: string; label: string }
  | { kind: 'faq'; id: string; label: string }
  | { kind: 'ad'; id: string; label: string }
  | null;

export const CmsManagePage: React.FC = () => {
  const toast = useAdminToast();
  const [activeTab, setActiveTab] = useState<'blogs' | 'faqs' | 'banners'>('blogs');
  const [blogs, setBlogs] = useState<BlogPost[]>([]);
  const [faqs, setFaqs] = useState<FAQItem[]>([]);
  const [ads, setAds] = useState<Ad[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Blog Modal State
  const [blogModalOpen, setBlogModalOpen] = useState(false);
  const [editingBlog, setEditingBlog] = useState<BlogPost | null>(null);
  const [blogTitle, setBlogTitle] = useState('');
  const [blogAuthor, setBlogAuthor] = useState('');
  const [blogContent, setBlogContent] = useState('');
  const [blogCover, setBlogCover] = useState('');
  const [blogTags, setBlogTags] = useState('');
  const [savingBlog, setSavingBlog] = useState(false);

  // FAQ Modal State
  const [faqModalOpen, setFaqModalOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState<FAQItem | null>(null);
  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');
  const [faqCategory, setFaqCategory] = useState('');
  const [savingFaq, setSavingFaq] = useState(false);

  // Confirm Delete State
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [blogData, faqData, adData] = await Promise.all([
        cmsManageApi.getBlogs(),
        cmsManageApi.getFaqs(),
        cmsManageApi.getAds(),
      ]);
      setBlogs(blogData);
      setFaqs(faqData);
      setAds(adData);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'CMS məlumatları yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateBlog = () => {
    setEditingBlog(null);
    setBlogTitle('');
    setBlogAuthor('');
    setBlogContent('');
    setBlogCover('');
    setBlogTags('');
    setBlogModalOpen(true);
  };

  const openEditBlog = (blog: BlogPost) => {
    setEditingBlog(blog);
    setBlogTitle(blog.title || '');
    setBlogAuthor((blog as any).author || '');
    setBlogContent(blog.content || '');
    setBlogCover(blog.coverImage || '');
    setBlogTags((blog.tags || []).join(', '));
    setBlogModalOpen(true);
  };

  const handleSaveBlog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blogTitle.trim() || !blogContent.trim()) return;
    try {
      setSavingBlog(true);
      const payload = {
        title: blogTitle.trim(),
        author: blogAuthor.trim() || 'TOURSALES Redaksiya',
        content: blogContent.trim(),
        coverImage: blogCover.trim() || undefined,
        tags: blogTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      };
      if (editingBlog) {
        await cmsManageApi.updateBlog(editingBlog.id, payload);
        toast.success('Bloq məqaləsi yeniləndi.');
      } else {
        await cmsManageApi.createBlog(payload);
        toast.success('Yeni bloq məqaləsi yaradıldı.');
      }
      setBlogModalOpen(false);
      loadData();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Bloq saxlanılarkən xəta baş verdi.'));
    } finally {
      setSavingBlog(false);
    }
  };

  const openCreateFaq = () => {
    setEditingFaq(null);
    setFaqQuestion('');
    setFaqAnswer('');
    setFaqCategory('');
    setFaqModalOpen(true);
  };

  const openEditFaq = (faq: FAQItem) => {
    setEditingFaq(faq);
    setFaqQuestion(faq.question || '');
    setFaqAnswer(faq.answer || '');
    setFaqCategory(faq.category || '');
    setFaqModalOpen(true);
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!faqQuestion.trim() || !faqAnswer.trim()) return;
    try {
      setSavingFaq(true);
      const payload = {
        question: faqQuestion.trim(),
        answer: faqAnswer.trim(),
        category: faqCategory.trim() || undefined,
      };
      if (editingFaq) {
        await cmsManageApi.updateFaq(editingFaq.id, payload);
        toast.success('FAQ sualı yeniləndi.');
      } else {
        await cmsManageApi.createFaq(payload);
        toast.success('Yeni FAQ sualı əlavə edildi.');
      }
      setFaqModalOpen(false);
      loadData();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'FAQ saxlanılarkən xəta baş verdi.'));
    } finally {
      setSavingFaq(false);
    }
  };

  const handleToggleAdStatus = async (ad: Ad) => {
    try {
      const nextStatus = ad.isActive || String(ad.status).toLowerCase() === 'active' ? 'Paused' : 'Active';
      await cmsManageApi.toggleAdStatus(ad.id, nextStatus);
      toast.success(`Reklam statusu "${nextStatus}" olaraq yeniləndi.`);
      loadData();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Reklam statusu yenilənmədi.'));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      if (deleteTarget.kind === 'blog') {
        await cmsManageApi.deleteBlog(deleteTarget.id);
        toast.success('Bloq məqaləsi silindi.');
      } else if (deleteTarget.kind === 'faq') {
        await cmsManageApi.deleteFaq(deleteTarget.id);
        toast.success('FAQ sualı silindi.');
      } else {
        await cmsManageApi.deleteAd(deleteTarget.id);
        toast.success('Reklam silindi.');
      }
      setDeleteTarget(null);
      loadData();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Silinmə zamanı xəta baş verdi.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="cms-page">
      <div className="cms-header">
        <div>
          <h1>CMS & Məzmun İdarəsi</h1>
          <p>Müştəri portalında görünən bloq məqalələri, FAQ sualları və reklam bannerləri</p>
        </div>

        {activeTab === 'blogs' && (
          <Button variant="primary" onClick={openCreateBlog}>
            <Plus size={16} strokeWidth={1.75} />
            <span>Yeni Məqalə</span>
          </Button>
        )}
        {activeTab === 'faqs' && (
          <Button variant="primary" onClick={openCreateFaq}>
            <Plus size={16} strokeWidth={1.75} />
            <span>Yeni FAQ</span>
          </Button>
        )}
      </div>

      {error && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.875rem 1.25rem', borderRadius: 'var(--radius-lg)', backgroundColor: 'var(--error-50)', border: '1px solid var(--error-200)', color: 'var(--error-600)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertCircle size={18} strokeWidth={1.75} />
            {error}
          </span>
          <Button variant="secondary" size="sm" onClick={loadData}>
            <RefreshCw size={14} strokeWidth={1.75} />
            Yenidən cəhd et
          </Button>
        </div>
      )}

      <div className="cms-tabs">
        <button
          type="button"
          className={`cms-tab-btn ${activeTab === 'blogs' ? 'active' : ''}`}
          onClick={() => setActiveTab('blogs')}
        >
          Bloq Məqalələri ({blogs.length})
        </button>
        <button
          type="button"
          className={`cms-tab-btn ${activeTab === 'faqs' ? 'active' : ''}`}
          onClick={() => setActiveTab('faqs')}
        >
          Tez-tez Verilən Suallar ({faqs.length})
        </button>
        <button
          type="button"
          className={`cms-tab-btn ${activeTab === 'banners' ? 'active' : ''}`}
          onClick={() => setActiveTab('banners')}
        >
          Reklam & Vitrin Bannerləri ({ads.length})
        </button>
      </div>

      {activeTab === 'blogs' && (
        <DataTable
          data={blogs}
          isLoading={loading}
          searchPlaceholder="Məqalə başlığı ilə axtarın..."
          searchField={(b: BlogPost) => b.title}
          emptyMessage="Bloq məqaləsi tapılmadı."
          columns={[
            {
              header: 'Məqalə',
              accessor: (b: BlogPost) => (
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  {b.coverImage && (
                    <img
                      src={resolveMediaUrl(b.coverImage)}
                      alt={b.title}
                      style={{ width: '60px', height: '40px', objectFit: 'cover', borderRadius: '4px' }}
                    />
                  )}
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{b.title}</div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                      {(b as any).author || (b.slug ? `/${b.slug}` : '-')}
                    </div>
                  </div>
                </div>
              ),
            },
            {
              header: 'Teqlər',
              accessor: (b: BlogPost) => (
                <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                  {(b.tags || []).map((t: string, idx: number) => (
                    <Badge key={idx} variant="neutral" size="sm">{t}</Badge>
                  ))}
                </div>
              ),
            },
            {
              header: 'Dərc Tarixi',
              accessor: (b: BlogPost) => formatAzDate(b.publishedAt || (b as any).createdAt),
            },
            {
              header: 'Əməliyyat',
              accessor: (b: BlogPost) => (
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <Button variant="secondary" size="sm" onClick={() => openEditBlog(b)}>
                    <Edit3 size={14} strokeWidth={1.75} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget({ kind: 'blog', id: b.id, label: b.title })}
                    style={{ color: 'var(--error-600)' }}
                  >
                    <Trash2 size={14} strokeWidth={1.75} />
                  </Button>
                </div>
              ),
            },
          ]}
        />
      )}

      {activeTab === 'faqs' && (
        <DataTable
          data={faqs}
          isLoading={loading}
          searchPlaceholder="Sual mətni ilə axtarın..."
          searchField={(f: FAQItem) => `${f.question} ${f.category || ''}`}
          emptyMessage="FAQ sualı tapılmadı."
          columns={[
            {
              header: 'Kateqoriya',
              accessor: (f: FAQItem) => <Badge variant="primary">{f.category || 'Ümumi'}</Badge>,
            },
            {
              header: 'Sual & Cavab',
              accessor: (f: FAQItem) => (
                <div>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{f.question}</div>
                  <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>{f.answer}</div>
                </div>
              ),
            },
            {
              header: 'Əməliyyat',
              accessor: (f: FAQItem) => (
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <Button variant="secondary" size="sm" onClick={() => openEditFaq(f)}>
                    <Edit3 size={14} strokeWidth={1.75} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget({ kind: 'faq', id: f.id, label: f.question })}
                    style={{ color: 'var(--error-600)' }}
                  >
                    <Trash2 size={14} strokeWidth={1.75} />
                  </Button>
                </div>
              ),
            },
          ]}
        />
      )}

      {activeTab === 'banners' && (
        <DataTable
          data={ads}
          isLoading={loading}
          searchPlaceholder="Reklam adı ilə axtarın..."
          searchField={(bn: Ad) => bn.title}
          emptyMessage="Reklam banneri tapılmadı."
          columns={[
            {
              header: 'Banner Önizləmə',
              accessor: (bn: Ad) => (
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  {bn.imageUrl && (
                    <img
                      src={resolveMediaUrl(bn.imageUrl)}
                      alt={bn.title}
                      style={{ width: '80px', height: '45px', objectFit: 'cover', borderRadius: '4px' }}
                    />
                  )}
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{bn.title}</div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                      {bn.linkUrl || 'Keçid yoxdur'}
                    </div>
                  </div>
                </div>
              ),
            },
            {
              header: 'Mövqe',
              accessor: (bn: Ad) => (
                <Badge variant={bn.position === 'HERO' ? 'primary' : 'neutral'}>{bn.position || 'STANDARD'}</Badge>
              ),
            },
            {
              header: 'Baxış & Klik',
              accessor: (bn: Ad) => (
                <span>{bn.impressionsCount || 0} baxış / {bn.clicksCount || 0} klik</span>
              ),
            },
            {
              header: 'Status',
              accessor: (bn: Ad) => {
                const st = String(bn.status || '').toLowerCase();
                if (bn.isActive || st === 'active') {
                  return <Badge variant="success">Aktiv</Badge>;
                }
                if (st === 'pendingpayment') {
                  return <Badge variant="warning">Ödəniş Gözləyir</Badge>;
                }
                if (st === 'cancelled') {
                  return <Badge variant="error">Ləğv Edilib</Badge>;
                }
                if (st === 'expired') {
                  return <Badge variant="neutral">Müddəti Bitib</Badge>;
                }
                return <Badge variant="neutral">Dayandırılıb</Badge>;
              },
            },
            {
              header: 'Əməliyyat',
              accessor: (bn: Ad) => {
                const isActive = bn.isActive || String(bn.status || '').toLowerCase() === 'active';
                return (
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <Button variant="secondary" size="sm" onClick={() => handleToggleAdStatus(bn)}>
                      {isActive ? <PauseCircle size={14} strokeWidth={1.75} /> : <PlayCircle size={14} strokeWidth={1.75} />}
                      <span>{isActive ? 'Dayandır' : 'Aktiv Et'}</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget({ kind: 'ad', id: bn.id, label: bn.title })}
                      style={{ color: 'var(--error-600)' }}
                    >
                      <Trash2 size={14} strokeWidth={1.75} />
                    </Button>
                  </div>
                );
              },
            },
          ]}
        />
      )}

      {/* Blog Create/Edit Modal */}
      <Modal
        isOpen={blogModalOpen}
        onClose={() => !savingBlog && setBlogModalOpen(false)}
        title={editingBlog ? 'Bloq Məqaləsini Redaktə Et' : 'Yeni Bloq Məqaləsi'}
        size="lg"
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setBlogModalOpen(false)} disabled={savingBlog}>
              Ləğv et
            </Button>
            <Button variant="primary" type="submit" form="cms-blog-form" isLoading={savingBlog}>
              Yadda Saxla
            </Button>
          </>
        }
      >
        <form id="cms-blog-form" onSubmit={handleSaveBlog} className="cms-modal-form">
          <div className="cms-form-group">
            <label>Başlıq</label>
            <input
              type="text"
              className="cms-form-control"
              value={blogTitle}
              onChange={(e) => setBlogTitle(e.target.value)}
              required
            />
          </div>
          <div className="cms-form-group">
            <label>Müəllif</label>
            <input
              type="text"
              className="cms-form-control"
              placeholder="TOURSALES Redaksiya"
              value={blogAuthor}
              onChange={(e) => setBlogAuthor(e.target.value)}
            />
          </div>
          <div className="cms-form-group">
            <label>Örtük Şəkli URL (opsional)</label>
            <input
              type="url"
              className="cms-form-control"
              placeholder="https://..."
              value={blogCover}
              onChange={(e) => setBlogCover(e.target.value)}
            />
          </div>
          <div className="cms-form-group">
            <label>Teqlər (vergüllə ayırın)</label>
            <input
              type="text"
              className="cms-form-control"
              placeholder="Qarabağ, Şuşa, Səyahət"
              value={blogTags}
              onChange={(e) => setBlogTags(e.target.value)}
            />
          </div>
          <div className="cms-form-group">
            <label>Məqalə Mətni</label>
            <textarea
              rows={6}
              className="cms-form-control"
              value={blogContent}
              onChange={(e) => setBlogContent(e.target.value)}
              required
            />
          </div>
        </form>
      </Modal>

      {/* FAQ Create/Edit Modal */}
      <Modal
        isOpen={faqModalOpen}
        onClose={() => !savingFaq && setFaqModalOpen(false)}
        title={editingFaq ? 'FAQ Sualını Redaktə Et' : 'Yeni FAQ Sualı'}
        size="md"
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setFaqModalOpen(false)} disabled={savingFaq}>
              Ləğv et
            </Button>
            <Button variant="primary" type="submit" form="cms-faq-form" isLoading={savingFaq}>
              Yadda Saxla
            </Button>
          </>
        }
      >
        <form id="cms-faq-form" onSubmit={handleSaveFaq} className="cms-modal-form">
          <div className="cms-form-group">
            <label>Kateqoriya (opsional)</label>
            <input
              type="text"
              className="cms-form-control"
              placeholder="Ödəniş & Geri Qaytarma"
              value={faqCategory}
              onChange={(e) => setFaqCategory(e.target.value)}
            />
          </div>
          <div className="cms-form-group">
            <label>Sual</label>
            <input
              type="text"
              className="cms-form-control"
              value={faqQuestion}
              onChange={(e) => setFaqQuestion(e.target.value)}
              required
            />
          </div>
          <div className="cms-form-group">
            <label>Cavab</label>
            <textarea
              rows={4}
              className="cms-form-control"
              value={faqAnswer}
              onChange={(e) => setFaqAnswer(e.target.value)}
              required
            />
          </div>
        </form>
      </Modal>

      {/* Confirm Delete Modal */}
      <ConfirmModal
        isOpen={!!deleteTarget}
        title="Silinməni Təsdiqlə"
        message={`"${deleteTarget?.label || ''}" elementini silmək istədiyinizə əminsiniz?`}
        confirmText="Sil"
        cancelText="Ləğv et"
        variant="danger"
        isLoading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
