import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { GalleryPhoto } from '../types';
import { Camera, Calendar, X, Maximize2 } from 'lucide-react';

export default function PublicGallery() {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPhoto, setSelectedPhoto] = useState<GalleryPhoto | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(query(collection(db, 'gallery'), orderBy('date', 'desc')), (snap) => {
      setPhotos(snap.docs.map(d => ({ id: d.id, ...d.data() } as GalleryPhoto)));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'gallery');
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

  return (
    <div className="max-w-7xl mx-auto space-y-12 py-8 px-4">
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold text-gray-900">Galeri Foto Kegiatan</h1>
        <p className="text-gray-500 max-w-2xl mx-auto">Momen-momen berharga dan dokumentasi kegiatan di lingkungan SMK Negeri 1 Sorkam.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {photos.map(p => (
          <div 
            key={p.id} 
            onClick={() => setSelectedPhoto(p)}
            className="group relative aspect-square bg-gray-100 rounded-[2rem] overflow-hidden cursor-pointer shadow-sm hover:shadow-2xl transition-all"
          >
            <img 
              src={p.imageUrl} 
              alt={p.title} 
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" 
              referrerPolicy="no-referrer" 
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-all duration-300 p-6 flex flex-col justify-end">
              <div className="flex items-center gap-2 text-[10px] font-bold text-white/70 uppercase mb-2">
                <Calendar className="w-3 h-3" />
                {new Date(p.date).toLocaleDateString('id-ID')}
              </div>
              <h3 className="text-white font-bold text-lg leading-tight line-clamp-2">{p.title}</h3>
              <div className="mt-4 flex justify-end">
                <div className="w-10 h-10 bg-white/20 backdrop-blur-md rounded-full flex items-center justify-center text-white">
                  <Maximize2 className="w-5 h-5" />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {photos.length === 0 && (
        <div className="text-center py-20 bg-white rounded-[2.5rem] border border-dashed border-gray-200">
          <Camera className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <p className="text-gray-400">Belum ada foto kegiatan.</p>
        </div>
      )}

      {/* Lightbox */}
      {selectedPhoto && (
        <div className="fixed inset-0 bg-black/95 z-[100] flex items-center justify-center p-4 sm:p-8 animate-in fade-in duration-300">
          <button 
            onClick={() => setSelectedPhoto(null)}
            className="absolute top-6 right-6 p-3 bg-white/10 hover:bg-white/20 rounded-full text-white transition-all"
          >
            <X className="w-6 h-6" />
          </button>
          
          <div className="max-w-5xl w-full flex flex-col items-center gap-6">
            <div className="relative w-full aspect-video sm:aspect-auto sm:max-h-[70vh] rounded-3xl overflow-hidden shadow-2xl">
              <img 
                src={selectedPhoto.imageUrl} 
                alt={selectedPhoto.title} 
                className="w-full h-full object-contain" 
                referrerPolicy="no-referrer" 
              />
            </div>
            <div className="text-center space-y-2 max-w-2xl">
              <div className="flex items-center justify-center gap-2 text-xs font-bold text-gray-400 uppercase">
                <Calendar className="w-4 h-4" />
                {new Date(selectedPhoto.date).toLocaleDateString('id-ID')}
              </div>
              <h2 className="text-2xl font-bold text-white">{selectedPhoto.title}</h2>
              {selectedPhoto.description && (
                <p className="text-gray-400 text-sm leading-relaxed">{selectedPhoto.description}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
