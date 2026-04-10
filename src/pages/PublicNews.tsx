import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { News, Article } from '../types';
import { Newspaper, BookOpen, Calendar, User, ArrowRight, Search, Tag, X } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function PublicNews() {
  const [news, setNews] = useState<News[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'news' | 'articles'>('news');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedItem, setSelectedItem] = useState<News | Article | null>(null);

  useEffect(() => {
    const unsubNews = onSnapshot(query(collection(db, 'news'), orderBy('date', 'desc')), (snap) => {
      setNews(snap.docs.map(d => ({ id: d.id, ...d.data() } as News)));
    }, (error) => handleFirestoreError(error, OperationType.GET, 'news'));
    const unsubArticles = onSnapshot(query(collection(db, 'articles'), orderBy('date', 'desc')), (snap) => {
      setArticles(snap.docs.map(d => ({ id: d.id, ...d.data() } as Article)));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'articles');
      setLoading(false);
    });
    return () => { unsubNews(); unsubArticles(); };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const filteredNews = news.filter(n => n.title.toLowerCase().includes(searchTerm.toLowerCase()));
  const filteredArticles = articles.filter(a => a.title.toLowerCase().includes(searchTerm.toLowerCase()));

  return (
    <div className="max-w-7xl mx-auto space-y-12 py-8 px-4">
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold text-gray-900">Berita & Karya Tulis</h1>
        <p className="text-gray-500 max-w-2xl mx-auto">Ikuti perkembangan terbaru dan baca karya tulis inspiratif dari komunitas SMK Negeri 1 Sorkam.</p>
      </div>

      {/* Tabs and Search */}
      <div className="flex flex-col md:flex-row justify-between items-center gap-6">
        <div className="flex p-1.5 bg-gray-100 rounded-2xl w-full md:w-auto">
          <button
            onClick={() => setActiveTab('news')}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${
              activeTab === 'news' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <Newspaper className="w-4 h-4" />
            Berita & Kegiatan
          </button>
          <button
            onClick={() => setActiveTab('articles')}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${
              activeTab === 'articles' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Karya Tulis
          </button>
        </div>
        <div className="relative w-full md:w-80">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Cari judul..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-11 pr-4 py-3 bg-white border border-gray-100 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none shadow-sm"
          />
        </div>
      </div>

      {/* Content Grid */}
      {activeTab === 'news' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {filteredNews.map(n => (
            <article key={n.id} className="bg-white rounded-[2.5rem] overflow-hidden border border-gray-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all group">
              <div className="aspect-video bg-gray-100 overflow-hidden relative">
                {n.imageUrl ? (
                  <img src={n.imageUrl} alt={n.title} className="w-full h-full object-cover transition-transform group-hover:scale-110" referrerPolicy="no-referrer" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-300"><Newspaper className="w-12 h-12" /></div>
                )}
                <div className="absolute top-4 left-4">
                  <span className="px-3 py-1 bg-blue-600 text-white text-[10px] font-bold rounded-full uppercase">Berita</span>
                </div>
              </div>
              <div className="p-8 space-y-4">
                <div className="flex items-center gap-4 text-[10px] font-bold text-gray-400 uppercase">
                  <div className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {new Date(n.date).toLocaleDateString('id-ID')}</div>
                  {n.author && <div className="flex items-center gap-1"><User className="w-3 h-3" /> {n.author}</div>}
                </div>
                <h3 className="text-xl font-bold text-gray-900 group-hover:text-blue-600 transition-colors line-clamp-2">{n.title}</h3>
                <p className="text-gray-600 text-sm line-clamp-3 leading-relaxed">{n.content}</p>
                <div className="pt-4 border-t border-gray-50">
                  <button 
                    onClick={() => setSelectedItem(n)}
                    className="flex items-center gap-2 text-blue-600 font-bold text-sm hover:gap-3 transition-all"
                  >
                    Baca Selengkapnya <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
          {filteredNews.length === 0 && (
            <div className="col-span-full py-20 text-center bg-white rounded-[2.5rem] border border-dashed border-gray-200">
              <Newspaper className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-400">Berita tidak ditemukan.</p>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {filteredArticles.map(a => (
            <article key={a.id} className="bg-white rounded-[2.5rem] p-8 border border-gray-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all group">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4 text-[10px] font-bold text-gray-400 uppercase">
                    <div className="flex items-center gap-1"><User className="w-3 h-3" /> {a.author}</div>
                    <div className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {new Date(a.date).toLocaleDateString('id-ID')}</div>
                  </div>
                  {a.category && (
                    <span className="px-3 py-1 bg-purple-50 text-purple-600 text-[10px] font-bold rounded-full uppercase flex items-center gap-1">
                      <Tag className="w-3 h-3" /> {a.category}
                    </span>
                  )}
                </div>
                <h3 className="text-2xl font-bold text-gray-900 group-hover:text-blue-600 transition-colors">{a.title}</h3>
                <p className="text-gray-600 text-sm line-clamp-4 leading-relaxed">{a.content}</p>
                <div className="pt-6 flex justify-end">
                  <button 
                    onClick={() => setSelectedItem(a)}
                    className="flex items-center gap-2 text-blue-600 font-bold text-sm hover:gap-3 transition-all"
                  >
                    Baca Selengkapnya <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
          {filteredArticles.length === 0 && (
            <div className="col-span-full py-20 text-center bg-white rounded-[2.5rem] border border-dashed border-gray-200">
              <BookOpen className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-400">Karya tulis tidak ditemukan.</p>
            </div>
          )}
        </div>
      )}

      {/* Detail Modal */}
      {selectedItem && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-[2.5rem] max-w-3xl w-full max-h-[90vh] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 duration-200">
            <div className="p-6 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-white rounded-xl shadow-sm flex items-center justify-center text-blue-600">
                  {'imageUrl' in selectedItem ? <Newspaper className="w-5 h-5" /> : <BookOpen className="w-5 h-5" />}
                </div>
                <div>
                  <h2 className="text-lg font-bold text-gray-900 line-clamp-1">{selectedItem.title}</h2>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                    {new Date(selectedItem.date).toLocaleDateString('id-ID')} • {selectedItem.author || 'Admin'}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setSelectedItem(null)}
                className="p-2 hover:bg-gray-200 rounded-full transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <div className="p-8 overflow-y-auto space-y-6">
              {'imageUrl' in selectedItem && selectedItem.imageUrl && (
                <div className="aspect-video rounded-3xl overflow-hidden bg-gray-100">
                  <img src={selectedItem.imageUrl} alt={selectedItem.title} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                </div>
              )}
              
              <div className="prose prose-blue max-w-none">
                <p className="text-gray-600 leading-relaxed whitespace-pre-wrap">{selectedItem.content}</p>
              </div>
            </div>
            
            <div className="p-6 bg-gray-50 border-t border-gray-100 flex justify-end">
              <button 
                onClick={() => setSelectedItem(null)}
                className="px-8 py-3 bg-blue-600 text-white rounded-2xl font-bold shadow-lg shadow-blue-100 hover:bg-blue-700 transition-all"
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
