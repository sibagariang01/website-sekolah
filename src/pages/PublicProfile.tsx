import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { SchoolProfile } from '../types';
import { History, Target, Info } from 'lucide-react';

export default function PublicProfile() {
  const [profiles, setProfiles] = useState<SchoolProfile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'school_profile'), (snap) => {
      setProfiles(snap.docs.map(d => ({ id: d.id, ...d.data() } as SchoolProfile)));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'school_profile');
      setLoading(false);
    });
    return unsub;
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const history = profiles.find(p => p.type === 'history');
  const visionMission = profiles.find(p => p.type === 'vision_mission');
  const general = profiles.filter(p => p.type === 'profile');

  return (
    <div className="max-w-4xl mx-auto space-y-12 py-8">
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold text-gray-900">Profil Sekolah</h1>
        <p className="text-gray-500 max-w-2xl mx-auto">Mengenal lebih dekat SMK Negeri 1 Sorkam, sejarah, visi, misi, dan nilai-nilai yang kami pegang teguh.</p>
      </div>

      {history && (
        <section className="bg-white rounded-[2.5rem] p-8 sm:p-12 border border-gray-100 shadow-sm">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 bg-blue-100 rounded-2xl flex items-center justify-center text-blue-600">
              <History className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900">{history.title}</h2>
          </div>
          <div className="prose prose-blue max-w-none text-gray-600 leading-relaxed whitespace-pre-wrap">
            {history.content}
          </div>
        </section>
      )}

      {visionMission && (
        <section className="bg-blue-600 rounded-[2.5rem] p-8 sm:p-12 text-white shadow-xl shadow-blue-100">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center text-white">
              <Target className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-bold">{visionMission.title}</h2>
          </div>
          <div className="prose prose-invert max-w-none leading-relaxed whitespace-pre-wrap">
            {visionMission.content}
          </div>
        </section>
      )}

      {general.map(p => (
        <section key={p.id} className="bg-white rounded-[2.5rem] p-8 sm:p-12 border border-gray-100 shadow-sm">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 bg-gray-100 rounded-2xl flex items-center justify-center text-gray-600">
              <Info className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900">{p.title}</h2>
          </div>
          <div className="prose prose-blue max-w-none text-gray-600 leading-relaxed whitespace-pre-wrap">
            {p.content}
          </div>
        </section>
      ))}

      {profiles.length === 0 && (
        <div className="text-center py-20 bg-white rounded-[2.5rem] border border-dashed border-gray-200">
          <Info className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <p className="text-gray-400">Informasi profil belum tersedia.</p>
        </div>
      )}
    </div>
  );
}
