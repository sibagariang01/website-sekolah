import React, { useState, useEffect } from 'react';
import { db, firebaseConfig } from '../firebase';
import { collection, addDoc, onSnapshot, query, where, updateDoc, doc, deleteDoc, getDocs, setDoc, writeBatch } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { Room, UserProfile } from '../types';
import { Plus, Trash2, Edit2, DoorOpen, UserPlus, X, Package, Copy, Check, AlertCircle, RefreshCw, ArrowRight, Search, UserCheck, CheckCircle2, Info, Briefcase, FileDown, AlertTriangle, LogIn, ShieldCheck, Wrench, CheckCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { auth } from '../firebase';
import { initializeApp, getApps, deleteApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut, updatePassword, sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export default function AdminDashboard() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [supervisors, setSupervisors] = useState<UserProfile[]>([]);
  const [isRoomModalOpen, setIsRoomModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [roomName, setRoomName] = useState('');
  const [selectedSupervisor, setSelectedSupervisor] = useState('');

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [itemCounts, setItemCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  // New User Form State
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [newUserName, setNewUserName] = useState('');
  const [newUserUsername, setNewUserUsername] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserJabatan, setNewUserJabatan] = useState('');
  const [newUserRole, setNewUserRole] = useState<'admin' | 'supervisor'>('supervisor');
  const [userError, setUserError] = useState('');
  const [isCreatingInAuth, setIsCreatingInAuth] = useState(false);

  // Confirmation Modal State
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    confirmColor?: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    confirmText: 'Hapus',
    confirmColor: 'bg-red-600 hover:bg-red-700',
    onConfirm: () => {},
  });

  // Alert Modal State
  const [alertModal, setAlertModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: 'success' | 'error';
  }>({
    isOpen: false,
    title: '',
    message: '',
    type: 'success',
  });

  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);
  const [helpModal, setHelpModal] = useState<{ isOpen: boolean; user: UserProfile | null }>({ isOpen: false, user: null });
  const [systemCheck, setSystemCheck] = useState<{ status: 'checking' | 'ok' | 'error', message?: string }>({ status: 'checking' });
  const [isTestingLogin, setIsTestingLogin] = useState<string | null>(null);
  const [testLoginResult, setTestLoginResult] = useState<{[key: string]: { success: boolean, message: string }}>({});
  const [fixingUser, setFixingUser] = useState<string | null>(null);
  const [checkingAuth, setCheckingAuth] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<{[key: string]: { exists: boolean, uid?: string, error?: string }}>({});
  const [isActivatingAllAuth, setIsActivatingAllAuth] = useState(false);
  const [activationProgress, setActivationProgress] = useState({ current: 0, total: 0 });
  const [showDiagnostic, setShowDiagnostic] = useState(false);
  const [diagnosticResults, setDiagnosticResults] = useState<any[]>([]);
  const [isRunningDiagnostic, setIsRunningDiagnostic] = useState(false);

  useEffect(() => {
    const testConnection = async () => {
      try {
        const { getDocFromServer } = await import('firebase/firestore');
        await getDocFromServer(doc(db, 'system', 'health'));
      } catch (error: any) {
        if (error.message.includes('Missing or insufficient permissions')) {
          console.warn('Initial permission check failed on /system/health, this is expected if not admin.');
        }
      }
    };
    testConnection();
  }, []);

  const handleRunDiagnostic = async () => {
    setIsRunningDiagnostic(true);
    const specificNames = [
      'Endang Manalu',
      'Farida Wati Barutu',
      'Boy Pranata Hutauruk',
      'Aries Tohonan Manalu',
      'Tiaria Hutauruk'
    ];
    
    const results = [];
    const idToken = await auth.currentUser?.getIdToken(true); // Force refresh token

    for (const name of specificNames) {
      const user = users.find(u => u.name.toLowerCase().includes(name.toLowerCase()));
      if (user) {
        console.log(`Diagnostic for ${name}: email=${user.email}, uid=${user.uid}`);
      }
      if (!user) {
        results.push({ name, status: 'not_found', message: 'Akun tidak ditemukan di database.' });
        continue;
      }

      const isTemp = user.uid.startsWith('temp_');
      let authInfo = null;
      
      // Normalize email for check
      let diagnosticEmail = user.email;
      if (diagnosticEmail && !diagnosticEmail.includes('@')) {
        diagnosticEmail = `${diagnosticEmail.trim().toLowerCase()}@smkn1sorkam.sch.id`;
      }

      if (idToken) {
        try {
          const response = await fetch(`/api/admin/check-user?email=${encodeURIComponent(diagnosticEmail)}&idToken=${idToken}`);
          if (response.ok) {
            authInfo = await response.json();
          }
        } catch (e) {
          console.error('Diagnostic check error:', e);
        }
      }

      results.push({
        name: user.name,
        email: diagnosticEmail, // Use normalized email for display
        isTemp,
        authExists: authInfo?.exists || false,
        user,
        status: isTemp ? 'needs_activation' : (authInfo?.exists ? 'ok' : 'auth_missing')
      });
    }

    setDiagnosticResults(results);
    setIsRunningDiagnostic(false);
    setShowDiagnostic(true);
  };

  const handleFixDiagnosticUser = async (diag: any) => {
    if (!diag.user) return;
    
    setConfirmModal({
      isOpen: true,
      title: `Perbaiki Login ${diag.name}`,
      message: `Sistem akan mencoba mendaftarkan ulang akun ${diag.name} ke sistem login agar bisa masuk menggunakan username/password. \n\nPastikan password sudah terisi di profil user. Lanjutkan?`,
      confirmText: 'Perbaiki Sekarang',
      confirmColor: 'bg-purple-600 hover:bg-purple-700',
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
        setFixingUser(diag.user.uid);
        
        try {
          const trimmedPassword = diag.user.password?.trim();
          if (!trimmedPassword) {
            throw new Error('Password tidak ditemukan di database. Silakan edit user dan isi password terlebih dahulu.');
          }

          const idToken = await auth.currentUser?.getIdToken(true); // Force refresh token
          // Normalize email if it's just a username
          let userEmail = diag.user.email;
          if (userEmail && !userEmail.includes('@')) {
            userEmail = `${userEmail.trim().toLowerCase()}@smkn1sorkam.sch.id`;
          }

          const response = await fetch('/api/admin/create-user', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: userEmail,
              password: trimmedPassword,
              idToken: idToken
            })
          });

          if (!response.ok) {
            const errData = await response.json();
            const errorMessage = errData.error || 'Gagal mendaftarkan ke sistem login.';
            const errorCode = errData.code ? ` (${errData.code})` : '';
            throw new Error(`${errorMessage}${errorCode}`);
          }

          const { uid: newUid } = await response.json();
          
          if (diag.isTemp) {
            const batch = writeBatch(db);
            batch.set(doc(db, 'users', newUid), { ...diag.user, uid: newUid }, { merge: true });
            const roomsQuery = query(collection(db, 'rooms'), where('supervisorId', '==', diag.user.uid));
            const roomsSnap = await getDocs(roomsQuery);
            roomsSnap.forEach((roomDoc) => batch.update(roomDoc.ref, { supervisorId: newUid }));
            batch.delete(doc(db, 'users', diag.user.uid));
            await batch.commit();
          }

          setAlertModal({
            isOpen: true,
            title: 'Berhasil',
            message: `Akun ${diag.name} berhasil diperbaiki. Sekarang supervisor bisa login.`,
            type: 'success'
          });
          handleRunDiagnostic(); // Refresh results
        } catch (err: any) {
          setAlertModal({
            isOpen: true,
            title: 'Gagal',
            message: err.message,
            type: 'error'
          });
        } finally {
          setFixingUser(null);
        }
      }
    });
  };
  const [showActiveUsers, setShowActiveUsers] = useState(false);
  const [activeTab, setActiveTab] = useState<'rooms' | 'users' | 'status'>('rooms');
  const [linkModal, setLinkModal] = useState<{ isOpen: boolean; tempUser: UserProfile | null }>({ isOpen: false, tempUser: null });
  const [linkSearch, setLinkSearch] = useState('');

  const handleCopyEmail = (email: string) => {
    navigator.clipboard.writeText(email);
    setCopiedEmail(email);
    setTimeout(() => setCopiedEmail(null), 2000);
  };

  useEffect(() => {
    const qRooms = query(collection(db, 'rooms'));
    const unsubscribeRooms = onSnapshot(qRooms, (snapshot) => {
      setRooms(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Room)));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'rooms');
      setLoading(false);
    });

    const qUsers = query(collection(db, 'users'));
    const unsubscribeUsers = onSnapshot(qUsers, (snapshot) => {
      const allUsers = snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile));
      setUsers(allUsers);
      // Include both supervisors and admins in the potential supervisor list for flexibility
      setSupervisors(allUsers);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'users');
    });

    const qItems = query(collection(db, 'items'));
    const unsubscribeItems = onSnapshot(qItems, (snapshot) => {
      const counts: Record<string, number> = {};
      snapshot.docs.forEach(doc => {
        const data = doc.data();
        counts[data.roomId] = (counts[data.roomId] || 0) + 1;
      });
      setItemCounts(counts);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'items');
    });

    return () => {
      unsubscribeRooms();
      unsubscribeUsers();
      unsubscribeItems();
    };
  }, []);

  const handleDownloadPDF = () => {
    const doc = new jsPDF();
    
    // Add title
    doc.setFontSize(18);
    doc.text('Daftar Akun Supervisor - SMK Negeri 1 Sorkam', 14, 22);
    doc.setFontSize(11);
    doc.setTextColor(100);
    doc.text(`Dicetak pada: ${new Date().toLocaleString('id-ID')}`, 14, 30);
    
    // Prepare table data with sorting
    const sortedUsers = [...users].sort((a, b) => {
      // Priority 1: Admin
      if (a.role === 'admin' && b.role !== 'admin') return -1;
      if (a.role !== 'admin' && b.role === 'admin') return 1;
      
      // Priority 2: Kepala Ruang / Kepala Lab
      const isKepalaA = (a.jabatan || '').toLowerCase().includes('kepala');
      const isKepalaB = (b.jabatan || '').toLowerCase().includes('kepala');
      if (isKepalaA && !isKepalaB) return -1;
      if (!isKepalaA && isKepalaB) return 1;
      
      // Priority 3: Wali Kelas
      const isWaliA = (a.jabatan || '').toLowerCase().includes('wali');
      const isWaliB = (b.jabatan || '').toLowerCase().includes('wali');
      if (isWaliA && !isWaliB) return -1;
      if (!isWaliA && isWaliB) return 1;
      
      // Default: Sort by name
      return a.name.localeCompare(b.name);
    });

    const tableData = sortedUsers.map((u, index) => {
      // Find rooms for this user
      const userRooms = rooms
        .filter(r => r.supervisorId === u.uid)
        .map(r => r.name)
        .join(', ');

      return [
        index + 1,
        u.name,
        u.jabatan || '-',
        userRooms || '-', // Ruangan
        u.email.split('@')[0], // Username
        u.password || '(Tidak Tersimpan)', // Show stored password or placeholder
        u.role.toUpperCase(),
        u.uid.startsWith('temp_') ? 'BELUM AKTIF' : 'AKTIF'
      ];
    });
    
    // Add table
    autoTable(doc, {
      startY: 35,
      head: [['No', 'Nama', 'Jabatan', 'Ruangan', 'Username', 'Password', 'Role', 'Status']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255] },
      styles: { fontSize: 8, cellPadding: 2 },
      columnStyles: {
        0: { cellWidth: 8 },
        3: { cellWidth: 35 }, // Ruangan column width
        5: { fontStyle: 'italic' }
      }
    });
    
    // Save the PDF
    doc.save(`Daftar_Pengguna_SMKN1Sorkam_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  const handleFixAllUsers = async () => {
    const tempUsers = users.filter(u => u.uid.startsWith('temp_'));
    if (tempUsers.length === 0) return;
    
    setFixingUser('all');
    let successCount = 0;
    
    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      const allUsers = usersSnap.docs.map(d => ({ id: d.id, ...d.data() } as any));
      const batch = writeBatch(db);
      
      for (const u of tempUsers) {
        const realUser = allUsers.find(user => {
          const isReal = !user.id.startsWith('temp_');
          const emailMatch = user.email && user.email.trim().toLowerCase() === u.email.trim().toLowerCase();
          return isReal && emailMatch;
        });
        
        if (realUser) {
          const realUid = realUser.id;
          const roomsQuery = query(collection(db, 'rooms'), where('supervisorId', '==', u.uid));
          const roomsSnap = await getDocs(roomsQuery);
          
          roomsSnap.forEach((roomDoc) => {
            batch.update(roomDoc.ref, { supervisorId: realUid });
          });
          
          batch.delete(doc(db, 'users', u.uid));
          successCount++;
        }
      }
      
      if (successCount > 0) {
        await batch.commit();
        setAlertModal({
          isOpen: true,
          title: 'Berhasil',
          message: `${successCount} akun berhasil disinkronisasi secara otomatis.`,
          type: 'success'
        });
      } else {
        setAlertModal({
          isOpen: true,
          title: 'Info',
          message: 'Tidak ditemukan akun aktif yang cocok secara otomatis. Silakan cek tab "Status Login" untuk melihat siapa saja yang sudah berhasil masuk ke sistem dan bandingkan emailnya.',
          type: 'error'
        });
      }
    } catch (error) {
      console.error('Fix all error:', error);
    } finally {
      setFixingUser(null);
    }
  };

  const handleTestLogin = async (user: UserProfile) => {
    if (!user.password) {
      setAlertModal({
        isOpen: true,
        title: 'Error',
        message: 'User ini tidak memiliki password yang tersimpan di database. Silakan edit user untuk memberikan password.',
        type: 'error'
      });
      return;
    }

    setIsTestingLogin(user.uid);
    const secondaryAppName = `TestApp_${user.uid}_${Date.now()}`;
    const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
    const secondaryAuth = getAuth(secondaryApp);

    try {
      await signInWithEmailAndPassword(secondaryAuth, user.email, user.password);
      setTestLoginResult(prev => ({
        ...prev,
        [user.uid]: { success: true, message: 'Login Berhasil! Kredensial valid.' }
      }));
      await signOut(secondaryAuth);
    } catch (err: any) {
      console.error('Test login error:', err);
      let message = 'Login Gagal.';
      if (err.code === 'auth/user-not-found') {
        message = 'User tidak ditemukan di sistem login. Pastikan sudah diaktifkan.';
      } else if (err.code === 'auth/wrong-password') {
        message = 'Password salah. Pastikan password di database sama dengan di sistem login.';
      } else if (err.code === 'auth/operation-not-allowed') {
        message = 'Metode login Email/Password belum diaktifkan di Firebase Console.';
      } else {
        message = `Gagal: ${err.message}`;
      }
      setTestLoginResult(prev => ({
        ...prev,
        [user.uid]: { success: false, message }
      }));
    } finally {
      await deleteApp(secondaryApp);
      setIsTestingLogin(null);
    }
  };

  const handleCheckUserAuth = async (user: UserProfile) => {
    setCheckingAuth(user.uid);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error('Sesi admin berakhir. Silakan login ulang.');

      const response = await fetch(`/api/admin/check-user?email=${encodeURIComponent(user.email)}&idToken=${idToken}`);
      const data = await response.json();

      if (response.ok) {
        setAuthStatus(prev => ({
          ...prev,
          [user.uid]: { exists: data.exists, uid: data.uid }
        }));
        
        if (!data.exists && !user.uid.startsWith('temp_')) {
          console.warn(`User ${user.email} is active in Firestore but missing in Firebase Auth!`);
        }
      } else {
        setAuthStatus(prev => ({
          ...prev,
          [user.uid]: { exists: false, error: data.error }
        }));
      }
    } catch (err: any) {
      console.error('Error checking auth:', err);
      setAuthStatus(prev => ({
        ...prev,
        [user.uid]: { exists: false, error: err.message }
      }));
    } finally {
      setCheckingAuth(null);
    }
  };

  const handleActivateAllAuth = async () => {
    const tempUsersWithPassword = users.filter(u => u.uid.startsWith('temp_') && u.password);
    if (tempUsersWithPassword.length === 0) {
      setAlertModal({
        isOpen: true,
        title: 'Info',
        message: 'Tidak ada akun "Belum Aktif" yang memiliki password tersimpan untuk diaktifkan.',
        type: 'error'
      });
      return;
    }

    setConfirmModal({
      isOpen: true,
      title: 'Aktifkan Semua Akun',
      message: `Apakah Anda yakin ingin mengaktifkan ${tempUsersWithPassword.length} akun supervisor secara otomatis? \n\nIni akan mendaftarkan semua akun tersebut ke sistem login menggunakan username dan password yang sudah Anda buat.`,
      confirmText: 'Aktifkan Semua',
      confirmColor: 'bg-amber-600 hover:bg-amber-700',
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
        setIsActivatingAllAuth(true);
        setActivationProgress({ current: 0, total: tempUsersWithPassword.length });
        
        let successCount = 0;
        let failCount = 0;

        for (const u of tempUsersWithPassword) {
          try {
            const trimmedPassword = u.password?.trim() || '';
            if (!trimmedPassword) {
              failCount++;
              continue;
            }

            // Create user in Firebase Auth using Backend API (Lebih Reliabel)
            const idToken = await auth.currentUser?.getIdToken();
            if (!idToken) throw new Error('Sesi Admin tidak valid.');

            const response = await fetch('/api/admin/create-user', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                email: u.email,
                password: trimmedPassword,
                idToken: idToken
              })
            });

            if (!response.ok) {
              const errData = await response.json();
              console.error(`Failed to activate ${u.name}:`, errData.error);
              failCount++;
              continue;
            }

            const { uid: newUid } = await response.json();
            
            if (newUid) {
              const batch = writeBatch(db);
              
              // 1. Create new user document with real UID (or update existing)
              batch.set(doc(db, 'users', newUid), {
                ...u,
                uid: newUid,
                password: trimmedPassword
              }, { merge: true });
              
              // 2. Update rooms
              const roomsQuery = query(collection(db, 'rooms'), where('supervisorId', '==', u.uid));
              const roomsSnap = await getDocs(roomsQuery);
              roomsSnap.forEach((roomDoc) => {
                batch.update(roomDoc.ref, { supervisorId: newUid });
              });
              
              // 3. Delete temp document
              batch.delete(doc(db, 'users', u.uid));
              
              await batch.commit();
              successCount++;
            }
          } catch (err: any) {
            console.error(`Failed to activate ${u.name}:`, err);
            failCount++;
          }
          setActivationProgress(prev => ({ ...prev, current: prev.current + 1 }));
        }

        setIsActivatingAllAuth(false);
        setAlertModal({
          isOpen: true,
          title: 'Proses Selesai',
          message: `${successCount} akun berhasil diaktifkan. ${failCount > 0 ? `${failCount} akun gagal (mungkin sudah terdaftar).` : ''}`,
          type: successCount > 0 ? 'success' : 'error'
        });
      }
    });
  };

  const handleManualLink = async (realUser: UserProfile) => {
    if (!linkModal.tempUser) return;
    const tempUser = linkModal.tempUser;
    
    setConfirmModal({
      isOpen: true,
      title: 'Hubungkan Akun Manual',
      message: `Apakah Anda yakin ingin menghubungkan data "${tempUser.name}" ke akun aktif "${realUser.name}" (${realUser.email})? \n\nSemua ruangan yang ditugaskan ke "${tempUser.name}" akan dipindahkan ke akun aktif ini.`,
      confirmText: 'Hubungkan Akun',
      confirmColor: 'bg-blue-600 hover:bg-blue-700',
      onConfirm: async () => {
        setFixingUser(tempUser.uid);
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
        setLinkModal({ isOpen: false, tempUser: null });
        
        try {
          const batch = writeBatch(db);
          
          // 1. Update all rooms
          const roomsQuery = query(collection(db, 'rooms'), where('supervisorId', '==', tempUser.uid));
          const roomsSnap = await getDocs(roomsQuery);
          
          roomsSnap.forEach((roomDoc) => {
            batch.update(roomDoc.ref, { supervisorId: realUser.uid });
          });
          
          // 2. Delete temp user
          batch.delete(doc(db, 'users', tempUser.uid));
          
          await batch.commit();
          setLinkSearch('');
          setAlertModal({
            isOpen: true,
            title: 'Berhasil',
            message: `Akun berhasil dihubungkan secara manual. ${realUser.name} sekarang memiliki akses ke ruangan tersebut.`,
            type: 'success'
          });
        } catch (error) {
          console.error('Manual link error:', error);
          setAlertModal({
            isOpen: true,
            title: 'Gagal',
            message: 'Terjadi kesalahan saat menghubungkan akun.',
            type: 'error'
          });
        } finally {
          setFixingUser(null);
        }
      }
    });
  };

  const handleFixUser = async (u: UserProfile) => {
    if (!u.uid.startsWith('temp_')) return;
    setFixingUser(u.uid);
    
    try {
      // 1. Search for a real user with this email (case-insensitive)
      // We fetch all users and filter locally to be absolutely sure we find them
      const usersSnap = await getDocs(collection(db, 'users'));
      const allUsers = usersSnap.docs.map(d => ({ id: d.id, ...d.data() } as any));
      
      console.log('Searching for real user matching email:', u.email);
      console.log('Total users in DB:', allUsers.length);
      
      const realUser = allUsers.find(user => {
        const isReal = !user.id.startsWith('temp_');
        const emailMatch = user.email && user.email.trim().toLowerCase() === u.email.trim().toLowerCase();
        return isReal && emailMatch;
      });
      
      if (realUser) {
        const realUid = realUser.id;
        const batch = writeBatch(db);
        
        console.log('Found real user:', realUid, realUser.email);
        
        // 2. Update all rooms assigned to the temp UID
        const roomsQuery = query(collection(db, 'rooms'), where('supervisorId', '==', u.uid));
        const roomsSnap = await getDocs(roomsQuery);
        
        console.log(`Updating ${roomsSnap.size} rooms to real UID: ${realUid}`);
        roomsSnap.forEach((roomDoc) => {
          batch.update(roomDoc.ref, { supervisorId: realUid });
        });
        
        // 3. Delete the temp user document
        batch.delete(doc(db, 'users', u.uid));
        
        await batch.commit();
        setAlertModal({
          isOpen: true,
          title: 'Berhasil',
          message: `Akun ${u.name} berhasil disinkronisasi secara manual. Status sekarang seharusnya sudah AKTIF.`,
          type: 'success'
        });
      } else {
        // If not found by email, maybe search by name? (Less safe but helpful)
        const realUserByName = allUsers.find(user => {
          const isReal = !user.id.startsWith('temp_');
          const nameMatch = user.name && user.name.toLowerCase() === u.name.toLowerCase();
          return isReal && nameMatch;
        });

        if (realUserByName) {
          setAlertModal({
            isOpen: true,
            title: 'Sinkronisasi Nama?',
            message: `Ditemukan akun asli dengan nama "${realUserByName.name}" tapi email berbeda (${realUserByName.email}). \n\nApakah ini orang yang sama? Jika ya, silakan EDIT email akun "Belum Aktif" ini agar sama dengan email tersebut (${realUserByName.email}), lalu klik Paksa Sinkron lagi.`,
            type: 'error'
          });
        } else {
          // Final attempt: list all active users to the admin
          const activeUserEmails = allUsers
            .filter(user => !user.id.startsWith('temp_'))
            .map(user => `${user.name} (${user.email})`)
            .join('\n');

          setAlertModal({
            isOpen: true,
            title: 'Info: Akun Tidak Ditemukan',
            message: `Tidak ditemukan akun asli untuk email ${u.email}. \n\nIni berarti Supervisor tersebut BELUM PERNAH login sama sekali. \n\nBerikut daftar akun yang SUDAH PERNAH login:\n${activeUserEmails || '(Belum ada yang login)'}\n\nJika email mereka tidak ada di daftar atas, berarti mereka memang belum berhasil login.`,
            type: 'error'
          });
        }
      }
    } catch (error) {
      console.error('Fix user error:', error);
      setAlertModal({
        isOpen: true,
        title: 'Gagal',
        message: 'Terjadi kesalahan saat mencoba mensinkronisasi akun.',
        type: 'error'
      });
    } finally {
      setFixingUser(null);
    }
  };

  useEffect(() => {
    const checkSystem = async () => {
      try {
        // Try to sign in with a dummy account to check if provider is enabled
        const secondaryApp = initializeApp(firebaseConfig, `CheckApp_${Date.now()}`);
        const secondaryAuth = getAuth(secondaryApp);
        try {
          await signInWithEmailAndPassword(secondaryAuth, 'check@system.test', 'password123');
        } catch (err: any) {
          if (err.code === 'auth/operation-not-allowed') {
            setSystemCheck({ 
              status: 'error', 
              message: 'Metode login Email/Password BELUM DIAKTIFKAN di Firebase Console. Supervisor tidak akan bisa login sampai ini diaktifkan.' 
            });
          } else {
            setSystemCheck({ status: 'ok' });
          }
        } finally {
          await deleteApp(secondaryApp);
        }
      } catch (err) {
        setSystemCheck({ status: 'ok' }); // Ignore other errors
      }
    };
    checkSystem();
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError('');
    setIsCreatingInAuth(true);
    
    try {
      const trimmedUsername = newUserUsername.trim().toLowerCase();
      // If username already contains @smkn1sorkam.sch.id, don't append it again
      const email = trimmedUsername.includes('@') ? trimmedUsername : `${trimmedUsername}@smkn1sorkam.sch.id`;
      const normalizedUsername = email.split('@')[0];
      
      if (normalizedUsername.includes(' ')) {
        setUserError('Username tidak boleh mengandung spasi.');
        setIsCreatingInAuth(false);
        return;
      }

      const trimmedPassword = newUserPassword.trim();
      
      // Check if email already exists in our list
      const existingEmailUser = users.find(u => u.email.toLowerCase() === email.toLowerCase());
      
      if (editingUser) {
        if (existingEmailUser && existingEmailUser.uid !== editingUser.uid) {
          setUserError('Email/Username ini sudah digunakan oleh pengguna lain.');
          setIsCreatingInAuth(false);
          return;
        }
        
        if (editingUser.uid.startsWith('temp_')) {
          // KASUS KHUSUS: Mengaktifkan akun placeholder (BELUM AKTIF) agar bisa login username/password
          if (!trimmedPassword) {
            setUserError('Password wajib diisi untuk mengaktifkan akun pertama kali agar bisa login.');
            setIsCreatingInAuth(false);
            return;
          }

          // 1. Buat user di Firebase Auth menggunakan Backend API (Lebih Reliabel)
          try {
            const idToken = await auth.currentUser?.getIdToken();
            if (!idToken) throw new Error('Sesi Admin tidak valid. Silakan login ulang.');

            const response = await fetch('/api/admin/create-user', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                email: email,
                password: trimmedPassword,
                idToken: idToken
              })
            });

            if (!response.ok) {
              const errData = await response.json();
              throw new Error(errData.error || 'Gagal mendaftarkan akun di sistem login.');
            }

            const { uid: newUid } = await response.json();
            
            const batch = writeBatch(db);
            
            // 2. Buat dokumen user asli baru
            batch.set(doc(db, 'users', newUid), {
              uid: newUid,
              name: newUserName,
              email: email,
              role: editingUser.role,
              jabatan: newUserJabatan,
              password: trimmedPassword,
            }, { merge: true });

            // 3. Pindahkan semua ruangan dari UID temp ke UID asli baru
            const roomsQuery = query(collection(db, 'rooms'), where('supervisorId', '==', editingUser.uid));
            const roomsSnap = await getDocs(roomsQuery);
            roomsSnap.forEach((roomDoc) => {
              batch.update(roomDoc.ref, { supervisorId: newUid });
            });

            // 4. Hapus dokumen user temp
            batch.delete(doc(db, 'users', editingUser.uid));

            await batch.commit();
            
            setAlertModal({
              isOpen: true,
              title: 'Akun Berhasil Diaktifkan',
              message: `Akun ${newUserName} telah diaktifkan secara otomatis. \n\nSekarang supervisor bisa langsung login menggunakan: \nUsername: ${normalizedUsername} \nPassword: ${trimmedPassword}`,
              type: 'success'
            });
          } catch (authErr: any) {
            console.error('Auth Error during activation:', authErr);
            setUserError(`Gagal mengaktifkan akun di sistem login: ${authErr.message}`);
            setIsCreatingInAuth(false);
            return;
          }
        } else {
        // Update normal untuk user yang sudah AKTIF
        const updateData: any = {
          name: newUserName,
          email: email,
          jabatan: newUserJabatan,
        };
        if (trimmedPassword) {
          updateData.password = trimmedPassword;
        }
        
        // 1. Update Firestore Profile
        await updateDoc(doc(db, 'users', editingUser.uid), updateData);

        // 2. Update Firebase Auth via Backend API
        try {
          const idToken = await auth.currentUser?.getIdToken();
          if (idToken) {
            const response = await fetch('/api/admin/update-user', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                uid: editingUser.uid,
                email: email,
                password: trimmedPassword || undefined,
                idToken: idToken
              })
            });
              
              if (!response.ok) {
                const errData = await response.json();
                console.warn('Backend Auth Update Warning:', errData.error);
              }
            }
          } catch (apiErr) {
            console.error('Error calling backend auth update:', apiErr);
          }

          setAlertModal({
            isOpen: true,
            title: 'Berhasil',
            message: `Profil ${newUserName} berhasil diperbarui.`,
            type: 'success'
          });
        }
      } else {
        if (existingEmailUser) {
          setUserError('Pengguna dengan email/username ini sudah ada dalam daftar.');
          setIsCreatingInAuth(false);
          return;
        }
        
        // 1. Create user in Firebase Auth using Backend API (Lebih Reliabel)
        try {
          const idToken = await auth.currentUser?.getIdToken();
          if (!idToken) throw new Error('Sesi Admin tidak valid. Silakan login ulang.');

          const response = await fetch('/api/admin/create-user', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: email,
              password: trimmedPassword,
              idToken: idToken
            })
          });

          if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.error || 'Gagal mendaftarkan akun di sistem login.');
          }

          const { uid: newUid } = await response.json();
          
          // 2. Create user document in Firestore
          await setDoc(doc(db, 'users', newUid), {
            uid: newUid,
            name: newUserName,
            email: email,
            role: newUserRole,
            jabatan: newUserJabatan,
            password: trimmedPassword, // Store password as requested
          }, { merge: true });

          setAlertModal({
            isOpen: true,
            title: 'Akun Berhasil Dibuat',
            message: `Akun supervisor ${newUserName} (${newUserJabatan}) telah berhasil dibuat dan didaftarkan secara otomatis ke sistem. \n\nSupervisor sekarang bisa langsung login menggunakan: \nUsername: ${normalizedUsername} \nPassword: ${trimmedPassword}`,
            type: 'success'
          });
        } catch (authErr: any) {
          console.error('Auth Error:', authErr);
          setUserError(`Gagal mendaftarkan akun ke sistem: ${authErr.message}`);
          setIsCreatingInAuth(false);
          return;
        }
      }
      
      setIsUserModalOpen(false);
      setEditingUser(null);
      setNewUserName('');
      setNewUserUsername('');
      setNewUserPassword('');
      setNewUserJabatan('');
    } catch (err) {
      console.error(err);
      setUserError('Gagal menyimpan data pengguna.');
    } finally {
      setIsCreatingInAuth(false);
    }
  };

  const openUserModal = (user?: UserProfile) => {
    if (user) {
      setEditingUser(user);
      setNewUserName(user.name);
      setNewUserJabatan(user.jabatan || '');
      setNewUserRole(user.role);
      // Extract username from email (e.g., budi123@smkn1sorkam.sch.id -> budi123)
      const username = user.email.split('@')[0];
      setNewUserUsername(username);
      setNewUserPassword(''); // Password not stored in Firestore
    } else {
      setEditingUser(null);
      setNewUserName('');
      setNewUserUsername('');
      setNewUserPassword('');
      setNewUserJabatan('');
      setNewUserRole('supervisor');
    }
    setIsUserModalOpen(true);
  };

  const handleUpdateRole = async (uid: string, newRole: 'admin' | 'supervisor') => {
    try {
      await updateDoc(doc(db, 'users', uid), { role: newRole });
    } catch (error) {
      console.error('Error updating role:', error);
    }
  };

  const handleResetPassword = async (user: UserProfile) => {
    if (user.uid.startsWith('temp_')) {
      setAlertModal({
        isOpen: true,
        title: 'Akun Belum Aktif',
        message: `Akun ${user.name} belum aktif di sistem login. \n\nSilakan klik tombol EDIT (ikon pensil) dan masukkan password untuk mengaktifkan akun ini terlebih dahulu.`,
        type: 'error'
      });
      return;
    }

    try {
      await sendPasswordResetEmail(auth, user.email);
      setAlertModal({
        isOpen: true,
        title: 'Email Terkirim',
        message: `Instruksi reset password telah dikirim ke email: ${user.email}. \n\nSilakan minta pengguna untuk memeriksa kotak masuk (atau folder spam) mereka.`,
        type: 'success'
      });
    } catch (error: any) {
      console.error('Reset password error:', error);
      setAlertModal({
        isOpen: true,
        title: 'Gagal',
        message: `Gagal mengirim email reset password: ${error.message}`,
        type: 'error'
      });
    }
  };

  const handleCopyLoginInfo = (user: UserProfile) => {
    const username = user.email.split('@')[0];
    const loginUrl = `${window.location.origin}?u=${username}`;
    const message = `Halo ${user.name},\n\nBerikut adalah informasi login Anda untuk aplikasi Inventaris SMKN 1 Sorkam:\n\nUsername: ${username}\nPassword: ${user.password || '(Silakan hubungi Admin)'}\n\nLink Login Langsung:\n${loginUrl}\n\nMohon simpan informasi ini dengan baik.`;
    
    navigator.clipboard.writeText(message).then(() => {
      setAlertModal({
        isOpen: true,
        title: 'Berhasil Disalin',
        message: `Informasi login untuk ${user.name} telah disalin ke clipboard. Silakan tempel (paste) ke WhatsApp atau media lainnya.`,
        type: 'success'
      });
    }).catch(err => {
      console.error('Gagal menyalin:', err);
    });
  };

  const handleDeleteUser = (uid: string, name: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Hapus Akun',
      message: `Apakah Anda yakin ingin menghapus akun ${name}? \n\nSemua ruangan yang ditugaskan kepada user ini akan menjadi tanpa penanggung jawab.`,
      confirmText: 'Hapus Akun',
      confirmColor: 'bg-red-600 hover:bg-red-700',
      onConfirm: async () => {
        try {
          const batch = writeBatch(db);
          
          // 1. Delete user document
          batch.delete(doc(db, 'users', uid));
          
          // 2. Find and update rooms assigned to this user
          const roomsQuery = query(collection(db, 'rooms'), where('supervisorId', '==', uid));
          const roomsSnap = await getDocs(roomsQuery);
          roomsSnap.forEach((roomDoc) => {
            batch.update(roomDoc.ref, { supervisorId: '' });
          });
          
          await batch.commit();
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
          setAlertModal({
            isOpen: true,
            title: 'Berhasil',
            message: `Akun ${name} berhasil dihapus.`,
            type: 'success'
          });
        } catch (err: any) {
          console.error('Error deleting user:', err);
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
          try {
            handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
          } catch (firestoreErr: any) {
            setAlertModal({
              isOpen: true,
              title: 'Gagal',
              message: `Gagal menghapus akun pengguna: ${firestoreErr.message}`,
              type: 'error'
            });
          }
        }
      }
    });
  };

  const handleSubmitRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName || !selectedSupervisor) return;

    try {
      if (editingRoom) {
        await updateDoc(doc(db, 'rooms', editingRoom.id), {
          name: roomName,
          supervisorId: selectedSupervisor
        });
      } else {
        await addDoc(collection(db, 'rooms'), {
          name: roomName,
          supervisorId: selectedSupervisor
        });
      }
      closeModal();
    } catch (error) {
      console.error('Error saving room:', error);
    }
  };

  const handleDeleteRoom = (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'Hapus Ruangan',
      message: 'Apakah Anda yakin ingin menghapus ruangan ini? Semua data barang di dalamnya akan tetap ada di database namun tidak terikat ruangan.',
      confirmText: 'Hapus Ruangan',
      confirmColor: 'bg-red-600 hover:bg-red-700',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'rooms', id));
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        } catch (error) {
          console.error('Error deleting room:', error);
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
          setAlertModal({
            isOpen: true,
            title: 'Gagal',
            message: 'Gagal menghapus ruangan.',
            type: 'error'
          });
        }
      }
    });
  };

  const openModal = (room?: Room) => {
    if (room) {
      setEditingRoom(room);
      setRoomName(room.name);
      setSelectedSupervisor(room.supervisorId);
    } else {
      setEditingRoom(null);
      setRoomName('');
      setSelectedSupervisor('');
    }
    setIsRoomModalOpen(true);
  };

  const closeModal = () => {
    setIsRoomModalOpen(false);
    setEditingRoom(null);
    setRoomName('');
    setSelectedSupervisor('');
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
      {/* Problematic Rooms Alert */}
      {rooms.some(r => {
        const s = supervisors.find(sup => sup.uid === r.supervisorId);
        return s?.uid.startsWith('temp_');
      }) && (
        <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-r-xl shadow-sm">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-sm font-bold text-amber-800">Perhatian: Ada Ruangan yang Belum Terlihat!</h3>
              <p className="text-xs text-amber-700 mt-1">
                Beberapa ruangan ditugaskan ke supervisor yang <strong>belum aktif</strong> (belum pernah login). 
                Supervisor tersebut tidak akan bisa melihat ruangan ini di HP/Laptop mereka sampai mereka login atau Anda hubungkan secara manual.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {rooms.filter(r => {
                  const s = supervisors.find(sup => sup.uid === r.supervisorId);
                  return s?.uid.startsWith('temp_');
                }).map(r => (
                  <div key={r.id} className="bg-white/80 px-2 py-1 rounded border border-amber-200 text-[10px] font-medium text-amber-800 flex items-center gap-2">
                    {r.name} → {supervisors.find(s => s.uid === r.supervisorId)?.name || 'Nama Tidak Ditemukan'}
                  </div>
                ))}
                <button
                  onClick={handleFixAllUsers}
                  disabled={fixingUser === 'all'}
                  className="bg-amber-600 hover:bg-amber-700 text-white px-3 py-1 rounded text-[10px] font-bold transition-colors flex items-center gap-1 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${fixingUser === 'all' ? 'animate-spin' : ''}`} />
                  Sinkronkan Semua yang Cocok
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Panel Administrasi</h1>
          <p className="text-gray-500">Kelola sistem inventaris SMK Negeri 1 Sorkam</p>
        </div>
        <div className="flex bg-white p-1 rounded-xl border border-gray-200 shadow-sm w-full sm:w-auto">
          <button
            onClick={() => setActiveTab('rooms')}
            className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === 'rooms' ? 'bg-blue-600 text-white shadow-md' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            Inventaris
          </button>
          <button
            onClick={() => setActiveTab('users')}
            className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === 'users' ? 'bg-blue-600 text-white shadow-md' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            Supervisor
          </button>
          <button
            onClick={() => setActiveTab('status')}
            className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === 'status' ? 'bg-blue-600 text-white shadow-md' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            Status Login
          </button>
        </div>
      </div>

      {activeTab === 'rooms' && (
        <>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <h2 className="text-xl font-bold text-gray-800">Daftar Ruangan</h2>
            <div className="flex flex-wrap gap-2 w-full sm:w-auto">
              {rooms.some(r => supervisors.find(sup => sup.uid === r.supervisorId)?.uid.startsWith('temp_')) && (
                <button
                  onClick={handleFixAllUsers}
                  disabled={fixingUser === 'all'}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg transition-all shadow-md font-bold disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${fixingUser === 'all' ? 'animate-spin' : ''}`} />
                  Sinkronkan Semua
                </button>
              )}
              <button
                onClick={() => openModal()}
                className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-all shadow-lg hover:shadow-blue-200 active:scale-95"
              >
                <Plus className="w-5 h-5" />
                Tambah Ruangan
              </button>
            </div>
          </div>

          {rooms.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center">
              <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-4">
                <DoorOpen className="w-8 h-8 text-blue-400" />
              </div>
              <h3 className="text-lg font-medium text-gray-900">Belum ada ruangan</h3>
              <p className="text-gray-500 mb-6">Klik tombol "Tambah Ruangan" untuk mulai mengelola inventaris.</p>
              <button
                onClick={() => openModal()}
                className="inline-flex items-center gap-2 text-blue-600 font-semibold hover:underline"
              >
                <Plus className="w-4 h-4" />
                Buat ruangan pertama sekarang
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {rooms.map((room) => {
                const supervisor = supervisors.find(s => s.uid === room.supervisorId);
                const itemCount = itemCounts[room.id] || 0;
                return (
                  <div key={room.id} className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm hover:shadow-md transition-shadow group relative">
                    <div className="flex flex-col h-full">
                      <div className="flex justify-between items-start mb-4">
                        <div className="p-3 bg-blue-50 rounded-lg text-blue-600">
                          <DoorOpen className="w-6 h-6" />
                        </div>
                        <div className="flex gap-2 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => openModal(room)}
                            className="p-2 text-blue-600 sm:text-gray-400 hover:text-blue-600 transition-colors bg-blue-50 sm:bg-transparent rounded-lg"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteRoom(room.id)}
                            className="p-2 text-red-600 sm:text-gray-400 hover:text-red-600 transition-colors bg-red-50 sm:bg-transparent rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      
                      <Link to={`/room/${room.id}`} className="block flex-1 group-hover:text-blue-600">
                        <h3 className="text-lg font-semibold mb-1">{room.name}</h3>
                        <div className="flex flex-col gap-1.5 mb-3">
                          <p className="text-xs text-gray-500 flex items-center gap-2">
                            <Briefcase className="w-3.5 h-3.5" />
                            {supervisor?.jabatan || 'Jabatan Belum Diatur'}
                          </p>
                          <p className="text-sm text-gray-500 flex items-center gap-2">
                            <UserPlus className="w-4 h-4" />
                            {supervisor ? (supervisor.name || 'Tanpa Nama') : 'Belum ada penanggung jawab'}
                          </p>
                        </div>
                      </Link>

                      {supervisor?.uid.startsWith('temp_') && (
                        <div className="mb-4 p-2 bg-amber-50 border border-amber-100 rounded-lg">
                          <div className="flex items-center gap-1.5 text-[10px] text-amber-700 font-bold mb-1">
                            <AlertCircle className="w-3 h-3" />
                            STATUS: BELUM AKTIF
                          </div>
                          <p className="text-[9px] text-amber-600 leading-tight mb-2">
                            Supervisor ini belum login. Ruangan ini tidak akan terlihat di akun mereka.
                          </p>
                          <button
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setLinkModal({ isOpen: true, tempUser: supervisor });
                            }}
                            className="w-full py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-800 text-[9px] font-bold rounded transition-colors flex items-center justify-center gap-1"
                          >
                            <RefreshCw className="w-2.5 h-2.5" />
                            Hubungkan ke Akun Aktif
                          </button>
                        </div>
                      )}

                      <Link to={`/room/${room.id}`} className="block">
                        <div className="flex items-center gap-2 text-xs font-medium text-blue-600 bg-blue-50 w-fit px-2 py-1 rounded-md">
                          <Package className="w-3 h-3" />
                          {itemCount} Barang
                        </div>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {activeTab === 'status' && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-gray-100 bg-gray-50/50">
              <h2 className="text-lg font-bold text-gray-900">Daftar Akun yang Sudah Pernah Login</h2>
              <p className="text-sm text-gray-500">Gunakan daftar ini untuk mencocokkan email jika sinkronisasi otomatis gagal.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Nama (Saat Login)</th>
                    <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Jabatan</th>
                    <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Email Login</th>
                    <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status Hubungan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {users.filter(u => !u.uid.startsWith('temp_')).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-6 py-12 text-center text-gray-400 italic">
                        Belum ada pengguna yang berhasil login ke sistem.
                      </td>
                    </tr>
                  ) : (
                    users.filter(u => !u.uid.startsWith('temp_')).map(activeUser => {
                      const isLinked = rooms.some(r => r.supervisorId === activeUser.uid);
                      return (
                        <tr key={activeUser.uid} className="hover:bg-gray-50 transition-colors">
                          <td className="px-6 py-4 font-medium text-gray-900">{activeUser.name || 'Tanpa Nama'}</td>
                          <td className="px-6 py-4 text-gray-600 text-sm">{activeUser.jabatan || '-'}</td>
                          <td className="px-6 py-4 text-gray-600">
                            <div className="flex items-center gap-2">
                              {activeUser.email}
                              <button onClick={() => handleCopyEmail(activeUser.email)} className="text-blue-600 hover:text-blue-800 p-1">
                                <Copy className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            {isLinked ? (
                              <span className="flex items-center gap-1.5 text-green-600 text-xs font-bold">
                                <CheckCircle2 className="w-4 h-4" /> TERHUBUNG KE RUANGAN
                              </span>
                            ) : (
                              <span className="flex items-center gap-1.5 text-amber-600 text-xs font-bold">
                                <AlertCircle className="w-4 h-4" /> BELUM TERHUBUNG (MANDIRI)
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-blue-50 border border-blue-100 rounded-2xl p-6">
            <h3 className="font-bold text-blue-800 mb-2 flex items-center gap-2">
              <Info className="w-5 h-5" /> Tips Sinkronisasi
            </h3>
            <ul className="text-sm text-blue-700 space-y-2 list-disc ml-5">
              <li>Jika email di atas ada yang mirip dengan supervisor yang "Belum Aktif", silakan <strong>Salin Email</strong> tersebut.</li>
              <li>Kembali ke tab <strong>Supervisor</strong>, klik <strong>Edit</strong> pada akun yang belum aktif, lalu ganti emailnya dengan email yang Anda salin tadi.</li>
              <li>Klik <strong>Paksa Sinkron</strong> lagi.</li>
            </ul>
          </div>
        </div>
      )}

      {activeTab === 'users' && (
        <div className="space-y-6">
          {/* System Health Warning */}
          {systemCheck.status === 'error' && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 animate-pulse">
              <AlertTriangle className="w-6 h-6 text-red-600 shrink-0" />
              <div>
                <h4 className="text-sm font-bold text-red-800">Peringatan Sistem Penting</h4>
                <p className="text-xs text-red-700 mt-1">{systemCheck.message}</p>
                <p className="text-[10px] text-red-600 mt-2">
                  Cara mengaktifkan: Buka Firebase Console &gt; Authentication &gt; Sign-in method &gt; Aktifkan Email/Password.
                </p>
              </div>
            </div>
          )}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <h2 className="text-xl font-bold text-gray-800">Manajemen Pengguna</h2>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleDownloadPDF}
                className="flex items-center gap-2 bg-blue-50 hover:bg-blue-100 text-blue-700 px-4 py-2 rounded-lg transition-colors text-sm font-medium border border-blue-200 shadow-sm"
              >
                <FileDown className="w-4 h-4" />
                Unduh PDF
              </button>
              <button
                onClick={() => setShowActiveUsers(!showActiveUsers)}
                className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg transition-colors text-sm font-medium"
              >
                <AlertCircle className="w-4 h-4" />
                {showActiveUsers ? 'Sembunyikan Akun Aktif' : 'Lihat Semua Akun Aktif'}
              </button>
              <button
                onClick={handleRunDiagnostic}
                disabled={isRunningDiagnostic}
                className="flex items-center gap-2 bg-purple-50 hover:bg-purple-100 text-purple-700 px-4 py-2 rounded-lg transition-colors text-sm font-medium border border-purple-200 shadow-sm disabled:opacity-50"
              >
                {isRunningDiagnostic ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                Cek 5 Supervisor Bermasalah
              </button>
              <button
                onClick={handleActivateAllAuth}
                disabled={isActivatingAllAuth}
                className="flex items-center gap-2 bg-amber-50 hover:bg-amber-100 text-amber-700 px-4 py-2 rounded-lg transition-colors text-sm font-medium border border-amber-200 shadow-sm disabled:opacity-50"
              >
                {isActivatingAllAuth ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Mengaktifkan ({activationProgress.current}/{activationProgress.total})
                  </>
                ) : (
                  <>
                    <UserCheck className="w-4 h-4" />
                    Aktifkan Semua Login
                  </>
                )}
              </button>
              <button
                onClick={() => openUserModal()}
                className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg transition-colors shadow-sm text-sm font-medium"
              >
                <UserPlus className="w-5 h-5" />
                Tambah Supervisor Baru
              </button>
            </div>
          </div>

          {showActiveUsers && (
            <div className="bg-blue-50 p-6 rounded-2xl border border-blue-100 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-blue-800 flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  Daftar Akun yang Sudah Pernah Login (Aktif)
                </h3>
                <span className="text-[10px] bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-bold">
                  Total: {users.filter(u => !u.uid.startsWith('temp_')).length}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-blue-600 border-b border-blue-200">
                      <th className="pb-2 px-2">Nama</th>
                      <th className="pb-2 px-2">Email Login</th>
                      <th className="pb-2 px-2">UID</th>
                      <th className="pb-2 px-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.filter(u => !u.uid.startsWith('temp_')).map(u => (
                      <tr key={u.uid} className="border-t border-blue-100 hover:bg-blue-100/50 transition-colors">
                        <td className="py-2 px-2 font-medium">{u.name || 'Tanpa Nama'}</td>
                        <td className="py-2 px-2">{u.email}</td>
                        <td className="py-2 px-2">
                          <div className="font-mono text-[10px] text-blue-500 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100 w-fit">{u.uid}</div>
                        </td>
                        <td className="py-2 px-2">
                          <span className="flex items-center gap-1 text-green-600 font-bold">
                            <span className="w-1 h-1 bg-green-500 rounded-full"></span>
                            AKTIF
                          </span>
                        </td>
                      </tr>
                    ))}
                    {users.filter(u => !u.uid.startsWith('temp_')).length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-blue-400 italic">Belum ada supervisor yang login.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 p-3 bg-white/50 rounded-lg border border-blue-100">
                <p className="text-[10px] text-blue-700 leading-relaxed">
                  <strong>Tips:</strong> Jika Supervisor sudah login tapi statusnya masih "Belum Aktif" di daftar bawah, cek apakah email mereka ada di daftar ini. Jika ada tapi emailnya berbeda (misal typo), silakan edit email di daftar "Belum Aktif" agar sama persis dengan email di daftar ini, lalu klik <strong>Paksa Sinkron</strong>.
                </p>
              </div>
            </div>
          )}

          {/* Diagnostic Results Modal */}
          {showDiagnostic && (
            <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[70] p-4">
              <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
                <div className="p-6 bg-purple-600 text-white flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="w-6 h-6" />
                    <div>
                      <h3 className="text-xl font-bold">Diagnostik Supervisor</h3>
                      <p className="text-xs text-purple-100 opacity-80">Status 5 supervisor yang dilaporkan bermasalah</p>
                    </div>
                  </div>
                  <button onClick={() => setShowDiagnostic(false)} className="p-2 hover:bg-white/20 rounded-full transition-colors">
                    <X className="w-6 h-6" />
                  </button>
                </div>
                <div className="p-6 max-h-[70vh] overflow-y-auto">
                  <div className="space-y-4">
                    {diagnosticResults.map((diag, idx) => (
                      <div key={idx} className="p-4 rounded-2xl border border-gray-100 bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <div className={`p-2 rounded-lg ${diag.status === 'ok' ? 'bg-green-100 text-green-600' : 'bg-amber-100 text-amber-600'}`}>
                            {diag.status === 'ok' ? <Check className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                          </div>
                          <div>
                            <h4 className="font-bold text-gray-900">{diag.name}</h4>
                            <p className="text-xs text-gray-500">{diag.email || 'Email tidak ditemukan'}</p>
                            <div className="mt-1 flex flex-wrap gap-2">
                              {diag.isTemp && <span className="text-[10px] bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-bold">BELUM AKTIF</span>}
                              {!diag.authExists && <span className="text-[10px] bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-bold">TIDAK ADA DI SISTEM LOGIN</span>}
                              {diag.authExists && <span className="text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-bold">ADA DI SISTEM LOGIN</span>}
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          {diag.status !== 'ok' && diag.user && (
                            <button
                              onClick={() => handleFixDiagnosticUser(diag)}
                              disabled={fixingUser === diag.user.uid}
                              className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-2 disabled:opacity-50"
                            >
                              {fixingUser === diag.user.uid ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Wrench className="w-3 h-3" />}
                              Perbaiki Sekarang
                            </button>
                          )}
                          {diag.status === 'ok' && (
                            <div className="text-green-600 flex items-center gap-1 text-xs font-bold">
                              <CheckCircle className="w-4 h-4" />
                              Sudah OK
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="p-6 bg-gray-50 border-t border-gray-100 flex justify-end">
                  <button
                    onClick={() => setShowDiagnostic(false)}
                    className="px-6 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl font-bold hover:bg-gray-50 transition-colors"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
            <div className="p-6 bg-blue-50 border-b border-blue-100">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="p-3 bg-blue-600 text-white rounded-xl shadow-lg">
                    <UserCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-blue-900">Manajemen Akun Supervisor</h3>
                    <p className="text-sm text-blue-700 mt-1 leading-relaxed">
                      Kelola akun supervisor di sini. Pastikan semua akun berstatus <strong>AKTIF</strong> agar bisa login.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 bg-white/50 p-2 rounded-xl border border-blue-100">
                  <div className="px-3 py-1.5 bg-green-100 text-green-700 rounded-lg text-xs font-bold border border-green-200 flex items-center gap-2">
                    <span className="w-2 h-2 bg-green-500 rounded-full"></span>
                    Aktif: {users.filter(u => !u.uid.startsWith('temp_')).length}
                  </div>
                  <div className="px-3 py-1.5 bg-amber-100 text-amber-700 rounded-lg text-xs font-bold border border-amber-200 flex items-center gap-2">
                    <span className="w-2 h-2 bg-amber-500 rounded-full animate-pulse"></span>
                    Belum Aktif: {users.filter(u => u.uid.startsWith('temp_')).length}
                  </div>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Nama</th>
                    <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Jabatan</th>
                    <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Email/Username</th>
                    <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                    <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {users.map((u) => (
                    <tr key={u.uid} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 font-medium text-gray-900">{u.name}</td>
                      <td className="px-6 py-4 text-gray-600 text-sm">{u.jabatan || '-'}</td>
                      <td className="px-6 py-4 text-gray-600">
                        <div className="flex items-center gap-2">
                          <span>{u.email}</span>
                          <button 
                            onClick={() => handleCopyEmail(u.email)}
                            className={`p-1 rounded transition-colors ${copiedEmail === u.email ? 'bg-green-100 text-green-600' : 'hover:bg-gray-100 text-blue-600'}`}
                            title="Salin Email untuk Firebase Console"
                          >
                            {copiedEmail === u.email ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col gap-1">
                          <span className={`px-3 py-1 rounded-full text-xs font-medium border capitalize w-fit ${u.role === 'admin' ? 'bg-purple-100 text-purple-700 border-purple-200' : 'bg-blue-100 text-blue-700 border-blue-200'}`}>
                            {u.role}
                          </span>
                          
                          {/* Auth Status Check */}
                          <div className="mt-1">
                            {authStatus[u.uid] ? (
                              <div className={`text-[9px] font-bold flex items-center gap-1 ${authStatus[u.uid].exists ? 'text-green-600' : 'text-red-600'}`}>
                                {authStatus[u.uid].exists ? (
                                  <>
                                    <Check className="w-2.5 h-2.5" />
                                    Terdaftar di Sistem Login
                                  </>
                                ) : (
                                  <>
                                    <AlertCircle className="w-2.5 h-2.5" />
                                    {authStatus[u.uid].error || 'Belum Terdaftar di Sistem Login'}
                                  </>
                                )}
                              </div>
                            ) : (
                              <button
                                onClick={() => handleCheckUserAuth(u)}
                                disabled={checkingAuth === u.uid}
                                className="text-[9px] text-blue-600 hover:underline flex items-center gap-1 disabled:opacity-50"
                              >
                                {checkingAuth === u.uid ? (
                                  <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                                ) : (
                                  <Search className="w-2.5 h-2.5" />
                                )}
                                Cek Status Login
                              </button>
                            )}
                          </div>

                          {/* Test Login Action */}
                          <div className="mt-1">
                            {testLoginResult[u.uid] ? (
                              <div className={`text-[9px] font-bold flex items-center gap-1 ${testLoginResult[u.uid].success ? 'text-green-600' : 'text-red-600'}`}>
                                {testLoginResult[u.uid].success ? <Check className="w-2.5 h-2.5" /> : <AlertCircle className="w-2.5 h-2.5" />}
                                {testLoginResult[u.uid].message}
                              </div>
                            ) : (
                              <button
                                onClick={() => handleTestLogin(u)}
                                disabled={isTestingLogin === u.uid}
                                className="text-[9px] text-amber-600 hover:underline flex items-center gap-1 disabled:opacity-50"
                              >
                                {isTestingLogin === u.uid ? (
                                  <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                                ) : (
                                  <LogIn className="w-2.5 h-2.5" />
                                )}
                                Tes Login Akun Ini
                              </button>
                            )}
                          </div>

                          {u.uid.startsWith('temp_') ? (
                            <div className="flex flex-col gap-1">
                              <button 
                                onClick={() => setHelpModal({ isOpen: true, user: u })}
                                className="text-[10px] text-amber-600 font-bold flex items-center gap-1 hover:bg-amber-50 px-1 rounded transition-colors text-left"
                              >
                                <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse"></span>
                                BELUM AKTIF (Klik Bantuan)
                              </button>
                              <div className="flex flex-wrap gap-1">
                                <button
                                  onClick={() => handleFixUser(u)}
                                  disabled={fixingUser === u.uid}
                                  className="text-[9px] bg-blue-50 text-blue-600 px-2 py-0.5 rounded border border-blue-100 hover:bg-blue-100 transition-colors flex items-center gap-1 w-fit disabled:opacity-50"
                                >
                                  <RefreshCw className={`w-2.5 h-2.5 ${fixingUser === u.uid ? 'animate-spin' : ''}`} />
                                  {fixingUser === u.uid ? 'Memproses...' : 'Paksa Sinkron'}
                                </button>
                                <button
                                  onClick={() => setLinkModal({ isOpen: true, tempUser: u })}
                                  className="text-[9px] bg-gray-50 text-gray-600 px-2 py-0.5 rounded border border-gray-100 hover:bg-gray-100 transition-colors flex items-center gap-1 w-fit"
                                >
                                  Hubungkan Manual
                                </button>
                              </div>
                            </div>
                          ) : (
                            <span className="text-[10px] text-green-600 font-bold flex items-center gap-1">
                              <span className="w-1.5 h-1.5 bg-green-500 rounded-full"></span>
                              AKTIF (Sudah Login)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-3">
                          <button
                            onClick={() => handleCopyLoginInfo(u)}
                            className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                            title="Salin Info Login (Kirim ke WA)"
                          >
                            <Copy className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => openUserModal(u)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Edit Profil"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          
                          {u.email !== 'josraisibagariang01@gmail.com' && u.email !== 'josrai@smkn1sorkam.sch.id' && (
                            <>
                              <button
                                onClick={() => handleDeleteUser(u.uid, u.name)}
                                className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                title="Hapus Akun"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                              <select
                                value={u.role}
                                onChange={(e) => handleUpdateRole(u.uid, e.target.value as any)}
                                className="text-sm border border-gray-300 rounded-lg px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500"
                              >
                                <option value="supervisor">Supervisor</option>
                                <option value="admin">Admin</option>
                              </select>
                            </>
                          )}

                          <button
                            onClick={() => handleResetPassword(u)}
                            className="p-2 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                            title={u.uid.startsWith('temp_') ? "Aktifkan Akun Terlebih Dahulu" : "Reset Password (Kirim Email)"}
                          >
                            <RefreshCw className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Help Modal */}
      {helpModal.isOpen && helpModal.user && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[100] p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <AlertCircle className="w-6 h-6 text-amber-500" />
                Bantuan Aktivasi Akun
              </h2>
              <button onClick={() => setHelpModal({ isOpen: false, user: null })} className="text-gray-400 hover:text-gray-600">
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <div className="space-y-4">
              <p className="text-sm text-gray-600">
                Status <span className="font-bold text-amber-600">BELUM AKTIF</span> berarti data sudah ada di sistem, tapi Supervisor belum pernah login.
              </p>
              
              <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 space-y-3">
                <h3 className="font-semibold text-amber-800 text-sm">Langkah yang harus Anda lakukan:</h3>
                <ol className="text-xs text-amber-700 space-y-2 list-decimal ml-4">
                  <li>
                    Pastikan email ini sudah terdaftar di <strong>Firebase Console &gt; Authentication</strong>:
                    <div className="mt-1 flex items-center gap-2 bg-white p-2 rounded border border-amber-200 font-mono text-[10px]">
                      {helpModal.user.email}
                      <button onClick={() => handleCopyEmail(helpModal.user!.email)} className="text-blue-600 hover:text-blue-800">
                        <Copy className="w-3 h-3" />
                      </button>
                    </div>
                  </li>
                  <li>
                    Pastikan di Firebase Console, menu <strong>Sign-in Method</strong> untuk <strong>Email/Password</strong> sudah berstatus <strong>Enabled</strong>.
                  </li>
                  <li>
                    Minta Supervisor login dengan username <strong>{helpModal.user.email.split('@')[0]}</strong> dan password yang Anda buat.
                  </li>
                </ol>
              </div>

              <div className="text-[10px] text-gray-500 italic">
                * Status akan otomatis berubah menjadi <span className="text-green-600 font-bold">AKTIF</span> segera setelah Supervisor berhasil login untuk pertama kalinya.
              </div>
            </div>

            <button
              onClick={() => setHelpModal({ isOpen: false, user: null })}
              className="w-full mt-6 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}

      {/* User Modal */}
      {isUserModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[70] p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-center p-6 border-b border-gray-100">
              <h2 className="text-xl font-bold">{editingUser ? 'Edit Supervisor' : 'Tambah Supervisor Baru'}</h2>
              <button onClick={() => { setIsUserModalOpen(false); setEditingUser(null); }} className="text-gray-400 hover:text-gray-600">
                <X className="w-6 h-6" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="flex-1 overflow-y-auto p-6 space-y-4">
              {userError && (
                <div className="p-3 bg-red-50 text-red-600 text-sm rounded-lg border border-red-100 mb-4">
                  {userError}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="Contoh: Budi Santoso"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Jabatan</label>
                <input
                  type="text"
                  required
                  value={newUserJabatan}
                  onChange={(e) => setNewUserJabatan(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder="Contoh: Kepala Lab, Guru, dll."
                />
              </div>
              {!editingUser && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as any)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="supervisor">Supervisor</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Username</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    value={newUserUsername}
                    onChange={(e) => setNewUserUsername(e.target.value)}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    placeholder="Contoh: budi123"
                  />
                  <span className="text-gray-400 text-sm">@smkn1sorkam.sch.id</span>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {editingUser ? 'Password Baru (Opsional)' : 'Password'}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  placeholder={editingUser ? "Kosongkan jika tidak ingin mengubah" : "Masukkan password"}
                />
                {editingUser && (
                  <p className={`mt-1 text-[10px] italic ${editingUser.uid.startsWith('temp_') ? 'text-amber-600' : 'text-blue-600'}`}>
                    {editingUser.uid.startsWith('temp_') 
                      ? '* Akun ini belum aktif. Anda WAJIB mengisi password untuk mengaktifkannya agar bisa login.' 
                      : '* Mengubah password di sini akan langsung memperbarui akses login pengguna tersebut.'}
                  </p>
                )}
              </div>
              <div className="pt-4 sticky bottom-0 bg-white pb-2">
                <button
                  type="submit"
                  disabled={isCreatingInAuth}
                  className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors shadow-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isCreatingInAuth && <RefreshCw className="w-4 h-4 animate-spin" />}
                  {editingUser ? 'Simpan Perubahan' : 'Daftarkan Supervisor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[80] p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl">
            <h2 className="text-xl font-bold mb-4">{confirmModal.title}</h2>
            <p className="text-gray-600 mb-6 whitespace-pre-wrap">{confirmModal.message}</p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              >
                Batal
              </button>
              <button
                onClick={confirmModal.onConfirm}
                className={`px-4 py-2 ${confirmModal.confirmColor || 'bg-red-600 hover:bg-red-700'} text-white rounded-lg transition-colors shadow-lg`}
              >
                {confirmModal.confirmText || 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Link Modal */}
      {linkModal.isOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Hubungkan Manual</h3>
                <p className="text-xs text-gray-500">Pilih akun aktif untuk {linkModal.tempUser?.name}</p>
              </div>
              <button onClick={() => {
                setLinkModal({ isOpen: false, tempUser: null });
                setLinkSearch('');
              }} className="p-2 hover:bg-gray-200 rounded-full transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 max-h-[60vh] overflow-y-auto">
              <p className="text-xs text-amber-600 bg-amber-50 p-3 rounded-lg mb-4 border border-amber-100">
                Gunakan ini jika Supervisor login menggunakan email yang berbeda dari yang Anda daftarkan.
              </p>
              
              <div className="relative mb-4">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari nama atau email..."
                  value={linkSearch}
                  onChange={(e) => setLinkSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="space-y-2">
                {users.filter(u => !u.uid.startsWith('temp_') && (
                  u.name.toLowerCase().includes(linkSearch.toLowerCase()) || 
                  u.email.toLowerCase().includes(linkSearch.toLowerCase()) ||
                  u.uid.toLowerCase().includes(linkSearch.toLowerCase())
                )).length === 0 ? (
                  <p className="text-center py-4 text-sm text-gray-400 italic">Tidak ditemukan akun aktif yang cocok.</p>
                ) : (
                  users.filter(u => !u.uid.startsWith('temp_') && (
                    u.name.toLowerCase().includes(linkSearch.toLowerCase()) || 
                    u.email.toLowerCase().includes(linkSearch.toLowerCase()) ||
                    u.uid.toLowerCase().includes(linkSearch.toLowerCase())
                  )).map(activeUser => (
                    <button
                      key={activeUser.uid}
                      onClick={() => handleManualLink(activeUser)}
                      className="w-full flex items-center justify-between p-3 rounded-xl border border-gray-200 hover:border-blue-500 hover:bg-blue-50 transition-all text-left group"
                    >
                      <div>
                        <p className="font-bold text-sm text-gray-900">{activeUser.name || 'Tanpa Nama'}</p>
                        <p className="text-xs text-gray-500">{activeUser.email}</p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-blue-500 transition-colors" />
                    </button>
                  ))
                )}
              </div>
            </div>
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end">
              <button
                onClick={() => {
                  setLinkModal({ isOpen: false, tempUser: null });
                  setLinkSearch('');
                }}
                className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-200 rounded-lg transition-colors"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alert Modal */}
      {alertModal.isOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[90] p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 ${alertModal.type === 'success' ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
              {alertModal.type === 'success' ? <Plus className="w-6 h-6" /> : <X className="w-6 h-6" />}
            </div>
            <h2 className="text-xl font-bold mb-2">{alertModal.title}</h2>
            <p className="text-gray-600 mb-6 whitespace-pre-wrap">{alertModal.message}</p>
            <button
              onClick={() => setAlertModal(prev => ({ ...prev, isOpen: false }))}
              className="w-full py-2 bg-gray-900 hover:bg-gray-800 text-white rounded-lg transition-colors"
            >
              Tutup
            </button>
            {alertModal.message.includes('Status Login') && (
              <button
                onClick={() => {
                  setActiveTab('status');
                  setAlertModal(prev => ({ ...prev, isOpen: false }));
                }}
                className="w-full mt-2 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors font-bold"
              >
                Buka Tab Status Login
              </button>
            )}
          </div>
        </div>
      )}

      {/* Room Modal */}
      {isRoomModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold">{editingRoom ? 'Edit Ruangan' : 'Tambah Ruangan'}</h2>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600">
                <X className="w-6 h-6" />
              </button>
            </div>
            <form onSubmit={handleSubmitRoom} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nama Ruangan</label>
                <input
                  type="text"
                  required
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  placeholder="Contoh: Lab Komputer 1"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Penanggung Jawab</label>
                <select
                  required
                  value={selectedSupervisor}
                  onChange={(e) => setSelectedSupervisor(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="">Pilih Penanggung Jawab</option>
                  {supervisors.map((s) => (
                    <option key={s.uid} value={s.uid}>
                      {s.name || 'Tanpa Nama'} ({s.email}) {s.uid.startsWith('temp_') ? '[BELUM AKTIF]' : '[AKTIF]'}
                    </option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-gray-500 italic">
                  * Hanya user dengan role 'supervisor' yang muncul di sini.
                </p>
              </div>
              <div className="pt-4 flex gap-3">
                <button
                  type="button"
                  onClick={closeModal}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm"
                >
                  {editingRoom ? 'Simpan Perubahan' : 'Tambah Ruangan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
