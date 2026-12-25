export const CURRICULUM_GUIDELINES = [
  {
    title: "Umumi Düsturlar",
    items: [
      "Her bir kur, dönemlik hedeflerle ilerler; tamamlanamayan kısımlar ara tatillerde kapatılır.",
      "Önceki kurun temel hatları oturmadan üst kurdaki ağır vazifelere yüklenilmez.",
      "Tekrarlı vazifelerde aksama olduğunda zinciri sıfırlamak yerine bugünkü tura dönülür."
    ]
  },
  {
    title: "Besleme ve Tekrar Mantığı",
    items: [
      "Günlük besleme alanlarında (Kur'ân-ı Kerim, Mütalaa, Yazı) kısa ama kesintisiz maruziyet esastır.",
      "Haftalık alanlarda (Ezber, Kitap Okuma, Mütalaa Verme) aralık dolmadan tekrar açılmaması önerilir."
    ]
  }
];

export const DEFAULT_AREAS = [
  {
    name: "Kur'ân-ı Kerim",
    feedPeriodDays: 1,
    feedAmount: "1 sayfa / 2 dk",
    desc: "Tilavet, tecvid ve hatasız okuma çizgisi."
  },
  {
    name: "Risale-i Nur Mütalaası",
    feedPeriodDays: 1,
    feedAmount: "1 sayfa / 5 dk",
    desc: "Lügatli ve notlu mütalaa akışı."
  },
  {
    name: "Yazı Çalışması",
    feedPeriodDays: 1,
    feedAmount: "0.5 sayfa (11 satır)",
    desc: "Düzenli hat ve eser yazımı."
  },
  {
    name: "Ezber Çalışması",
    feedPeriodDays: 7,
    feedAmount: "Haftalık set",
    desc: "Dua, sure ve risale ezberlerinin pişirilmesi."
  },
  {
    name: "Okunacak Kitaplar",
    feedPeriodDays: 7,
    feedAmount: "Haftalık bölüm",
    desc: "Destekleyici okuma vazifeleri."
  },
  {
    name: "Mütalaa Verme Çalışması",
    feedPeriodDays: 7,
    feedAmount: "Haftalık arz",
    desc: "Anlatarak ve izah ederek arz çalışması."
  }
];

export const CURRICULUM_PROGRAMS = [
  {
    level: 1,
    title: "1. Kur Programı",
    summary: "Temel usul, okuma başlangıcı ve ilk ezber/yazı hattı.",
    tasks: [
      {
        id: "k1_kuran_1",
        title: "Esre dahil bitecek",
        areaName: "Kur'ân-ı Kerim",
        isRecurring: false,
        intervalDays: null,
        feedAmount: "Temel seviye"
      },
      {
        id: "k1_kuran_2",
        title: "1-5. sayfalar",
        areaName: "Kur'ân-ı Kerim",
        isRecurring: true,
        intervalDays: 1,
        feedAmount: "1 sayfa / gün"
      },
      {
        id: "k1_mutalaa_1",
        title: "Gençlik Rehberi 1-7. sayfalar",
        areaName: "Risale-i Nur Mütalaası",
        isRecurring: true,
        intervalDays: 1,
        feedAmount: "1-2 sayfa / gün"
      },
      {
        id: "k1_ezber_1",
        title: "Sübhaneke, Tahiyyat, Salli-Barik, Rabbena",
        areaName: "Ezber Çalışması",
        isRecurring: true,
        intervalDays: 7,
        feedAmount: "Haftalık ezber",
        cooldownDays: 7
      },
      {
        id: "k1_yazi_1",
        title: "Muhtasar Hüsn-i Hat Kitapçığı 1/7",
        areaName: "Yazı Çalışması",
        isRecurring: true,
        intervalDays: 1,
        feedAmount: "0.5 sayfa / gün"
      },
      {
        id: "k1_kitap_1",
        title: "İslam Ahlakı 1-32. sayfalar",
        areaName: "Okunacak Kitaplar",
        isRecurring: false,
        intervalDays: null,
        feedAmount: "1 bölüm"
      },
      {
        id: "k1_arz_1",
        title: "1. Söz'ün 1 ve 2. sayfaları",
        areaName: "Mütalaa Verme Çalışması",
        isRecurring: true,
        intervalDays: 7,
        feedAmount: "Haftalık arz",
        cooldownDays: 7
      }
    ]
  },
  {
    level: 2,
    title: "2. Kur Programı",
    summary: "Tecvid girişi, orta seviye mütalaa ve düzenli arz.",
    tasks: [
      {
        id: "k2_kuran_1",
        title: "61-70. sayfalar, tecvidin tanımı",
        areaName: "Kur'ân-ı Kerim",
        isRecurring: true,
        intervalDays: 1,
        feedAmount: "1 sayfa / gün"
      },
      {
        id: "k2_mutalaa_1",
        title: "Sözler 1-10",
        areaName: "Risale-i Nur Mütalaası",
        isRecurring: true,
        intervalDays: 1,
        feedAmount: "2 sayfa / gün"
      },
      {
        id: "k2_ezber_1",
        title: "Haşir Suresi son 5 ayeti",
        areaName: "Ezber Çalışması",
        isRecurring: true,
        intervalDays: 7,
        feedAmount: "Haftalık ezber",
        cooldownDays: 7
      },
      {
        id: "k2_yazi_1",
        title: "Gençlik Rehberi 1-12",
        areaName: "Yazı Çalışması",
        isRecurring: true,
        intervalDays: 1,
        feedAmount: "0.5 sayfa / gün"
      }
    ]
  }
];