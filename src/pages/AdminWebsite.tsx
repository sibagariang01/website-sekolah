import React, { useState, useEffect } from 'react';
import { db, auth, storage } from '../firebase';
import { collection, addDoc, onSnapshot, query, where, updateDoc, doc, deleteDoc, orderBy, Timestamp, setDoc, getDoc, getDocs } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, uploadBytesResumable } from 'firebase/storage';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { SchoolProfile, Staff, Functionary, News, Article, GalleryPhoto, Complaint, ContactInfo, AppSettings, UserProfile } from '../types';
import { useLocation } from 'react-router-dom';
import { 
  Plus, Trash2, Edit2, X, Save, Image as ImageIcon, FileText, Users, 
  History, Newspaper, BookOpen, Camera, MessageSquare, CheckCircle, XCircle,
  Clock, AlertCircle, Calendar, User, Tag, Mail, Phone, MapPin, RefreshCw,
  Settings as SettingsIcon, Globe, Facebook, Instagram, Youtube, ShieldCheck,
  Info
} from 'lucide-react';

type WebsiteTab = 'profile' | 'staff' | 'functionaries' | 'news' | 'articles' | 'gallery' | 'complaints' | 'contact' | 'settings';

export default function AdminWebsite() {
  const location = useLocation();
  const [activeTab, setActiveTab] = useState<WebsiteTab>('profile');

  const [loading, setLoading] = useState(true);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  useEffect(() => {
    if (userProfile && userProfile.role === 'supervisor') {
      setActiveTab('complaints');
    }
  }, [userProfile]);

  // Data States
  const [profiles, setProfiles] = useState<SchoolProfile[]>([]);
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [functionaries, setFunctionaries] = useState<Functionary[]>([]);
  const [newsList, setNewsList] = useState<News[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [gallery, setGallery] = useState<GalleryPhoto[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [contactInfo, setContactInfo] = useState<ContactInfo[]>([]);
  const [appSettings, setAppSettings] = useState<AppSettings | null>(null);

  // Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [alertModal, setAlertModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: 'success' | 'error' | 'info';
  }>({
    isOpen: false,
    title: '',
    message: '',
    type: 'info'
  });
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    type: 'danger' | 'warning' | 'info';
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
    type: 'info'
  });

  useEffect(() => {
    const unsubscribes: (() => void)[] = [];

    // Fetch User Profile
    const fetchProfile = async () => {
      if (auth.currentUser) {
        const docSnap = await getDoc(doc(db, 'users', auth.currentUser.uid));
        if (docSnap.exists()) {
          const profile = docSnap.data() as UserProfile;
          setUserProfile(profile);
          
          // Handle initial tab from URL
          const params = new URLSearchParams(location.search);
          const tabParam = params.get('tab') as WebsiteTab;
          if (tabParam) {
            setActiveTab(tabParam);
          } else if (profile.role !== 'admin') {
            setActiveTab('complaints');
          }
        }
      }
    };
    fetchProfile();

    // Profile
    unsubscribes.push(onSnapshot(collection(db, 'school_profile'), (snap) => {
      setProfiles(snap.docs.map(d => ({ id: d.id, ...d.data() } as SchoolProfile)));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'school_profile')));

    // Staff
    unsubscribes.push(onSnapshot(query(collection(db, 'staff'), orderBy('order', 'asc')), (snap) => {
      setStaffList(snap.docs.map(d => ({ id: d.id, ...d.data() } as Staff)));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'staff')));

    // Functionaries
    unsubscribes.push(onSnapshot(query(collection(db, 'functionaries'), orderBy('order', 'asc')), (snap) => {
      setFunctionaries(snap.docs.map(d => ({ id: d.id, ...d.data() } as Functionary)));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'functionaries')));

    // News
    unsubscribes.push(onSnapshot(query(collection(db, 'news'), orderBy('date', 'desc')), (snap) => {
      setNewsList(snap.docs.map(d => ({ id: d.id, ...d.data() } as News)));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'news')));

    // Articles
    unsubscribes.push(onSnapshot(query(collection(db, 'articles'), orderBy('date', 'desc')), (snap) => {
      setArticles(snap.docs.map(d => ({ id: d.id, ...d.data() } as Article)));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'articles')));

    // Gallery
    unsubscribes.push(onSnapshot(query(collection(db, 'gallery'), orderBy('date', 'desc')), (snap) => {
      setGallery(snap.docs.map(d => ({ id: d.id, ...d.data() } as GalleryPhoto)));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'gallery')));

    // Complaints
    unsubscribes.push(onSnapshot(query(collection(db, 'complaints'), orderBy('date', 'desc')), (snap) => {
      setComplaints(snap.docs.map(d => ({ id: d.id, ...d.data() } as Complaint)));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'complaints')));

    // Contact Info
    unsubscribes.push(onSnapshot(collection(db, 'contact_info'), (snap) => {
      setContactInfo(snap.docs.map(d => ({ id: d.id, ...d.data() } as ContactInfo)));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'contact_info')));

    // Settings
    unsubscribes.push(onSnapshot(doc(db, 'settings', 'app_settings'), (snap) => {
      if (snap.exists()) {
        setAppSettings({ id: snap.id, ...snap.data() } as AppSettings);
      } else {
        // Initialize default settings if not exists
        setDoc(doc(db, 'settings', 'app_settings'), {
          complaintAccessRoles: ['admin']
        });
      }
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'settings');
      setLoading(false);
    }));

    return () => unsubscribes.forEach(unsub => unsub());
  }, []);

  const handleDelete = async (collectionName: string, id: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Hapus Data',
      message: 'Apakah Anda yakin ingin menghapus data ini? Tindakan ini tidak dapat dibatalkan.',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, collectionName, id));
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
          setAlertModal({
            isOpen: true,
            title: 'Berhasil',
            message: 'Data berhasil dihapus.',
            type: 'success'
          });
        } catch (error) {
          console.error('Error deleting document:', error);
          setAlertModal({
            isOpen: true,
            title: 'Gagal',
            message: 'Gagal menghapus data.',
            type: 'error'
          });
        }
      },
      type: 'danger'
    });
  };

  const handleStatusChange = async (id: string, status: 'new' | 'read' | 'replied') => {
    try {
      await updateDoc(doc(db, 'complaints', id), { status });
    } catch (error) {
      console.error('Error updating status:', error);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (userProfile && userProfile.role !== 'admin' && activeTab !== 'complaints') {
    return (
      <div className="p-12 text-center bg-white rounded-[3rem] border border-slate-100 shadow-xl max-w-2xl mx-auto">
        <div className="w-20 h-20 bg-amber-50 rounded-3xl flex items-center justify-center text-amber-600 mx-auto mb-6">
          <ShieldCheck className="w-10 h-10" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900 mb-4">Akses Terbatas</h2>
        <p className="text-slate-500 leading-relaxed mb-8">
          Akun Anda terdaftar sebagai <strong>{userProfile.jabatan || 'Supervisor'}</strong>. 
          Anda hanya memiliki izin untuk mengelola menu Pengaduan. 
          Silakan hubungi Admin Utama jika Anda membutuhkan akses penuh.
        </p>
        <button 
          onClick={() => setActiveTab('complaints')}
          className="px-8 py-4 bg-primary text-white rounded-2xl font-bold shadow-lg shadow-primary/20 hover:bg-primary-light transition-all"
        >
          Buka Menu Pengaduan
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-black text-slate-900">Manajemen Website</h1>
          <p className="text-slate-500 font-medium">Kelola konten publik SMK Negeri 1 Sorkam</p>
          {auth.currentUser && (
            <div className="flex items-center gap-2 mt-2">
              <div className="px-2 py-1 bg-primary/10 text-primary text-[10px] font-black rounded-md uppercase tracking-wider">
                {userProfile?.role}
              </div>
              <p className="text-[10px] text-slate-400 font-medium">
                {auth.currentUser.email}
              </p>
            </div>
          )}
        </div>
        {activeTab !== 'complaints' && activeTab !== 'settings' && (
          <button
            onClick={() => {
              setEditingItem(null);
              setIsModalOpen(true);
            }}
            className="flex items-center gap-2 bg-primary hover:bg-primary-light text-white px-6 py-3 rounded-2xl transition-all shadow-xl shadow-primary/20 font-bold"
          >
            <Plus className="w-5 h-5" />
            Tambah Data
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex overflow-x-auto pb-4 gap-3 no-scrollbar">
        {[
          { id: 'profile', label: 'Profil', icon: History, adminOnly: true },
          { id: 'staff', label: 'Guru & TU', icon: Users, adminOnly: true },
          { id: 'functionaries', label: 'Fungsionaris', icon: User, adminOnly: true },
          { id: 'news', label: 'Berita', icon: Newspaper, adminOnly: true },
          { id: 'articles', label: 'Karya Tulis', icon: BookOpen, adminOnly: true },
          { id: 'gallery', label: 'Galeri', icon: Camera, adminOnly: true },
          { id: 'contact', label: 'Kontak', icon: Mail, adminOnly: true },
          { id: 'complaints', label: 'Pengaduan', icon: MessageSquare, adminOnly: false },
          { id: 'settings', label: 'Pengaturan', icon: SettingsIcon, adminOnly: true },
        ].filter(tab => {
          if (userProfile?.role === 'admin') return true;
          if (tab.id === 'complaints') {
            return appSettings?.allowedSupervisorUids?.includes(userProfile?.uid || '');
          }
          return !tab.adminOnly;
        }).map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as WebsiteTab)}
            className={`flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-bold whitespace-nowrap transition-all ${
              activeTab === tab.id 
                ? 'bg-primary text-white shadow-xl shadow-primary/20' 
                : 'bg-white text-slate-500 hover:bg-slate-50 border border-slate-100'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content Area */}
      <div className="bg-white rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden">
        {activeTab === 'profile' && <ProfileList profiles={profiles} onEdit={(item: any) => { setEditingItem(item); setIsModalOpen(true); }} onDelete={(id: string) => handleDelete('school_profile', id)} onAdd={() => { setEditingItem(null); setIsModalOpen(true); }} />}
        {activeTab === 'staff' && <StaffList staff={staffList} onEdit={(item: any) => { setEditingItem(item); setIsModalOpen(true); }} onDelete={(id: string) => handleDelete('staff', id)} onAdd={() => { setEditingItem(null); setIsModalOpen(true); }} />}
        {activeTab === 'functionaries' && <FunctionaryList functionaries={functionaries} onEdit={(item: any) => { setEditingItem(item); setIsModalOpen(true); }} onDelete={(id: string) => handleDelete('functionaries', id)} onAdd={() => { setEditingItem(null); setIsModalOpen(true); }} />}
        {activeTab === 'news' && <NewsList news={newsList} onEdit={(item: any) => { setEditingItem(item); setIsModalOpen(true); }} onDelete={(id: string) => handleDelete('news', id)} onAdd={() => { setEditingItem(null); setIsModalOpen(true); }} />}
        {activeTab === 'articles' && <ArticleList articles={articles} onEdit={(item: any) => { setEditingItem(item); setIsModalOpen(true); }} onDelete={(id: string) => handleDelete('articles', id)} onAdd={() => { setEditingItem(null); setIsModalOpen(true); }} />}
        {activeTab === 'gallery' && <GalleryList gallery={gallery} onEdit={(item: any) => { setEditingItem(item); setIsModalOpen(true); }} onDelete={(id: string) => handleDelete('gallery', id)} onAdd={() => { setEditingItem(null); setIsModalOpen(true); }} />}
        {activeTab === 'contact' && <ContactList contacts={contactInfo} onEdit={(item: any) => { setEditingItem(item); setIsModalOpen(true); }} onDelete={(id: string) => handleDelete('contact_info', id)} onAdd={() => { setEditingItem(null); setIsModalOpen(true); }} />}
        {activeTab === 'complaints' && <ComplaintList complaints={complaints} onStatusChange={handleStatusChange} onDelete={(id: string) => handleDelete('complaints', id)} />}
        {activeTab === 'settings' && <SettingsView settings={appSettings} setAlertModal={setAlertModal} />}
      </div>

      {/* Form Modal */}
      {isModalOpen && (
        <WebsiteFormModal 
          tab={activeTab} 
          item={editingItem} 
          onClose={() => { setIsModalOpen(false); setEditingItem(null); }} 
          setAlertModal={setAlertModal}
        />
      )}

      {/* Confirm Modal */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[120] backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200">
            <div className="p-6 text-center">
              <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${
                confirmModal.type === 'danger' ? 'bg-red-100 text-red-600' : 
                confirmModal.type === 'warning' ? 'bg-amber-100 text-amber-600' : 
                'bg-primary/10 text-primary'
              }`}>
                {confirmModal.type === 'danger' ? <Trash2 className="w-8 h-8" /> : 
                 confirmModal.type === 'warning' ? <AlertCircle className="w-8 h-8" /> : 
                 <Info className="w-8 h-8" />}
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">{confirmModal.title}</h3>
              <p className="text-gray-600 text-sm leading-relaxed">{confirmModal.message}</p>
            </div>
            <div className="p-4 bg-gray-50 flex gap-3">
              <button
                onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-600 rounded-xl font-bold hover:bg-white transition-all"
              >
                Batal
              </button>
              <button
                onClick={confirmModal.onConfirm}
                className={`flex-1 px-4 py-2.5 text-white rounded-xl font-bold transition-all active:scale-95 ${
                  confirmModal.type === 'danger' ? 'bg-red-600 hover:bg-red-700 shadow-red-100' : 
                  confirmModal.type === 'warning' ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-100' : 
                  'bg-primary hover:bg-primary-light shadow-primary/20'
                } shadow-lg`}
              >
                Ya, Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alert Modal */}
      {alertModal.isOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[130] backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200">
            <div className="p-6 text-center">
              <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${
                alertModal.type === 'error' ? 'bg-red-100 text-red-600' : 
                alertModal.type === 'success' ? 'bg-green-100 text-green-600' : 
                'bg-primary/10 text-primary'
              }`}>
                {alertModal.type === 'error' ? <XCircle className="w-8 h-8" /> : 
                 alertModal.type === 'success' ? <CheckCircle className="w-8 h-8" /> : 
                 <Info className="w-8 h-8" />}
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">{alertModal.title}</h3>
              <p className="text-gray-600 text-sm leading-relaxed">{alertModal.message}</p>
            </div>
            <div className="p-4 bg-gray-50">
              <button
                onClick={() => setAlertModal(prev => ({ ...prev, isOpen: false }))}
                className="w-full px-4 py-2.5 bg-gray-900 text-white rounded-xl font-bold hover:bg-black transition-all active:scale-95"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// --- Sub-components for Lists ---
function InfoIcon({ className }: { className?: string }) {
  return <AlertCircle className={className} />;
}

function XCircleIcon({ className }: { className?: string }) {
  return <XCircle className={className} />;
}

function ProfileList({ profiles, onEdit, onDelete, onAdd }: any) {
  return (
    <div className="divide-y divide-gray-100">
      {profiles.map((p: SchoolProfile) => (
        <div key={p.id} className="p-6 flex justify-between items-start gap-4 hover:bg-gray-50 transition-colors">
          <div className="flex-1">
            <h3 className="font-bold text-slate-900 text-lg mb-1">{p.title}</h3>
            <span className="text-xs font-bold px-2 py-0.5 bg-primary/10 text-primary rounded-full uppercase">{p.type}</span>
            <p className="text-slate-500 text-sm mt-2 line-clamp-3">{p.content}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => onEdit(p)} className="p-2 text-primary hover:bg-primary/5 rounded-xl transition-all"><Edit2 className="w-5 h-5" /></button>
            <button onClick={() => onDelete(p.id)} className="p-2 text-red-600 hover:bg-red-50 rounded-xl transition-all"><Trash2 className="w-5 h-5" /></button>
          </div>
        </div>
      ))}
      {profiles.length === 0 && (
        <div className="p-12 text-center space-y-4">
          <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto text-gray-300">
            <History className="w-8 h-8" />
          </div>
          <p className="text-gray-400 italic">Belum ada data profil.</p>
          <button
            onClick={onAdd}
            className="inline-flex items-center gap-2 text-blue-600 font-bold hover:underline"
          >
            <Plus className="w-4 h-4" /> Tambah Profil Pertama
          </button>
        </div>
      )}
    </div>
  );
}

function StaffList({ staff, onEdit, onDelete, onAdd }: any) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 p-6">
      {staff.map((s: Staff) => (
        <div key={s.id} className="bg-gray-50 rounded-2xl p-4 border border-gray-100 flex items-center gap-4 relative group">
          <div className="w-16 h-16 rounded-xl bg-gray-200 overflow-hidden flex-shrink-0">
            {s.photoUrl ? (
              <img src={s.photoUrl} alt={s.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-gray-400"><User className="w-8 h-8" /></div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-gray-900 truncate">{s.name}</h3>
            <p className="text-xs text-gray-500 uppercase font-bold">{s.role} {s.subject ? `• ${s.subject}` : ''}</p>
            {s.nip && <p className="text-[10px] text-gray-400 mt-1 font-mono">NIP: {s.nip}</p>}
          </div>
          <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button onClick={() => onEdit(s)} className="p-1.5 text-primary hover:bg-primary/10 rounded-lg transition-all"><Edit2 className="w-4 h-4" /></button>
            <button onClick={() => onDelete(s.id)} className="p-1.5 text-red-600 hover:bg-red-100 rounded-lg transition-all"><Trash2 className="w-4 h-4" /></button>
          </div>
        </div>
      ))}
      {staff.length === 0 && (
        <div className="col-span-full p-12 text-center space-y-4">
          <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto text-gray-300">
            <Users className="w-8 h-8" />
          </div>
          <p className="text-gray-400 italic">Belum ada data guru/TU.</p>
          <button
            onClick={onAdd}
            className="inline-flex items-center gap-2 text-blue-600 font-bold hover:underline"
          >
            <Plus className="w-4 h-4" /> Tambah Guru/TU Pertama
          </button>
        </div>
      )}
    </div>
  );
}

function FunctionaryList({ functionaries, onEdit, onDelete, onAdd }: any) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 p-6">
      {functionaries.map((f: Functionary) => (
        <div key={f.id} className="bg-gray-50 rounded-2xl p-4 border border-gray-100 flex items-center gap-4 relative group">
          <div className="w-16 h-16 rounded-xl bg-gray-200 overflow-hidden flex-shrink-0">
            {f.photoUrl ? (
              <img src={f.photoUrl} alt={f.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-gray-400"><User className="w-8 h-8" /></div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-slate-900 truncate">{f.name}</h3>
            <p className="text-xs text-primary font-bold">{f.position}</p>
          </div>
          <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button onClick={() => onEdit(f)} className="p-1.5 text-primary hover:bg-primary/10 rounded-lg transition-all"><Edit2 className="w-4 h-4" /></button>
            <button onClick={() => onDelete(f.id)} className="p-1.5 text-red-600 hover:bg-red-100 rounded-lg transition-all"><Trash2 className="w-4 h-4" /></button>
          </div>
        </div>
      ))}
      {functionaries.length === 0 && (
        <div className="col-span-full p-12 text-center space-y-4">
          <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto text-gray-300">
            <User className="w-8 h-8" />
          </div>
          <p className="text-gray-400 italic">Belum ada data fungsionaris.</p>
          <button
            onClick={onAdd}
            className="inline-flex items-center gap-2 text-blue-600 font-bold hover:underline"
          >
            <Plus className="w-4 h-4" /> Tambah Fungsionaris Pertama
          </button>
        </div>
      )}
    </div>
  );
}

function NewsList({ news, onEdit, onDelete, onAdd }: any) {
  return (
    <div className="divide-y divide-gray-100">
      {news.map((n: News) => (
        <div key={n.id} className="p-6 flex gap-6 hover:bg-gray-50 transition-colors">
          <div className="w-32 h-24 bg-gray-200 rounded-2xl overflow-hidden flex-shrink-0">
            {n.imageUrl ? (
              <img src={n.imageUrl} alt={n.title} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-gray-400"><ImageIcon className="w-8 h-8" /></div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 text-[10px] font-bold text-gray-400 uppercase mb-1">
              <Calendar className="w-3 h-3" />
              {new Date(n.date).toLocaleDateString('id-ID')}
              {n.author && <span>• {n.author}</span>}
            </div>
            <h3 className="font-bold text-gray-900 text-lg mb-2 truncate">{n.title}</h3>
            <p className="text-gray-600 text-sm line-clamp-2">{n.content}</p>
          </div>
          <div className="flex flex-col gap-2">
            <button onClick={() => onEdit(n)} className="p-2 text-primary hover:bg-primary/5 rounded-xl transition-all"><Edit2 className="w-5 h-5" /></button>
            <button onClick={() => onDelete(n.id)} className="p-2 text-red-600 hover:bg-red-50 rounded-xl transition-all"><Trash2 className="w-5 h-5" /></button>
          </div>
        </div>
      ))}
      {news.length === 0 && (
        <div className="p-12 text-center space-y-4">
          <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto text-gray-300">
            <Newspaper className="w-8 h-8" />
          </div>
          <p className="text-gray-400 italic">Belum ada berita.</p>
          <button
            onClick={onAdd}
            className="inline-flex items-center gap-2 text-blue-600 font-bold hover:underline"
          >
            <Plus className="w-4 h-4" /> Buat Berita Pertama
          </button>
        </div>
      )}
    </div>
  );
}

function ArticleList({ articles, onEdit, onDelete, onAdd }: any) {
  return (
    <div className="divide-y divide-gray-100">
      {articles.map((a: Article) => (
        <div key={a.id} className="p-6 flex justify-between items-start gap-4 hover:bg-gray-50 transition-colors">
          <div className="flex-1">
            <div className="flex items-center gap-2 text-[10px] font-bold text-gray-400 uppercase mb-1">
              <User className="w-3 h-3" />
              {a.author}
              <span className="mx-1">•</span>
              <Calendar className="w-3 h-3" />
              {new Date(a.date).toLocaleDateString('id-ID')}
              {a.category && <span className="ml-2 bg-purple-50 text-purple-600 px-2 py-0.5 rounded-full">{a.category}</span>}
            </div>
            <h3 className="font-bold text-gray-900 text-lg mb-2">{a.title}</h3>
            <p className="text-gray-600 text-sm line-clamp-2">{a.content}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => onEdit(a)} className="p-2 text-primary hover:bg-primary/5 rounded-xl transition-all"><Edit2 className="w-5 h-5" /></button>
            <button onClick={() => onDelete(a.id)} className="p-2 text-red-600 hover:bg-red-50 rounded-xl transition-all"><Trash2 className="w-5 h-5" /></button>
          </div>
        </div>
      ))}
      {articles.length === 0 && (
        <div className="p-12 text-center space-y-4">
          <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto text-gray-300">
            <BookOpen className="w-8 h-8" />
          </div>
          <p className="text-gray-400 italic">Belum ada karya tulis.</p>
          <button
            onClick={onAdd}
            className="inline-flex items-center gap-2 text-blue-600 font-bold hover:underline"
          >
            <Plus className="w-4 h-4" /> Buat Karya Tulis Pertama
          </button>
        </div>
      )}
    </div>
  );
}

function GalleryList({ gallery, onEdit, onDelete, onAdd }: any) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 p-6">
      {gallery.map((p: GalleryPhoto) => (
        <div key={p.id} className="group relative aspect-square bg-gray-100 rounded-2xl overflow-hidden border border-gray-100">
          <img src={p.imageUrl} alt={p.title} className="w-full h-full object-cover transition-transform group-hover:scale-110" referrerPolicy="no-referrer" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-4 flex flex-col justify-end">
            <h4 className="text-white font-bold text-sm truncate">{p.title}</h4>
            <p className="text-white/70 text-[10px]">{new Date(p.date).toLocaleDateString('id-ID')}</p>
            <div className="flex gap-2 mt-2">
              <button onClick={() => onEdit(p)} className="flex-1 py-1.5 bg-white/20 hover:bg-white/30 backdrop-blur-md rounded-lg text-white text-[10px] font-bold transition-all">Edit</button>
              <button onClick={() => onDelete(p.id)} className="flex-1 py-1.5 bg-red-500/50 hover:bg-red-500/70 backdrop-blur-md rounded-lg text-white text-[10px] font-bold transition-all">Hapus</button>
            </div>
          </div>
        </div>
      ))}
      {gallery.length === 0 && (
        <div className="col-span-full p-12 text-center space-y-4">
          <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto text-gray-300">
            <Camera className="w-8 h-8" />
          </div>
          <p className="text-gray-400 italic">Belum ada foto kegiatan.</p>
          <button
            onClick={onAdd}
            className="inline-flex items-center gap-2 text-blue-600 font-bold hover:underline"
          >
            <Plus className="w-4 h-4" /> Tambah Foto Pertama
          </button>
        </div>
      )}
    </div>
  );
}

function ContactList({ contacts, onEdit, onDelete, onAdd }: any) {
  return (
    <div className="divide-y divide-gray-100">
      {contacts.map((c: ContactInfo) => (
        <div key={c.id} className="p-6 space-y-4 hover:bg-gray-50 transition-colors group">
          <div className="flex justify-between items-start">
            <div className="space-y-3 flex-1">
              <div className="flex items-center gap-3 text-gray-600">
                <MapPin className="w-5 h-5 text-blue-600" />
                <span className="text-sm">{c.address}</span>
              </div>
              <div className="flex items-center gap-3 text-gray-600">
                <Phone className="w-5 h-5 text-blue-600" />
                <span className="text-sm">{c.phone}</span>
              </div>
              <div className="flex items-center gap-3 text-gray-600">
                <Mail className="w-5 h-5 text-blue-600" />
                <span className="text-sm">{c.email}</span>
              </div>
              <div className="flex flex-wrap gap-4 pt-2">
                {c.facebook && <div className="flex items-center gap-2 text-xs text-gray-500"><Facebook className="w-4 h-4" /> Facebook</div>}
                {c.instagram && <div className="flex items-center gap-2 text-xs text-gray-500"><Instagram className="w-4 h-4" /> Instagram</div>}
                {c.youtube && <div className="flex items-center gap-2 text-xs text-gray-500"><Youtube className="w-4 h-4" /> Youtube</div>}
              </div>
            </div>
            <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
              <button onClick={() => onEdit(c)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-xl transition-all"><Edit2 className="w-5 h-5" /></button>
              <button onClick={() => onDelete(c.id)} className="p-2 text-red-600 hover:bg-red-50 rounded-xl transition-all"><Trash2 className="w-5 h-5" /></button>
            </div>
          </div>
        </div>
      ))}
      {contacts.length === 0 && (
        <div className="p-12 text-center space-y-4">
          <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto text-gray-300">
            <Mail className="w-8 h-8" />
          </div>
          <p className="text-gray-400 italic">Belum ada data kontak.</p>
          <button
            onClick={onAdd}
            className="inline-flex items-center gap-2 text-blue-600 font-bold hover:underline"
          >
            <Plus className="w-4 h-4" /> Tambah Kontak Pertama
          </button>
        </div>
      )}
    </div>
  );
}

function SettingsView({ settings, setAlertModal }: any) {
  const [saving, setSaving] = useState(false);
  const [accessRoles, setAccessRoles] = useState<string[]>(settings?.complaintAccessRoles || ['admin']);
  const [allowedUids, setAllowedUids] = useState<string[]>(settings?.allowedSupervisorUids || []);
  const [supervisors, setSupervisors] = useState<UserProfile[]>([]);

  useEffect(() => {
    if (settings) {
      setAccessRoles(settings.complaintAccessRoles);
      setAllowedUids(settings.allowedSupervisorUids || []);
    }
  }, [settings]);

  useEffect(() => {
    const fetchSupervisors = async () => {
      try {
        const q = query(collection(db, 'users'), where('role', '==', 'supervisor'));
        const snapshot = await getDocs(q);
        const list = snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile));
        setSupervisors(list);
      } catch (error) {
        console.error('Error fetching supervisors:', error);
      }
    };
    fetchSupervisors();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'app_settings'), {
        complaintAccessRoles: accessRoles,
        allowedSupervisorUids: allowedUids
      });
      setAlertModal({
        isOpen: true,
        title: 'Berhasil',
        message: 'Pengaturan berhasil disimpan.',
        type: 'success'
      });
    } catch (error) {
      console.error('Error saving settings:', error);
      setAlertModal({
        isOpen: true,
        title: 'Gagal',
        message: 'Gagal menyimpan pengaturan.',
        type: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleRole = (role: string) => {
    if (role === 'admin') return; // Admin always has access
    setAccessRoles(prev => 
      prev.includes(role) ? prev.filter(r => r !== role) : [...prev, role]
    );
  };

  const toggleUid = (uid: string) => {
    setAllowedUids(prev => 
      prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]
    );
  };

  return (
    <div className="p-8 space-y-8">
      <div className="space-y-4">
        <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-blue-600" />
          Akses Laporan Pengaduan
        </h3>
        <p className="text-sm text-gray-500">Tentukan siapa saja yang dapat melihat dan mengelola laporan pengaduan dari masyarakat.</p>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            onClick={() => toggleRole('admin')}
            disabled
            className="flex items-center justify-between p-4 bg-blue-50 border border-blue-200 rounded-2xl opacity-80 cursor-not-allowed"
          >
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-6 h-6 text-blue-600" />
              <div className="text-left">
                <p className="font-bold text-blue-900">Administrator</p>
                <p className="text-xs text-blue-700">Akses Penuh (Wajib)</p>
              </div>
            </div>
            <CheckCircle className="w-5 h-5 text-blue-600" />
          </button>

          <button
            onClick={() => toggleRole('supervisor')}
            className={`flex items-center justify-between p-4 border rounded-2xl transition-all ${
              accessRoles.includes('supervisor') 
                ? 'bg-blue-50 border-blue-200' 
                : 'bg-white border-gray-200 hover:bg-gray-50'
            }`}
          >
            <div className="flex items-center gap-3">
              <Users className="w-6 h-6 text-gray-400" />
              <div className="text-left">
                <p className={`font-bold ${accessRoles.includes('supervisor') ? 'text-blue-900' : 'text-gray-900'}`}>Supervisor</p>
                <p className="text-xs text-gray-500">Kepala Ruangan</p>
              </div>
            </div>
            {accessRoles.includes('supervisor') ? (
              <CheckCircle className="w-5 h-5 text-blue-600" />
            ) : (
              <div className="w-5 h-5 rounded-full border-2 border-gray-200" />
            )}
          </button>
        </div>
      </div>

      {accessRoles.includes('supervisor') && (
        <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
          <h4 className="text-sm font-bold text-gray-700">Pilih Supervisor Spesifik:</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {supervisors.map(s => (
              <button
                key={s.uid}
                onClick={() => toggleUid(s.uid)}
                className={`flex items-center gap-3 p-3 border rounded-xl transition-all text-left ${
                  allowedUids.includes(s.uid)
                    ? 'bg-blue-50 border-blue-200'
                    : 'bg-white border-gray-100 hover:bg-gray-50'
                }`}
              >
                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${allowedUids.includes(s.uid) ? 'bg-blue-100 text-blue-600' : 'bg-gray-100 text-gray-400'}`}>
                  <User className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-bold truncate ${allowedUids.includes(s.uid) ? 'text-blue-900' : 'text-gray-900'}`}>{s.name}</p>
                  <p className="text-[10px] text-gray-500 truncate">{s.jabatan || 'Supervisor'}</p>
                </div>
                {allowedUids.includes(s.uid) && <CheckCircle className="w-4 h-4 text-blue-600" />}
              </button>
            ))}
            {supervisors.length === 0 && <p className="text-xs text-gray-400 italic col-span-full">Tidak ada data supervisor.</p>}
          </div>
        </div>
      )}

      <div className="pt-6 border-t border-gray-100 flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-8 py-3 rounded-2xl font-bold transition-all shadow-lg shadow-blue-100 disabled:opacity-50"
        >
          {saving ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
          Simpan Pengaturan
        </button>
      </div>
    </div>
  );
}

function ComplaintList({ complaints, onStatusChange, onDelete }: any) {
  return (
    <div className="divide-y divide-gray-100">
      {complaints.map((c: Complaint) => (
        <div key={c.id} className={`p-6 hover:bg-gray-50 transition-colors ${c.status === 'new' ? 'bg-blue-50/30' : ''}`}>
          <div className="flex justify-between items-start mb-4">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${c.status === 'new' ? 'bg-blue-100 text-blue-600' : 'bg-gray-100 text-gray-400'}`}>
                <User className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-gray-900">{c.name}</h3>
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <Mail className="w-3 h-3" /> {c.email || 'Tanpa Email'}
                  <span className="mx-1">•</span>
                  <Calendar className="w-3 h-3" /> {new Date(c.date).toLocaleString('id-ID')}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <select 
                value={c.status} 
                onChange={(e) => onStatusChange(c.id, e.target.value as any)}
                className={`text-[10px] font-bold px-2 py-1 rounded-full border outline-none transition-all ${
                  c.status === 'new' ? 'bg-blue-100 text-blue-700 border-blue-200' :
                  c.status === 'read' ? 'bg-amber-100 text-amber-700 border-amber-200' :
                  'bg-green-100 text-green-700 border-green-200'
                }`}
              >
                <option value="new">BARU</option>
                <option value="read">DIBACA</option>
                <option value="replied">DIBALAS</option>
              </select>
              <button onClick={() => onDelete(c.id)} className="p-2 text-red-600 hover:bg-red-50 rounded-xl transition-all"><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-gray-100">
            <h4 className="font-bold text-sm text-gray-900 mb-2">{c.subject || 'Tanpa Subjek'}</h4>
            <p className="text-gray-600 text-sm whitespace-pre-wrap leading-relaxed">{c.message}</p>
          </div>
        </div>
      ))}
      {complaints.length === 0 && <div className="p-12 text-center text-gray-400 italic">Belum ada pengaduan.</div>}
    </div>
  );
}

// --- Form Modal ---

function WebsiteFormModal({ tab, item, onClose, setAlertModal }: any) {
  const [formData, setFormData] = useState<any>(item || {});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, field: string) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Basic validation
    if (file.size > 5 * 1024 * 1024) {
      setAlertModal({
        isOpen: true,
        title: 'File Terlalu Besar',
        message: 'Ukuran foto maksimal adalah 5MB.',
        type: 'error'
      });
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    
    try {
      console.log('Starting file upload...');
      console.log('Current user:', auth.currentUser?.uid, auth.currentUser?.email);
      
      if (!auth.currentUser) {
        throw new Error('Anda harus masuk log untuk mengunggah file.');
      }

      if (!storage) {
        throw new Error('Firebase Storage tidak terinisialisasi. Periksa konfigurasi Firebase Anda.');
      }

      console.log('File name:', file.name);
      console.log('File size:', file.size);
      
      const storageRef = ref(storage, `uploads/${Date.now()}_${file.name}`);
      console.log('Storage ref created:', storageRef.fullPath);
      
      // Use uploadBytesResumable for progress, but with better error handling
      const uploadTask = uploadBytesResumable(storageRef, file);

      return new Promise((resolve, reject) => {
        uploadTask.on('state_changed', 
          (snapshot) => {
            const progress = snapshot.totalBytes > 0 
              ? (snapshot.bytesTransferred / snapshot.totalBytes) * 100 
              : 0;
            setUploadProgress(progress);
            console.log(`Upload progress: ${progress.toFixed(2)}% (${snapshot.bytesTransferred}/${snapshot.totalBytes})`);
            console.log('Snapshot state:', snapshot.state);
          }, 
          (error) => {
            console.error('Upload task error details:', {
              code: error.code,
              message: error.message,
              name: error.name,
              serverResponse: error.serverResponse
            });
            setUploading(false);
            setUploadProgress(null);
            
            let errorMessage = 'Gagal mengunggah foto.';
            if (error.code === 'storage/unauthorized') {
              errorMessage = 'Izin ditolak. Pastikan Anda sudah login dan memiliki akses.';
            } else if (error.code === 'storage/quota-exceeded') {
              errorMessage = 'Kapasitas penyimpanan (quota) telah habis.';
            } else if (error.code === 'storage/retry-limit-exceeded') {
              errorMessage = 'Gagal mengunggah setelah beberapa kali percobaan. Periksa koneksi Anda.';
            }
            
            setAlertModal({
              isOpen: true,
              title: 'Gagal Unggah',
              message: `${errorMessage} (Kode: ${error.code})`,
              type: 'error'
            });
            reject(error);
          }, 
          async () => {
            try {
              console.log('Upload task finished successfully, getting URL...');
              const url = await getDownloadURL(uploadTask.snapshot.ref);
              console.log('Upload complete, URL:', url);
              setFormData((prev: any) => ({ ...prev, [field]: url }));
              setUploading(false);
              setUploadProgress(null);
              resolve(url);
            } catch (urlError: any) {
              console.error('Error getting download URL:', urlError);
              setUploading(false);
              setUploadProgress(null);
              reject(urlError);
            }
          }
        );
      });
    } catch (error: any) {
      console.error('Full upload error object:', error);
      console.error('Upload error code:', error.code);
      console.error('Upload error message:', error.message);
      setUploading(false);
      setUploadProgress(null);
      
      let errorMessage = 'Gagal mengunggah foto. Pastikan koneksi internet stabil.';
      if (error.code === 'storage/unauthorized') {
        errorMessage = 'Gagal: Izin ditolak. Anda mungkin tidak memiliki akses untuk mengunggah ke folder ini.';
      } else if (error.code === 'storage/canceled') {
        errorMessage = 'Unggahan dibatalkan.';
      } else if (error.code === 'storage/unknown') {
        errorMessage = 'Terjadi kesalahan tidak dikenal saat mengunggah.';
      }
      
      setAlertModal({
        isOpen: true,
        title: 'Gagal Unggah',
        message: `${errorMessage} (Kode: ${error.code || 'unknown'})`,
        type: 'error'
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    const collectionMap: any = {
      profile: 'school_profile',
      staff: 'staff',
      functionaries: 'functionaries',
      news: 'news',
      articles: 'articles',
      gallery: 'gallery',
      contact: 'contact_info',
    };

    const collectionName = collectionMap[tab];
    
    try {
      console.log('Submitting data for tab:', tab);
      console.log('Collection name:', collectionName);
      console.log('Form data:', JSON.stringify(formData, null, 2));
      console.log('Current user:', auth.currentUser?.uid);
      
      const data = { ...formData };
      
      // Add timestamps/dates if new
      if (!item) {
        if (tab === 'news' || tab === 'articles' || tab === 'gallery') {
          data.date = new Date().toISOString();
        }
        if (tab === 'profile') {
          data.updatedAt = new Date().toISOString();
        }
        if (tab === 'staff' || tab === 'functionaries') {
          data.order = Number(data.order) || 99; // Default order
        }
      } else {
        if (tab === 'profile') {
          data.updatedAt = new Date().toISOString();
        }
        if (tab === 'staff' || tab === 'functionaries') {
          data.order = Number(data.order) || 0;
        }
      }

      if (item) {
        await updateDoc(doc(db, collectionName, item.id), data);
      } else {
        await addDoc(collection(db, collectionName), data);
      }
      
      setAlertModal({
        isOpen: true,
        title: 'Berhasil',
        message: 'Data berhasil disimpan.',
        type: 'success'
      });
      onClose();
    } catch (error: any) {
      console.error('Error saving document:', error);
      console.error('Error code:', error.code);
      console.error('Error message:', error.message);
      
      let errorMessage = 'Gagal menyimpan data ke database.';
      if (error.code === 'permission-denied') {
        errorMessage = 'Izin ditolak. Anda mungkin tidak memiliki hak akses sebagai Admin untuk mengubah data ini.';
      } else if (error.code === 'unavailable') {
        errorMessage = 'Layanan database tidak tersedia. Periksa koneksi internet Anda.';
      }
      
      setAlertModal({
        isOpen: true,
        title: 'Gagal Menyimpan',
        message: `${errorMessage} (Kode: ${error.code || 'unknown'})`,
        type: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleChange = (e: any) => {
    const { name, value, type } = e.target;
    setFormData((prev: any) => ({ 
      ...prev, 
      [name]: type === 'number' ? Number(value) : value 
    }));
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
      <div className="bg-white rounded-[2.5rem] max-w-2xl w-full max-h-[90vh] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 duration-200">
        <div className="p-6 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xl font-black text-slate-900">
            {item ? 'Edit' : 'Tambah'} {
              tab === 'profile' ? 'Profil' : 
              tab === 'staff' ? 'Guru/TU' : 
              tab === 'functionaries' ? 'Fungsionaris' : 
              tab === 'news' ? 'Berita' : 
              tab === 'articles' ? 'Karya Tulis' : 
              tab === 'gallery' ? 'Galeri' :
              'Kontak'
            }
          </h2>
          <button onClick={onClose} className="p-2 hover:bg-slate-200 rounded-full transition-colors"><X className="w-6 h-6 text-slate-400" /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-8 overflow-y-auto space-y-6 flex-1">
          {tab === 'profile' && (
            <>
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Judul</label>
                <input type="text" name="title" required value={formData.title || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" placeholder="Contoh: Sejarah Sekolah" />
              </div>
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Tipe</label>
                <select name="type" required value={formData.type || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all">
                  <option value="">Pilih Tipe</option>
                  <option value="history">Sejarah</option>
                  <option value="vision_mission">Visi & Misi</option>
                  <option value="profile">Profil Umum</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Konten</label>
                <textarea name="content" required value={formData.content || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none h-48 resize-none transition-all" placeholder="Masukkan isi profil..." />
              </div>
            </>
          )}

          {tab === 'staff' && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Nama Lengkap</label>
                  <input type="text" name="name" required value={formData.name || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">NIP</label>
                  <input type="text" name="nip" value={formData.nip || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" placeholder="Opsional" />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Peran</label>
                  <select name="role" required value={formData.role || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all">
                    <option value="">Pilih Peran</option>
                    <option value="guru">Guru</option>
                    <option value="tu">Tata Usaha (TU)</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Mata Pelajaran / Bidang</label>
                  <input type="text" name="subject" value={formData.subject || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" placeholder="Contoh: Matematika" />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Foto Guru/TU</label>
                  <div className="space-y-3">
                    {!formData.photoUrl ? (
                      <div className="relative">
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={(e) => handleFileUpload(e, 'photoUrl')}
                          className="hidden" 
                          id="staff-photo-upload"
                        />
                        <label 
                          htmlFor="staff-photo-upload"
                          className={`flex flex-col items-center justify-center gap-3 w-full py-8 bg-primary/5 border-2 border-dashed border-primary/20 rounded-3xl cursor-pointer hover:border-primary hover:bg-primary/10 transition-all ${uploading ? 'opacity-50 pointer-events-none' : ''}`}
                        >
                          <div className="w-12 h-12 bg-white rounded-2xl shadow-sm flex items-center justify-center text-primary">
                            {uploading ? <RefreshCw className="w-6 h-6 animate-spin" /> : <Camera className="w-6 h-6" />}
                          </div>
                          <div className="text-center">
                            <p className="text-sm font-black text-primary">{uploading ? 'Sedang Mengunggah...' : 'Klik untuk Unggah Foto'}</p>
                            <p className="text-[10px] text-slate-400 font-bold mt-1">Format: JPG, PNG (Maks. 5MB)</p>
                            {uploading && uploadProgress !== null && (
                              <div className="mt-3 w-48 mx-auto h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div 
                                  className="h-full academic-gradient transition-all duration-300" 
                                  style={{ width: `${uploadProgress}%` }}
                                />
                              </div>
                            )}
                          </div>
                        </label>
                      </div>
                    ) : (
                      <div className="relative group rounded-3xl overflow-hidden border-4 border-white shadow-xl bg-slate-50 aspect-square w-32">
                        <img src={formData.photoUrl} alt="Preview" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                          <button 
                            type="button"
                            onClick={() => setFormData((prev: any) => ({ ...prev, photoUrl: '' }))}
                            className="p-3 bg-red-500 text-white rounded-2xl hover:bg-red-600 transition-all shadow-lg"
                            title="Hapus Foto"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                          <label 
                            htmlFor="staff-photo-upload"
                            className="p-3 bg-white text-primary rounded-2xl hover:bg-slate-50 transition-all shadow-lg cursor-pointer"
                            title="Ganti Foto"
                          >
                            <RefreshCw className="w-5 h-5" />
                          </label>
                          <input 
                            type="file" 
                            accept="image/*" 
                            onChange={(e) => handleFileUpload(e, 'photoUrl')}
                            className="hidden" 
                            id="staff-photo-upload"
                          />
                        </div>
                      </div>
                    )}
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <Globe className="h-4 w-4 text-gray-400" />
                      </div>
                      <input 
                        type="url" 
                        name="photoUrl" 
                        value={formData.photoUrl || ''} 
                        onChange={handleChange} 
                        className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm focus:ring-2 focus:ring-blue-500 outline-none" 
                        placeholder="Atau tempel URL foto di sini..." 
                      />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Urutan</label>
                  <input type="number" name="order" value={formData.order || 0} onChange={handleChange} className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
              </div>
            </>
          )}

          {tab === 'functionaries' && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Nama Lengkap</label>
                  <input type="text" name="name" required value={formData.name || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Jabatan</label>
                  <input type="text" name="position" required value={formData.position || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" placeholder="Contoh: Kepala Sekolah" />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Foto Fungsionaris</label>
                  <div className="space-y-3">
                    {!formData.photoUrl ? (
                      <div className="relative">
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={(e) => handleFileUpload(e, 'photoUrl')}
                          className="hidden" 
                          id="func-photo-upload"
                        />
                        <label 
                          htmlFor="func-photo-upload"
                          className={`flex flex-col items-center justify-center gap-3 w-full py-8 bg-primary/5 border-2 border-dashed border-primary/20 rounded-3xl cursor-pointer hover:border-primary hover:bg-primary/10 transition-all ${uploading ? 'opacity-50 pointer-events-none' : ''}`}
                        >
                          <div className="w-12 h-12 bg-white rounded-2xl shadow-sm flex items-center justify-center text-primary">
                            {uploading ? <RefreshCw className="w-6 h-6 animate-spin" /> : <Camera className="w-6 h-6" />}
                          </div>
                          <div className="text-center">
                            <p className="text-sm font-black text-primary">{uploading ? 'Sedang Mengunggah...' : 'Klik untuk Unggah Foto'}</p>
                            <p className="text-[10px] text-slate-400 font-bold mt-1">Format: JPG, PNG (Maks. 5MB)</p>
                            {uploading && uploadProgress !== null && (
                              <div className="mt-3 w-48 mx-auto h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div 
                                  className="h-full academic-gradient transition-all duration-300" 
                                  style={{ width: `${uploadProgress}%` }}
                                />
                              </div>
                            )}
                          </div>
                        </label>
                      </div>
                    ) : (
                      <div className="relative group rounded-3xl overflow-hidden border-4 border-white shadow-xl bg-slate-50 aspect-square w-32">
                        <img src={formData.photoUrl} alt="Preview" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                          <button 
                            type="button"
                            onClick={() => setFormData((prev: any) => ({ ...prev, photoUrl: '' }))}
                            className="p-3 bg-red-500 text-white rounded-2xl hover:bg-red-600 transition-all shadow-lg"
                            title="Hapus Foto"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                          <label 
                            htmlFor="func-photo-upload"
                            className="p-3 bg-white text-primary rounded-2xl hover:bg-slate-50 transition-all shadow-lg cursor-pointer"
                            title="Ganti Foto"
                          >
                            <RefreshCw className="w-5 h-5" />
                          </label>
                          <input 
                            type="file" 
                            accept="image/*" 
                            onChange={(e) => handleFileUpload(e, 'photoUrl')}
                            className="hidden" 
                            id="func-photo-upload"
                          />
                        </div>
                      </div>
                    )}
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <Globe className="h-4 w-4 text-slate-400" />
                      </div>
                      <input 
                        type="url" 
                        name="photoUrl" 
                        value={formData.photoUrl || ''} 
                        onChange={handleChange} 
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" 
                        placeholder="Atau tempel URL foto di sini..." 
                      />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">Urutan</label>
                  <input type="number" name="order" value={formData.order || 0} onChange={handleChange} className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none" />
                </div>
              </div>
            </>
          )}

          {tab === 'news' && (
            <>
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Judul Berita</label>
                <input type="text" name="title" required value={formData.title || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" />
              </div>
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Gambar Berita</label>
                <div className="space-y-3">
                  {!formData.imageUrl ? (
                    <div className="relative">
                      <input 
                        type="file" 
                        accept="image/*" 
                        onChange={(e) => handleFileUpload(e, 'imageUrl')}
                        className="hidden" 
                        id="news-image-upload"
                      />
                      <label 
                        htmlFor="news-image-upload"
                        className={`flex flex-col items-center justify-center gap-3 w-full py-8 bg-primary/5 border-2 border-dashed border-primary/20 rounded-3xl cursor-pointer hover:border-primary hover:bg-primary/10 transition-all ${uploading ? 'opacity-50 pointer-events-none' : ''}`}
                      >
                        <div className="w-12 h-12 bg-white rounded-2xl shadow-sm flex items-center justify-center text-primary">
                          {uploading ? <RefreshCw className="w-6 h-6 animate-spin" /> : <ImageIcon className="w-6 h-6" />}
                        </div>
                        <div className="text-center">
                          <p className="text-sm font-black text-primary">{uploading ? 'Sedang Mengunggah...' : 'Klik untuk Unggah Gambar'}</p>
                          <p className="text-[10px] text-slate-400 font-bold mt-1">Format: JPG, PNG (Maks. 5MB)</p>
                          {uploading && uploadProgress !== null && (
                            <div className="mt-3 w-48 mx-auto h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div 
                                className="h-full academic-gradient transition-all duration-300" 
                                style={{ width: `${uploadProgress}%` }}
                              />
                            </div>
                          )}
                        </div>
                      </label>
                    </div>
                  ) : (
                    <div className="relative group rounded-3xl overflow-hidden border-4 border-white shadow-xl bg-slate-50 aspect-video">
                      <img src={formData.imageUrl} alt="Preview" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                        <button 
                          type="button"
                          onClick={() => setFormData((prev: any) => ({ ...prev, imageUrl: '' }))}
                          className="p-3 bg-red-500 text-white rounded-2xl hover:bg-red-600 transition-all shadow-lg"
                          title="Hapus Gambar"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                        <label 
                          htmlFor="news-image-upload"
                          className="p-3 bg-white text-primary rounded-2xl hover:bg-slate-50 transition-all shadow-lg cursor-pointer"
                          title="Ganti Gambar"
                        >
                          <RefreshCw className="w-5 h-5" />
                        </label>
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={(e) => handleFileUpload(e, 'imageUrl')}
                          className="hidden" 
                          id="news-image-upload"
                        />
                      </div>
                    </div>
                  )}
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Globe className="h-4 w-4 text-slate-400" />
                    </div>
                    <input 
                      type="url" 
                      name="imageUrl" 
                      value={formData.imageUrl || ''} 
                      onChange={handleChange} 
                      className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" 
                      placeholder="Atau tempel URL gambar di sini..." 
                    />
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Penulis</label>
                <input type="text" name="author" value={formData.author || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" />
              </div>
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Isi Berita</label>
                <textarea name="content" required value={formData.content || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none h-48 resize-none transition-all" />
              </div>
            </>
          )}

          {tab === 'articles' && (
            <>
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Judul Karya Tulis</label>
                <input type="text" name="title" required value={formData.title || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Penulis</label>
                  <input type="text" name="author" required value={formData.author || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Kategori</label>
                  <input type="text" name="category" value={formData.category || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" placeholder="Contoh: Opini, Cerpen" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Isi Tulisan</label>
                <textarea name="content" required value={formData.content || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none h-64 resize-none transition-all" />
              </div>
            </>
          )}

          {tab === 'gallery' && (
            <>
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Judul Foto</label>
                <input type="text" name="title" required value={formData.title || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" />
              </div>
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Foto Kegiatan</label>
                <div className="space-y-3">
                  {!formData.imageUrl ? (
                    <div className="relative">
                      <input 
                        type="file" 
                        accept="image/*" 
                        onChange={(e) => handleFileUpload(e, 'imageUrl')}
                        className="hidden" 
                        id="gallery-image-upload"
                      />
                      <label 
                        htmlFor="gallery-image-upload"
                        className={`flex flex-col items-center justify-center gap-3 w-full py-8 bg-primary/5 border-2 border-dashed border-primary/20 rounded-3xl cursor-pointer hover:border-primary hover:bg-primary/10 transition-all ${uploading ? 'opacity-50 pointer-events-none' : ''}`}
                      >
                        <div className="w-12 h-12 bg-white rounded-2xl shadow-sm flex items-center justify-center text-primary">
                          {uploading ? <RefreshCw className="w-6 h-6 animate-spin" /> : <Camera className="w-6 h-6" />}
                        </div>
                        <div className="text-center">
                          <p className="text-sm font-black text-primary">{uploading ? 'Sedang Mengunggah...' : 'Klik untuk Unggah Foto'}</p>
                          <p className="text-[10px] text-slate-400 font-bold mt-1">Format: JPG, PNG (Maks. 5MB)</p>
                          {uploading && uploadProgress !== null && (
                            <div className="mt-3 w-48 mx-auto h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div 
                                className="h-full academic-gradient transition-all duration-300" 
                                style={{ width: `${uploadProgress}%` }}
                              />
                            </div>
                          )}
                        </div>
                      </label>
                    </div>
                  ) : (
                    <div className="relative group rounded-3xl overflow-hidden border-4 border-white shadow-xl bg-slate-50 aspect-video">
                      <img src={formData.imageUrl} alt="Preview" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                        <button 
                          type="button"
                          onClick={() => setFormData((prev: any) => ({ ...prev, imageUrl: '' }))}
                          className="p-3 bg-red-500 text-white rounded-2xl hover:bg-red-600 transition-all shadow-lg"
                          title="Hapus Foto"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                        <label 
                          htmlFor="gallery-image-upload"
                          className="p-3 bg-white text-primary rounded-2xl hover:bg-slate-50 transition-all shadow-lg cursor-pointer"
                          title="Ganti Foto"
                        >
                          <RefreshCw className="w-5 h-5" />
                        </label>
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={(e) => handleFileUpload(e, 'imageUrl')}
                          className="hidden" 
                          id="gallery-image-upload"
                        />
                      </div>
                    </div>
                  )}
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Globe className="h-4 w-4 text-slate-400" />
                    </div>
                    <input 
                      type="url" 
                      name="imageUrl" 
                      required 
                      value={formData.imageUrl || ''} 
                      onChange={handleChange} 
                      className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" 
                      placeholder="Atau tempel URL foto di sini..." 
                    />
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Deskripsi Singkat</label>
                <textarea name="description" value={formData.description || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none h-24 resize-none transition-all" />
              </div>
            </>
          )}

          {tab === 'contact' && (
            <>
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Alamat Lengkap</label>
                <textarea name="address" required value={formData.address || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none h-24 resize-none transition-all" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Nomor Telepon</label>
                  <input type="text" name="phone" required value={formData.phone || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Email Sekolah</label>
                  <input type="email" name="email" required value={formData.email || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">URL Google Maps (Embed)</label>
                <input type="url" name="mapsUrl" value={formData.mapsUrl || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" placeholder="https://www.google.com/maps/embed?..." />
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Facebook</label>
                  <input type="url" name="facebook" value={formData.facebook || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Instagram</label>
                  <input type="url" name="instagram" value={formData.instagram || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-2">YouTube</label>
                  <input type="url" name="youtube" value={formData.youtube || ''} onChange={handleChange} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" />
                </div>
              </div>
            </>
          )}

          <div className="pt-6 flex gap-3 sticky bottom-0 bg-white pb-2">
            <button type="button" onClick={onClose} className="flex-1 py-4 bg-slate-100 hover:bg-slate-200 text-slate-900 font-black rounded-2xl transition-all">Batal</button>
            <button type="submit" disabled={saving} className="flex-1 py-4 academic-gradient text-white font-black rounded-2xl shadow-xl shadow-primary/20 transition-all disabled:opacity-50 flex items-center justify-center gap-2">
              {saving ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
              {item ? 'Simpan Perubahan' : 'Tambah Data'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
