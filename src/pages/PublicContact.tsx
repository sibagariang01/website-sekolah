import React, { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, addDoc, onSnapshot } from 'firebase/firestore';
import { Mail, Phone, MapPin, Send, CheckCircle, AlertCircle, MessageSquare, Facebook, Instagram, Youtube } from 'lucide-react';
import { ContactInfo } from '../types';

export default function PublicContact() {
  const [contacts, setContacts] = useState<ContactInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: ''
  });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'contact_info'), (snap) => {
      setContacts(snap.docs.map(d => ({ id: d.id, ...d.data() } as ContactInfo)));
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError('');

    try {
      await addDoc(collection(db, 'complaints'), {
        ...formData,
        date: new Date().toISOString(),
        status: 'new'
      });
      setSent(true);
      setFormData({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      console.error('Error sending complaint:', err);
      setError('Gagal mengirim pesan. Silakan coba lagi nanti.');
    } finally {
      setSending(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const contact = contacts[0] || {
    address: 'Jl. Raya Sorkam, Kec. Sorkam, Kab. Tapanuli Tengah, Sumatera Utara',
    phone: '(0631) 123456',
    email: 'info@smkn1sorkam.sch.id',
    facebook: '',
    instagram: '',
    youtube: ''
  } as ContactInfo;

  return (
    <div className="max-w-7xl mx-auto py-12 px-4 space-y-16">
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold text-gray-900">Kontak & Pengaduan</h1>
        <p className="text-gray-500 max-w-2xl mx-auto">Kami menghargai setiap masukan, pertanyaan, dan laporan Anda. Silakan hubungi kami melalui formulir di bawah ini.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
        {/* Contact Info */}
        <div className="space-y-8">
          <div className="bg-white rounded-[2.5rem] p-8 border border-gray-100 shadow-sm space-y-8">
            <h2 className="text-2xl font-bold text-gray-900">Informasi Kontak</h2>
            
            <div className="space-y-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-blue-100 rounded-2xl flex items-center justify-center text-blue-600 flex-shrink-0">
                  <MapPin className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900">Alamat</h3>
                  <p className="text-gray-500 text-sm leading-relaxed">{contact.address}</p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-green-100 rounded-2xl flex items-center justify-center text-green-600 flex-shrink-0">
                  <Phone className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900">Telepon</h3>
                  <p className="text-gray-500 text-sm">{contact.phone}</p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-purple-100 rounded-2xl flex items-center justify-center text-purple-600 flex-shrink-0">
                  <Mail className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900">Email</h3>
                  <p className="text-gray-500 text-sm">{contact.email}</p>
                </div>
              </div>
            </div>

            {(contact.facebook || contact.instagram || contact.youtube) && (
              <div className="pt-6 border-t border-gray-50">
                <h3 className="text-sm font-bold text-gray-900 mb-4">Media Sosial</h3>
                <div className="flex gap-4">
                  {contact.facebook && (
                    <a href={contact.facebook} target="_blank" rel="noopener noreferrer" className="w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center hover:bg-blue-600 hover:text-white transition-all">
                      <Facebook className="w-5 h-5" />
                    </a>
                  )}
                  {contact.instagram && (
                    <a href={contact.instagram} target="_blank" rel="noopener noreferrer" className="w-10 h-10 bg-pink-50 text-pink-600 rounded-xl flex items-center justify-center hover:bg-pink-600 hover:text-white transition-all">
                      <Instagram className="w-5 h-5" />
                    </a>
                  )}
                  {contact.youtube && (
                    <a href={contact.youtube} target="_blank" rel="noopener noreferrer" className="w-10 h-10 bg-red-50 text-red-600 rounded-xl flex items-center justify-center hover:bg-red-600 hover:text-white transition-all">
                      <Youtube className="w-5 h-5" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="bg-blue-600 rounded-[2.5rem] p-8 text-white shadow-xl shadow-blue-100">
            <h3 className="text-xl font-bold mb-4">Jam Operasional</h3>
            <div className="space-y-2 text-blue-100 text-sm">
              <div className="flex justify-between"><span>Senin - Kamis</span><span>07:30 - 15:30</span></div>
              <div className="flex justify-between"><span>Jumat</span><span>07:30 - 12:00</span></div>
              <div className="flex justify-between"><span>Sabtu - Minggu</span><span>Tutup</span></div>
            </div>
          </div>
        </div>

        {/* Contact Form */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-[2.5rem] p-8 sm:p-12 border border-gray-100 shadow-sm">
            {sent ? (
              <div className="text-center py-12 space-y-6 animate-in zoom-in-95 duration-300">
                <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle className="w-10 h-10" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-3xl font-bold text-gray-900">Pesan Terkirim!</h2>
                  <p className="text-gray-500">Terima kasih atas masukan Anda. Kami akan segera menindaklanjuti pesan Anda.</p>
                </div>
                <button 
                  onClick={() => setSent(false)}
                  className="px-8 py-3 bg-blue-600 text-white font-bold rounded-2xl hover:bg-blue-700 transition-all"
                >
                  Kirim Pesan Lain
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="flex items-center gap-3 mb-8">
                  <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center text-blue-600">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <h2 className="text-2xl font-bold text-gray-900">Kirim Pengaduan / Pesan</h2>
                </div>

                {error && (
                  <div className="p-4 bg-red-50 text-red-600 rounded-2xl flex items-center gap-3 text-sm font-bold">
                    <AlertCircle className="w-5 h-5" />
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-700 ml-1">Nama Lengkap</label>
                    <input 
                      type="text" 
                      name="name" 
                      required 
                      value={formData.name} 
                      onChange={handleChange}
                      className="w-full px-6 py-4 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                      placeholder="Masukkan nama Anda"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-bold text-gray-700 ml-1">Email (Opsional)</label>
                    <input 
                      type="email" 
                      name="email" 
                      value={formData.email} 
                      onChange={handleChange}
                      className="w-full px-6 py-4 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                      placeholder="nama@email.com"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-bold text-gray-700 ml-1">Subjek</label>
                  <input 
                    type="text" 
                    name="subject" 
                    value={formData.subject} 
                    onChange={handleChange}
                    className="w-full px-6 py-4 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="Apa yang ingin Anda sampaikan?"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-bold text-gray-700 ml-1">Pesan / Pengaduan</label>
                  <textarea 
                    name="message" 
                    required 
                    rows={6}
                    value={formData.message} 
                    onChange={handleChange}
                    className="w-full px-6 py-4 bg-gray-50 border border-gray-100 rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none transition-all resize-none"
                    placeholder="Tuliskan pesan atau pengaduan Anda secara detail..."
                  />
                </div>

                <button 
                  type="submit" 
                  disabled={sending}
                  className="w-full py-5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl shadow-lg shadow-blue-100 transition-all disabled:opacity-50 flex items-center justify-center gap-3 text-lg"
                >
                  {sending ? (
                    <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                  ) : (
                    <>
                      Kirim Pesan <Send className="w-5 h-5" />
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
