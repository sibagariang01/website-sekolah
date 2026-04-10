import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { auth, db } from './firebase';
import { onAuthStateChanged, signOut, signInWithPopup, GoogleAuthProvider, signInWithEmailAndPassword, AuthError } from 'firebase/auth';
import { 
  doc, 
  getDoc, 
  setDoc, 
  query, 
  collection, 
  where, 
  getDocs, 
  writeBatch,
  getDocFromServer
} from 'firebase/firestore';
import { handleFirestoreError, OperationType } from './lib/firestore-errors';
import { UserProfile, AppSettings } from './types';
import { LogOut, LayoutDashboard, Package, Users, LogIn, User, Lock, Eye, EyeOff, AlertCircle, ExternalLink, RefreshCw, ClipboardList, HelpCircle, X, School, History, Newspaper, Camera, MessageSquare, Globe } from 'lucide-react';

// Pages
import Home from './pages/Home';
import AdminDashboard from './pages/AdminDashboard';
import AdminWebsite from './pages/AdminWebsite';
import SupervisorDashboard from './pages/SupervisorDashboard';
import RoomDetails from './pages/RoomDetails';
import BorrowingList from './pages/BorrowingList';
import SignaturePage from './pages/SignaturePage';

// Public Website Pages
import PublicProfile from './pages/PublicProfile';
import PublicStaff from './pages/PublicStaff';
import PublicNews from './pages/PublicNews';
import PublicGallery from './pages/PublicGallery';
import PublicContact from './pages/PublicContact';
import ErrorBoundary from './components/ErrorBoundary';

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [appSettings, setAppSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [loginMode, setLoginMode] = useState<'google' | 'credentials'>('credentials');
  const [isInIframe, setIsInIframe] = useState(false);
  const [isCheckingConnection, setIsCheckingConnection] = useState(false);
  
  useEffect(() => {
    setIsInIframe(window.self !== window.top);
  }, []);

  // Credentials Form State
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [error, setError] = useState('');

  // Pre-fill username from URL query param
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const userParam = params.get('u');
    if (userParam) {
      setUsername(userParam);
      setLoginMode('credentials');
    }
  }, []);

  useEffect(() => {
    // Connection test
    const testConnection = async () => {
      try {
        const { getDocFromServer } = await import('firebase/firestore');
        // Use a collection that is readable by anyone or a doc that exists
        await getDocFromServer(doc(db, 'rooms', 'connection_test'));
      } catch (error: any) {
        if (error.message?.includes('the client is offline')) {
          console.error("Firebase connection error: The client is offline or configuration is incorrect.");
        } else if (error.message?.includes('permission-denied') || error.message?.includes('Missing or insufficient permissions')) {
          // Silent fail for permissions on connection test, as long as it's not "offline"
          console.log("Connection test: Server reachable (Permission Denied is OK here)");
        } else {
          handleFirestoreError(error, OperationType.GET, 'rooms/connection_test');
        }
      }
    };
    testConnection();

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      try {
        setUser(user);
        
        // Fetch App Settings independently
        const fetchSettings = async () => {
          try {
            const settingsSnap = await getDoc(doc(db, 'settings', 'app_settings'));
            if (settingsSnap.exists()) {
              setAppSettings({ id: settingsSnap.id, ...settingsSnap.data() } as AppSettings);
            }
          } catch (error) {
            console.error('Error fetching app settings:', error);
          }
        };
        fetchSettings();

        if (user) {
          console.log('User logged in:', user.email, user.uid);
          const docRef = doc(db, 'users', user.uid);
          const docSnap = await getDoc(docRef);
          
          // Check if user should be admin based on email (normalized to lowercase)
          const userEmail = user.email?.toLowerCase();
          const shouldBeAdmin = userEmail === 'josraisibagariang01@gmail.com' || userEmail === 'josrai@smkn1sorkam.sch.id';
          
          // 1. Check if there's a placeholder profile with this email
          const emailsToTry = [user.email];
          if (userEmail && userEmail !== user.email) {
            emailsToTry.push(userEmail);
          }
          
          console.log('Searching for placeholder with emails:', emailsToTry);
          const placeholderQuery = query(collection(db, 'users'), where('email', 'in', emailsToTry));
          const placeholderSnap = await getDocs(placeholderQuery);
          
          let profileData: UserProfile;

          if (!placeholderSnap.empty) {
            // Filter out the current user's document if it exists
            const otherDocs = placeholderSnap.docs.filter(d => d.id !== user.uid);
            
            if (otherDocs.length > 0) {
              console.log(`Found ${otherDocs.length} existing profile(s) to migrate`);
              const batch = writeBatch(db);
              
              // Use data from the first other doc for profile initialization
              const firstOtherData = otherDocs[0].data() as UserProfile;
              profileData = {
                uid: user.uid,
                email: user.email || '',
                name: firstOtherData.name || user.displayName || (user.email?.split('@')[0] || 'User'),
                jabatan: firstOtherData.jabatan || '',
                role: shouldBeAdmin ? 'admin' : (firstOtherData.role || 'supervisor'),
              };

              for (const otherDoc of otherDocs) {
                const oldUid = otherDoc.id;
                console.log('Migrating profile:', oldUid);
                
                // 1. Update all rooms assigned to this old UID
                const roomsQuery = query(collection(db, 'rooms'), where('supervisorId', '==', oldUid));
                const roomsSnap = await getDocs(roomsQuery);
                
                if (roomsSnap.size > 0) {
                  console.log(`Updating ${roomsSnap.size} rooms from ${oldUid} to ${user.uid}`);
                  roomsSnap.forEach((roomDoc) => {
                    batch.update(roomDoc.ref, { supervisorId: user.uid });
                  });
                }
                
                // 2. Delete the old profile
                batch.delete(otherDoc.ref);
              }
              
              // 3. Ensure real profile exists with the new UID
              batch.set(docRef, profileData, { merge: true });
              
              await batch.commit();
              console.log('Migration batch committed');
            } else if (docSnap.exists()) {
              // Current UID already has a profile
              const existingProfile = docSnap.data() as UserProfile;
              if (shouldBeAdmin && existingProfile.role !== 'admin') {
                profileData = { ...existingProfile, role: 'admin' as const };
                await setDoc(docRef, profileData, { merge: true });
              } else {
                profileData = existingProfile;
              }
            } else {
              // No other docs, and no doc for current UID
              profileData = {
                uid: user.uid,
                email: user.email || '',
                name: user.displayName || (user.email?.split('@')[0] || 'User'),
                role: shouldBeAdmin ? 'admin' : 'supervisor',
              };
              console.log('Creating new profile:', profileData);
              await setDoc(docRef, profileData);
            }
          } else if (docSnap.exists()) {
            const existingProfile = docSnap.data() as UserProfile;
            if (shouldBeAdmin && existingProfile.role !== 'admin') {
              profileData = { ...existingProfile, role: 'admin' as const };
              await setDoc(docRef, profileData, { merge: true });
            } else {
              profileData = existingProfile;
            }
          } else {
            profileData = {
              uid: user.uid,
              email: user.email || '',
              name: user.displayName || (user.email?.split('@')[0] || 'User'),
              role: shouldBeAdmin ? 'admin' : 'supervisor',
            };
            console.log('Creating new profile:', profileData);
            await setDoc(docRef, profileData);
          }
          
          setProfile(profileData);
        } else {
          setProfile(null);
        }
      } catch (error) {
        console.error('Auth state change error:', error);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleGoogleLogin = async () => {
    const provider = new GoogleAuthProvider();
    setError('');
    try {
      await signInWithPopup(auth, provider);
    } catch (err: any) {
      console.error('Login error:', err);
      if (err.code === 'auth/popup-blocked') {
        setError('Popup diblokir oleh browser. Silakan izinkan popup untuk situs ini atau coba gunakan browser lain (seperti Chrome).');
      } else if (err.code === 'auth/popup-closed-by-user') {
        setError('Login dibatalkan. Silakan coba lagi.');
      } else {
        setError(`Gagal masuk dengan Google: ${err.message || 'Terjadi kesalahan tidak diketahui'}`);
      }
    }
  };

  const handleCredentialsLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    // Map username to email for Firebase Auth and normalize to lowercase
    const trimmedUsername = username.trim().toLowerCase();
    let email = trimmedUsername;
    if (!trimmedUsername.includes('@')) {
      email = `${trimmedUsername}@smkn1sorkam.sch.id`;
    }
    
    const trimmedPassword = password.trim();
    
    try {
      await signInWithEmailAndPassword(auth, email, trimmedPassword);
    } catch (err: any) {
      console.error('Login error:', err);
      const authErr = err as AuthError;
      
      // Log detailed error for debugging (visible in console)
      console.log('Auth Error Code:', authErr.code);
      console.log('Auth Error Message:', authErr.message);

      if (authErr.code === 'auth/user-not-found') {
        setError('Akun tidak ditemukan. Pastikan Admin sudah mendaftarkan email Anda di sistem.');
      } else if (authErr.code === 'auth/invalid-email') {
        setError('Format username/email tidak valid. Pastikan tidak ada karakter aneh.');
      } else if (authErr.code === 'auth/wrong-password' || authErr.code === 'auth/invalid-credential') {
        setError('Username atau Password salah. Silakan periksa kembali.');
      } else if (authErr.code === 'auth/operation-not-allowed') {
        setError('Metode login Email/Password belum diaktifkan di Firebase Console. Silakan hubungi Admin untuk mengaktifkannya.');
      } else if (authErr.code === 'auth/network-request-failed') {
        setError('Koneksi internet tidak stabil atau diblokir oleh browser. Jika Anda menggunakan HP, silakan klik tombol "Buka di Tab Baru" di bawah untuk login yang lebih stabil.');
      } else if (authErr.code === 'auth/too-many-requests') {
        setError('Terlalu banyak percobaan login yang gagal. Akun Anda sementara dinonaktifkan. Silakan coba lagi nanti atau hubungi Admin.');
      } else if (authErr.code === 'auth/user-disabled') {
        setError('Akun Anda telah dinonaktifkan oleh Admin. Silakan hubungi Admin untuk informasi lebih lanjut.');
      } else {
        setError('Gagal masuk. Pastikan username/password benar dan koneksi internet stabil.');
      }
    }
  };

  const handleLogout = () => signOut(auth);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <Router>
        <Layout 
          user={user} 
          profile={profile} 
          appSettings={appSettings}
          handleLogout={handleLogout}
          isInIframe={isInIframe}
          loginMode={loginMode}
          setLoginMode={setLoginMode}
          error={error}
          setError={setError}
          username={username}
          setUsername={setUsername}
          password={password}
          setPassword={setPassword}
          showPassword={showPassword}
          setShowPassword={setShowPassword}
          showHelpModal={showHelpModal}
          setShowHelpModal={setShowHelpModal}
          handleCredentialsLogin={handleCredentialsLogin}
          handleGoogleLogin={handleGoogleLogin}
          isCheckingConnection={isCheckingConnection}
          setIsCheckingConnection={setIsCheckingConnection}
        />
      </Router>
    </ErrorBoundary>
  );
}

function Layout({ 
  user, 
  profile, 
  appSettings,
  handleLogout, 
  isInIframe, 
  loginMode, 
  setLoginMode, 
  error, 
  setError, 
  username, 
  setUsername, 
  password, 
  setPassword, 
  showPassword, 
  setShowPassword, 
  showHelpModal,
  setShowHelpModal,
  handleCredentialsLogin, 
  handleGoogleLogin,
  isCheckingConnection,
  setIsCheckingConnection
}: any) {
  const location = useLocation();
  const isSignaturePage = location.pathname.startsWith('/signature/');

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Navigation */}
      {!isSignaturePage && (
        <nav className="bg-white/80 backdrop-blur-xl border-b border-slate-100 sticky top-0 z-50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between h-20">
              <div className="flex items-center gap-4">
                <Link to="/" className="flex items-center gap-3 group">
                  <div className="w-12 h-12 academic-gradient rounded-2xl flex items-center justify-center shadow-lg shadow-primary/20 group-hover:scale-110 transition-transform">
                    <School className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <span className="text-xl font-black text-slate-900 tracking-tight block leading-none">SMKN 1 SORKAM</span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Official Website</span>
                  </div>
                </Link>
              </div>

              <div className="flex items-center gap-2 sm:gap-4">
                <div className="hidden md:flex items-center gap-1 mr-4 border-r border-slate-100 pr-4">
                  <Link 
                    to="/" 
                    className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${location.pathname === '/' ? 'text-primary bg-primary/5' : 'text-slate-500 hover:text-primary hover:bg-slate-50'}`}
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    Beranda
                  </Link>
                  
                  {profile?.role === 'admin' && (
                    <>
                      <Link 
                        to="/profil" 
                        className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${location.pathname === '/profil' ? 'text-primary bg-primary/5' : 'text-slate-500 hover:text-primary hover:bg-slate-50'}`}
                      >
                        <History className="w-4 h-4" />
                        Profil
                      </Link>
                      <Link 
                        to="/guru-staf" 
                        className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${location.pathname === '/guru-staf' ? 'text-primary bg-primary/5' : 'text-slate-500 hover:text-primary hover:bg-slate-50'}`}
                      >
                        <Users className="w-4 h-4" />
                        Guru & TU
                      </Link>
                      <Link 
                        to="/berita" 
                        className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${location.pathname === '/berita' ? 'text-primary bg-primary/5' : 'text-slate-500 hover:text-primary hover:bg-slate-50'}`}
                      >
                        <Newspaper className="w-4 h-4" />
                        Berita
                      </Link>
                      <Link 
                        to="/galeri" 
                        className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${location.pathname === '/galeri' ? 'text-primary bg-primary/5' : 'text-slate-500 hover:text-primary hover:bg-slate-50'}`}
                      >
                        <Camera className="w-4 h-4" />
                        Galeri
                      </Link>
                      <Link 
                        to="/kontak" 
                        className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${location.pathname === '/kontak' ? 'text-primary bg-primary/5' : 'text-slate-500 hover:text-primary hover:bg-slate-50'}`}
                      >
                        <MessageSquare className="w-4 h-4" />
                        Kontak
                      </Link>
                    </>
                  )}

                  <div className="h-6 w-px bg-slate-100 mx-2"></div>
                  <Link 
                    to="/inventaris" 
                    className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${location.pathname === '/inventaris' ? 'text-primary bg-primary/5' : 'text-slate-500 hover:text-primary hover:bg-slate-50'}`}
                  >
                    <Package className="w-4 h-4" />
                    Inventaris
                  </Link>
                  
                  {/* Conditional Complaints Link */}
                  {(profile?.role === 'admin' || (profile?.role === 'supervisor' && appSettings?.complaintAccessRoles?.includes('supervisor'))) && (
                    <Link 
                      to="/admin/website?tab=complaints" 
                      className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${location.pathname === '/admin/website' && new URLSearchParams(location.search).get('tab') === 'complaints' ? 'text-primary bg-primary/5' : 'text-slate-500 hover:text-primary hover:bg-slate-50'}`}
                    >
                      <MessageSquare className="w-4 h-4" />
                      Pengaduan
                    </Link>
                  )}
                  {profile?.role === 'admin' && (
                    <Link 
                      to="/borrowings" 
                      className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${location.pathname === '/borrowings' ? 'text-primary bg-primary/5' : 'text-slate-500 hover:text-primary hover:bg-slate-50'}`}
                    >
                      <ClipboardList className="w-4 h-4" />
                      Peminjaman
                    </Link>
                  )}
                  {(profile?.role === 'admin' || (profile?.role === 'supervisor' && appSettings?.allowedSupervisorUids?.includes(profile.uid))) && (
                    <Link 
                      to="/admin/website" 
                      className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${location.pathname === '/admin/website' ? 'text-primary bg-primary/5' : 'text-slate-500 hover:text-primary hover:bg-slate-50'}`}
                    >
                      <ExternalLink className="w-4 h-4" />
                      Website
                    </Link>
                  )}
                  {profile?.role === 'admin' && (
                    <Link 
                      to="/admin" 
                      className={`px-3 py-2 rounded-md text-sm font-medium flex items-center gap-2 transition-colors ${location.pathname === '/admin' ? 'text-blue-600 bg-blue-50' : 'text-gray-600 hover:text-blue-600'}`}
                    >
                      <Users className="w-4 h-4" />
                      Manajemen
                    </Link>
                  )}
                </div>

                {user ? (
                  <>
                    <div className="text-right hidden sm:block">
                      <p className="text-sm font-medium text-gray-900">{profile?.name}</p>
                      <p className="text-xs text-gray-500 capitalize">{profile?.role}</p>
                    </div>
                    <div className="p-1.5 bg-gray-50 rounded-full sm:hidden">
                      <User className="w-5 h-5 text-gray-400" />
                    </div>
                    <button
                      onClick={handleLogout}
                      className="p-2.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                      title="Logout"
                    >
                      <LogOut className="w-6 h-6" />
                    </button>
                  </>
                ) : (
                  <Link 
                    to="/login" 
                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-100"
                  >
                    <LogIn className="w-4 h-4" /> Masuk
                  </Link>
                )}
              </div>
            </div>
          </div>
        </nav>
      )}

      {/* Mobile Bottom Navigation */}
      {!isSignaturePage && (
        <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-6 py-3 flex justify-around items-center z-50 shadow-[0_-4px_10px_rgba(0,0,0,0.05)]">
          <Link 
            to="/" 
            className={`flex flex-col items-center gap-1 ${location.pathname === '/' ? 'text-blue-600' : 'text-gray-400'}`}
          >
            <LayoutDashboard className="w-6 h-6" />
            <span className="text-[10px] font-medium">Beranda</span>
          </Link>
          <Link 
            to="/berita" 
            className={`flex flex-col items-center gap-1 ${location.pathname === '/berita' ? 'text-blue-600' : 'text-gray-400'}`}
          >
            <Newspaper className="w-6 h-6" />
            <span className="text-[10px] font-medium">Berita</span>
          </Link>
          <Link 
            to="/inventaris" 
            className={`flex flex-col items-center gap-1 ${location.pathname === '/inventaris' ? 'text-blue-600' : 'text-gray-400'}`}
          >
            <Package className="w-6 h-6" />
            <span className="text-[10px] font-medium">Inventaris</span>
          </Link>
          {profile?.role === 'admin' && (
            <Link 
              to="/borrowings" 
              className={`flex flex-col items-center gap-1 ${location.pathname === '/borrowings' ? 'text-blue-600' : 'text-gray-400'}`}
            >
              <ClipboardList className="w-6 h-6" />
              <span className="text-[10px] font-medium">Peminjaman</span>
            </Link>
          )}
          {(profile?.role === 'admin' || (profile?.role === 'supervisor' && appSettings?.allowedSupervisorUids?.includes(profile.uid))) && (
            <Link 
              to="/admin/website" 
              className={`flex flex-col items-center gap-1 ${location.pathname === '/admin/website' ? 'text-blue-600' : 'text-gray-400'}`}
            >
              <Globe className="w-6 h-6" />
              <span className="text-[10px] font-medium">Website</span>
            </Link>
          )}
          {profile?.role === 'admin' && (
            <Link 
              to="/admin" 
              className={`flex flex-col items-center gap-1 ${location.pathname === '/admin' ? 'text-blue-600' : 'text-gray-400'}`}
            >
              <Users className="w-6 h-6" />
              <span className="text-[10px] font-medium">Manajemen</span>
            </Link>
          )}
          {user ? (
            <button 
              onClick={handleLogout}
              className="flex flex-col items-center gap-1 text-gray-400"
            >
              <LogOut className="w-6 h-6" />
              <span className="text-[10px] font-medium">Keluar</span>
            </button>
          ) : (
            <Link 
              to="/login" 
              className={`flex flex-col items-center gap-1 ${location.pathname === '/login' ? 'text-blue-600' : 'text-gray-400'}`}
            >
              <LogIn className="w-6 h-6" />
              <span className="text-[10px] font-medium">Masuk</span>
            </Link>
          )}
        </div>
      )}

      {/* Main Content */}
      <main className={`flex-1 ${!isSignaturePage ? 'max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-8' : ''}`}>
        <Routes>
            <Route path="/" element={<Home />} />
            <Route 
              path="/inventaris" 
              element={
                profile?.role === 'admin' ? <AdminDashboard /> : <SupervisorDashboard />
              } 
            />
            <Route 
              path="/admin" 
              element={
                profile?.role === 'admin' ? <AdminDashboard /> : <Navigate to="/inventaris" />
              } 
            />
            <Route 
              path="/admin/website" 
              element={
                (profile?.role === 'admin' || (profile?.role === 'supervisor' && appSettings?.complaintAccessRoles?.includes('supervisor'))) 
                  ? <AdminWebsite /> 
                  : <Navigate to="/inventaris" />
              } 
            />
            <Route 
              path="/borrowings" 
              element={
                profile?.role === 'admin' ? <BorrowingList /> : <Navigate to="/inventaris" />
              } 
            />
            <Route path="/room/:roomId" element={<RoomDetails />} />
            <Route path="/signature/:borrowingId/:type" element={<SignaturePage />} />
            
            {/* Public Website Routes */}
            <Route path="/profil" element={<PublicProfile />} />
            <Route path="/guru-staf" element={<PublicStaff />} />
            <Route path="/berita" element={<PublicNews />} />
            <Route path="/galeri" element={<PublicGallery />} />
            <Route path="/kontak" element={<PublicContact />} />
            <Route path="/login" element={user ? <Navigate to="/inventaris" /> : (
              <div className="min-h-[calc(100vh-16rem)] flex flex-col items-center justify-center p-4">
                <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8">
                  <div className="text-center mb-8">
                    <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-6">
                      <School className="w-10 h-10 text-blue-600" />
                    </div>
                    <h1 className="text-3xl font-bold text-gray-900 mb-2">Website SMK Negeri 1 Sorkam</h1>
                    <p className="text-gray-600">Sistem Inventaris & Manajemen Aset</p>
                  </div>

                  {isInIframe && (
                    <div className="mb-6 space-y-3">
                      <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-800 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                        <p>
                          <strong>PENTING:</strong> Anda sedang membuka aplikasi di dalam mode pratinjau. 
                          Login di HP sering gagal jika tidak dibuka di tab baru.
                        </p>
                      </div>
                      <button
                        onClick={() => window.open(window.location.href, '_blank')}
                        className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-amber-200 transition-all active:scale-95"
                      >
                        <ExternalLink className="w-4 h-4" /> Buka di Tab Baru (WAJIB UNTUK HP)
                      </button>
                      <div className="relative">
                        <div className="absolute inset-0 flex items-center">
                          <span className="w-full border-t border-gray-200"></span>
                        </div>
                        <div className="relative flex justify-center text-xs uppercase">
                          <span className="bg-white px-2 text-gray-400">Atau tetap di sini</span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex bg-gray-100 p-1 rounded-xl mb-6">
                    <button
                      onClick={() => setLoginMode('credentials')}
                      className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${loginMode === 'credentials' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                    >
                      Username
                    </button>
                    <button
                      onClick={() => setLoginMode('google')}
                      className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${loginMode === 'google' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                    >
                      Google
                    </button>
                  </div>

                  {loginMode === 'credentials' ? (
                    <form onSubmit={handleCredentialsLogin} className="space-y-4">
                      {error && (
                        <div className="bg-red-50 text-red-600 p-4 rounded-xl text-sm border border-red-100">
                          <div className="flex items-center gap-2 font-bold mb-1">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" />
                            Gagal Masuk
                          </div>
                          <p className="opacity-90 leading-relaxed mb-3">{error}</p>
                          {error.includes('Koneksi') && (
                            <button
                              type="button"
                              onClick={() => window.open(window.location.href, '_blank')}
                              className="w-full py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all"
                            >
                              <ExternalLink className="w-3 h-3" /> Buka di Tab Baru (Solusi Utama)
                            </button>
                          )}
                        </div>
                      )}
                      <div className="bg-blue-50 p-3 rounded-lg border border-blue-100 mb-4">
                        <p className="text-[11px] text-blue-700 leading-tight">
                          <strong>Tips:</strong> Gunakan username yang diberikan Admin. Email otomatis ditambahkan: <em>@smkn1sorkam.sch.id</em>
                        </p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Username</label>
                        <div className="relative">
                          <User className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            required
                            autoCapitalize="none"
                            autoCorrect="off"
                            autoComplete="username"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                            placeholder="Masukkan username"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                        <div className="relative">
                          <Lock className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type={showPassword ? "text" : "password"}
                            required
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full pl-10 pr-12 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                            placeholder="Masukkan password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between mt-2">
                        <button
                          type="button"
                          onClick={() => setShowHelpModal(true)}
                          className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                        >
                          <HelpCircle className="w-3 h-3" /> Bantuan Login
                        </button>
                        <button
                          type="button"
                          onClick={() => alert('Silakan hubungi Admin Sekolah untuk mereset password Anda.')}
                          className="text-xs text-gray-500 hover:underline"
                        >
                          Lupa Password?
                        </button>
                      </div>

                      <button
                        type="submit"
                        className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-xl transition-all shadow-lg hover:shadow-blue-200"
                      >
                        Masuk
                      </button>

                      <div className="mt-6 pt-6 border-t border-gray-100">
                        <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Tips Login HP:</h4>
                        <ul className="text-[11px] text-gray-500 space-y-2 list-disc ml-4">
                          <li>Gunakan ikon <strong>Mata</strong> untuk memastikan password sudah benar.</li>
                          <li>Matikan <strong>Auto-Capitalize</strong> (huruf besar otomatis) di keyboard HP Anda.</li>
                          <li>Pastikan tidak ada <strong>Spasi</strong> di akhir username atau password.</li>
                          <li>Jika tetap gagal, coba login menggunakan <strong>Laptop</strong> terlebih dahulu.</li>
                        </ul>
                        <button
                          type="button"
                          onClick={async () => {
                            setIsCheckingConnection(true);
                            try {
                              await getDocFromServer(doc(db, 'system', 'ping'));
                              alert('Koneksi ke Database: OK (Berhasil)');
                            } catch (e: any) {
                              if (e.code === 'permission-denied' || e.code === 'not-found') {
                                alert('Koneksi ke Database: OK (Server Merespons)');
                              } else {
                                alert('Koneksi Bermasalah: ' + e.message);
                              }
                            } finally {
                              setIsCheckingConnection(false);
                            }
                          }}
                          disabled={isCheckingConnection}
                          className="mt-2 w-full text-[10px] text-gray-500 hover:text-blue-600 transition-colors flex items-center justify-center gap-1"
                        >
                          <RefreshCw className={`w-3 h-3 ${isCheckingConnection ? 'animate-spin' : ''}`} />
                          {isCheckingConnection ? 'Mengecek...' : 'Cek Status Server'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(window.location.href);
                            alert('URL berhasil disalin! Silakan buka Google Chrome dan tempel URL ini di sana.');
                          }}
                          className="mt-4 w-full text-[10px] text-blue-500 hover:text-blue-700 transition-colors font-medium"
                        >
                          Salin Link & Buka di Chrome
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            localStorage.clear();
                            sessionStorage.clear();
                            window.location.reload();
                          }}
                          className="mt-4 w-full text-[10px] text-gray-400 hover:text-blue-600 transition-colors underline"
                        >
                          Masih bermasalah? Klik untuk Reset Sesi & Refresh
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="space-y-4">
                      {error && (
                        <div className="bg-red-50 text-red-600 p-4 rounded-xl text-sm border border-red-100">
                          <div className="flex items-center gap-2 font-bold mb-1">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" />
                            Gagal Masuk
                          </div>
                          <p className="opacity-90 leading-relaxed mb-3">{error}</p>
                          {error.includes('Koneksi') && (
                            <button
                              type="button"
                              onClick={() => window.open(window.location.href, '_blank')}
                              className="w-full py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all"
                            >
                              <ExternalLink className="w-3 h-3" /> Buka di Tab Baru (Solusi Utama)
                            </button>
                          )}
                        </div>
                      )}
                      <button
                        onClick={handleGoogleLogin}
                        className="w-full flex items-center justify-center gap-3 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 font-semibold py-3 px-6 rounded-xl transition-all shadow-sm"
                      >
                        <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-5 h-5" alt="Google" />
                        Masuk dengan Google
                      </button>
                      <div className="mt-6 pt-6 border-t border-gray-100">
                        <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Tips Google Login HP:</h4>
                        <ul className="text-[11px] text-gray-500 space-y-2 list-disc ml-4">
                          <li>Gunakan browser <strong>Google Chrome</strong> untuk hasil terbaik.</li>
                          <li>Jika muncul pesan "Popup diblokir", klik <strong>Selalu Izinkan</strong> di baris alamat browser.</li>
                          <li>Pastikan Anda login ke akun Google yang benar di HP Anda.</li>
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </main>

        {!isSignaturePage && (
          <footer className="bg-white border-t border-gray-200 py-6">
            <div className="max-w-7xl mx-auto px-4 text-center text-gray-500 text-sm">
              &copy; 2026 Website SMK Negeri 1 Sorkam - Sistem Inventaris & Manajemen Aset
            </div>
          </footer>
        )}

        {/* Help Modal */}
        {showHelpModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
              <div className="p-6 bg-blue-600 text-white">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <HelpCircle className="w-6 h-6" /> Panduan Login
                  </h3>
                  <button onClick={() => setShowHelpModal(false)} className="p-1 hover:bg-white/20 rounded-full transition-colors">
                    <X className="w-6 h-6" />
                  </button>
                </div>
                <p className="text-blue-100 text-sm">Ikuti langkah-langkah berikut jika Anda kesulitan masuk ke sistem.</p>
              </div>
              <div className="p-6 space-y-6">
                <div className="space-y-4">
                  <div className="flex gap-4">
                    <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold shrink-0">1</div>
                    <div>
                      <h4 className="font-bold text-gray-900">Gunakan Username</h4>
                      <p className="text-sm text-gray-600">Masukkan username yang diberikan Admin (contoh: <strong>budi</strong>). Anda tidak perlu mengetik <em>@smkn1sorkam.sch.id</em>.</p>
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold shrink-0">2</div>
                    <div>
                      <h4 className="font-bold text-gray-900">Periksa Password</h4>
                      <p className="text-sm text-gray-600">Klik ikon <strong>Mata</strong> untuk melihat password yang Anda ketik. Pastikan tidak ada spasi di awal atau akhir.</p>
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold shrink-0">3</div>
                    <div>
                      <h4 className="font-bold text-gray-900">Hubungi Admin</h4>
                      <p className="text-sm text-gray-600">Jika tetap gagal, kemungkinan akun Anda <strong>Belum Diaktifkan</strong> oleh Admin. Silakan lapor ke Admin Sekolah.</p>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setShowHelpModal(false)}
                  className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-gray-900 font-bold rounded-xl transition-colors"
                >
                  Tutup Panduan
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
}
