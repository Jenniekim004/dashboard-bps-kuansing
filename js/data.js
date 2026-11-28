/* DATA: pegawai (cadangan), libur, dan petugas azan (cadangan) */
const BULAN_NAMA = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const BULAN_SINGKAT = ['JAN','FEB','MAR','APR','MEI','JUN','JUL','AGU','SEP','OKT','NOV','DES'];
const HARI = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
/* Warna seksi matriks: WARNA ASLI */
const SEK = {
  y:['Tata Usaha','#facc15'],
  m:['Sosial','#d946ef'],
  g:['Produksi','#16a34a'],
  o:['Distribusi','#f97316'],
  p:['Nerwilis','#fed7aa'],
  b:['IPDS','#3b82f6']
};

const P = 'BPS Prov Riau',
      SP = 'BPS Prov Riau (SPDT NTP)',
      PL = t => 'Pelatihan Petugas SPKRT (' + t + ')',
      PP = 'Panitia Pelatihan Pengolahan SPKRT',
      IMK = 'IMK Tahunan';

let DATA_BULAN = {
  10: [
    ['Hartono, S.Si',[[2,3,'CT','y'],[9,12,P,'o'],[13,13,'WFH','y'],[23,26,PL('PEMBUKA'),'o']]],
    ['Fitri Mulyani, SST, M.E',[[10,13,P,'o'],[17,17,PP,'o'],[23,26,PL('PANITIA'),'o']]],
    ['Mangatur Manurung, S.Si, M.Si',[[9,12,P,'o'],[13,13,'CT','y'],[23,26,PL('PANITIA'),'o']]],
    ['Adhitya Nugraha, SST',[[10,13,P,'o'],[23,26,PL('INDA'),'o']]],
    ['Maisyarah Noverina NM',[[10,12,P,'o']]],
    ['Robby Junius, SE',[[4,6,P,'g'],[10,12,P,'o'],[23,26,PL('INDA'),'o']]],
    ['Asmi Husin, SE',[[5,7,SP,'o'],[10,12,P,'o'],[23,26,PL('INDA'),'o']]],
    ['Fajari Ramadhan, S.Tr.Stat.',[[4,6,P,'g'],[10,12,P,'o'],[23,26,PL('PANITIA'),'o']]],
    ['Arni Juwita Novisda, SST',[[5,7,SP,'o'],[10,12,'Exit Meeting SE2026','o'],[16,16,PP,'o'],[23,26,PL('INDA'),'o']]],
    ['Debi Tomika, S.SI',[[1,30,'Tugas Belajar','y']]],
    ['Zulkendri Nopen, S.M',[[4,6,P,'o'],[11,11,IMK,'g'],[12,13,'Seruti','m']]],
    ['Mujahidin, S.M',[[4,6,P,'o'],[10,10,'Pengawasan SPDT NTP','o'],[13,13,'Seruti','m']]],
    ['Syamsi Hasan, SE',[[6,6,'Pengawasan SPDT','o'],[11,11,'Pengawasan SPDT','o'],[16,16,'Seruti','m']]],
    ['Ova Irwanti, S.SI',[[4,6,P,'g'],[9,11,IMK,'g']]],
    ['Irhasri, S.M',[[4,6,P,'g'],[10,12,IMK,'g'],[13,13,'Seruti','m']]],
    ['Edismam, SE',[[4,6,P,'g'],[10,10,'Pengawasan Survei VHTS','o'],[11,12,'Seruti','m']]],
    ['Dodi Firmansyah, S.Sos',[[2,2,'CT','y'],[5,7,SP,'o'],[10,11,IMK,'g'],[13,13,IMK,'g'],[16,16,'Seruti','m']]],
    ['Eka Fitri Yanti',[[5,7,SP,'o'],[10,10,'Sakernas','m'],[12,13,'Seruti','m'],[17,17,'Sakernas','m']]],
    ['Ahsin Istighfari, S.Si',[]],
    ['Meidiana Pairuz, SST',[[1,30,'Tugas Belajar','y']]],
    ['Nufaisa Munia, S.Tr.Stat.',[[8,11,'Pembinaan PDRB (BPS Provinsi Riau)','p'],[12,13,P,'o']]],
    ['Aprilia Lutviana Dewi, S.Tr.Stat.',[[8,11,'Pembinaan PDRB (BPS Provinsi Riau)','p']]],
    ['Deki Sukmaringga S.Si, M.E',[[9,12,P,'o'],[16,16,'Sakernas','m'],[23,26,PL('INDA'),'o']]],
    ['Sabriella Hafifah, S.Tr.Stat.',[[9,12,'Rekonsiliasi Wilkerstat','o'],[17,17,'CT','y'],[18,30,'CT Alasan Penting','y']]],
    ['Aprianto Manurung, A.Md.Stat',[[5,7,SP,'o'],[16,16,'Sakernas','m']]],
    ['Guswana Adventus, S.Tr.Stat.',[[4,6,P,'g'],[8,11,'Rekonsiliasi Wilkerstat','o'],[16,16,'Pengajar Pelatihan','o'],[23,26,PL('PANITIA'),'o']]],
    ['Novitri Kumala Sari, S.Si',[[10,12,P,'o'],[16,17,PP,'o'],[23,26,PL('PANITIA'),'o']]],
    ['Alfiqri Dwiki Aufa, S.Stat',[[9,13,'CT','y'],[16,16,'Sakernas','m']]],
    ['Khairul Rahman, A.Md',[]],
    ['Badri Rori Ronaldi, SKM',[[10,12,P,'o']]],
    ['Ispatoni',[]],['Heri Suprianto',[]],['Erlangga',[]]
  ],
  11: [
    ['Hartono, S.Si',[]],
    ['Fitri Mulyani, SST, M.E',[[28,31,'CUTI TAHUNAN','y']]],
    ['Mangatur Manurung, S.Si, M.Si',[[21,23,'Cuti Tahunan','y'],[28,31,'CUTI TAHUNAN','y']]],
    ['Adhitya Nugraha, SST',[[28,31,'CUTI TAHUNAN','y']]],
    ['Maisyarah Noverina NM',[]],
    ['Robby Junius, SE',[[21,23,'Cuti Tahunan','y']]],
    ['Asmi Husin, SE',[[21,23,'Cuti Tahunan','y']]],
    ['Fajari Ramadhan, S.Tr.Stat.',[]],
    ['Arni Juwita Novisda, SST',[[28,31,'CUTI TAHUNAN','y']]],
    ['Debi Tomika, SST',[[1,31,'Tugas Belajar','y']]],
    ['Zulkendri Nopen, S.M',[[11,11,'CT','y'],[14,15,'CT','y']]],
    ['Mujahidin, S.M',[]],
    ['Syamsi Hasan, SE',[]],
    ['Ova Irwanti, S.SI',[[28,31,'CUTI TAHUNAN','y']]],
    ['Irhasri, S.M',[[28,31,'CUTI TAHUNAN','y']]],
    ['Edismam, SE',[]],
    ['Dodi Firmansyah, S.Sos',[]],
    ['Eka Fitri Yanti',[[28,31,'CUTI TAHUNAN','y']]],
    ['Ahsin Istighfari, S.Si',[[7,11,'Cuti Tahunan','y']]],
    ['Meidiana Pairuz, SST',[[1,31,'Tugas Belajar','y']]],
    ['Nufaisa Munia, S.Tr.Stat.',[[28,31,'CUTI TAHUNAN','y']]],
    ['Aprilia Lutviana Dewi, S.Tr.Stat.',[[7,11,'Cuti Tahunan','y']]],
    ['Deki Sukmaringga S.Si, M.E',[[28,31,'CUTI TAHUNAN','y']]],
    ['Sabriella Hafifah, S.Tr.Stat.',[[1,5,'CT Alasan Penting','y'],[17,18,'CT','y'],[28,28,'CT','y']]],
    ['Aprianto Manurung, A.Md.Stat',[]],
    ['Guswana Adventus, S.Tr.Stat.',[]],
    ['Novitri Kumala Sari, S.Si',[]],
    ['Alfiqri Dwiki Aufa, S.Stat',[]],
    ['Khairul Rahman, A.Md',[]],
    ['Badri Rori Ronaldi, SKM',[]],
    ['Ispatoni',[]],['Heri Suprianto',[]],['Erlangga',[]]
  ]
};

let HOLIDAYS_BULAN = { 11: [24, 25] };

/* Data petugas azan cadangan (dari Spreadsheet "Rekap Petugas Azan – November 2026").
   Akan digantikan otomatis oleh data Spreadsheet bila AZAN_API_URL sudah diisi. */
const AZAN_FALLBACK = {
  '2026-11-02':{zuhur:'Dimas',ashar:'Aldo'},   '2026-11-03':{zuhur:'Aldo',ashar:'Arif'},
  '2026-11-04':{zuhur:'Ikhlas',ashar:'Dimas'}, '2026-11-05':{zuhur:'Aldo',ashar:'Ikhlas'},
  '2026-11-06':{zuhur:'Ikhlas',ashar:'Arif'},  '2026-11-09':{zuhur:'Arif',ashar:'Dimas'},
  '2026-11-10':{zuhur:'Dimas',ashar:'Aldo'},   '2026-11-11':{zuhur:'Aldo',ashar:'Arif'},
  '2026-11-12':{zuhur:'Ikhlas',ashar:'Dimas'}, '2026-11-13':{zuhur:'Aldo',ashar:'Ikhlas'},
  '2026-11-16':{zuhur:'Ikhlas',ashar:'Arif'},  '2026-11-17':{zuhur:'Zikri',ashar:'Wahyu'},
  '2026-11-18':{zuhur:'Dimas',ashar:'Aldo'},   '2026-11-19':{zuhur:'Wahyu',ashar:'Arif'},
  '2026-11-20':{zuhur:'Ikhlas',ashar:'Dimas'}, '2026-11-23':{zuhur:'Aldo',ashar:'Wahyu'},
  '2026-11-24':{zuhur:'Zikri',ashar:'Arif'},   '2026-11-25':{zuhur:'Wahyu',ashar:'Dimas'},
  '2026-11-26':{zuhur:'Ikhlas',ashar:'Aldo'},  '2026-11-27':{zuhur:'Aldo',ashar:'Arif'},
  '2026-11-30':{zuhur:'Zikri',ashar:'Dimas'}
};
