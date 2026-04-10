import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { Borrowing } from '../types';

export const generateBorrowingProof = async (borrowing: Borrowing) => {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  
  // Header
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('SMK NEGERI 1 SORKAM', pageWidth / 2, 20, { align: 'center' });
  
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('Jl.Sibolga-Barus KM.31 Pearaja Kec.Sorkam KP.22563', pageWidth / 2, 26, { align: 'center' });
  
  // Line
  doc.setLineWidth(0.5);
  doc.line(20, 30, pageWidth - 20, 30);
  
  // Title
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('BUKTI PEMINJAMAN BARANG', pageWidth / 2, 45, { align: 'center' });
  
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`ID Peminjaman: ${borrowing.id}`, pageWidth / 2, 52, { align: 'center' });

  // Details
  const startY = 65;
  const leftCol = 25;
  const rightCol = 70;
  const lineHeight = 8;

  const details = [
    ['Nama Peminjam', borrowing.borrowerName],
    ['Nama Barang', borrowing.itemName],
  ];

  if (borrowing.itemMerk) {
    details.push(['Merk', borrowing.itemMerk]);
  }

  details.push(
    ['Tanggal Pinjam', borrowing.borrowDate],
    ['Tujuan', borrowing.purpose],
    ['Status', borrowing.status === 'sudah' ? 'SUDAH DIKEMBALIKAN' : 'BELUM DIKEMBALIKAN'],
  );

  if (borrowing.returnDate) {
    details.push(['Tanggal Kembali', borrowing.returnDate]);
  }

  if (borrowing.remarks) {
    details.push(['Keterangan', borrowing.remarks]);
  }

  details.forEach((detail, index) => {
    const y = startY + (index * lineHeight);
    doc.setFont('helvetica', 'bold');
    doc.text(detail[0], leftCol, y);
    doc.setFont('helvetica', 'normal');
    doc.text(': ' + detail[1], rightCol, y);
  });

  // Signatures
  const sigY = startY + (details.length * lineHeight) + 20;
  
  // Borrow Signature
  if (borrowing.borrowSignature) {
    doc.setFont('helvetica', 'bold');
    doc.text('Tanda Tangan Peminjaman:', leftCol, sigY);
    try {
      doc.addImage(borrowing.borrowSignature, 'PNG', leftCol, sigY + 5, 40, 20);
    } catch (e) {
      console.error('Error adding borrow signature to PDF', e);
    }
  }

  // Return Signature
  if (borrowing.returnSignature) {
    doc.setFont('helvetica', 'bold');
    doc.text('Tanda Tangan Pengembalian:', pageWidth - 85, sigY);
    try {
      doc.addImage(borrowing.returnSignature, 'PNG', pageWidth - 85, sigY + 5, 40, 20);
    } catch (e) {
      console.error('Error adding return signature to PDF', e);
    }
  }

  // Footer
  const footerY = sigY + 40;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'italic');
  doc.text('Dokumen ini dihasilkan secara digital oleh Sistem Inventaris SMKN 1 Sorkam.', pageWidth / 2, footerY, { align: 'center' });
  doc.text(`Dicetak pada: ${new Date().toLocaleString('id-ID')}`, pageWidth / 2, footerY + 5, { align: 'center' });

  // Save
  doc.save(`Bukti_Pinjam_${borrowing.borrowerName.replace(/\s+/g, '_')}_${borrowing.id.substring(0, 5)}.pdf`);
};
