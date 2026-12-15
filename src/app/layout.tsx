import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Dashboard Matriks Kegiatan Pegawai – BPS Kabupaten Kuantan Singingi 2026',
  description:
    'Smart TV Dashboard & Admin CMS Badan Pusat Statistik Kabupaten Kuantan Singingi berbasis Next.js dan Firebase',
  icons: {
    icon: '/assets/images/logo-bps.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
