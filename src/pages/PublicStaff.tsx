import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { Staff, Functionary } from '../types';
import { Users, User, ShieldCheck } from 'lucide-react';

export default function PublicStaff() {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [functionaries, setFunctionaries] = useState<Functionary[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<'all' | 'guru' | 'tu' | 'fungsionaris'>('all');

  useEffect(() => {
    const unsubStaff = onSnapshot(query(collection(db, 'staff'), orderBy('order', 'asc')), (snap) => {
      setStaff(snap.docs.map(d => ({ id: d.id, ...d.data() } as Staff)));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'staff'));
    const unsubFunc = onSnapshot(query(collection(db, 'functionaries'), orderBy('order', 'asc')), (snap) => {
      setFunctionaries(snap.docs.map(d => ({ id: d.id, ...d.data() } as Functionary)));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'functionaries');
      setLoading(false);
    });
    return () => { unsubStaff(); unsubFunc(); };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const filteredStaff = staff.filter(s => activeFilter === 'all' || s.role === activeFilter);
  const showFunctionaries = activeFilter === 'all' || activeFilter === 'fungsionaris';

  return (
    <div className="max-w-7xl mx-auto space-y-12 py-8">
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold text-gray-900">Guru & Tenaga Kependidikan</h1>
        <p className="text-gray-500 max-w-2xl mx-auto">Mengenal para pendidik dan staf profesional yang berdedikasi di SMK Negeri 1 Sorkam.</p>
      </div>

      {/* Filter */}
      <div className="flex justify-center gap-2 overflow-x-auto pb-2 no-scrollbar">
        {[
          { id: 'all', label: 'Semua', icon: Users },
          { id: 'fungsionaris', label: 'Fungsionaris', icon: ShieldCheck },
          { id: 'guru', label: 'Guru', icon: User },
          { id: 'tu', label: 'Tata Usaha', icon: User },
        ].map(filter => (
          <button
            key={filter.id}
            onClick={() => setActiveFilter(filter.id as any)}
            className={`flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-bold transition-all ${
              activeFilter === filter.id 
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-100' 
                : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-100'
            }`}
          >
            <filter.icon className="w-4 h-4" />
            {filter.label}
          </button>
        ))}
      </div>

      {/* Functionaries Section */}
      {showFunctionaries && functionaries.length > 0 && (
        <section className="space-y-8">
          <div className="flex items-center gap-3 px-4">
            <div className="h-8 w-1.5 bg-blue-600 rounded-full"></div>
            <h2 className="text-2xl font-bold text-gray-900">Fungsionaris Sekolah</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 px-4">
            {functionaries.map(f => (
              <div key={f.id} className="bg-white rounded-[2rem] p-6 border border-gray-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all text-center group">
                <div className="w-32 h-32 mx-auto rounded-3xl bg-gray-100 mb-6 overflow-hidden ring-4 ring-blue-50 group-hover:ring-blue-100 transition-all">
                  {f.photoUrl ? (
                    <img src={f.photoUrl} alt={f.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-300"><User className="w-16 h-16" /></div>
                  )}
                </div>
                <h3 className="font-bold text-gray-900 text-lg mb-1">{f.name}</h3>
                <p className="text-blue-600 font-bold text-sm">{f.position}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Staff Section */}
      {(activeFilter === 'all' || activeFilter === 'guru' || activeFilter === 'tu') && (
        <section className="space-y-8">
          <div className="flex items-center gap-3 px-4">
            <div className="h-8 w-1.5 bg-blue-600 rounded-full"></div>
            <h2 className="text-2xl font-bold text-gray-900">
              {activeFilter === 'guru' ? 'Dewan Guru' : activeFilter === 'tu' ? 'Staf Tata Usaha' : 'Guru & Staf'}
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 px-4">
            {filteredStaff.map(s => (
              <div key={s.id} className="bg-white rounded-[2rem] p-6 border border-gray-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all group">
                <div className="w-full aspect-[4/5] rounded-2xl bg-gray-100 mb-6 overflow-hidden relative">
                  {s.photoUrl ? (
                    <img src={s.photoUrl} alt={s.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-300"><User className="w-20 h-20" /></div>
                  )}
                  <div className="absolute top-4 right-4">
                    <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase ${s.role === 'guru' ? 'bg-blue-600 text-white' : 'bg-amber-500 text-white'}`}>
                      {s.role}
                    </span>
                  </div>
                </div>
                <h3 className="font-bold text-gray-900 text-lg mb-1">{s.name}</h3>
                {s.subject && <p className="text-gray-500 text-sm mb-2">{s.subject}</p>}
                {s.nip && <p className="text-[10px] text-gray-400 font-mono">NIP. {s.nip}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {filteredStaff.length === 0 && (!showFunctionaries || functionaries.length === 0) && (
        <div className="text-center py-20 bg-white rounded-[2.5rem] border border-dashed border-gray-200">
          <Users className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <p className="text-gray-400">Data tidak ditemukan.</p>
        </div>
      )}
    </div>
  );
}
