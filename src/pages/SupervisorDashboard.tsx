import { useState, useEffect } from 'react';
import { db, auth } from '../firebase';
import { collection, onSnapshot, query, where, getDocs, writeBatch, doc, getDoc, setDoc } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { Room, UserProfile } from '../types';
import { DoorOpen, ArrowRight, Package, RefreshCw, CheckCircle2, AlertCircle, Copy, Check, User, HelpCircle } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function SupervisorDashboard() {
  const [assignedRooms, setAssignedRooms] = useState<Room[]>([]);
  const [itemCounts, setItemCounts] = useState<Record<string, number>>({});
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<{ type: 'success' | 'error', message: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const copyToClipboard = (text: string, type: string) => {
    navigator.clipboard.writeText(text);
    setCopied(type);
    setTimeout(() => setCopied(null), 2000);
  };

  const [unlinkedRooms, setUnlinkedRooms] = useState<Room[]>([]);

  const handleSyncData = async () => {
    if (!auth.currentUser) return;
    setSyncing(true);
    setSyncStatus(null);
    
    try {
      const user = auth.currentUser;
      const userEmail = user.email?.toLowerCase();
      
      if (!userEmail) {
        setSyncStatus({ type: 'error', message: 'Email tidak ditemukan pada akun Anda.' });
        return;
      }

      // 1. Search for any existing profile with this email (case-insensitive search)
      const emailsToTry = [user.email, userEmail];
      const usersQuery = query(collection(db, 'users'), where('email', 'in', emailsToTry));
      const usersSnap = await getDocs(usersQuery);
      
      // Find documents that are NOT the current user's UID
      const otherDocs = usersSnap.docs.filter(d => d.id !== user.uid);
      
      if (otherDocs.length > 0) {
        const batch = writeBatch(db);
        let totalRoomsMigrated = 0;

        for (const otherDoc of otherDocs) {
          const oldUid = otherDoc.id;
          
          // Update all rooms assigned to the old UID
          const roomsQuery = query(collection(db, 'rooms'), where('supervisorId', '==', oldUid));
          const roomsSnap = await getDocs(roomsQuery);
          
          if (roomsSnap.size > 0) {
            roomsSnap.forEach((roomDoc) => {
              batch.update(roomDoc.ref, { supervisorId: user.uid });
            });
            totalRoomsMigrated += roomsSnap.size;
          }
          
          // Delete old profile
          batch.delete(otherDoc.ref);
        }
        
        await batch.commit();
        setUnlinkedRooms([]);
        setSyncStatus({ type: 'success', message: `Berhasil menghubungkan ${totalRoomsMigrated} ruangan ke akun Anda.` });
      } else {
        // Check if rooms are already assigned to the real UID
        const currentRoomsQuery = query(collection(db, 'rooms'), where('supervisorId', '==', user.uid));
        const currentRoomsSnap = await getDocs(currentRoomsQuery);
        
        if (currentRoomsSnap.size > 0) {
          setSyncStatus({ type: 'success', message: `Data Anda sudah sinkron. Anda memiliki ${currentRoomsSnap.size} ruangan.` });
        } else {
          setSyncStatus({ type: 'error', message: `Tidak ditemukan data tertunda untuk email "${user.email}". Pastikan Admin sudah mendaftarkan email ini di Panel Administrasi.` });
        }
      }
    } catch (error) {
      console.error('Sync error:', error);
      setSyncStatus({ type: 'error', message: 'Gagal melakukan sinkronisasi. Silakan coba lagi.' });
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    const fetchProfile = async () => {
      if (!auth.currentUser) return;
      try {
        const docSnap = await getDoc(doc(db, 'users', auth.currentUser.uid));
        if (docSnap.exists()) {
          setProfile(docSnap.data() as UserProfile);
        }
      } catch (error) {
        console.error('Error fetching profile:', error);
      }
    };

    fetchProfile();

    let q;
    if (auth.currentUser) {
      q = query(
        collection(db, 'rooms'),
        where('supervisorId', '==', auth.currentUser.uid)
      );
    } else {
      q = query(collection(db, 'rooms'));
    }

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      try {
        const roomsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Room));
        setAssignedRooms(roomsData);
        
        // Fetch item counts for each room
        const counts: Record<string, number> = {};
        for (const room of roomsData) {
          try {
            let itemQuery;
            if (auth.currentUser) {
              itemQuery = query(collection(db, 'items'), where('roomId', '==', room.id));
            } else {
              itemQuery = query(collection(db, 'items'), where('roomId', '==', room.id), where('status', '==', 'approved'));
            }
            const itemSnap = await getDocs(itemQuery);
            counts[room.id] = itemSnap.size;
          } catch (err) {
            console.error(`Error fetching items for room ${room.id}:`, err);
            counts[room.id] = 0;
          }
        }
        setItemCounts(counts);
      } catch (err) {
        console.error('Error processing rooms snapshot:', err);
      } finally {
        setLoading(false);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'rooms');
      setLoading(false);
    });

    if (auth.currentUser) {
      const checkUnlinked = async () => {
        const userEmail = auth.currentUser?.email?.toLowerCase();
        if (!userEmail) return;

        const emailsToTry = [auth.currentUser?.email, userEmail];
        const usersQuery = query(collection(db, 'users'), where('email', 'in', emailsToTry));
        const usersSnap = await getDocs(usersQuery);
        const placeholderIds = usersSnap.docs.filter(d => d.id.startsWith('temp_')).map(d => d.id);

        if (placeholderIds.length > 0) {
          const roomsQuery = query(collection(db, 'rooms'), where('supervisorId', 'in', placeholderIds));
          const roomsSnap = await getDocs(roomsQuery);
          setUnlinkedRooms(roomsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Room)));
        }
      };
      checkUnlinked();
    }

    return () => unsubscribe();
  }, [auth.currentUser?.uid]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {auth.currentUser ? 'Inventaris Anda' : 'Daftar Inventaris Umum'}
          </h1>
          <p className="text-gray-500">
            {auth.currentUser 
              ? 'Daftar ruangan yang Anda kelola' 
              : 'Silakan pilih ruangan untuk melihat detail barang.'}
          </p>
        </div>
        {auth.currentUser && (
          <button
            onClick={handleSyncData}
            disabled={syncing}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition-all shadow-sm disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Sinkronisasi...' : 'Sinkronisasi Data'}
          </button>
        )}
      </div>

      {auth.currentUser && (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col md:flex-row items-center gap-6">
          <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center">
            <User className="w-8 h-8 text-blue-600" />
          </div>
          <div className="flex-1 text-center md:text-left">
            <h2 className="text-xl font-bold text-gray-900">{profile?.name || auth.currentUser?.displayName || auth.currentUser?.email?.split('@')[0]}</h2>
            <p className="text-gray-500 text-sm mb-2">{auth.currentUser?.email}</p>
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 text-xs font-mono text-gray-400">
              <span className="bg-gray-50 px-2 py-1 rounded">UID: {auth.currentUser?.uid}</span>
              <span className="bg-blue-50 text-blue-600 px-2 py-1 rounded font-bold">STATUS: AKTIF</span>
            </div>
          </div>
          <div className="flex gap-2">
            <button 
              onClick={() => copyToClipboard(auth.currentUser?.email || '', 'email')}
              className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 hover:bg-gray-100 rounded-lg text-xs font-medium text-gray-600 transition-colors"
            >
              {copied === 'email' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              Salin Email
            </button>
            <button 
              onClick={() => copyToClipboard(auth.currentUser?.uid || '', 'uid')}
              className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 hover:bg-gray-100 rounded-lg text-xs font-medium text-gray-600 transition-colors"
            >
              {copied === 'uid' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              Salin UID
            </button>
          </div>
        </div>
      )}

      {syncStatus && (
        <div className={`p-4 rounded-xl flex items-center gap-3 text-sm border ${syncStatus.type === 'success' ? 'bg-green-50 text-green-700 border-green-100' : 'bg-amber-50 text-amber-700 border-amber-100'}`}>
          {syncStatus.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          {syncStatus.message}
        </div>
      )}

      {unlinkedRooms.length > 0 && (
        <div className="bg-amber-50 border-l-4 border-amber-500 p-6 rounded-r-xl shadow-sm">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-amber-100 rounded-xl text-amber-600">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-bold text-amber-900">Ruangan Ditemukan!</h3>
              <p className="text-sm text-amber-700 mt-1 mb-4">
                Ada <strong>{unlinkedRooms.length} ruangan</strong> yang didaftarkan Admin untuk email Anda, tetapi belum terhubung ke akun ini.
              </p>
              <div className="flex flex-wrap gap-2 mb-4">
                {unlinkedRooms.map(r => (
                  <span key={r.id} className="bg-white/80 px-2 py-1 rounded border border-amber-200 text-xs font-medium text-amber-800">
                    {r.name}
                  </span>
                ))}
              </div>
              <button
                onClick={handleSyncData}
                disabled={syncing}
                className="flex items-center gap-2 px-6 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-all shadow-md font-bold disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                Hubungkan Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {assignedRooms.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center max-w-2xl mx-auto">
          <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
            <DoorOpen className="w-8 h-8 text-gray-300" />
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">Belum Ada Ruangan</h2>
          <p className="text-gray-500 mb-8">
            {auth.currentUser 
              ? 'Anda belum ditugaskan ke ruangan manapun oleh Admin.' 
              : 'Belum ada data ruangan yang tersedia untuk publik.'}
          </p>
          
          {auth.currentUser && (
            <div className="bg-blue-50 rounded-xl p-6 text-left border border-blue-100">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2 text-blue-700 font-bold">
                  <HelpCircle className="w-5 h-5" />
                  Bantuan: Ruangan Tidak Muncul?
                </div>
                <div className="px-2 py-0.5 bg-blue-100 text-blue-600 text-[10px] font-bold rounded uppercase tracking-wider">
                  Info Akun
                </div>
              </div>
              <p className="text-sm text-blue-600 mb-4 leading-relaxed">
                Jika Anda seharusnya sudah memiliki ruangan, kemungkinan email yang Anda gunakan saat ini berbeda dengan yang didaftarkan Admin. 
                <strong> Berikan informasi di bawah ini kepada Admin</strong> agar akun Anda bisa dihubungkan secara manual:
              </p>
              
              <div className="space-y-3">
                <div className="bg-white p-3 rounded-lg border border-blue-200 flex items-center justify-between">
                  <div className="overflow-hidden">
                    <p className="text-[10px] uppercase tracking-wider text-gray-400 font-bold">Email Saat Ini</p>
                    <p className="text-sm font-mono text-gray-700 truncate">{auth.currentUser?.email}</p>
                  </div>
                  <button 
                    onClick={() => copyToClipboard(auth.currentUser?.email || '', 'email')}
                    className="p-2 hover:bg-blue-50 rounded-lg transition-colors text-blue-600"
                  >
                    {copied === 'email' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                
                <div className="bg-white p-3 rounded-lg border border-blue-200 flex items-center justify-between">
                  <div className="overflow-hidden">
                    <p className="text-[10px] uppercase tracking-wider text-gray-400 font-bold">ID Unik (UID)</p>
                    <p className="text-sm font-mono text-gray-700 truncate">{auth.currentUser?.uid}</p>
                  </div>
                  <button 
                    onClick={() => copyToClipboard(auth.currentUser?.uid || '', 'uid')}
                    className="p-2 hover:bg-blue-50 rounded-lg transition-colors text-blue-600"
                  >
                    {copied === 'uid' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              
              <div className="mt-6 flex justify-center">
                <button
                  onClick={handleSyncData}
                  disabled={syncing}
                  className="flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-all shadow-md disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                  Coba Sinkron Ulang
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {assignedRooms.map((room) => (
            <Link
              key={room.id}
              to={`/room/${room.id}`}
              className="group bg-white rounded-xl border border-gray-200 p-6 shadow-sm hover:shadow-md transition-all hover:border-blue-200"
            >
              <div className="flex justify-between items-start mb-4">
                <div className="p-3 bg-blue-50 rounded-lg text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                  <DoorOpen className="w-6 h-6" />
                </div>
                <ArrowRight className="w-5 h-5 text-gray-300 group-hover:text-blue-600 transition-colors" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-1">{room.name}</h3>
              <div className="flex items-center gap-2 text-xs font-medium text-blue-600 bg-blue-50 w-fit px-2 py-1 rounded-md mb-3">
                <Package className="w-3 h-3" />
                {itemCounts[room.id] || 0} Barang
              </div>
              <p className="text-sm text-gray-500">Klik untuk mengelola inventaris barang</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
