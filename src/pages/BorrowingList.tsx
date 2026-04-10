import React, { useState, useEffect } from 'react';
import { db, auth } from '../firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { 
  collection, 
  onSnapshot, 
  query, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  getDoc,
  getDocs,
  orderBy,
  where
} from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { Borrowing, Item, Room, UserProfile } from '../types';
import { generateBorrowingProof } from '../lib/pdfUtils';
import { 
  ClipboardList, 
  Plus, 
  Search, 
  Calendar, 
  User, 
  Info, 
  CheckCircle2, 
  Clock, 
  Trash2, 
  Edit2, 
  X,
  AlertCircle,
  ArrowRight,
  FileDown,
  FileText,
  Share2,
  Copy,
  PenTool,
  ExternalLink,
  CheckCircle,
  XCircle
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

// Add type definition for jspdf-autotable to avoid TS errors
declare module 'jspdf' {
  interface jsPDF {
    autoTable: (options: any) => jsPDF;
  }
}

export default function BorrowingList() {
  const [borrowings, setBorrowings] = useState<Borrowing[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBorrowing, setEditingBorrowing] = useState<Borrowing | null>(null);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [signerName, setSignerName] = useState('');
  const [signerNip, setSignerNip] = useState('');
  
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
  const [selectedItemId, setSelectedItemId] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemMerk, setItemMerk] = useState('');
  const [borrowDate, setBorrowDate] = useState(new Date().toISOString().split('T')[0]);
  const [purpose, setPurpose] = useState('');
  const [borrowerName, setBorrowerName] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [status, setStatus] = useState<'belum' | 'sudah'>('belum');
  const [error, setError] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const docRef = doc(db, 'users', user.uid);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            setProfile(docSnap.data() as UserProfile);
          } else {
            // Fallback: check if they are the admin email
            const userEmail = user.email?.toLowerCase();
            if (userEmail === 'josraisibagariang01@gmail.com' || userEmail === 'josrai@smkn1sorkam.sch.id') {
              setProfile({
                uid: user.uid,
                email: user.email || '',
                name: user.displayName || 'Admin',
                role: 'admin'
              });
            }
          }
        } catch (err) {
          console.error('Error fetching profile:', err);
        }
      } else {
        setProfile(null);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'borrowings'), orderBy('borrowDate', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setBorrowings(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Borrowing)));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'borrowings');
      setLoading(false);
    });

    const unsubscribeItems = onSnapshot(collection(db, 'items'), (snapshot) => {
      setItems(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Item)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'items');
    });

    const unsubscribeRooms = onSnapshot(collection(db, 'rooms'), (snapshot) => {
      setRooms(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Room)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'rooms');
    });

    return () => {
      unsubscribe();
      unsubscribeItems();
      unsubscribeRooms();
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!itemName.trim()) {
      setError('Silakan isi nama barang.');
      return;
    }

    if (!selectedRoomId) {
      setError('Silakan pilih ruangan asal barang.');
      return;
    }

    const borrowingData = {
      itemId: selectedItemId || null,
      itemName: itemName.trim(),
      itemMerk: itemMerk.trim(),
      roomId: selectedRoomId,
      borrowDate,
      purpose,
      borrowerName,
      returnDate: returnDate || null,
      remarks: remarks || '',
      status,
    };

    try {
      if (editingBorrowing) {
        await updateDoc(doc(db, 'borrowings', editingBorrowing.id), borrowingData);
      } else {
        await addDoc(collection(db, 'borrowings'), borrowingData);
      }
      setIsModalOpen(false);
      resetForm();
    } catch (err: any) {
      console.error('Error saving borrowing:', err);
      setError('Gagal menyimpan data: ' + err.message);
    }
  };

  const resetForm = () => {
    setEditingBorrowing(null);
    setSelectedItemId('');
    setSelectedRoomId('');
    setItemName('');
    setItemMerk('');
    setBorrowDate(new Date().toISOString().split('T')[0]);
    setPurpose('');
    setBorrowerName('');
    setReturnDate('');
    setRemarks('');
    setStatus('belum');
    setError('');
  };

  const openEditModal = (b: Borrowing) => {
    setEditingBorrowing(b);
    setSelectedItemId(b.itemId || '');
    setSelectedRoomId(b.roomId);
    setItemName(b.itemName);
    setItemMerk(b.itemMerk || '');
    setBorrowDate(b.borrowDate);
    setPurpose(b.purpose);
    setBorrowerName(b.borrowerName);
    setReturnDate(b.returnDate || '');
    setRemarks(b.remarks || '');
    setStatus(b.status || 'belum');
    setIsModalOpen(true);
  };

  const handleMarkAsReturned = async (b: Borrowing) => {
    const today = new Date().toISOString().split('T')[0];
    try {
      await updateDoc(doc(db, 'borrowings', b.id), {
        status: 'sudah',
        returnDate: today
      });
    } catch (err: any) {
      console.error('Error marking as returned:', err);
      alert('Gagal memperbarui status: ' + err.message);
    }
  };

  const handleDelete = (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Hapus Peminjaman',
      message: 'Apakah Anda yakin ingin menghapus data peminjaman ini? Tindakan ini tidak dapat dibatalkan.',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'borrowings', id));
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
          setAlertModal({
            isOpen: true,
            title: 'Berhasil',
            message: 'Data peminjaman berhasil dihapus.',
            type: 'success'
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `borrowings/${id}`);
        }
      },
      type: 'danger'
    });
  };

  const handleEditSignature = (id: string, type: 'borrow' | 'return') => {
    setConfirmModal({
      isOpen: true,
      title: 'Edit Tandatangan',
      message: `Apakah Anda yakin ingin menghapus tandatangan ${type === 'borrow' ? 'peminjaman' : 'pengembalian'} ini? Peminjam harus menandatangani ulang menggunakan link yang sama.`,
      onConfirm: async () => {
        try {
          const field = type === 'borrow' ? 'borrowSignature' : 'returnSignature';
          await updateDoc(doc(db, 'borrowings', id), {
            [field]: null
          });
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
          setAlertModal({
            isOpen: true,
            title: 'Berhasil',
            message: 'Tandatangan berhasil dihapus. Silakan minta peminjam untuk menandatangani ulang.',
            type: 'success'
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `borrowings/${id}`);
        }
      },
      type: 'warning'
    });
  };

  const downloadExcel = () => {
    const data = borrowings.map(b => ({
      'Nama Barang': b.itemName,
      'Merk': b.itemMerk || '-',
      'Peminjam': b.borrowerName,
      'Tanggal Pinjam': b.borrowDate,
      'Keperluan': b.purpose,
      'Tanggal Kembali': b.returnDate || '-',
      'Status': b.status === 'sudah' ? 'Sudah Dikembalikan' : 'Belum Dikembalikan',
      'Keterangan': b.remarks || '-'
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Peminjaman');
    XLSX.writeFile(wb, `Daftar_Peminjaman_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const downloadPDF = () => {
    const doc = new jsPDF('l', 'mm', 'a4'); // Use landscape for more space
    const title = 'Daftar Peminjam Inventaris SMK Negeri 1 Sorkam';
    
    // Center title
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const titleWidth = doc.getTextWidth(title);
    doc.text(title, (pageWidth - titleWidth) / 2, 15);

    const tableData = filteredBorrowings.map((b, index) => [
      index + 1,
      b.itemMerk ? `${b.itemName} / ${b.itemMerk}` : b.itemName,
      b.borrowerName,
      b.borrowDate,
      b.purpose,
      b.returnDate || '-',
      '', // Placeholder for borrow signature
      '', // Placeholder for return signature
      b.status === 'sudah' ? 'Sudah' : 'Belum',
      b.remarks || '-'
    ]);

    autoTable(doc, {
      startY: 25,
      head: [['No', 'Nama Barang/Merk', 'Peminjam', 'Tgl Pinjam', 'Keperluan', 'Tgl Kembali', 'TTD Pinjam', 'TTD Kembali', 'Status', 'Ket']],
      body: tableData,
      theme: 'grid',
      headStyles: { 
        fillColor: [37, 99, 235], 
        halign: 'center',
        fontSize: 9,
        fontStyle: 'bold'
      },
      styles: { 
        fontSize: 8, 
        cellPadding: 2, 
        minCellHeight: 15, 
        valign: 'middle' 
      },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 40 },
        2: { cellWidth: 35 },
        3: { cellWidth: 25, halign: 'center' },
        4: { cellWidth: 40 },
        5: { cellWidth: 25, halign: 'center' },
        6: { cellWidth: 30 }, // TTD Pinjam
        7: { cellWidth: 30 }, // TTD Kembali
        8: { cellWidth: 20, halign: 'center' },
        9: { cellWidth: 25 }
      },
      didDrawCell: (data: any) => {
        if (data.section === 'body') {
          const borrowing = filteredBorrowings[data.row.index];
          // Column 6 is TTD Pinjam (index 6)
          if (data.column.index === 6 && borrowing.borrowSignature) {
            try {
              const x = data.cell.x + 2;
              const y = data.cell.y + 2;
              doc.addImage(borrowing.borrowSignature, 'PNG', x, y, 26, 11);
            } catch (e) {
              console.error('Error adding borrow signature to PDF:', e);
            }
          }
          // Column 7 is TTD Kembali (index 7)
          if (data.column.index === 7 && borrowing.returnSignature) {
            try {
              const x = data.cell.x + 2;
              const y = data.cell.y + 2;
              doc.addImage(borrowing.returnSignature, 'PNG', x, y, 26, 11);
            } catch (e) {
              console.error('Error adding return signature to PDF:', e);
            }
          }
        }
      }
    });

    const finalY = (doc as any).lastAutoTable.finalY || 30;
    
    // Check if we need a new page for signature
    let currentY = finalY + 15;
    if (currentY + 40 > pageHeight) {
      doc.addPage();
      currentY = 20;
    }

    const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const now = new Date();
    const dateStr = `Sorkam, ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}`;

    // Signature block at bottom right
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    const sigX = pageWidth - 80;
    doc.text(dateStr, sigX, currentY);
    doc.text('Wakil Kepala Sekolah Sarana Prasarana', sigX, currentY + 5);
    
    doc.setFont('helvetica', 'bold');
    doc.text(signerName || '..........................................', sigX, currentY + 30);
    doc.setFont('helvetica', 'normal');
    doc.text(`NIP. ${signerNip || '..........................................'}`, sigX, currentY + 35);

    // Date of printing at bottom left (of the last page)
    doc.setFontSize(8);
    doc.text(`Tanggal Cetak: ${now.toLocaleDateString('id-ID')}`, 14, pageHeight - 10);

    doc.save(`Daftar_Peminjaman_SMKN1Sorkam_${now.toISOString().split('T')[0]}.pdf`);
    setIsPdfModalOpen(false);
  };

  const copySignatureLink = (id: string, type: 'borrow' | 'return') => {
    const baseUrl = window.location.origin;
    const link = `${baseUrl}/signature/${id}/${type}`;
    navigator.clipboard.writeText(link);
    setAlertModal({
      isOpen: true,
      title: 'Berhasil',
      message: `Link tanda tangan ${type === 'borrow' ? 'peminjaman' : 'pengembalian'} berhasil disalin!`,
      type: 'success'
    });
  };

  const filteredBorrowings = borrowings.filter(b => 
    b.itemName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    b.borrowerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    b.purpose.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <ClipboardList className="w-7 h-7 text-blue-600" />
            Daftar Peminjam Inventaris
          </h1>
          <p className="text-gray-500 text-sm">Catatan peminjaman barang inventaris sekolah</p>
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
            onClick={() => setIsPdfModalOpen(true)}
            className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded-lg transition-colors shadow-sm text-sm font-medium flex-1 sm:flex-none justify-center"
          >
            <FileText className="w-4 h-4" />
            PDF
          </button>
          {auth.currentUser && (
            <button
              onClick={() => { resetForm(); setIsModalOpen(true); }}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl transition-all shadow-lg shadow-blue-100 font-bold text-sm flex-1 sm:flex-none justify-center"
            >
              <Plus className="w-5 h-5" />
              Tambah Peminjaman
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100 bg-gray-50/50">
          <div className="relative max-w-md">
            <Search className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari barang, peminjam, atau keperluan..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 text-gray-600 text-xs uppercase tracking-wider font-bold">
                <th className="px-6 py-4">Nama Barang/Merk</th>
                <th className="px-6 py-4">Peminjam</th>
                <th className="px-6 py-4">Tgl Pinjam</th>
                <th className="px-6 py-4">Keperluan</th>
                <th className="px-6 py-4">Tgl Kembali</th>
                <th className="px-6 py-4">Tanda Tangan</th>
                <th className="px-6 py-4">Keterangan</th>
                {auth.currentUser && <th className="px-6 py-4 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredBorrowings.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-gray-400 italic">
                    Belum ada data peminjaman yang ditemukan.
                  </td>
                </tr>
              ) : (
                filteredBorrowings.map((b) => (
                  <tr key={b.id} className="hover:bg-gray-50/50 transition-colors group">
                    <td className="px-6 py-4">
                      <div className="font-bold text-gray-900">
                        {b.itemName}
                        {b.itemMerk && <span className="text-gray-500 font-normal italic ml-1">/ {b.itemMerk}</span>}
                      </div>
                      <div className="text-[10px] text-gray-400 font-mono">
                        {rooms.find(r => r.id === b.roomId)?.name || 'Ruangan tidak dikenal'}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4 text-gray-400" />
                        <span className="text-sm font-medium text-gray-700">{b.borrowerName}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <Calendar className="w-4 h-4 text-gray-400" />
                        {b.borrowDate}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-sm text-gray-600 line-clamp-1 max-w-[150px]" title={b.purpose}>
                        {b.purpose}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      {b.returnDate ? (
                        <div className="flex items-center gap-2 text-sm text-green-600 font-medium">
                          <CheckCircle2 className="w-4 h-4" />
                          {b.returnDate}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-sm text-amber-600 font-medium">
                          <Clock className="w-4 h-4" />
                          Belum Kembali
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-2 min-w-[120px]">
                        <div className="flex flex-col gap-1">
                          <span className="text-[9px] font-bold text-gray-400 uppercase">Pinjam:</span>
                          {b.borrowSignature ? (
                            <div className="flex items-center gap-1">
                              <div className="border border-gray-200 rounded p-1 bg-white w-20 h-10 flex items-center justify-center overflow-hidden">
                                <img src={b.borrowSignature} alt="TTD Pinjam" className="max-w-full max-h-full object-contain" />
                              </div>
                              {(profile?.role === 'admin' || auth.currentUser?.email?.toLowerCase() === 'josraisibagariang01@gmail.com') && (
                                <button 
                                  onClick={() => handleEditSignature(b.id, 'borrow')}
                                  className="px-3 py-1.5 bg-red-600 text-white rounded-xl flex items-center gap-1.5 shadow-lg hover:bg-red-700 transition-all active:scale-95 border-2 border-white animate-pulse"
                                  title="Edit / Hapus TTD Pinjam"
                                >
                                  <Trash2 className="w-4 h-4" />
                                  <span className="text-[11px] font-black uppercase tracking-tighter">Reset TTD</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="flex gap-1">
                              <button 
                                onClick={() => copySignatureLink(b.id, 'borrow')}
                                className="p-1 text-blue-600 hover:bg-blue-50 rounded border border-blue-100"
                                title="Salin Link TTD Pinjam"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              <a 
                                href={`/signature/${b.id}/borrow`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1 text-green-600 hover:bg-green-50 rounded border border-green-100"
                                title="Buka Halaman TTD"
                              >
                                <PenTool className="w-3 h-3" />
                              </a>
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col gap-1">
                          <span className="text-[9px] font-bold text-gray-400 uppercase">Kembali:</span>
                          {b.returnSignature ? (
                            <div className="flex items-center gap-1">
                              <div className="border border-gray-200 rounded p-1 bg-white w-20 h-10 flex items-center justify-center overflow-hidden">
                                <img src={b.returnSignature} alt="TTD Kembali" className="max-w-full max-h-full object-contain" />
                              </div>
                              {(profile?.role === 'admin' || auth.currentUser?.email?.toLowerCase() === 'josraisibagariang01@gmail.com') && (
                                <button 
                                  onClick={() => handleEditSignature(b.id, 'return')}
                                  className="px-3 py-1.5 bg-red-600 text-white rounded-xl flex items-center gap-1.5 shadow-lg hover:bg-red-700 transition-all active:scale-95 border-2 border-white animate-pulse"
                                  title="Edit / Hapus TTD Kembali"
                                >
                                  <Trash2 className="w-4 h-4" />
                                  <span className="text-[11px] font-black uppercase tracking-tighter">Reset TTD</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="flex gap-1">
                              <button 
                                onClick={() => copySignatureLink(b.id, 'return')}
                                className="p-1 text-blue-600 hover:bg-blue-50 rounded border border-blue-100"
                                title="Salin Link TTD Kembali"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              <a 
                                href={`/signature/${b.id}/return`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1 text-green-600 hover:bg-green-50 rounded border border-green-100"
                                title="Buka Halaman TTD"
                              >
                                <PenTool className="w-3 h-3" />
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {b.status === 'sudah' ? (
                        <span className="px-2 py-1 bg-green-100 text-green-700 text-[10px] font-bold rounded-full uppercase tracking-wider">
                          Sudah Dikembalikan
                        </span>
                      ) : (
                        <button
                          onClick={() => handleMarkAsReturned(b)}
                          className="px-2 py-1 bg-amber-100 text-amber-700 hover:bg-amber-200 text-[10px] font-bold rounded-full uppercase tracking-wider transition-colors"
                          title="Klik untuk tandai sudah dikembalikan"
                        >
                          Belum Dikembalikan
                        </button>
                      )}
                      {b.remarks && (
                        <p className="text-[10px] text-gray-400 mt-1 italic truncate max-w-[120px]" title={b.remarks}>
                          {b.remarks}
                        </p>
                      )}
                    </td>
                    {auth.currentUser && (
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {(profile?.role === 'admin' || auth.currentUser?.email?.toLowerCase() === 'josraisibagariang01@gmail.com') && (
                            <div className="flex gap-1 mr-2 border-r border-gray-100 pr-2">
                              {b.borrowSignature && (
                                <button
                                  onClick={() => handleEditSignature(b.id, 'borrow')}
                                  className="p-2 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                                  title="Reset TTD Pinjam"
                                >
                                  <PenTool className="w-4 h-4" />
                                </button>
                              )}
                              {b.returnSignature && (
                                <button
                                  onClick={() => handleEditSignature(b.id, 'return')}
                                  className="p-2 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                                  title="Reset TTD Kembali"
                                >
                                  <CheckCircle className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          )}
                          <button
                            onClick={() => generateBorrowingProof(b)}
                            className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                            title="Unduh Bukti Peminjaman"
                            disabled={!b.borrowSignature}
                          >
                            <FileDown className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => openEditModal(b)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Edit / Update"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(b.id)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Hapus"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah/Edit */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[100] p-4 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex justify-between items-center flex-shrink-0">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                {editingBorrowing ? <Edit2 className="w-5 h-5 text-blue-600" /> : <Plus className="w-5 h-5 text-blue-600" />}
                {editingBorrowing ? 'Update Peminjaman' : 'Tambah Peminjaman Baru'}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600 p-1">
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 overflow-y-auto">
              {error && (
                <div className="p-3 bg-red-50 border border-red-100 text-red-600 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  {error}
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Nama Barang</label>
                  <input
                    type="text"
                    required
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="Ketik nama barang..."
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Merk</label>
                  <input
                    type="text"
                    value={itemMerk}
                    onChange={(e) => setItemMerk(e.target.value)}
                    placeholder="Ketik merk barang..."
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Ruangan Asal</label>
                  <select
                    required
                    value={selectedRoomId}
                    onChange={(e) => setSelectedRoomId(e.target.value)}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  >
                    <option value="">-- Pilih Ruangan --</option>
                    {rooms.map(room => (
                      <option key={room.id} value={room.id}>{room.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Nama Peminjam</label>
                  <input
                    type="text"
                    required
                    value={borrowerName}
                    onChange={(e) => setBorrowerName(e.target.value)}
                    placeholder="Nama lengkap..."
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Tanggal Pinjam</label>
                  <input
                    type="date"
                    required
                    value={borrowDate}
                    onChange={(e) => setBorrowDate(e.target.value)}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Keperluan</label>
                  <textarea
                    required
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder="Tujuan peminjaman..."
                    rows={2}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all resize-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Status Kembali</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'belum' | 'sudah')}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  >
                    <option value="belum">Belum Dikembalikan</option>
                    <option value="sudah">Sudah Dikembalikan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Tgl Dikembalikan</label>
                  <input
                    type="date"
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Keterangan Tambahan</label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Catatan tambahan (opsional)..."
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>

              <div className="pt-4 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-600 rounded-xl text-sm font-bold hover:bg-gray-50 transition-all"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-100"
                >
                  {editingBorrowing ? 'Simpan Perubahan' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Modal */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[110] backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200">
            <div className="p-6 text-center">
              <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${
                confirmModal.type === 'danger' ? 'bg-red-100 text-red-600' : 
                confirmModal.type === 'warning' ? 'bg-amber-100 text-amber-600' : 
                'bg-blue-100 text-blue-600'
              }`}>
                <AlertCircle className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">{confirmModal.title}</h3>
              <p className="text-gray-600 text-sm leading-relaxed">{confirmModal.message}</p>
            </div>
            <div className="p-4 bg-gray-50 flex gap-3">
              <button
                onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-600 rounded-xl font-bold hover:bg-white transition-all active:scale-95"
              >
                Batal
              </button>
              <button
                onClick={confirmModal.onConfirm}
                className={`flex-1 px-4 py-2.5 text-white rounded-xl font-bold transition-all active:scale-95 ${
                  confirmModal.type === 'danger' ? 'bg-red-600 hover:bg-red-700' : 
                  confirmModal.type === 'warning' ? 'bg-amber-600 hover:bg-amber-700' : 
                  'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                Ya, Hapus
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

      {/* PDF Signer Modal */}
      {isPdfModalOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[120] backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-200">
            <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex justify-between items-center">
              <h3 className="text-lg font-bold text-gray-900">Data Penandatangan</h3>
              <button onClick={() => setIsPdfModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Nama Penandatangan</label>
                <input
                  type="text"
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  placeholder="Nama Lengkap..."
                  className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">NIP</label>
                <input
                  type="text"
                  value={signerNip}
                  onChange={(e) => setSignerNip(e.target.value)}
                  placeholder="NIP..."
                  className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>
            </div>
            <div className="p-4 bg-gray-50 flex gap-3 shrink-0">
              <button
                onClick={() => setIsPdfModalOpen(false)}
                className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-600 rounded-xl font-bold hover:bg-white transition-all"
              >
                Batal
              </button>
              <button
                onClick={downloadPDF}
                className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all flex items-center justify-center gap-2"
              >
                <FileText className="w-4 h-4" />
                Cetak PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
