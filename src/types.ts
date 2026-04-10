export type UserRole = 'admin' | 'supervisor';

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  jabatan?: string;
  password?: string;
}

export interface Room {
  id: string;
  name: string;
  supervisorId: string;
}

export type ItemCondition = 'baik' | 'rusak ringan' | 'rusak sedang' | 'rusak berat';

export interface Item {
  id: string;
  roomId: string;
  name: string;
  merk?: string;
  purchaseYear: number;
  specification: string;
  baik: number;
  rusakRingan: number;
  rusakSedang: number;
  rusakBerat: number;
  status?: 'pending' | 'approved' | 'rejected';
  adminRemarks?: string;
}

export interface Borrowing {
  id: string;
  itemId?: string;
  roomId: string;
  itemName: string;
  itemMerk?: string;
  borrowDate: string;
  purpose: string;
  borrowerName: string;
  returnDate?: string;
  remarks?: string;
  status: 'belum' | 'sudah';
  borrowSignature?: string; // Base64 string
  returnSignature?: string; // Base64 string
}

export interface SchoolProfile {
  id: string;
  title: string;
  content: string;
  type: 'history' | 'vision_mission' | 'profile';
  updatedAt: string;
}

export interface Staff {
  id: string;
  name: string;
  nip?: string;
  role: 'guru' | 'tu';
  subject?: string;
  photoUrl?: string;
  order?: number;
}

export interface Functionary {
  id: string;
  name: string;
  position: string;
  photoUrl?: string;
  order?: number;
}

export interface News {
  id: string;
  title: string;
  content: string;
  date: string;
  imageUrl?: string;
  author?: string;
}

export interface Article {
  id: string;
  title: string;
  content: string;
  author: string;
  date: string;
  category?: string;
}

export interface GalleryPhoto {
  id: string;
  title: string;
  imageUrl: string;
  date: string;
  description?: string;
}

export interface Complaint {
  id: string;
  name: string;
  email?: string;
  subject?: string;
  message: string;
  date: string;
  status: 'new' | 'read' | 'replied';
}

export interface ContactInfo {
  id: string;
  address: string;
  phone: string;
  email: string;
  mapsUrl?: string;
  facebook?: string;
  instagram?: string;
  youtube?: string;
}

export interface AppSettings {
  id: string;
  complaintAccessRoles: string[]; // e.g. ['admin', 'supervisor']
  allowedSupervisorUids?: string[]; // List of specific supervisor UIDs
}
