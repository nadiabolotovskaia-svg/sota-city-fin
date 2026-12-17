export const CITY_CONFIG = {
  TOTAL_CELLS: 10000,
  CORE_VIP_MAX_ID: 126,
  FREE_UNLOCK_START_ID: 127,
  INITIAL_UNLOCKED: 7,
  FIRST_MONTH_PRICE_RUB: 100,
  RENEWAL_PRICE_RUB: 150,
  TRIAL_DAYS: 10,
  PAID_DAYS: 30,
  REFERRAL_BONUS_DAYS: 10,
  MAX_REFERRAL_BONUS_DAYS: 60,
  HEX_RADIUS: 38,
  HEX_GAP_RATIO: 0.03,
  CURRENT_USER_ID: 'resident_you',
  TELEGRAM_BOT_USERNAME: 'sota_city_fin_bot',
} as const;

export interface TelegramUser {
  id: string;
  username: string;
  firstName: string;
  avatarUrl: string;
}

export const CATEGORIES = [
  'Бизнес',
  'IT/ИИ',
  'Закрытые клубы',
  'Психология',
  'Спорт',
  'Авто',
  'Еда',
  'Кино',
  'Тревел',
  'Блоги',
] as const;

export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_ACCENTS: Record<Category, string> = {
  'Бизнес': '#F5A623',
  'IT/ИИ': '#38BDF8',
  'Закрытые клубы': '#F43F5E',
  'Психология': '#A78BFA',
  'Спорт': '#34D399',
  'Авто': '#94A3B8',
  'Еда': '#FB923C',
  'Кино': '#E879F9',
  'Тревел': '#2DD4BF',
  'Блоги': '#FBBF24',
};

export interface ChannelProfile {
  id: string;
  ownerId: string;
  name: string;
  handle: string;
  telegramUrl: string;
  category: Category;
  description: string;
  avatarUrl: string;
  clusterPhotoUrl?: string;
  daysLeft: number;
  expiresAt?: string;
  bonusDaysApplied?: number;
  likes: number;
  likedByMe?: boolean;
  isFounder?: boolean;
  moderationStatus?: 'pending' | 'approved';
  cellIds: number[];
}

export interface DemoProfileSeed extends Omit<ChannelProfile, 'cellIds'> {
  axialCoords: Array<[number, number]>;
}

function makeMonogramSvg(initials: string, bg: string, accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg}"/>
        <stop offset="100%" stop-color="#0B0E16"/>
      </linearGradient>
    </defs>
    <rect width="240" height="240" fill="url(#g)"/>
    <circle cx="120" cy="120" r="88" fill="none" stroke="${accent}" stroke-opacity="0.28" stroke-width="2"/>
    <polygon points="120,42 188,81 188,159 120,198 52,159 52,81" fill="${accent}" fill-opacity="0.1" stroke="${accent}" stroke-opacity="0.65" stroke-width="2.5"/>
    <text x="120" y="134" text-anchor="middle" fill="#F8FAFC" font-family="Manrope, sans-serif" font-weight="700" font-size="48" letter-spacing="2">${initials}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const FOUNDER_PROFILE_SEED: DemoProfileSeed = {
  id: 'founder_0',
  ownerId: 'founder_system',
  name: 'Сота Сити · Штаб',
  handle: '@sota_city_hq',
  telegramUrl: 'https://t.me/sota_city_hq',
  category: 'Бизнес',
  description:
    'Главный канал цифрового города. Анонсы открытия новых сот, правила резидентов и лучшие коллаборации основателей.',
  avatarUrl: '/src/assets/images/founder_citadel_1797350135625.jpg',
  clusterPhotoUrl: '/src/assets/images/founder_citadel_1797350135625.jpg',
  daysLeft: 999,
  likes: 842,
  isFounder: true,
  axialCoords: [[0, 0]],
};

export const DEMO_PROFILE_SEEDS: DemoProfileSeed[] = [
  {
    id: 'demo_auto_1',
    ownerId: 'user_auto_1',
    name: 'АвтоАтелье МСК',
    handle: '@autoatelier_msk',
    telegramUrl: 'https://t.me/autoatelier_msk',
    category: 'Авто',
    description: 'Закрытый клуб владельцев гран-туреров: подбор редких авто, детейлинг и маршруты выходного дня.',
    avatarUrl: '/src/assets/images/channel_auto_atelier_1797350137762.jpg',
    daysLeft: 26,
    likes: 143,
    axialCoords: [[-1, 1]],
  },
  {
    id: 'demo_food_3',
    ownerId: 'user_food_3',
    name: 'Гастро Огонь',
    handle: '@gastro_ogon',
    telegramUrl: 'https://t.me/gastro_ogon',
    category: 'Еда',
    description: 'Честные обзоры авторских ресторанов, рецепты на открытом огне и винные пары без рекламы.',
    avatarUrl: '/src/assets/images/channel_gastro_club_1797350137024.jpg',
    daysLeft: 19,
    likes: 211,
    axialCoords: [[1, 0]],
  },
  {
    id: 'demo_cinema_5',
    ownerId: 'user_cinema_5',
    name: 'КиноПроектор 35мм',
    handle: '@kinoproektor35',
    telegramUrl: 'https://t.me/kinoproektor35',
    category: 'Кино',
    description: 'Разборы режиссёрских приёмов, фестивальное кино и закрытые показы в Москве и Петербурге.',
    avatarUrl: '/src/assets/images/channel_cinema_club_1797350138376.jpg',
    daysLeft: 28,
    likes: 176,
    axialCoords: [[0, -1]],
  },
  // 7-cell seamless cluster in IT/ИИ
  {
    id: 'demo_cluster_7_ai',
    ownerId: 'user_cluster_7',
    name: 'НейроАрхитектура',
    handle: '@neuro_arch_lab',
    telegramUrl: 'https://t.me/neuro_arch_lab',
    category: 'IT/ИИ',
    description: 'Инженерная лаборатория прикладного ИИ: архитектура агентов, локальные модели и разборы продакшн-кейсов.',
    avatarUrl: '/src/assets/images/cluster_seven_ai_1797350135633.jpg',
    clusterPhotoUrl: '/src/assets/images/cluster_seven_ai_1797350135633.jpg',
    daysLeft: 54,
    likes: 492,
    axialCoords: [
      [3, -2],
      [4, -2],
      [4, -3],
      [3, -3],
      [2, -2],
      [2, -1],
      [3, -1],
    ],
  },
  // 3-cell seamless cluster in Бизнес
  {
    id: 'demo_cluster_3_biz',
    ownerId: 'user_cluster_3',
    name: 'Клуб Резидентов 100',
    handle: '@club_residents_100',
    telegramUrl: 'https://t.me/club_residents_100',
    category: 'Бизнес',
    description: 'Деловое сообщество предпринимателей и фаундеров: сделки, инвестиционные разборы и закрытые ужины.',
    avatarUrl: '/src/assets/images/cluster_three_business_1797350136051.jpg',
    clusterPhotoUrl: '/src/assets/images/cluster_three_business_1797350136051.jpg',
    daysLeft: 41,
    likes: 318,
    axialCoords: [
      [-3, 1],
      [-2, 1],
      [-3, 2],
    ],
  },
  {
    id: 'demo_psych_1',
    ownerId: 'user_psych_1',
    name: 'Тихий Разум',
    handle: '@tihiy_razum',
    telegramUrl: 'https://t.me/tihiy_razum',
    category: 'Психология',
    description: 'Когнитивная психология для взрослых: границы, выгорание, переговоры и эмоциональная устойчивость.',
    avatarUrl: makeMonogramSvg('ТР', '#241B35', '#A78BFA'),
    daysLeft: 22,
    likes: 94,
    axialCoords: [[1, -2]],
  },
  {
    id: 'demo_sport_1',
    ownerId: 'user_sport_1',
    name: 'Пульс и Триатлон',
    handle: '@pulse_tri',
    telegramUrl: 'https://t.me/pulse_tri',
    category: 'Спорт',
    description: 'Подготовка к марафонам и Ironman без травм: зоны пульса, восстановление и экипировка.',
    avatarUrl: makeMonogramSvg('ПТ', '#102A22', '#34D399'),
    daysLeft: 17,
    likes: 87,
    axialCoords: [[2, 1]],
  },
  {
    id: 'demo_travel_1',
    ownerId: 'user_travel_1',
    name: 'Горизонт Север',
    handle: '@gorizont_sever',
    telegramUrl: 'https://t.me/gorizont_sever',
    category: 'Тревел',
    description: 'Авторские экспедиции на Кольский, Алтай и Камчатку: логистика, глэмпинги и секретные точки.',
    avatarUrl: makeMonogramSvg('ГС', '#12282B', '#2DD4BF'),
    daysLeft: 29,
    likes: 164,
    axialCoords: [[-2, -1]],
  },
  {
    id: 'demo_blogs_1',
    ownerId: 'user_blogs_1',
    name: 'Заметки Максима',
    handle: '@maxim_notes',
    telegramUrl: 'https://t.me/maxim_notes',
    category: 'Блоги',
    description: 'Личный дневник продакт-директора о запуске сервисов, продуктивности и жизни на два города.',
    avatarUrl: makeMonogramSvg('ЗМ', '#2A2112', '#FBBF24'),
    daysLeft: 14,
    likes: 73,
    axialCoords: [[-1, 2]],
  },
  {
    id: 'demo_adult_1',
    ownerId: 'user_adult_1',
    name: 'Вечерний Бархат',
    handle: '@velvet_afterdark',
    telegramUrl: 'https://t.me/velvet_afterdark',
    category: 'Закрытые клубы',
    description: 'Эстетика ночной жизни, закрытые вечеринки, парфюмерия и культура приватных клубов.',
    avatarUrl: makeMonogramSvg('ВБ', '#2D141E', '#F43F5E'),
    daysLeft: 25,
    likes: 205,
    axialCoords: [[0, -3]],
  },
  {
    id: 'demo_it_2',
    ownerId: 'user_it_2',
    name: 'Код без суеты',
    handle: '@clean_prod_code',
    telegramUrl: 'https://t.me/clean_prod_code',
    category: 'IT/ИИ',
    description: 'Системный дизайн, Go и TypeScript под высокими нагрузками. Заметки тимлида с опытом 12 лет.',
    avatarUrl: makeMonogramSvg('КС', '#132236', '#38BDF8'),
    daysLeft: 21,
    likes: 119,
    axialCoords: [[2, -3]],
  },
  {
    id: 'demo_biz_2',
    ownerId: 'user_biz_2',
    name: 'Маржа и Смыслы',
    handle: '@marzha_smysl',
    telegramUrl: 'https://t.me/marzha_smysl',
    category: 'Бизнес',
    description: 'Юнит-экономика реального сектора и e-commerce: как расти без кассовых разрывов.',
    avatarUrl: makeMonogramSvg('МС', '#2B1F11', '#F5A623'),
    daysLeft: 12,
    likes: 88,
    axialCoords: [[-2, 3]],
  },
  {
    id: 'demo_food_2',
    ownerId: 'user_food_2',
    name: 'Зерно и Обжарка',
    handle: '@zerno_roast',
    telegramUrl: 'https://t.me/zerno_roast',
    category: 'Еда',
    description: 'Спешелти-кофе и микролоты: гид по кофейням, домашний пуровер и интервью с обжарщиками.',
    avatarUrl: makeMonogramSvg('ЗО', '#2C1B12', '#FB923C'),
    daysLeft: 30,
    likes: 109,
    axialCoords: [[3, 1]],
  },
  {
    id: 'demo_sport_2',
    ownerId: 'user_sport_2',
    name: 'Падел Лига',
    handle: '@padel_league_ru',
    telegramUrl: 'https://t.me/padel_league_ru',
    category: 'Спорт',
    description: 'Турниры по паделу для предпринимателей и экспертов, расписание кортов и поиск партнёров.',
    avatarUrl: makeMonogramSvg('ПЛ', '#112922', '#34D399'),
    daysLeft: 18,
    likes: 64,
    axialCoords: [[0, 3]],
  },
  {
    id: 'demo_travel_2',
    ownerId: 'user_travel_2',
    name: 'Маршрут на выходные',
    handle: '@weekend_route',
    telegramUrl: 'https://t.me/weekend_route',
    category: 'Тревел',
    description: 'Готовые маршруты на 48 часов: бутик-отели, усадьбы и локальная кухня в 3 часах от столицы.',
    avatarUrl: makeMonogramSvg('МВ', '#13272B', '#2DD4BF'),
    daysLeft: 24,
    likes: 132,
    axialCoords: [[-3, -1]],
  },
];
