import React, { useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInAnonymously, 
  onAuthStateChanged 
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  addDoc, 
  onSnapshot, 
  serverTimestamp, 
  query,
  orderBy
} from 'firebase/firestore';
import { 
  Box, 
  Send, 
  User, 
  Clock, 
  Package, 
  LogOut, 
  Activity,
  CheckCircle2,
  AlertTriangle,
  ClipboardList,
  Search
} from 'lucide-react';

// =========================================================================
// KONFIGURASI FIREBASE ANDA
// =========================================================================
const firebaseConfig = {
  apiKey: "AIzaSyCfUrJh5xzYdrTuxwGQF_OyZly0Qsbhm2c",
  authDomain: "gudangkita-bb383.firebaseapp.com",
  projectId: "gudangkita-bb383",
  storageBucket: "gudangkita-bb383.firebasestorage.app",
  messagingSenderId: "571341840812",
  appId: "1:571341840812:web:479bff6924a3d4cd5b9a09"
};

// Inisialisasi Firebase Aman
let app, auth, db;
try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
} catch (e) {
  console.error("Firebase Init Error (Cek Config):", e);
}

const APP_NAME = "GudangKita v1";

export default function App() {
  // --- STATE ---
  const [user, setUser] = useState(null);
  const [username, setUsername] = useState('');
  const [isJoined, setIsJoined] = useState(false);
  const [guestMode, setGuestMode] = useState(false);
  const [loading, setLoading] = useState(true);

  // --- EFFECT: Load Tailwind & Auth ---
  useEffect(() => {
    // 1. INJEKSI DESAIN (FIX TAMPILAN RUSAK)
    const script = document.createElement('script');
    script.src = "https://cdn.tailwindcss.com";
    document.head.appendChild(script);

    // 2. Auth Logic
    const initAuth = async () => {
       try {
         if (auth) {
            await signInAnonymously(auth);
         }
       } catch (err) {
         // Auto-fallback ke Guest Mode jika auth error
         if (err.code === 'auth/configuration-not-found' || err.code === 'auth/operation-not-allowed') {
            setGuestMode(true);
            setUser({ uid: 'guest', isAnonymous: true });
         }
       }
       setLoading(false);
    };
    initAuth();

    const unsubscribe = auth ? onAuthStateChanged(auth, (u) => {
      if (u) {
        setUser(u);
        setLoading(false);
      }
    }) : () => {};

    return () => unsubscribe();
  }, []);

  // --- HANDLERS ---
  const handleJoin = (name) => {
    if (name.trim()) {
      setUsername(name);
      setIsJoined(true);
      localStorage.setItem('inventory_username', name);
    }
  };

  useEffect(() => {
    const savedName = localStorage.getItem('inventory_username');
    if (savedName) {
      setUsername(savedName);
      setIsJoined(true);
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('inventory_username');
    setIsJoined(false);
    setUsername('');
  };

  // --- RENDER LOADING ---
  if (loading) {
    return (
      <div className="min-h-screen bg-[#0f172a] flex flex-col items-center justify-center text-white">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-500 mb-4"></div>
        <p className="text-sm text-slate-400">Memuat Sistem...</p>
      </div>
    );
  }

  // --- RENDER UTAMA ---
  return (
    <div className="min-h-screen bg-[#0f172a] text-slate-200 font-sans">
      {/* Tampilkan Login atau Dashboard */}
      {!isJoined ? (
        <LoginScreen onJoin={handleJoin} />
      ) : (
        <Dashboard 
          user={user} 
          username={username} 
          onLogout={handleLogout} 
          isGuest={guestMode}
        />
      )}
    </div>
  );
}

// ==========================================
// HALAMAN 1: LOGIN
// ==========================================
function LoginScreen({ onJoin }) {
  const [name, setName] = useState('');

  return (
    <div className="flex items-center justify-center min-h-screen p-4 bg-gradient-to-br from-slate-900 to-slate-950">
      <div className="w-full max-w-md bg-slate-900 rounded-2xl border border-slate-800 shadow-2xl overflow-hidden p-8">
        
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-indigo-500/10 text-indigo-400 mb-4 ring-1 ring-indigo-500/30">
            <Package size={32} />
          </div>
          <h1 className="text-2xl font-bold text-white mb-2">Akses Gudang</h1>
          <p className="text-slate-400 text-sm">Masukkan identitas Anda untuk akses logistik.</p>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); onJoin(name); }} className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Nama Petugas</label>
            <input 
              type="text" 
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-3 text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
              placeholder="Contoh: Budi (Gudang A)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <button 
            type="submit"
            className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-3 rounded-lg shadow-lg hover:shadow-indigo-500/25 transition-all duration-200 active:scale-[0.98]"
          >
            Masuk Dashboard
          </button>
        </form>

        <div className="mt-6 text-center">
          <p className="text-xs text-slate-600">Sistem Logistik Real-time v1.2</p>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// HALAMAN 2: DASHBOARD (TABEL LOGISTIK)
// ==========================================
function Dashboard({ user, username, onLogout, isGuest }) {
  const [items, setItems] = useState([]);
  const [formData, setFormData] = useState({ item: '', qty: '', note: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notification, setNotification] = useState(null);

  // Fetch Data (Real-time)
  useEffect(() => {
    if (!user || !db) return;
    
    try {
      // Query simpel tanpa 'orderBy' kompleks untuk menghindari error index
      const q = query(collection(db, 'inventory_logs'));
      
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        // Sort manual di client (lebih aman untuk test mode)
        data.sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
        setItems(data);
      }, (err) => console.warn("Sync error:", err));
      
      return () => unsubscribe();
    } catch (e) {
      console.error("Db Error:", e);
    }
  }, [user]);

  // Handle Submit
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.item || !formData.qty) return;
    
    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'inventory_logs'), {
        itemName: formData.item,
        quantity: formData.qty,
        notes: formData.note,
        addedBy: username,
        timestamp: serverTimestamp(),
        type: 'IN' // Penanda barang masuk
      });

      setFormData({ item: '', qty: '', note: '' });
      setNotification('Data berhasil disimpan!');
      setTimeout(() => setNotification(null), 3000);
    } catch (error) {
      alert("Gagal simpan: " + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-4 lg:p-6 pb-20">
      
      {/* --- HEADER --- */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 bg-slate-900/50 p-4 rounded-xl border border-slate-800">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-500/20 p-2.5 rounded-lg text-indigo-400">
            <Activity size={24} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">Logistik Gudang</h1>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className={`w-2 h-2 rounded-full ${isGuest ? 'bg-amber-500' : 'bg-emerald-500'} animate-pulse`}></span>
              {isGuest ? 'Mode Tamu (Akses Terbatas)' : 'Sistem Online'}
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="text-right hidden md:block">
            <p className="text-sm font-medium text-white">{username}</p>
            <p className="text-xs text-slate-500">Petugas Aktif</p>
          </div>
          <button onClick={onLogout} className="p-2 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-red-400 transition-colors" title="Keluar">
            <LogOut size={20} />
          </button>
        </div>
      </header>

      {/* --- INPUT FORM --- */}
      <section className="bg-slate-900 rounded-xl border border-slate-800 shadow-lg overflow-hidden mb-8">
        <div className="p-4 border-b border-slate-800 flex items-center gap-2 bg-slate-800/30">
          <Box size={16} className="text-indigo-400" />
          <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wide">Input Barang Masuk</h2>
        </div>
        
        <form onSubmit={handleSubmit} className="p-5 grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-5">
            <label className="block text-xs text-slate-500 mb-1.5 ml-1">Nama Barang</label>
            <div className="relative">
              <Package size={16} className="absolute left-3 top-3 text-slate-600" />
              <input 
                type="text" 
                placeholder="Contoh: Kardus A1" 
                className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-10 pr-4 py-2.5 text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-colors"
                value={formData.item}
                onChange={e => setFormData({...formData, item: e.target.value})}
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs text-slate-500 mb-1.5 ml-1">Jumlah</label>
            <input 
              type="text" 
              placeholder="Qty" 
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2.5 text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-colors text-center"
              value={formData.qty}
              onChange={e => setFormData({...formData, qty: e.target.value})}
            />
          </div>

          <div className="md:col-span-3">
             <label className="block text-xs text-slate-500 mb-1.5 ml-1">Keterangan</label>
             <input 
              type="text" 
              placeholder="Opsional" 
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-4 py-2.5 text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-colors"
              value={formData.note}
              onChange={e => setFormData({...formData, note: e.target.value})}
            />
          </div>

          <div className="md:col-span-2 flex items-end">
            <button 
              type="submit" 
              disabled={isSubmitting}
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-2.5 rounded-lg flex items-center justify-center gap-2 shadow-lg transition-all active:scale-95 disabled:opacity-50"
            >
              {isSubmitting ? '...' : <><Send size={16} /> Input</>}
            </button>
          </div>
        </form>
      </section>

      {/* --- NOTIFIKASI --- */}
      {notification && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 bg-emerald-500 text-white px-6 py-3 rounded-full shadow-2xl flex items-center gap-2 z-50 animate-bounce">
          <CheckCircle2 size={18} /> {notification}
        </div>
      )}

      {/* --- TABEL DATA --- */}
      <section className="bg-slate-900 rounded-xl border border-slate-800 shadow-lg overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-800/30">
          <div className="flex items-center gap-2">
            <ClipboardList size={16} className="text-indigo-400" />
            <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wide">Riwayat Logistik</h2>
          </div>
          <div className="text-xs text-slate-500">Total: {items.length} Data</div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-950/50 text-slate-400 text-xs uppercase tracking-wider">
                <th className="p-4 font-medium border-b border-slate-800 w-16">No</th>
                <th className="p-4 font-medium border-b border-slate-800">Nama Barang</th>
                <th className="p-4 font-medium border-b border-slate-800 w-24 text-center">Qty</th>
                <th className="p-4 font-medium border-b border-slate-800">Keterangan</th>
                <th className="p-4 font-medium border-b border-slate-800">Petugas</th>
                <th className="p-4 font-medium border-b border-slate-800 text-right">Waktu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-sm text-slate-300">
              {items.length === 0 ? (
                <tr>
                  <td colSpan="6" className="p-8 text-center text-slate-500 italic">
                    Belum ada data barang masuk hari ini.
                  </td>
                </tr>
              ) : (
                items.map((item, index) => (
                  <tr key={item.id} className="hover:bg-slate-800/50 transition-colors group">
                    <td className="p-4 text-slate-500 font-mono">{index + 1}</td>
                    <td className="p-4 font-medium text-white">
                      {item.itemName}
                    </td>
                    <td className="p-4 text-center">
                      <span className="bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2.5 py-1 rounded-md font-bold text-xs">
                        {item.quantity}
                      </span>
                    </td>
                    <td className="p-4 text-slate-400 italic">
                      {item.notes || "-"}
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <User size={14} className="text-slate-500" />
                        {item.addedBy}
                      </div>
                    </td>
                    <td className="p-4 text-right text-slate-500 font-mono text-xs">
                      {item.timestamp?.seconds 
                        ? new Date(item.timestamp.seconds * 1000).toLocaleTimeString('id-ID', {hour: '2-digit', minute:'2-digit'})
                        : '...'
                      }
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}