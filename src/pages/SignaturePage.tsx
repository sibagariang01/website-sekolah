import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { db } from '../firebase';
import { doc, getDoc, updateDoc, getDocFromServer } from 'firebase/firestore';
import { Borrowing } from '../types';
import { generateBorrowingProof } from '../lib/pdfUtils';
import SignatureCanvas from 'react-signature-canvas';
import { CheckCircle, XCircle, PenTool, ArrowLeft, Loader2, AlertCircle, FileDown } from 'lucide-react';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
  }
}

export default function SignaturePage() {
  const { borrowingId, type } = useParams<{ borrowingId: string; type: 'borrow' | 'return' }>();
  const navigate = useNavigate();
  const [borrowing, setBorrowing] = useState<Borrowing | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [debugInfo, setDebugInfo] = useState<string | null>(null);
  const sigCanvas = useRef<SignatureCanvas>(null);

  const resizeCanvas = () => {
    const canvas = sigCanvas.current?.getCanvas();
    if (canvas) {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      canvas.width = canvas.offsetWidth * ratio;
      canvas.height = canvas.offsetHeight * ratio;
      canvas.getContext("2d")?.scale(ratio, ratio);
      sigCanvas.current?.clear(); // Clear to reset properly
    }
  };

  useEffect(() => {
    window.addEventListener('resize', resizeCanvas);
    // Initial resize after a small delay to ensure container is rendered
    const timer = setTimeout(resizeCanvas, 100);
    return () => {
      window.removeEventListener('resize', resizeCanvas);
      clearTimeout(timer);
    };
  }, [loading]);

  useEffect(() => {
    const fetchBorrowing = async () => {
      if (!borrowingId) return;
      try {
        const docRef = doc(db, 'borrowings', borrowingId);
        // Try to get from server to ensure we have the latest data
        const docSnap = await getDocFromServer(docRef);
        if (docSnap.exists()) {
          setBorrowing({ id: docSnap.id, ...docSnap.data() } as Borrowing);
        } else {
          setError('Data peminjaman tidak ditemukan.');
        }
      } catch (err: any) {
        console.error('Error fetching borrowing:', err);
        setError('Gagal memuat data peminjaman: ' + (err.message || String(err)));
      } finally {
        setLoading(false);
      }
    };
    fetchBorrowing();
  }, [borrowingId]);

  const handleClear = () => {
    sigCanvas.current?.clear();
  };

  const handleSave = async () => {
    if (!sigCanvas.current || sigCanvas.current.isEmpty()) {
      alert('Silakan tanda tangan terlebih dahulu.');
      return;
    }

    if (!borrowingId) return;

    setSaving(true);
    setDebugInfo(null);
    try {
      let signatureData = '';
      if (sigCanvas.current) {
        try {
          // Try trimmed first
          signatureData = sigCanvas.current.getTrimmedCanvas().toDataURL('image/png');
        } catch (trimErr) {
          console.warn('Trim canvas failed, using raw canvas:', trimErr);
          // Fallback to raw canvas
          signatureData = sigCanvas.current.getCanvas().toDataURL('image/png');
        }
      }

      if (!signatureData) {
        throw new Error('Gagal mengambil data tanda tangan.');
      }

      const docRef = doc(db, 'borrowings', borrowingId);
      
      const updateData: any = {};
      if (type === 'borrow') {
        updateData.borrowSignature = signatureData;
      } else {
        updateData.returnSignature = signatureData;
      }

      await updateDoc(docRef, updateData);
      alert('Tanda tangan berhasil disimpan!');
      // Refresh local state
      setBorrowing(prev => prev ? { ...prev, ...updateData } : null);
    } catch (err: any) {
      console.error('Error saving signature:', err);
      const errInfo: FirestoreErrorInfo = {
        error: err.message || String(err),
        operationType: OperationType.UPDATE,
        path: `borrowings/${borrowingId}`,
        authInfo: {
          userId: undefined, // Borrower might not be logged in
          email: undefined,
          emailVerified: undefined,
          isAnonymous: undefined
        }
      };
      setDebugInfo(JSON.stringify(errInfo, null, 2));
      alert('Gagal menyimpan tanda tangan. Silakan coba lagi atau hubungi Admin.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
      </div>
    );
  }

  if (error || !borrowing) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4 text-center">
        <XCircle className="w-16 h-16 text-red-500 mb-4" />
        <h1 className="text-xl font-bold text-gray-900 mb-2">Terjadi Kesalahan</h1>
        <p className="text-gray-600 mb-6">{error || 'Data tidak ditemukan'}</p>
        <button 
          onClick={() => navigate('/inventaris')}
          className="px-6 py-2 bg-blue-600 text-white rounded-lg font-bold"
        >
          Kembali ke Inventaris
        </button>
      </div>
    );
  }

  const isSigned = type === 'borrow' ? !!borrowing.borrowSignature : !!borrowing.returnSignature;

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6">
      <div className="max-w-md mx-auto bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-100">
        <div className="bg-blue-600 p-6 text-white">
          <h1 className="text-xl font-bold mb-1">Tanda Tangan Digital</h1>
          <p className="text-blue-100 text-sm">
            {type === 'borrow' ? 'Bukti Peminjaman Barang' : 'Bukti Pengembalian Barang'}
          </p>
        </div>

        <div className="p-6 space-y-6">
          <div className="bg-blue-50 p-4 rounded-xl border border-blue-100">
            <h2 className="text-sm font-bold text-blue-800 mb-2 uppercase tracking-wider">Detail Peminjaman</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-blue-600">Peminjam:</span>
                <span className="font-bold text-blue-900">{borrowing.borrowerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-blue-600">Barang:</span>
                <span className="font-bold text-blue-900">{borrowing.itemName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-blue-600">Tanggal:</span>
                <span className="font-bold text-blue-900">{borrowing.borrowDate}</span>
              </div>
            </div>
          </div>

          {isSigned ? (
            <div className="text-center py-8">
              <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle className="w-10 h-10" />
              </div>
              <h2 className="text-xl font-bold text-gray-900 mb-2">Sudah Ditandatangani</h2>
              <p className="text-gray-500 text-sm mb-6">Terima kasih, tanda tangan Anda telah tersimpan di sistem.</p>
              <div className="border border-gray-200 rounded-xl p-4 bg-gray-50">
                <img 
                  src={type === 'borrow' ? borrowing.borrowSignature : borrowing.returnSignature} 
                  alt="Tanda Tangan" 
                  className="max-w-full h-auto mx-auto"
                />
              </div>
              <button
                onClick={() => generateBorrowingProof(borrowing)}
                className="mt-6 w-full flex items-center justify-center gap-2 px-6 py-3 bg-green-600 text-white rounded-xl font-bold hover:bg-green-700 transition-all shadow-lg shadow-green-100"
              >
                <FileDown className="w-5 h-5" />
                Unduh Bukti Peminjaman (PDF)
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-gray-700 font-bold mb-2">
                <PenTool className="w-5 h-5" />
                <span>Silakan Tanda Tangan di Bawah:</span>
              </div>
              
              <div className="border-2 border-dashed border-gray-300 rounded-2xl bg-gray-50 overflow-hidden min-h-[250px]">
                <SignatureCanvas 
                  ref={sigCanvas}
                  penColor="black"
                  canvasProps={{
                    className: "w-full h-64 cursor-crosshair",
                  }}
                />
              </div>

              <div className="flex gap-3">
                <button
                  onClick={handleClear}
                  disabled={saving}
                  className="flex-1 px-4 py-3 border border-gray-300 text-gray-700 rounded-xl font-bold hover:bg-gray-50 transition-all disabled:opacity-50"
                >
                  Hapus
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 shadow-lg shadow-blue-100 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    'Simpan Tanda Tangan'
                  )}
                </button>
              </div>
            </div>
          )}

          {debugInfo && (
            <div className="mt-4 p-3 bg-red-50 border border-red-100 rounded-xl">
              <div className="flex items-center gap-2 text-red-600 font-bold text-xs mb-2">
                <AlertCircle className="w-4 h-4" />
                Detail Kesalahan (Kirim ke Admin):
              </div>
              <pre className="text-[10px] text-red-500 overflow-x-auto whitespace-pre-wrap font-mono bg-white p-2 rounded border border-red-50">
                {debugInfo}
              </pre>
            </div>
          )}
        </div>
        
        <div className="p-4 bg-gray-50 border-t border-gray-100 text-center">
          <p className="text-[10px] text-gray-400 uppercase font-bold tracking-widest">Sistem Inventaris Sekolah</p>
        </div>
      </div>
    </div>
  );
}
