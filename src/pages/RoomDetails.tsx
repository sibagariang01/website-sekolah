import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { db, auth } from '../firebase';
import { collection, addDoc, onSnapshot, query, where, updateDoc, doc, deleteDoc, getDoc, getDocFromServer } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { Room, Item, ItemCondition, UserProfile } from '../types';
import { Plus, Trash2, Edit2, ArrowLeft, Package, X, AlertCircle, Info, Briefcase, FileDown, FileText, CheckCircle, XCircle, MessageSquare, Clock, HelpCircle } from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

// Add type definition for jspdf-autotable to avoid TS errors
declare module 'jspdf' {
  interface jsPDF {
    autoTable: (options: any) => jsPDF;
  }
}

export default function RoomDetails() {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const [room, setRoom] = useState<Room | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [supervisor, setSupervisor] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);

  // Modal States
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

  const [promptModal, setPromptModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    value: string;
    onConfirm: (val: string) => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    value: '',
    onConfirm: () => {}
  });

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

  // Form State
  const [itemName, setItemName] = useState('');
  const [merk, setMerk] = useState('');
  const [purchaseYear, setPurchaseYear] = useState(new Date().getFullYear());
  const [specification, setSpecification] = useState('');
  const [baik, setBaik] = useState(0);
  const [rusakRingan, setRusakRingan] = useState(0);
  const [rusakSedang, setRusakSedang] = useState(0);
  const [rusakBerat, setRusakBerat] = useState(0);

  // PDF Modal States
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [signatoryName, setSignatoryName] = useState('');
  const [signatoryNip, setSignatoryNip] = useState('');
  const [headmasterName, setHeadmasterName] = useState('');
  const [headmasterNip, setHeadmasterNip] = useState('');
  const [selectedRoomName, setSelectedRoomName] = useState('');
  const [allRooms, setAllRooms] = useState<Room[]>([]);

  useEffect(() => {
    if (!roomId) return;

    const fetchProfile = async () => {
      if (auth.currentUser) {
        const docSnap = await getDoc(doc(db, 'users', auth.currentUser.uid));
        if (docSnap.exists()) {
          setProfile(docSnap.data() as UserProfile);
        }
      }
    };

    const fetchRoom = async () => {
      const docSnap = await getDoc(doc(db, 'rooms', roomId));
      if (docSnap.exists()) {
        const roomData = { id: docSnap.id, ...docSnap.data() } as Room;
        setRoom(roomData);
        
        // Fetch supervisor info
        if (roomData.supervisorId) {
          const supSnap = await getDoc(doc(db, 'users', roomData.supervisorId));
          if (supSnap.exists()) {
            setSupervisor(supSnap.data() as UserProfile);
          }
        }
      } else {
        navigate('/');
      }
    };

    fetchProfile();
    fetchRoom();

    // Fetch all rooms for PDF selection
    const unsubscribeRooms = onSnapshot(collection(db, 'rooms'), (snapshot) => {
      setAllRooms(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Room)));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'rooms'));

    const q = auth.currentUser 
      ? query(collection(db, 'items'), where('roomId', '==', roomId))
      : query(collection(db, 'items'), where('roomId', '==', roomId), where('status', '==', 'approved'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setItems(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Item)));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `items/${roomId}`);
      setLoading(false);
    });

    return () => {
      unsubscribe();
      unsubscribeRooms();
    };
  }, [roomId, navigate]);

  const canManage = profile?.role === 'admin' || (profile?.role === 'supervisor' && room?.supervisorId === auth.currentUser?.uid);

  const handleSubmitItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName || !roomId) return;

    try {
      const itemData: any = {
        roomId,
        name: itemName,
        merk,
        purchaseYear: Number(purchaseYear),
        specification,
        baik: Number(baik),
        rusakRingan: Number(rusakRingan),
        rusakSedang: Number(rusakSedang),
        rusakBerat: Number(rusakBerat)
      };

      if (editingItem) {
        const itemRef = doc(db, 'items', editingItem.id);
        
        // If supervisor edits an item (approved or rejected), set it back to pending
        if (profile?.role === 'supervisor' && (editingItem.status === 'approved' || editingItem.status === 'rejected')) {
          itemData.status = 'pending';
          itemData.adminRemarks = '';
        }
        await updateDoc(itemRef, itemData);
      } else {
        // New items from supervisor are pending, from admin are approved
        itemData.status = profile?.role === 'admin' ? 'approved' : 'pending';
        await addDoc(collection(db, 'items'), itemData);
      }
      closeModal();
    } catch (error) {
      handleFirestoreError(error, editingItem ? OperationType.UPDATE : OperationType.CREATE, 'items');
    }
  };

  const handleDeleteItem = async (item: Item) => {
    if (profile?.role === 'supervisor' && item.status === 'approved') {
      setAlertModal({
        isOpen: true,
        title: 'Akses Ditolak',
        message: 'Supervisor tidak dapat menghapus barang yang sudah disetujui oleh Admin.',
        type: 'error'
      });
      return;
    }

    setConfirmModal({
      isOpen: true,
      title: 'Hapus Barang',
      message: `Apakah Anda yakin ingin menghapus "${item.name}"? Tindakan ini tidak dapat dibatalkan.`,
      type: 'danger',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'items', item.id));
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (error: any) {
          handleFirestoreError(error, OperationType.DELETE, `items/${item.id}`);
        }
      }
    });
  };

  const openModal = (item?: Item) => {
    if (item) {
      setEditingItem(item);
      setItemName(item.name);
      setMerk(item.merk || '');
      setPurchaseYear(item.purchaseYear);
      setSpecification(item.specification);
      setBaik(item.baik || 0);
      setRusakRingan(item.rusakRingan || 0);
      setRusakSedang(item.rusakSedang || 0);
      setRusakBerat(item.rusakBerat || 0);
    } else {
      setEditingItem(null);
      setItemName('');
      setMerk('');
      setPurchaseYear(new Date().getFullYear());
      setSpecification('');
      setBaik(0);
      setRusakRingan(0);
      setRusakSedang(0);
      setRusakBerat(0);
    }
    setIsItemModalOpen(true);
  };

  const closeModal = () => {
    setIsItemModalOpen(false);
    setEditingItem(null);
  };

  const downloadExcel = () => {
    if (!room) return;
    
    const data = items.map(item => ({
      'Nama Barang': item.name,
      'Merk': item.merk || '-',
      'Tahun Beli': item.purchaseYear,
      'Spesifikasi': item.specification || '-',
      'Baik': item.baik || 0,
      'Rusak Ringan': item.rusakRingan || 0,
      'Rusak Sedang': item.rusakSedang || 0,
      'Rusak Berat': item.rusakBerat || 0,
      'Total': (item.baik || 0) + (item.rusakRingan || 0) + (item.rusakSedang || 0) + (item.rusakBerat || 0)
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Inventaris');
    XLSX.writeFile(wb, `Inventaris_${room.name.replace(/\s+/g, '_')}.xlsx`);
  };

  const downloadPDF = () => {
    if (!room) return;

    const doc = new jsPDF();
    
    // Header
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('SMK Negeri 1 Sorkam', 105, 15, { align: 'center' });
    doc.setFontSize(12);
    doc.text('Daftar Aset Ruang', 105, 22, { align: 'center' });
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Nama Ruang: ${selectedRoomName || room.name}`, 14, 32);
    doc.text(`Tanggal Cetak: ${new Date().toLocaleDateString('id-ID')}`, 14, 38);

    const tableData = items.map(item => [
      item.name,
      item.merk || '-',
      item.purchaseYear,
      item.specification || '-',
      item.baik || 0,
      item.rusakRingan || 0,
      item.rusakSedang || 0,
      item.rusakBerat || 0,
      (item.baik || 0) + (item.rusakRingan || 0) + (item.rusakSedang || 0) + (item.rusakBerat || 0)
    ]);

    autoTable(doc, {
      startY: 44,
      head: [['Nama Barang', 'Merk', 'Thn Beli', 'Spek', 'Baik', 'RR', 'RS', 'RB', 'Total']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [37, 99, 235] }, // blue-600
      styles: { fontSize: 8 }
    });

    // Footer / Signature
    const finalY = (doc as any).lastAutoTable.finalY || 44;
    const pageWidth = doc.internal.pageSize.getWidth();
    
    const signatureY = finalY + 20;
    const leftSignatureX = 14;
    const rightSignatureX = pageWidth - 70;
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    
    // Right side signature (Waka Sarpras)
    doc.text(`Sorkam, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, rightSignatureX, signatureY);
    doc.text('Wakil Kepala Sekolah Sarana Prasarana', rightSignatureX, signatureY + 6);
    
    doc.setFont('helvetica', 'bold');
    doc.text(signatoryName || '..........................................', rightSignatureX, signatureY + 30);
    doc.setFont('helvetica', 'normal');
    doc.text(`NIP. ${signatoryNip || '..........................................'}`, rightSignatureX, signatureY + 36);

    // Left side signature (Kepala Sekolah)
    doc.text('Mengetahui,', leftSignatureX, signatureY);
    doc.text('Kepala Sekolah', leftSignatureX, signatureY + 6);
    
    doc.setFont('helvetica', 'bold');
    doc.text(headmasterName || '..........................................', leftSignatureX, signatureY + 30);
    doc.setFont('helvetica', 'normal');
    doc.text(`NIP. ${headmasterNip || '..........................................'}`, leftSignatureX, signatureY + 36);

    doc.save(`Inventaris_${(selectedRoomName || room.name).replace(/\s+/g, '_')}.pdf`);
    setIsPdfModalOpen(false);
  };

  const handleApproveItem = async (id: string) => {
    try {
      await updateDoc(doc(db, 'items', id), { 
        status: 'approved',
        adminRemarks: '' 
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `items/${id}`);
    }
  };

  const handleRejectItem = async (id: string, remarks: string) => {
    if (!remarks.trim()) {
      setAlertModal({
        isOpen: true,
        title: 'Peringatan',
        message: 'Mohon berikan alasan penolakan.',
        type: 'info'
      });
      return;
    }
    try {
      await updateDoc(doc(db, 'items', id), { 
        status: 'rejected',
        adminRemarks: remarks 
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `items/${id}`);
    }
  };

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-100 text-green-700 border border-green-200">
            <CheckCircle className="w-3 h-3" />
            DISETUJUI
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 border border-red-200">
            <XCircle className="w-3 h-3" />
            DITOLAK
          </span>
        );
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700 border border-amber-200">
            <Clock className="w-3 h-3" />
            MENUNGGU
          </span>
        );
      default:
        return null;
    }
  };
  const getConditionColor = (cond: ItemCondition) => {
    switch (cond) {
      case 'baik': return 'bg-green-100 text-green-700 border-green-200';
      case 'rusak ringan': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'rusak sedang': return 'bg-orange-100 text-orange-700 border-orange-200';
      case 'rusak berat': return 'bg-red-100 text-red-700 border-red-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-4">
          <Link 
            to="/inventaris" 
            className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
          >
            <ArrowLeft className="w-6 h-6" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{room?.name}</h1>
            <div className="flex items-center gap-2 text-gray-500 text-sm">
              <Package className="w-4 h-4" />
              <span>Inventaris Ruangan</span>
              {supervisor && (
                <>
                  <span className="mx-1">•</span>
                  <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full border ${supervisor.uid.startsWith('temp_') ? 'bg-amber-50 text-amber-700 border-amber-100' : 'bg-blue-50 text-blue-700 border-blue-100'}`}>
                    <Briefcase className="w-3 h-3" />
                    <span className="font-medium">
                      {supervisor.jabatan ? `${supervisor.jabatan}: ` : ''}
                      {supervisor.name} 
                      {supervisor.uid.startsWith('temp_') && ' (BELUM AKTIF)'}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <button
            onClick={downloadExcel}
            className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-3 py-2 rounded-lg transition-colors shadow-sm text-sm font-medium flex-1 sm:flex-none justify-center"
          >
            <FileDown className="w-4 h-4" />
            Excel
          </button>
          <button
            onClick={() => {
              setSelectedRoomName(room?.name || '');
              setIsPdfModalOpen(true);
            }}
            className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded-lg transition-colors shadow-sm text-sm font-medium flex-1 sm:flex-none justify-center"
          >
            <FileText className="w-4 h-4" />
            PDF
          </button>
          {canManage && (
            <button
              onClick={() => openModal()}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors shadow-sm flex-1 sm:flex-none justify-center"
            >
              <Plus className="w-5 h-5" />
              Tambah Barang
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider min-w-[150px]">Nama Barang/Merk</th>
                <th className="px-4 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-4 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Jumlah</th>
                <th className="px-4 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Tahun Beli</th>
                <th className="px-4 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Spesifikasi</th>
                <th className="px-4 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider text-center border-x border-gray-200" colSpan={4}>Kondisi</th>
                {canManage && <th className="px-4 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider text-right">Aksi</th>}
              </tr>
              <tr className="bg-gray-50/50 border-b border-gray-200 text-[10px] uppercase tracking-tighter font-bold text-gray-400">
                <th colSpan={5}></th>
                <th className="px-2 py-2 text-center border-l border-gray-200">Baik</th>
                <th className="px-2 py-2 text-center border-l border-gray-200">R. Ringan</th>
                <th className="px-2 py-2 text-center border-l border-gray-200">R. Sedang</th>
                <th className="px-2 py-2 text-center border-x border-gray-200">R. Berat</th>
                {canManage && <th></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 10 : 9} className="px-6 py-12 text-center text-gray-500 italic">
                    Belum ada barang di ruangan ini.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const totalQuantity = (item.baik || 0) + (item.rusakRingan || 0) + (item.rusakSedang || 0) + (item.rusakBerat || 0);
                  return (
                    <tr key={item.id} className="hover:bg-gray-50 transition-colors group">
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-blue-50 rounded text-blue-600 hidden sm:block">
                            <Package className="w-4 h-4" />
                          </div>
                          <div className="flex flex-col">
                            <span className="font-medium text-gray-900">{item.name}</span>
                            {item.merk && <span className="text-xs text-gray-500 italic">Merk: {item.merk}</span>}
                            {item.adminRemarks && (
                              <div className="flex items-center gap-1 text-[10px] text-red-600 mt-1 bg-red-50 px-1.5 py-0.5 rounded border border-red-100 w-fit">
                                <MessageSquare className="w-3 h-3" />
                                <span>Catatan: {item.adminRemarks}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        {getStatusBadge(item.status)}
                      </td>
                      <td className="px-4 py-4 text-gray-600 font-semibold">{totalQuantity}</td>
                      <td className="px-4 py-4 text-gray-600">{item.purchaseYear}</td>
                      <td className="px-4 py-4 text-gray-600 max-w-[150px] truncate" title={item.specification}>
                        {item.specification || '-'}
                      </td>
                      <td className="px-2 py-4 text-center border-l border-gray-100">
                        <span className={item.baik > 0 ? "text-green-600 font-bold" : "text-gray-300"}>{item.baik || 0}</span>
                      </td>
                      <td className="px-2 py-4 text-center border-l border-gray-100">
                        <span className={item.rusakRingan > 0 ? "text-yellow-600 font-bold" : "text-gray-300"}>{item.rusakRingan || 0}</span>
                      </td>
                      <td className="px-2 py-4 text-center border-l border-gray-100">
                        <span className={item.rusakSedang > 0 ? "text-orange-600 font-bold" : "text-gray-300"}>{item.rusakSedang || 0}</span>
                      </td>
                      <td className="px-2 py-4 text-center border-x border-gray-100">
                        <span className={item.rusakBerat > 0 ? "text-red-600 font-bold" : "text-gray-300"}>{item.rusakBerat || 0}</span>
                      </td>
                      {canManage && (
                        <td className="px-4 py-4 text-right">
                          <div className="flex justify-end gap-1 sm:gap-2">
                            {profile?.role === 'admin' && item.status === 'pending' && (
                              <>
                                <button
                                  onClick={() => handleApproveItem(item.id)}
                                  className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                                  title="Setujui"
                                >
                                  <CheckCircle className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => {
                                    setPromptModal({
                                      isOpen: true,
                                      title: 'Tolak Barang',
                                      message: 'Berikan alasan atau instruksi perbaikan untuk supervisor:',
                                      value: '',
                                      onConfirm: (remarks) => handleRejectItem(item.id, remarks)
                                    });
                                  }}
                                  className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                  title="Tolak"
                                >
                                  <XCircle className="w-4 h-4" />
                                </button>
                              </>
                            )}
                            {!(profile?.role === 'supervisor' && item.status === 'approved') && (
                              <button
                                onClick={() => openModal(item)}
                                className="p-2 text-blue-600 sm:text-gray-400 hover:text-blue-600 transition-colors bg-blue-50 sm:bg-transparent rounded-lg"
                                title="Edit"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                            )}
                            {!(profile?.role === 'supervisor' && item.status === 'approved') && (
                              <button
                                onClick={() => handleDeleteItem(item)}
                                className="p-2 text-red-600 sm:text-gray-400 hover:text-red-600 transition-colors bg-red-50 sm:bg-transparent rounded-lg"
                                title="Hapus"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden divide-y divide-gray-100">
          {items.length === 0 ? (
            <div className="px-6 py-12 text-center text-gray-500 italic">
              Belum ada barang di ruangan ini.
            </div>
          ) : (
            items.map((item) => {
              const totalQuantity = (item.baik || 0) + (item.rusakRingan || 0) + (item.rusakSedang || 0) + (item.rusakBerat || 0);
              return (
                <div key={item.id} className="p-4 space-y-4">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-blue-50 rounded text-blue-600">
                        <Package className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-gray-900">{item.name}</h3>
                          {getStatusBadge(item.status)}
                        </div>
                        {item.merk && <p className="text-xs text-gray-500 italic">Merk: {item.merk}</p>}
                        <p className="text-xs text-gray-500">Tahun: {item.purchaseYear}</p>
                        {item.adminRemarks && (
                          <div className="flex items-center gap-1 text-[10px] text-red-600 mt-1 bg-red-50 px-1.5 py-0.5 rounded border border-red-100 w-fit">
                            <MessageSquare className="w-3 h-3" />
                            <span>Catatan: {item.adminRemarks}</span>
                          </div>
                        )}
                      </div>
                    </div>
                    {canManage && (
                      <div className="flex gap-2">
                        {profile?.role === 'admin' && item.status === 'pending' && (
                          <>
                            <button
                              onClick={() => handleApproveItem(item.id)}
                              className="p-2 bg-green-50 text-green-600 rounded-lg"
                            >
                              <CheckCircle className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                setPromptModal({
                                  isOpen: true,
                                  title: 'Tolak Barang',
                                  message: 'Berikan alasan atau instruksi perbaikan untuk supervisor:',
                                  value: '',
                                  onConfirm: (remarks) => handleRejectItem(item.id, remarks)
                                });
                              }}
                              className="p-2 bg-red-50 text-red-600 rounded-lg"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        {!(profile?.role === 'supervisor' && item.status === 'approved') && (
                          <button
                            onClick={() => openModal(item)}
                            className="p-2 bg-blue-50 text-blue-600 rounded-lg"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        {!(profile?.role === 'supervisor' && item.status === 'approved') && (
                          <button
                            onClick={() => handleDeleteItem(item)}
                            className="p-2 bg-red-50 text-red-600 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-gray-50 p-2 rounded-lg border border-gray-100">
                      <p className="text-[10px] text-gray-500 uppercase font-bold">Total</p>
                      <p className="text-lg font-bold text-gray-900">{totalQuantity}</p>
                    </div>
                    <div className="bg-gray-50 p-2 rounded-lg border border-gray-100">
                      <p className="text-[10px] text-gray-500 uppercase font-bold">Spesifikasi</p>
                      <p className="text-xs text-gray-700 truncate">{item.specification || '-'}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    <div className="text-center">
                      <p className="text-[9px] text-green-600 font-bold uppercase">Baik</p>
                      <p className={`text-sm font-bold ${item.baik > 0 ? 'text-green-700' : 'text-gray-300'}`}>{item.baik || 0}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-[9px] text-yellow-600 font-bold uppercase">R. Ringan</p>
                      <p className={`text-sm font-bold ${item.rusakRingan > 0 ? 'text-yellow-700' : 'text-gray-300'}`}>{item.rusakRingan || 0}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-[9px] text-orange-600 font-bold uppercase">R. Sedang</p>
                      <p className={`text-sm font-bold ${item.rusakSedang > 0 ? 'text-orange-700' : 'text-gray-300'}`}>{item.rusakSedang || 0}</p>
                    </div>
                    <div className="text-center">
                      <p className="text-[9px] text-red-600 font-bold uppercase">R. Berat</p>
                      <p className={`text-sm font-bold ${item.rusakBerat > 0 ? 'text-red-700' : 'text-gray-300'}`}>{item.rusakBerat || 0}</p>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* PDF Modal */}
      {isPdfModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl flex flex-col max-h-[90vh] animate-in fade-in zoom-in duration-200">
            <div className="flex justify-between items-center p-6 border-b border-gray-100 bg-gray-50 rounded-t-2xl shrink-0">
              <h2 className="text-xl font-bold">Unduh PDF Inventaris</h2>
              <button onClick={() => setIsPdfModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-2 hover:bg-gray-200 rounded-full transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Nama Ruang</label>
                <select
                  value={selectedRoomName}
                  onChange={(e) => setSelectedRoomName(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                >
                  {allRooms.map(r => (
                    <option key={r.id} value={r.name}>{r.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Nama Penandatangan (Waka Sarpras)</label>
                <input
                  type="text"
                  value={signatoryName}
                  onChange={(e) => setSignatoryName(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  placeholder="Masukkan nama lengkap"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">NIP Penandatangan (Waka Sarpras)</label>
                <input
                  type="text"
                  value={signatoryNip}
                  onChange={(e) => setSignatoryNip(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  placeholder="Masukkan NIP"
                />
              </div>
              <div className="pt-2 border-t border-gray-100">
                <label className="block text-sm font-bold text-gray-700 mb-1">Nama Kepala Sekolah</label>
                <input
                  type="text"
                  value={headmasterName}
                  onChange={(e) => setHeadmasterName(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  placeholder="Masukkan nama Kepala Sekolah"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">NIP Kepala Sekolah</label>
                <input
                  type="text"
                  value={headmasterNip}
                  onChange={(e) => setHeadmasterNip(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  placeholder="Masukkan NIP Kepala Sekolah"
                />
              </div>
            </div>
            <div className="p-4 bg-gray-50 flex gap-3 rounded-b-2xl shrink-0">
              <button
                onClick={() => setIsPdfModalOpen(false)}
                className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-xl font-bold hover:bg-white transition-all"
              >
                Batal
              </button>
              <button
                onClick={downloadPDF}
                className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold shadow-lg shadow-red-100 transition-all active:scale-95"
              >
                Unduh PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Item Modal */}
      {isItemModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh] animate-in fade-in zoom-in duration-200">
            <div className="flex justify-between items-center p-6 border-b border-gray-100 bg-gray-50">
              <h2 className="text-xl font-bold">{editingItem ? 'Edit Barang' : 'Tambah Barang Baru'}</h2>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600 p-2 hover:bg-gray-200 rounded-full transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>
            <form onSubmit={handleSubmitItem} className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-sm font-bold text-gray-700 mb-1">Nama Barang</label>
                  <input
                    type="text"
                    required
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="Contoh: Meja Guru"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-bold text-gray-700 mb-1">Merk</label>
                  <input
                    type="text"
                    value={merk}
                    onChange={(e) => setMerk(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="Contoh: Olympic, Maspion, dll"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-bold text-gray-700 mb-1">Tahun Pembelian</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    required
                    value={purchaseYear}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '');
                      setPurchaseYear(val ? Number(val) : 0);
                    }}
                    className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="Contoh: 2024"
                  />
                </div>
                
                <div className="col-span-2 border-t border-gray-100 pt-4">
                  <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-2 mb-3">
                    <Info className="w-3 h-3" />
                    Jumlah Berdasarkan Kondisi
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-green-700 mb-1">Baik</label>
                      <input
                        type="number"
                        min="0"
                        value={baik}
                        onChange={(e) => setBaik(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-green-200 rounded-lg focus:ring-2 focus:ring-green-500 outline-none bg-green-50/30"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-yellow-700 mb-1">Rusak Ringan</label>
                      <input
                        type="number"
                        min="0"
                        value={rusakRingan}
                        onChange={(e) => setRusakRingan(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-yellow-200 rounded-lg focus:ring-2 focus:ring-yellow-500 outline-none bg-yellow-50/30"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-orange-700 mb-1">Rusak Sedang</label>
                      <input
                        type="number"
                        min="0"
                        value={rusakSedang}
                        onChange={(e) => setRusakSedang(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-orange-200 rounded-lg focus:ring-2 focus:ring-orange-500 outline-none bg-orange-50/30"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-red-700 mb-1">Rusak Berat</label>
                      <input
                        type="number"
                        min="0"
                        value={rusakBerat}
                        onChange={(e) => setRusakBerat(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-red-200 rounded-lg focus:ring-2 focus:ring-red-500 outline-none bg-red-50/30"
                      />
                    </div>
                  </div>
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-bold text-gray-700 mb-1">Spesifikasi</label>
                  <textarea
                    value={specification}
                    onChange={(e) => setSpecification(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none h-20 resize-none transition-all"
                    placeholder="Contoh: Kayu Jati, Ukuran 120x60cm"
                  />
                </div>
              </div>
              <div className="pt-4 flex gap-3 sticky bottom-0 bg-white pb-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="flex-1 px-4 py-3 border border-gray-300 text-gray-700 rounded-xl font-bold hover:bg-gray-50 transition-all"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 shadow-lg shadow-blue-100 transition-all active:scale-95"
                >
                  {editingItem ? 'Simpan Perubahan' : 'Tambah Barang'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[100] backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200">
            <div className="p-6 text-center">
              <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${
                confirmModal.type === 'danger' ? 'bg-red-100 text-red-600' : 
                confirmModal.type === 'warning' ? 'bg-amber-100 text-amber-600' : 
                'bg-blue-100 text-blue-600'
              }`}>
                {confirmModal.type === 'danger' ? <Trash2 className="w-8 h-8" /> : 
                 confirmModal.type === 'warning' ? <AlertCircle className="w-8 h-8" /> : 
                 <HelpCircle className="w-8 h-8" />}
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">{confirmModal.title}</h3>
              <p className="text-gray-600 text-sm leading-relaxed">{confirmModal.message}</p>
            </div>
            <div className="p-4 bg-gray-50 flex gap-3">
              <button
                onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-xl font-bold hover:bg-white transition-all"
              >
                Batal
              </button>
              <button
                onClick={confirmModal.onConfirm}
                className={`flex-1 px-4 py-2.5 text-white rounded-xl font-bold shadow-lg transition-all active:scale-95 ${
                  confirmModal.type === 'danger' ? 'bg-red-600 hover:bg-red-700 shadow-red-100' : 
                  confirmModal.type === 'warning' ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-100' : 
                  'bg-blue-600 hover:bg-blue-700 shadow-blue-100'
                }`}
              >
                Ya, Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Prompt Modal */}
      {promptModal.isOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[100] backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200">
            <div className="p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-2">{promptModal.title}</h3>
              <p className="text-gray-600 text-sm mb-4">{promptModal.message}</p>
              <textarea
                autoFocus
                value={promptModal.value}
                onChange={(e) => setPromptModal(prev => ({ ...prev, value: e.target.value }))}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none min-h-[100px] text-sm"
                placeholder="Ketik di sini..."
              />
            </div>
            <div className="p-4 bg-gray-50 flex gap-3">
              <button
                onClick={() => setPromptModal(prev => ({ ...prev, isOpen: false }))}
                className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-xl font-bold hover:bg-white transition-all"
              >
                Batal
              </button>
              <button
                onClick={() => {
                  promptModal.onConfirm(promptModal.value);
                  setPromptModal(prev => ({ ...prev, isOpen: false }));
                }}
                className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-lg shadow-blue-100 transition-all active:scale-95"
              >
                Kirim
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alert Modal */}
      {alertModal.isOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[110] backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200">
            <div className="p-6 text-center">
              <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${
                alertModal.type === 'error' ? 'bg-red-100 text-red-600' : 
                alertModal.type === 'success' ? 'bg-green-100 text-green-600' : 
                'bg-blue-100 text-blue-600'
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
