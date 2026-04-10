import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Package, ShieldCheck, Users, ClipboardList, ArrowRight, School, MapPin, Phone, Mail, History, Newspaper, Camera, BookOpen, MessageSquare, Facebook, Instagram, Youtube, Globe } from 'lucide-react';
import { db } from '../firebase';
import { collection, onSnapshot, query, orderBy, limit } from 'firebase/firestore';
import { News, ContactInfo } from '../types';
import { motion } from 'motion/react';

export default function Home() {
  const [news, setNews] = useState<News[]>([]);
  const [gallery, setGallery] = useState<any[]>([]);
  const [contact, setContact] = useState<ContactInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubNews = onSnapshot(query(collection(db, 'news'), orderBy('date', 'desc'), limit(3)), (snap) => {
      setNews(snap.docs.map(d => ({ id: d.id, ...d.data() } as News)));
    });

    const unsubGallery = onSnapshot(query(collection(db, 'gallery'), orderBy('date', 'desc'), limit(4)), (snap) => {
      setGallery(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });

    const unsubContact = onSnapshot(collection(db, 'contact_info'), (snap) => {
      if (!snap.empty) {
        setContact({ id: snap.docs[0].id, ...snap.docs[0].data() } as ContactInfo);
      }
      setLoading(false);
    });

    return () => { unsubNews(); unsubGallery(); unsubContact(); };
  }, []);

  return (
    <div className="space-y-24 pb-20">
      {/* Hero Section - Split Layout Inspiration */}
      <section className="relative min-h-[80vh] flex items-center overflow-hidden rounded-[3rem] mt-4 academic-gradient">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.2)_0%,transparent_50%)]"></div>
        </div>
        
        <div className="relative z-10 max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center py-20">
          <motion.div 
            initial={{ opacity: 0, x: -50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="text-white space-y-8"
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-white/10 backdrop-blur-md rounded-full border border-white/20 text-xs font-bold tracking-widest uppercase">
              <Globe className="w-3 h-3 text-accent" />
              Official Website SMKN 1 Sorkam
            </div>
            
            <h1 className="text-5xl md:text-7xl font-extrabold leading-[0.9] tracking-tight">
              Membangun <br />
              <span className="text-accent">Masa Depan</span> <br />
              Berbasis Digital.
            </h1>
            
            <p className="text-lg text-blue-100/80 max-w-lg leading-relaxed font-medium">
              Pusat informasi terpadu dan manajemen aset sekolah. Mewujudkan tata kelola pendidikan yang transparan, efisien, dan modern.
            </p>
            
            <div className="flex flex-wrap gap-4 pt-4">
              <Link 
                to="/inventaris" 
                className="px-8 py-4 bg-accent text-primary font-bold rounded-2xl shadow-xl shadow-accent/20 hover:scale-105 transition-all flex items-center gap-2 group"
              >
                <Package className="w-5 h-5" />
                Inventaris Sekolah
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Link>
              <Link 
                to="/berita" 
                className="px-8 py-4 bg-white/10 backdrop-blur-md text-white border border-white/20 font-bold rounded-2xl hover:bg-white/20 transition-all flex items-center gap-2"
              >
                <Newspaper className="w-5 h-5" />
                Berita Terbaru
              </Link>
            </div>
          </motion.div>
          
          <motion.div 
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1, delay: 0.2 }}
            className="hidden lg:block relative"
          >
            <div className="relative z-10 rounded-[3rem] overflow-hidden border-8 border-white/10 shadow-2xl rotate-3 hover:rotate-0 transition-transform duration-700">
              <img 
                src="https://picsum.photos/seed/school/800/1000" 
                alt="SMKN 1 Sorkam" 
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            {/* Decorative elements */}
            <div className="absolute -top-10 -right-10 w-40 h-40 bg-accent rounded-full blur-3xl opacity-30 animate-pulse"></div>
            <div className="absolute -bottom-10 -left-10 w-60 h-60 bg-blue-400 rounded-full blur-3xl opacity-20"></div>
          </motion.div>
        </div>
      </section>

      {/* Quick Access Grid */}
      <section className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          {[
            { to: '/profil', label: 'Profil Sekolah', icon: History, color: 'bg-indigo-50 text-indigo-600' },
            { to: '/guru-staf', label: 'Guru & Staf', icon: Users, color: 'bg-emerald-50 text-emerald-600' },
            { to: '/galeri', label: 'Galeri Foto', icon: Camera, color: 'bg-amber-50 text-amber-600' },
            { to: '/kontak', label: 'Hubungi Kami', icon: Mail, color: 'bg-rose-50 text-rose-600' }
          ].map((item, idx) => (
            <motion.div
              key={item.to}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.1 }}
            >
              <Link to={item.to} className="group block bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm hover:shadow-2xl hover:-translate-y-2 transition-all text-center">
                <div className={`w-16 h-16 ${item.color} rounded-3xl flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform duration-500`}>
                  <item.icon className="w-8 h-8" />
                </div>
                <span className="font-bold text-slate-900 text-lg">{item.label}</span>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      {/* News Section */}
      <section className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col md:flex-row justify-between items-end mb-12 gap-6">
          <div>
            <h2 className="text-4xl font-black text-slate-900 mb-4">Warta Sekolah</h2>
            <p className="text-slate-500 font-medium">Informasi terkini seputar kegiatan dan prestasi siswa.</p>
          </div>
          <Link 
            to="/berita" 
            className="group flex items-center gap-2 text-primary font-bold hover:text-secondary transition-colors"
          >
            Lihat Semua Berita <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
          {news.map((n, idx) => (
            <motion.div
              key={n.id}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.1 }}
            >
              <Link to="/berita" className="group block bg-white rounded-[3rem] overflow-hidden border border-slate-100 shadow-sm hover:shadow-2xl transition-all h-full flex flex-col">
                <div className="aspect-[4/3] bg-slate-100 overflow-hidden relative">
                  {n.imageUrl ? (
                    <img src={n.imageUrl} alt={n.title} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-300"><Newspaper className="w-12 h-12" /></div>
                  )}
                  <div className="absolute top-6 left-6 px-4 py-2 bg-white/90 backdrop-blur-md rounded-full text-[10px] font-black text-primary uppercase tracking-widest">
                    {new Date(n.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                  </div>
                </div>
                <div className="p-8 flex-1 flex flex-col">
                  <h3 className="text-xl font-bold text-slate-900 mb-4 line-clamp-2 group-hover:text-primary transition-colors leading-tight">{n.title}</h3>
                  <p className="text-slate-500 text-sm line-clamp-3 leading-relaxed mb-6 flex-1">{n.content}</p>
                  <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-wider">
                    Baca Selengkapnya <ArrowRight className="w-4 h-4" />
                  </div>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Gallery Highlight */}
      <section className="bg-slate-900 py-24 rounded-[4rem] mx-4 overflow-hidden relative">
        <div className="max-w-7xl mx-auto px-6 relative z-10">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-black text-white mb-4">Galeri Visual</h2>
            <p className="text-slate-400 font-medium">Momen-momen berharga dalam perjalanan pendidikan kami.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {gallery.map((p, idx) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, scale: 0.9 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.1 }}
                className="group relative aspect-square rounded-[2rem] overflow-hidden cursor-pointer"
              >
                <img 
                  src={p.imageUrl} 
                  alt={p.title} 
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" 
                  referrerPolicy="no-referrer" 
                />
                <div className="absolute inset-0 bg-primary/60 opacity-0 group-hover:opacity-100 transition-all duration-500 flex flex-col items-center justify-center p-6 text-center">
                  <Camera className="w-8 h-8 text-accent mb-4" />
                  <p className="text-white font-bold text-sm line-clamp-2">{p.title}</p>
                </div>
              </motion.div>
            ))}
          </div>

          <div className="mt-16 text-center">
            <Link 
              to="/galeri" 
              className="inline-flex items-center gap-3 px-10 py-5 bg-white text-primary font-black rounded-2xl hover:bg-accent hover:text-primary transition-all shadow-2xl"
            >
              Jelajahi Galeri Foto <ArrowRight className="w-5 h-5" />
            </Link>
          </div>
        </div>
      </section>

      {/* Services / Features */}
      <section className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {[
            { title: 'Manajemen Inventaris', icon: Package, desc: 'Pemantauan aset sekolah secara real-time di setiap ruangan dengan data yang akurat.', color: 'text-blue-600', bg: 'bg-blue-50' },
            { title: 'Peminjaman Digital', icon: ClipboardList, desc: 'Sistem peminjaman barang terintegrasi dengan tanda tangan digital untuk keamanan.', color: 'text-emerald-600', bg: 'bg-emerald-50' },
            { title: 'Transparansi Data', icon: ShieldCheck, desc: 'Setiap perubahan data melalui proses validasi ketat oleh Admin Sarana Prasarana.', color: 'text-amber-600', bg: 'bg-amber-50' }
          ].map((item, idx) => (
            <motion.div
              key={item.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.1 }}
              className="bg-white p-10 rounded-[3rem] border border-slate-100 shadow-sm hover:shadow-2xl transition-all group"
            >
              <div className={`w-16 h-16 ${item.bg} ${item.color} rounded-3xl flex items-center justify-center mb-8 group-hover:rotate-6 transition-transform`}>
                <item.icon className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-bold text-slate-900 mb-4">{item.title}</h3>
              <p className="text-slate-500 leading-relaxed font-medium">{item.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Footer / Contact */}
      <section className="academic-gradient rounded-[4rem] mx-4 p-16 text-white relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-accent rounded-full blur-[120px] opacity-10 -translate-y-1/2 translate-x-1/2"></div>
        
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-20 items-center relative z-10">
          <div className="space-y-10">
            <div>
              <h2 className="text-4xl font-black mb-6">Hubungi Kami</h2>
              <p className="text-blue-100/70 leading-relaxed text-lg font-medium">
                Punya pertanyaan seputar sekolah atau sistem inventaris? Tim kami siap membantu Anda.
              </p>
            </div>
            
            <div className="space-y-6">
              {[
                { icon: MapPin, text: contact?.address || 'Jl. Sibolga-Barus KM.31 Pearaja Kec. Sorkam KP.22563' },
                { icon: Phone, text: contact?.phone || '+62 812-3456-7890' },
                { icon: Mail, text: contact?.email || 'info@smkn1sorkam.sch.id' }
              ].map((item, idx) => (
                <div key={idx} className="flex items-center gap-6 group">
                  <div className="w-12 h-12 bg-white/10 rounded-2xl flex items-center justify-center group-hover:bg-accent group-hover:text-primary transition-all">
                    <item.icon className="w-6 h-6" />
                  </div>
                  <span className="text-sm font-bold">{item.text}</span>
                </div>
              ))}
            </div>

            <div className="flex gap-4 pt-4">
              {[
                { icon: Facebook, href: contact?.facebook },
                { icon: Instagram, href: contact?.instagram },
                { icon: Youtube, href: contact?.youtube }
              ].filter(s => s.href).map((social, idx) => (
                <a key={idx} href={social.href} target="_blank" rel="noopener noreferrer" className="w-14 h-14 bg-white/10 rounded-2xl flex items-center justify-center hover:bg-white hover:text-primary transition-all">
                  <social.icon className="w-6 h-6" />
                </a>
              ))}
            </div>
          </div>

          <div className="bg-white/5 backdrop-blur-xl p-10 rounded-[3rem] border border-white/10 shadow-2xl">
            <h3 className="text-2xl font-bold mb-8 flex items-center gap-3">
              <School className="w-6 h-6 text-accent" />
              Statistik Sekolah
            </h3>
            <div className="grid grid-cols-2 gap-6">
              {[
                { label: 'Total Ruangan', value: '24+' },
                { label: 'Total Barang', value: '1.200+' },
                { label: 'Tahun Berdiri', value: '2008' },
                { label: 'Akreditasi', value: 'A' }
              ].map((stat, idx) => (
                <div key={idx} className="bg-white/5 p-6 rounded-3xl border border-white/5 hover:border-accent/30 transition-colors">
                  <p className="text-blue-200/50 text-[10px] uppercase font-black tracking-widest mb-2">{stat.label}</p>
                  <p className="text-3xl font-black text-white">{stat.value}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
