import { Category } from '../config/cityConfig';

export type Language = 'ru' | 'en';

export const LANGUAGE_STORAGE_KEY = 'sota_city_lang_v1';

export interface Translations {
  brandName: string;
  canvasAriaLabel: string;
  langSwitchTitle: string;
  header: {
    unlockedCellsLabel: (count: string) => string;
    unlockedCellsBreakdown: (
      totalUnlocked: string,
      totalGrid: string,
      centerCount: string,
      subscriberCount: string
    ) => string;
    searchLabel: string;
    categoriesLabel: string;
    topicsShort: string;
    resetCategoryLabel: string;
    myCell: string;
    login: string;
    rulesLabel: string;
  };
  search: {
    placeholder: string;
    clearLabel: string;
    closeLabel: string;
    empty: string;
  };
  categoriesMenu: {
    title: string;
    reset: string;
    all: string;
    menuLabel: string;
  };
  categories: Record<Category, string>;
  controls: {
    checkout: (count: number, price: string) => string;
    recenter: string;
    cancel: string;
    selectMultiple: string;
  };
  adminDeleteBanner: {
    title: string;
    deleteSelected: (count: number) => string;
    exit: string;
  };
  loginModal: {
    titleProfile: string;
    titleLogin: string;
    close: string;
    activeCells: string;
    daysLeft: string;
    myCellsTitle: string;
    myCellsEmpty: string;
    syncingCells: string;
    statusPending: string;
    statusApproved: string;
    daysRemainingBadge: (days: number) => string;
    findOnMap: string;
    renewBtn: (priceRub: number) => string;
    myCellPrefix: (name: string) => string;
    logout: string;
    description: string;
    botLoginBtn: string;
  };
  helpModal: {
    title: string;
    close: string;
    coreTitle: string;
    coreDesc: string;
    openTitle: string;
    openDesc: string;
    fogTitle: string;
    fogDesc: string;
    termsTitle: string;
    termsLine1Pre: string;
    termsLine1Price: string;
    termsLine1Mid: string;
    termsLine1Renew: string;
    termsLine2Pre: string;
    termsLine2Bonus: string;
    termsLine2Post: string;
    offerTitle: string;
    offerBody: string;
    offerFooter: string;
    tabRules: string;
    tabOffer: string;
    tabPrivacy: string;
    footerOfferLink: string;
    footerPrivacyLink: string;
    offer1: string;
    offer2: string;
    offer3: string;
    offer4: string;
    offer5: string;
    privacy1: string;
    privacy2: string;
    privacy3: string;
    privacy4: string;
    privacy5: string;
    gotIt: string;
  };
  adminAuth: {
    title: string;
    close: string;
    enterKey: string;
    submit: string;
    emptyError: string;
    invalidError: string;
  };
  adminPanel: {
    title: string;
    close: string;
    subscribersTitle: string;
    update: string;
    testLoginBtn: string;
    simulateReferral: string;
    reset: string;
    moderationTitle: string;
    hidePendingLabel: string;
    moderationEmpty: string;
    approve: string;
    reject: string;
    founderTitle: string;
    replacePhoto: string;
    uploading: string;
    founderNamePlaceholder: string;
    founderLinkPlaceholder: string;
    founderDescPlaceholder: string;
    saveFounder: string;
    cellModerationTitle: string;
    cellIdPlaceholder: string;
    clearCellById: string;
    daysPlaceholder: string;
    extendCellById: string;
    selectOnMapToDelete: string;
    securityTitle: string;
    customKeyBadge: string;
    defaultKeyBadge: string;
    securityDesc: string;
    generateKeyBtn: string;
    newKeyNotice: string;
    copied: string;
    copyKey: string;
  };
  sheet: {
    close: string;
    uploadingPhoto: string;
    photoSelected: string;
    photoPlaceholder: string;
    photoFormats: string;
    deletePhoto: string;
    uploadBtn: string;
    uploadingBtn: string;
    replaceBtn: string;
    nameLabel: string;
    namePlaceholder: string;
    telegramLabel: string;
    telegramPlaceholder: string;
    categoryLabel: string;
    descriptionLabel: string;
    descriptionPlaceholder: string;
    defaultDescription: string;
    back: string;
    change: string;
    editTitle: string;
    coverTitle: string;
    saveChanges: string;
    paymentTitle: string;
    renewalPaymentTitle: string;
    paymentSubtitle: string;
    renewalPaymentSubtitle: string;
    orderNumber: string;
    channelLabel: string;
    selectedCellsLabel: string;
    totalFor30Days: string;
    payInBotBtn: string;
    payTributeBtn: (totalRub: number) => string;
    payInTributeBtn: string;
    copyAmountBtn: string;
    copiedAmount: string;
    exactAmountLabel: string;
    tributeHintParts: (amount: number) => {
      pre: string;
      otherAmount: string;
      mid1: string;
      exactAmount: string;
      mid2: string;
      oneTime: string;
      post: string;
    };
    checkStatusBtn: string;
    checkingStatus: string;
    paymentPendingHint: string;
    commissionNotice: string;
    loginRequiredForPaid: string;
    loginBtn: string;
    creatingInvoice: string;
    checkPaymentBtn: string;
    founderBadge: string;
    founderLockNote: string;
    openTelegram: string;
    openLink: string;
    pendingCheckShort: string;
    pendingModerationBadge: string;
    clusterLabel: (count: number) => string;
    cellLabel: (id: number) => string;
    daysRemaining: string;
    daysShort: (days: number) => string;
    inviteFriend: string;
    copyReferralCopied: string;
    copyReferralBtn: (refId: string) => string;
    updatePhotoBtn: string;
    editBtn: string;
    multiHeading: (count: number) => string;
    multiSubtitle: (cellsList: string) => string;
    proceedToPayment: (totalRub: number) => string;
    multiPriceHint: (firstRub: number, renewRub: number) => string;
    coreVipBadge: string;
    coreVipHeading: (id: number) => string;
    coreVipSubtitle: string;
    paidButton: (days: number, rub: number) => string;
    renewalHint: (renewRub: number) => string;
    unlockedHeading: (id: number) => string;
    unlockedSubtitle: string;
    loginForTrialBtn: string;
    trialUsedBtn: (username: string) => string;
    claimTrialBtn: (days: number) => string;
    unlockedHint: (renewRub: number) => string;
    fogHeading: (id: number) => string;
    fogSubtitle: (needed: string, current: string) => string;
  };
  toasts: {
    masterKeyGenerated: string;
    masterKeyCopied: string;
    founderPhotoUploaded: string;
    imageUploadFailed: string;
    founderNameRequired: string;
    founderUpdated: string;
    invalidCellId: (maxId: number) => string;
    founderCannotDelete: string;
    cellCleared: (id: number) => string;
    cellAlreadyFree: (id: number) => string;
    cellIdRequiredForExtend: (maxId: number) => string;
    cellNotFoundForExtend: (id: number) => string;
    cellExtended: (id: number, daysAdded: number, nextDays: number) => string;
    deletedCellsCount: (count: number) => string;
    subscribersRangeError: string;
    unlockedUpdated: (count: string) => string;
    moderationApproved: string;
    moderationRejected: string;
    selectOccupiedForDelete: string;
    cellAlreadyOccupied: string;
    trialOnlyCyan: string;
    loginForTrial: string;
    trialAlreadyUsed: string;
    claimedTrial: (cellId: number, days: number) => string;
    claimedCluster: (count: number) => string;
    claimedSingle: (cellId: number) => string;
    changesSaved: string;
    loginFirstReferral: string;
    claimFirstReferral: string;
    referralAdded: (days: number) => string;
    referralLimitReached: (maxDays: number) => string;
    loggedInAs: (username: string) => string;
    loggedOut: string;
    resetDone: string;
    referralCopied: string;
    photoUpdated: string;
    loginForTrialAction: string;
    paymentNotConfirmed: (orderId: string) => string;
    paymentConfirmed: string;
  };
  validation: {
    nameRequired: string;
    tgRequired: string;
    tgFormat: string;
    externalUrl: (match: string) => string;
    profanity: string;
    adTrigger: (label: string) => string;
    invalidImageFormat: string;
    imageTooLarge: string;
  };
}

export const TRANSLATIONS: Record<Language, Translations> = {
  ru: {
    brandName: 'СОТА СИТИ',
    canvasAriaLabel: 'Интерактивная карта города Сота Сити',
    langSwitchTitle: 'Switch to English',
    header: {
      unlockedCellsLabel: (count) => `Открыто ячеек: ${count}`,
      unlockedCellsBreakdown: (totalUnlocked, totalGrid, centerCount, subscriberCount) =>
        `Открыто ячеек: ${totalUnlocked} из ${totalGrid} (${centerCount} центр + ${subscriberCount} за подписчиков)`,
      searchLabel: 'Поиск по карте',
      categoriesLabel: 'Категории',
      topicsShort: 'Темы',
      resetCategoryLabel: 'Сбросить категорию',
      myCell: 'Моя сота',
      login: 'Войти',
      rulesLabel: 'Правила и легенда',
    },
    search: {
      placeholder: 'Поиск по названию, категории или @username...',
      clearLabel: 'Очистить поиск',
      closeLabel: 'Закрыть поиск',
      empty: 'Ничего не найдено. Попробуйте другое название, категорию или @username.',
    },
    categoriesMenu: {
      title: 'Категории каналов',
      reset: 'Сбросить',
      all: 'Все категории',
      menuLabel: 'Выбор категории',
    },
    categories: {
      Бизнес: 'Бизнес',
      'IT/ИИ': 'IT/ИИ',
      'Закрытые клубы': 'Закрытые клубы',
      Психология: 'Психология',
      Спорт: 'Спорт',
      Авто: 'Авто',
      Еда: 'Еда',
      Кино: 'Кино',
      Тревел: 'Тревел',
      Блоги: 'Блоги',
    },
    controls: {
      checkout: (count, price) => `Оформить (${count} · ${price} ₽)`,
      recenter: 'В центр',
      cancel: 'Отмена',
      selectMultiple: 'Выбрать несколько',
    },
    adminDeleteBanner: {
      title: 'Режим модерации: выберите соты для удаления',
      deleteSelected: (count) => `Удалить выбранные (${count})`,
      exit: 'Выйти',
    },
    loginModal: {
      titleProfile: 'Личный кабинет',
      titleLogin: 'Вход через Telegram',
      close: 'Закрыть',
      activeCells: 'Активных сот',
      daysLeft: 'Осталось дней',
      myCellsTitle: 'Мои соты',
      myCellsEmpty: 'У вас пока нет активных сот. Выберите свободную ячейку на карте!',
      syncingCells: 'Обновляем...',
      statusPending: 'На проверке',
      statusApproved: 'Одобрено',
      daysRemainingBadge: (days) => `Осталось ${days} дн.`,
      findOnMap: 'Найти на карте',
      renewBtn: (priceRub) => `Продлить (+30 дней • ${priceRub} ₽)`,
      myCellPrefix: (name) => `Моя сота: ${name}`,
      logout: 'Выйти из аккаунта',
      description:
        'Авторизуйтесь через Telegram, чтобы занять бесплатную ячейку на 10 дней и получить реферальную ссылку',
      botLoginBtn: 'Авторизоваться через Telegram-бота →',
    },
    helpModal: {
      title: 'Правила и легенда карты',
      close: 'Закрыть',
      coreTitle: 'Центральный пояс (126 мест)',
      coreDesc:
        ' — престижный квартал вокруг Главной соты, только платное размещение от 100 ₽/мес.',
      openTitle: 'Открытые соты (0 ₽ на 10 дн.)',
      openDesc:
        ' — свободные места, которые открываются по 1 за каждого нового подписчика (доступно 1 раз на аккаунт Telegram).',
      fogTitle: 'В тумане (выкуп 100 ₽)',
      fogDesc:
        ' — откроются бесплатно с ростом канала, но доступны для платного размещения уже сейчас.',
      termsTitle: 'Условия размещения и бонусы',
      termsLine1Pre: 'Первый месяц — ',
      termsLine1Price: '100 ₽',
      termsLine1Mid:
        ' за соту (или 100 ₽/сота для бесшовных фото-кластеров). Продление со 2-го месяца — ',
      termsLine1Renew: '150 ₽/мес',
      termsLine2Pre: 'За каждого приглашённого друга начисляется ',
      termsLine2Bonus: '+10 дней',
      termsLine2Post: ' (до +60 бонусных дней).',
      offerTitle: 'Правила справочника и Оферта',
      offerBody:
        'Сота Сити — информационный справочник и интерактивная карта нетворкинга. Карточки участников носят справочный характер: описания должны быть нейтральными, без прямых рекламных слоганов и внешних ссылок вне Telegram.',
      offerFooter: 'Исполнитель: Самозанятый [ФИО], ИНН:, Поддержка: @YourSupportBot',
      tabRules: 'Правила и легенда',
      tabOffer: 'Публичная оферта',
      tabPrivacy: 'Политика данных',
      footerOfferLink: 'Оферта и реквизиты',
      footerPrivacyLink: 'Политика данных',
      offer1:
        '1. Предмет договора: оказание информационных услуг по техническому размещению и отображению информационной карточки (цифровой визитки) Заказчика в интерактивном онлайн-каталоге «Сота Сити» (https://sota-city-fin.pages.dev) сроком на 30 календарных дней.',
      offer2:
        '2. Стоимость и порядок оплаты: первичное размещение 1 ячейки на 30 дней — 100 ₽; продление размещения на 30 дней — 150 ₽; ознакомительный период — 0 ₽ на 10 дней (предоставляется однократно на аккаунт). Оплата производится безналичным способом через платёжный сервис Tribute (https://web.tribute.tg). При проведении платежа платёжным сервисом или банком Пользователя может взиматься дополнительная комиссия согласно их тарифам.',
      offer3:
        '3. Порядок оказания услуг и возврат: услуга активируется автоматически после поступления оплаты и считается оказанной в полном объёме с момента публикации карточки на карте. Возврат денежных средств осуществляется по обращению в службу поддержки в случае технической неисправности сервиса по вине Исполнителя, препятствующей отображению карточки.',
      offer4:
        '4. Правила каталога: сервис носит исключительно справочно-информационный характер; запрещено размещение ссылок и материалов, нарушающих законодательство РФ, а также прямых рекламных призывов и слоганов.',
      offer5:
        '5. Реквизиты Исполнителя:\n• Статус: Самозанятый (плательщик налога на профессиональный доход)\n• Исполнитель: Болотов Андрей Валерьевич\n• ИНН: 223203306855\n• Email для обращений: bolotov.andrei@mail.ru\n• Поддержка в Telegram: @sota_city_fin_bot',
      privacy1:
        '1. Общие положения: Настоящая Политика обработки персональных данных составлена в соответствии с требованиями Федерального закона от 27.07.2006 № 152-ФЗ «О персональных данных» и определяет порядок обработки персональных данных Оператором (самозанятый Болотов Андрей Валерьевич, ИНН 223203306855, email: bolotov.andrei@mail.ru) в онлайн-каталоге «Сота Сити» (https://sota-city-fin.pages.dev).',
      privacy2:
        '2. Состав собираемых данных: Сервис обрабатывает исключительно общедоступные идентификационные данные профиля Telegram пользователя (ID, username, имя профиля), а также материалы информационной карточки, добровольно предоставляемые пользователем (название, категория, описание, аватар/обложка, ссылка на канал). Сервис не собирает и не хранит платёжные реквизиты или банковские карты (оплата производится напрямую через платёжный сервис Tribute, https://web.tribute.tg).',
      privacy3:
        '3. Цели обработки: Персональные данные используются исключительно для технического размещения и отображения информационной карточки (цифровой визитки) в каталоге, предотвращения повторного использования 10-дневного ознакомительного периода и оперативной связи с пользователем по вопросам модерации.',
      privacy4:
        '4. Хранение и передача: Данные хранятся в защищённой базе данных и не передаются третьим лицам, за исключением случаев, прямо установленных законодательством РФ. Сервис не осуществляет рекламных рассылок и не продаёт данные.',
      privacy5:
        '5. Права субъекта данных и контакты:\n• Пользователь вправе в любой момент отозвать согласие на обработку, запросить изменение или полное удаление своих данных из каталога, направив письмо на bolotov.andrei@mail.ru или через бота поддержки @sota_city_fin_bot.\n• Оператор: Болотов Андрей Валерьевич, ИНН: 223203306855.',
      gotIt: 'Понятно',
    },
    adminAuth: {
      title: 'Доступ администратора',
      close: 'Закрыть',
      enterKey: 'Введите Супер-ключ',
      submit: 'Войти по Супер-ключу',
      emptyError: 'Введите Супер-ключ.',
      invalidError: 'Неверный Супер-ключ.',
    },
    adminPanel: {
      title: 'Панель администратора',
      close: 'Закрыть панель',
      subscribersTitle: 'Подписчики (открытые соты)',
      update: 'Обновить',
      testLoginBtn: 'Тестовый вход (@user)',
      simulateReferral: 'Симулировать реферала (+10 дн.)',
      reset: 'Сброс',
      moderationTitle: 'Модерация изменений',
      hidePendingLabel: 'Скрывать новые фото на карте до проверки',
      moderationEmpty:
        'Очередь модерации пуста. Новые и отредактированные соты появятся здесь автоматически.',
      approve: 'Одобрить',
      reject: 'Отклонить',
      founderTitle: 'Редактор центральной соты (#0)',
      replacePhoto: 'Заменить фото',
      uploading: 'Загрузка...',
      founderNamePlaceholder: 'Название соты #0',
      founderLinkPlaceholder: 'Ссылка Telegram (https://t.me/...)',
      founderDescPlaceholder: 'Описание центральной соты...',
      saveFounder: 'Сохранить соту #0',
      cellModerationTitle: 'Модерация ячеек',
      cellIdPlaceholder: 'ID ячейки (1–9999)',
      clearCellById: 'Очистить ячейку по ID',
      daysPlaceholder: 'Дней (30)',
      extendCellById: 'Продлить ячейку по ID',
      selectOnMapToDelete: 'Выделить соты на карте для удаления',
      securityTitle: 'Безопасность и Супер-ключ',
      customKeyBadge: 'Персональный ключ',
      defaultKeyBadge: 'Ключ по умолчанию',
      securityDesc:
        'Хэш активного Супер-ключа сохранён в хранилище браузера и синхронизируется с базой данных.',
      generateKeyBtn: 'Сгенерировать новый супер-ключ',
      newKeyNotice: 'Новый активный Супер-ключ (сохраните его сейчас):',
      copied: 'Скопировано',
      copyKey: 'Скопировать ключ',
    },
    sheet: {
      close: 'Закрыть окно',
      uploadingPhoto: 'Загрузка фото...',
      photoSelected: 'Фото выбрано для соты',
      photoPlaceholder: 'Аватар или фото кластера',
      photoFormats: 'JPG, PNG или WEBP, до 5 МБ',
      deletePhoto: 'Удалить фото',
      uploadBtn: 'Загрузить',
      uploadingBtn: 'Загрузка...',
      replaceBtn: 'Заменить',
      nameLabel: 'Имя или ник',
      namePlaceholder: 'Например: Венчурный Дайджест',
      telegramLabel: 'Ссылка (необязательно)',
      telegramPlaceholder: '@username, vk.com/... или t.me/...',
      categoryLabel: 'Категория',
      descriptionLabel: 'Короткое описание',
      descriptionPlaceholder: 'О чём ваш канал для аудитории Сота Сити...',
      defaultDescription: 'Авторский Telegram-канал в каталоге «Сота Сити».',
      back: 'Назад',
      change: 'Изменить',
      editTitle: 'Редактирование соты',
      coverTitle: 'Обложка соты',
      saveChanges: 'Сохранить изменения',
      paymentTitle: 'Оплата размещения',
      renewalPaymentTitle: 'Продление размещения (+30 дней)',
      paymentSubtitle:
        'После оплаты картой или по СБП соты автоматически появятся на карте, а уведомление придёт в Telegram.',
      renewalPaymentSubtitle:
        'После оплаты через Tribute срок размещения выбранных сот автоматически продлится на 30 дней.',
      orderNumber: 'Номер заказа',
      channelLabel: 'Канал',
      selectedCellsLabel: 'Выбранные соты',
      totalFor30Days: 'Итого за 30 дней',
      payInBotBtn: 'Оплатить в Telegram-боте →',
      payTributeBtn: (totalRub) => `Оплатить ${totalRub} ₽ через Tribute →`,
      payInTributeBtn: 'Открыть оплату в Telegram (Tribute) →',
      copyAmountBtn: 'Скопировать сумму',
      copiedAmount: 'Скопировано!',
      exactAmountLabel: 'Точная сумма к оплате:',
      tributeHintParts: (amount) => ({
        pre: 'В открывшемся окне Tribute нажмите ',
        otherAmount: '«Другая сумма»',
        mid1: ', введите ровно ',
        exactAmount: `${amount} ₽`,
        mid2: ' и выберите ',
        oneTime: '«Один раз»',
        post: '. Сразу после оплаты соты автоматически появятся на карте!',
      }),
      checkStatusBtn: 'Я оплатил — проверить статус',
      checkingStatus: 'Проверяем оплату...',
      paymentPendingHint:
        'Платёж ещё обрабатывается Tribute. Подождите 10–30 секунд и нажмите снова или обновите страницу.',
      commissionNotice:
        'Внимание: при оплате платёжным шлюзом или вашим банком может взиматься дополнительная сервисная комиссия сверх суммы размещения.',
      loginRequiredForPaid:
        'Войдите через Telegram перед оплатой, чтобы соты автоматически закрепились за вашим аккаунтом',
      loginBtn: 'Войти',
      creatingInvoice: 'Создаём счёт...',
      checkPaymentBtn: 'Я уже оплатил (Проверить статус)',
      founderBadge: 'Ячейка основателя #0',
      founderLockNote: 'Центральная сота проекта закреплена за основателем и не продаётся.',
      openTelegram: 'Перейти в Telegram',
      openLink: 'Перейти по ссылке',
      pendingCheckShort: 'На проверке',
      pendingModerationBadge: 'На модерации',
      clusterLabel: (count) => `Кластер (${count} сот)`,
      cellLabel: (id) => `Сота #${id}`,
      daysRemaining: 'Осталось размещения:',
      daysShort: (days) => `${days} дн.`,
      inviteFriend: 'Пригласить друга (+10 дней)',
      copyReferralCopied: 'Ссылка скопирована',
      copyReferralBtn: (refId) => `Скопировать ссылку (?ref=${refId})`,
      updatePhotoBtn: 'Обновить фото',
      editBtn: 'Редактировать',
      multiHeading: (count) => `Единый кластер · ${count} сот`,
      multiSubtitle: (cellsList) =>
        `Выбраны соты: ${cellsList}. Загруженное фото ляжет бесшовно на весь кластер.`,
      proceedToPayment: (totalRub) => `Перейти к оплате (${totalRub} ₽)`,
      multiPriceHint: (firstRub, renewRub) =>
        `${firstRub} ₽ за соту в первый месяц · продление ${renewRub} ₽/мес за соту`,
      coreVipBadge: 'Центральный квартал (126 мест) — только платное размещение от 100 ₽/мес.',
      coreVipHeading: (id) => `Премиум-сота #${id}`,
      coreVipSubtitle:
        'Престижное место в центральном квартале. Доступно сразу для платного размещения на 30 дней.',
      paidButton: (days, rub) => `Разместить на ${days} дней (${rub} ₽)`,
      renewalHint: (renewRub) => `Продление со второго месяца — ${renewRub} ₽/мес`,
      unlockedHeading: (id) => `Свободная сота #${id}`,
      unlockedSubtitle:
        'Эта сота уже открыта! Вы можете занять её бесплатно на 10 дней (один раз через Telegram) или оформить на 30 дней.',
      loginForTrialBtn: 'Войти через Telegram для триала на 10 дн.',
      trialUsedBtn: (username) => `Триал на 10 дней уже использован (@${username})`,
      claimTrialBtn: (days) => `Занять бесплатно на ${days} дней`,
      unlockedHint: (renewRub) =>
        `Далее продление ${renewRub} ₽/мес или +10 дней за каждого друга`,
      fogHeading: (id) => `Сота #${id} в тумане`,
      fogSubtitle: (needed, current) =>
        `Бесплатно она откроется, когда в городе будет ${needed} подписчиков (сейчас ${current}). Можно занять её без ожидания уже сейчас.`,
    },
    toasts: {
      masterKeyGenerated: 'Новый Супер-ключ создан и синхронизирован с базой.',
      masterKeyCopied: 'Супер-ключ скопирован в буфер обмена.',
      founderPhotoUploaded: 'Фото центральной соты загружено.',
      imageUploadFailed: 'Не удалось загрузить изображение. Выберите JPG, PNG или WEBP.',
      founderNameRequired: 'Укажите название для центральной соты #0.',
      founderUpdated: 'Центральная сота #0 обновлена.',
      invalidCellId: (maxId) => `Укажите корректный ID ячейки от 0 до ${maxId}.`,
      founderCannotDelete:
        'Центральную соту #0 нельзя очистить — её можно только редактировать.',
      cellCleared: (id) => `Ячейка #${id} очищена и снова свободна.`,
      cellAlreadyFree: (id) => `Ячейка #${id} уже свободна.`,
      cellIdRequiredForExtend: (maxId) =>
        `Укажите ID занятой ячейки от 1 до ${maxId}.`,
      cellNotFoundForExtend: (id) => `Ячейка #${id} свободна или не найдена.`,
      cellExtended: (id, daysAdded, nextDays) =>
        `Сота #${id} продлена на +${daysAdded} дн. (осталось ${nextDays} дн.).`,
      deletedCellsCount: (count) => `Удалено ячеек: ${count}`,
      subscribersRangeError: 'Введите число от 7 до 10 000.',
      unlockedUpdated: (count) => `Открыто сот: ${count}.`,
      moderationApproved: 'Размещение одобрено и снято с очереди.',
      moderationRejected: 'Заявка отклонена, сота очищена и снова свободна.',
      selectOccupiedForDelete: 'Выберите занятую соту для удаления.',
      cellAlreadyOccupied: 'Эта сота уже занята — выберите свободную.',
      trialOnlyCyan: 'Бесплатный триал доступен только для открытых голубых сот (#127+).',
      loginForTrial: 'Войдите через Telegram для бесплатного триала.',
      trialAlreadyUsed: 'Бесплатный триал уже использован для вашего Telegram ID.',
      claimedTrial: (cellId, days) =>
        `Сота #${cellId} занята на ${days} дн. и отправлена на модерацию.`,
      claimedCluster: (count) =>
        `Кластер из ${count} сот размещён и отправлен на модерацию.`,
      claimedSingle: (cellId) =>
        `Сота #${cellId} размещена и отправлена на модерацию.`,
      changesSaved: 'Изменения сохранены и отправлены на модерацию.',
      loginFirstReferral: 'Сначала войдите через Telegram и займите соту.',
      claimFirstReferral:
        'Сначала займите хотя бы одну соту на карте, чтобы получить бонус.',
      referralAdded: (days) =>
        `Друг присоединился! Начислено +${days} дней к вашим сотам.`,
      referralLimitReached: (maxDays) =>
        `Достигнут лимит реферального бонуса (+${maxDays} дн.).`,
      loggedInAs: (username) => `Вы вошли как @${username} через Telegram.`,
      loggedOut: 'Вы вышли из аккаунта Telegram.',
      resetDone: 'Карта и профиль сброшены к исходному состоянию.',
      referralCopied: 'Реферальная ссылка скопирована! +10 дней за каждого друга.',
      photoUpdated: 'Фото обновлено и отправлено на модерацию.',
      loginForTrialAction:
        'Войдите через Telegram, чтобы занять соту бесплатно на 10 дней.',
      paymentNotConfirmed: (orderId) =>
        `Оплата по заказу #${orderId} ещё не подтверждена ботом. Завершите оплату в Telegram-боте и нажмите проверку ещё раз.`,
      paymentConfirmed: 'Оплата подтверждена! Ваши соты размещены на карте',
    },
    validation: {
      nameRequired: 'Введите имя или ник',
      tgRequired: 'Укажите ссылку на Telegram (@username или https://t.me/...).',
      tgFormat:
        'Разрешены ссылки на Telegram, ВК, ОК, Дзен, Rutube, YouTube, Twitch, TikTok, Likee, MAX, Авито и Дром.',
      externalUrl: (match) =>
        `В названии и описании запрещены внешние ссылки и домены («${match}»).`,
      profanity:
        'Обнаружена ненормативная лексика или оскорбления. Измените текст перед сохранением.',
      adTrigger: (label) =>
        `Рекламный триггер «${label}» запрещён правилами каталога. Опишите канал без рекламных призывов.`,
      invalidImageFormat:
        'Неподдерживаемый формат. Загрузите изображение JPG, PNG или WEBP.',
      imageTooLarge:
        'Файл слишком большой. Максимальный размер изображения — 5 МБ.',
    },
  },
  en: {
    brandName: 'SOTA CITY',
    canvasAriaLabel: 'Interactive Sota City hexagonal map',
    langSwitchTitle: 'Переключить на русский',
    header: {
      unlockedCellsLabel: (count) => `Unlocked cells: ${count}`,
      unlockedCellsBreakdown: (totalUnlocked, totalGrid, centerCount, subscriberCount) =>
        `Unlocked cells: ${totalUnlocked} of ${totalGrid} (${centerCount} center + ${subscriberCount} from subscribers)`,
      searchLabel: 'Search map',
      categoriesLabel: 'Categories',
      topicsShort: 'Topics',
      resetCategoryLabel: 'Reset category',
      myCell: 'My cell',
      login: 'Log in',
      rulesLabel: 'Rules & Legend',
    },
    search: {
      placeholder: 'Search by name, category or @username...',
      clearLabel: 'Clear search',
      closeLabel: 'Close search',
      empty: 'Nothing found. Try another name, category or @username.',
    },
    categoriesMenu: {
      title: 'Channel Categories',
      reset: 'Reset',
      all: 'All Categories',
      menuLabel: 'Select category',
    },
    categories: {
      Бизнес: 'Business',
      'IT/ИИ': 'IT/AI',
      'Закрытые клубы': 'Private Clubs',
      Психология: 'Psychology',
      Спорт: 'Sports',
      Авто: 'Auto',
      Еда: 'Food',
      Кино: 'Cinema',
      Тревел: 'Travel',
      Блоги: 'Blogs',
    },
    controls: {
      checkout: (count, price) => `Checkout (${count} · ${price} ₽)`,
      recenter: 'Recenter',
      cancel: 'Cancel',
      selectMultiple: 'Select multiple',
    },
    adminDeleteBanner: {
      title: 'Moderation mode: select cells to delete',
      deleteSelected: (count) => `Delete selected (${count})`,
      exit: 'Exit',
    },
    loginModal: {
      titleProfile: 'Personal Cabinet',
      titleLogin: 'Telegram Login',
      close: 'Close',
      activeCells: 'Active cells',
      daysLeft: 'Days left',
      myCellsTitle: 'My Cells',
      myCellsEmpty: 'You have no active cells yet. Select an open cell on the map!',
      syncingCells: 'Refreshing...',
      statusPending: 'Pending review',
      statusApproved: 'Approved',
      daysRemainingBadge: (days) => `${days}d left`,
      findOnMap: 'Find on map',
      renewBtn: (priceRub) => `Extend (+30 days • ${priceRub} ₽)`,
      myCellPrefix: (name) => `My cell: ${name}`,
      logout: 'Log out',
      description:
        'Log in via Telegram to claim a free 10-day cell and get your personal referral link',
      botLoginBtn: 'Log in via Telegram bot →',
    },
    helpModal: {
      title: 'Map Rules & Legend',
      close: 'Close',
      coreTitle: 'Central Belt (126 spots)',
      coreDesc:
        ' — prestigious district around the Main Cell, paid placement only from 100 ₽/mo.',
      openTitle: 'Open Cells (0 ₽ for 10 days)',
      openDesc:
        ' — free spots unlocking 1 by 1 with each new subscriber (available once per Telegram account).',
      fogTitle: 'In the Fog (unlock 100 ₽)',
      fogDesc:
        ' — will unlock for free as the channel grows, or can be claimed immediately via paid placement.',
      termsTitle: 'Placement Terms & Bonuses',
      termsLine1Pre: 'First month — ',
      termsLine1Price: '100 ₽',
      termsLine1Mid:
        ' per cell (or 100 ₽/cell for seamless photo clusters). Renewal from month 2 — ',
      termsLine1Renew: '150 ₽/mo',
      termsLine2Pre: 'Each invited friend grants ',
      termsLine2Bonus: '+10 days',
      termsLine2Post: ' (up to +60 bonus days).',
      offerTitle: 'Directory Rules & Offer',
      offerBody:
        'Sota City is an informational directory and interactive networking map. Member cards are informational: descriptions must stay neutral without direct ad slogans or external links outside Telegram.',
      offerFooter:
        'Provider: Self-employed [Full Name], Tax ID (INN):, Support: @YourSupportBot',
      tabRules: 'Rules & Legend',
      tabOffer: 'Public Offer',
      tabPrivacy: 'Privacy Policy',
      footerOfferLink: 'Offer & Details',
      footerPrivacyLink: 'Privacy Policy',
      offer1:
        '1. Subject of Agreement: Provision of information services for technical placement and display of the Customer digital business card in the interactive online directory "Sota City" (https://sota-city-fin.pages.dev) for a term of 30 calendar days.',
      offer2:
        '2. Price and Payment Order: Initial placement of 1 cell for 30 days — 100 ₽; renewal for 30 days — 150 ₽; trial period — 0 ₽ for 10 days (provided once per account). Payment is made via Tribute payment service (https://web.tribute.tg). An additional fee may be charged by the payment service or the User’s bank according to their tariffs when processing the payment.',
      offer3:
        '3. Service Provision and Refund: Service activates automatically upon payment and is deemed fully rendered once published on the map. Refunds are issued upon request to support in case of technical failure caused by the Provider preventing card display.',
      offer4:
        '4. Directory Rules: The service is purely informational; posting prohibited materials, direct advertising slogans, or unauthorized external links is restricted.',
      offer5:
        '5. Provider Details:\n• Status: Self-employed (Professional Income Tax payer)\n• Name: Bolotov Andrei Valerievich\n• Tax ID (INN): 223203306855\n• Support Email: bolotov.andrei@mail.ru\n• Telegram Support: @sota_city_fin_bot',
      privacy1:
        '1. General Provisions: This Personal Data Processing Policy complies with Federal Law No. 152-FZ and governs data processing by Operator Andrei Valerievich Bolotov (Tax ID/INN: 223203306855, email: bolotov.andrei@mail.ru) for the "Sota City" directory (https://sota-city-fin.pages.dev).',
      privacy2:
        '2. Collected Data: The service processes only public Telegram profile identifiers (ID, username, first name) and user-submitted card information (name, category, description, photo/cover, link). The service does not store payment card or banking details (payments are processed directly by Tribute, https://web.tribute.tg).',
      privacy3:
        '3. Purpose of Processing: Data is used solely for technical display of directory business cards, preventing duplicate 10-day trial claims, and contacting users regarding moderation.',
      privacy4:
        '4. Storage and Sharing: Data is stored securely and is never shared with third parties, except as required by law. No advertising spam or data selling is conducted.',
      privacy5:
        '5. Rights & Contacts:\n• Users may withdraw consent or request card deletion anytime via bolotov.andrei@mail.ru or Telegram support @sota_city_fin_bot.\n• Operator: Bolotov Andrei Valerievich, INN: 223203306855.',
      gotIt: 'Got it',
    },
    adminAuth: {
      title: 'Admin Access',
      close: 'Close',
      enterKey: 'Enter Master Key',
      submit: 'Unlock with Master Key',
      emptyError: 'Enter Master Key.',
      invalidError: 'Invalid Master Key.',
    },
    adminPanel: {
      title: 'Admin Panel',
      close: 'Close panel',
      subscribersTitle: 'Subscribers (unlocked cells)',
      update: 'Update',
      testLoginBtn: 'Test login (@user)',
      simulateReferral: 'Simulate referral (+10d)',
      reset: 'Reset',
      moderationTitle: 'Change Moderation',
      hidePendingLabel: 'Hide new photos on map until approved',
      moderationEmpty:
        'Moderation queue is empty. New and edited cells will appear here automatically.',
      approve: 'Approve',
      reject: 'Reject',
      founderTitle: 'Center Cell (#0) Editor',
      replacePhoto: 'Change photo',
      uploading: 'Uploading...',
      founderNamePlaceholder: 'Cell #0 name',
      founderLinkPlaceholder: 'Telegram link (https://t.me/...)',
      founderDescPlaceholder: 'Center cell description...',
      saveFounder: 'Save cell #0',
      cellModerationTitle: 'Cell Moderation',
      cellIdPlaceholder: 'Cell ID (1–9999)',
      clearCellById: 'Clear cell by ID',
      daysPlaceholder: 'Days (30)',
      extendCellById: 'Extend cell by ID',
      selectOnMapToDelete: 'Select cells on map to delete',
      securityTitle: 'Security & Master Key',
      customKeyBadge: 'Custom key',
      defaultKeyBadge: 'Default key',
      securityDesc:
        'The active Master Key hash is stored locally and synced with the database.',
      generateKeyBtn: 'Generate new Master Key',
      newKeyNotice: 'New active Master Key (save it now):',
      copied: 'Copied',
      copyKey: 'Copy key',
    },
    sheet: {
      close: 'Close window',
      uploadingPhoto: 'Uploading photo...',
      photoSelected: 'Photo selected for cell',
      photoPlaceholder: 'Avatar or cluster cover',
      photoFormats: 'JPG, PNG or WEBP, max 5 MB',
      deletePhoto: 'Remove photo',
      uploadBtn: 'Upload',
      uploadingBtn: 'Uploading...',
      replaceBtn: 'Replace',
      nameLabel: 'Name or nickname',
      namePlaceholder: 'e.g. Venture Digest',
      telegramLabel: 'Link (optional)',
      telegramPlaceholder: '@username, vk.com/... or t.me/...',
      categoryLabel: 'Category',
      descriptionLabel: 'Short description',
      descriptionPlaceholder: 'What is your channel about for Sota City visitors...',
      defaultDescription: 'Telegram channel listed in the Sota City directory.',
      back: 'Back',
      change: 'Edit',
      editTitle: 'Edit cell',
      coverTitle: 'Cell cover',
      saveChanges: 'Save changes',
      paymentTitle: 'Placement Payment',
      renewalPaymentTitle: 'Extend Placement (+30 days)',
      paymentSubtitle:
        'After paying by card or SBP, your cells will automatically appear on the map and a notification will be sent via Telegram.',
      renewalPaymentSubtitle:
        'After paying via Tribute, your selected cells will automatically be extended by 30 days.',
      orderNumber: 'Order ID',
      channelLabel: 'Channel',
      selectedCellsLabel: 'Selected cells',
      totalFor30Days: 'Total for 30 days',
      payInBotBtn: 'Pay in Telegram bot →',
      payTributeBtn: (totalRub) => `Pay ${totalRub} ₽ via Tribute →`,
      payInTributeBtn: 'Open payment in Telegram (Tribute) →',
      copyAmountBtn: 'Copy amount',
      copiedAmount: 'Copied!',
      exactAmountLabel: 'Exact amount to pay:',
      tributeHintParts: (amount) => ({
        pre: 'In the opened Tribute window, tap ',
        otherAmount: '"Other amount"',
        mid1: ', enter exactly ',
        exactAmount: `${amount} ₽`,
        mid2: ' and choose ',
        oneTime: '"One time"',
        post: '. Immediately after payment, your cells will automatically appear on the map!',
      }),
      checkStatusBtn: 'I have paid — check status',
      checkingStatus: 'Checking payment...',
      paymentPendingHint:
        'Payment is still being processed by Tribute. Wait 10–30 seconds and click again or refresh the page.',
      commissionNotice:
        'Note: an additional processing fee may be charged by the payment gateway or your bank on top of the placement amount.',
      loginRequiredForPaid:
        'Log in via Telegram before payment so cells are linked to your account',
      loginBtn: 'Log in',
      creatingInvoice: 'Creating invoice...',
      checkPaymentBtn: 'I have paid (Check status)',
      founderBadge: 'Founder Cell #0',
      founderLockNote: 'The central project cell is reserved for the founder and is not for sale.',
      openTelegram: 'Open Telegram',
      openLink: 'Open link',
      pendingCheckShort: 'Pending',
      pendingModerationBadge: 'Pending review',
      clusterLabel: (count) => `Cluster (${count} cells)`,
      cellLabel: (id) => `Cell #${id}`,
      daysRemaining: 'Time remaining:',
      daysShort: (days) => `${days}d`,
      inviteFriend: 'Invite a friend (+10 days)',
      copyReferralCopied: 'Link copied',
      copyReferralBtn: (refId) => `Copy link (?ref=${refId})`,
      updatePhotoBtn: 'Update photo',
      editBtn: 'Edit',
      multiHeading: (count) => `Seamless Cluster · ${count} cells`,
      multiSubtitle: (cellsList) =>
        `Selected cells: ${cellsList}. Your uploaded photo will span seamlessly across the cluster.`,
      proceedToPayment: (totalRub) => `Proceed to payment (${totalRub} ₽)`,
      multiPriceHint: (firstRub, renewRub) =>
        `${firstRub} ₽ per cell first month · renewal ${renewRub} ₽/mo per cell`,
      coreVipBadge: 'Central District (126 spots) — paid placement only from 100 ₽/mo.',
      coreVipHeading: (id) => `Premium Cell #${id}`,
      coreVipSubtitle:
        'Prestigious location in the central district. Available immediately for 30-day paid placement.',
      paidButton: (days, rub) => `Place for ${days} days (${rub} ₽)`,
      renewalHint: (renewRub) => `Renewal from month 2 — ${renewRub} ₽/mo`,
      unlockedHeading: (id) => `Open Cell #${id}`,
      unlockedSubtitle:
        'This cell is unlocked! Claim it free for 10 days (once per Telegram account) or book 30 days.',
      loginForTrialBtn: 'Log in via Telegram for 10-day free trial',
      trialUsedBtn: (username) => `10-day free trial already used (@${username})`,
      claimTrialBtn: (days) => `Claim free for ${days} days`,
      unlockedHint: (renewRub) =>
        `Then ${renewRub} ₽/mo or +10 days for each invited friend`,
      fogHeading: (id) => `Fogged Cell #${id}`,
      fogSubtitle: (needed, current) =>
        `Unlocks for free once the city reaches ${needed} subscribers (currently ${current}). You can claim it right now without waiting.`,
    },
    toasts: {
      masterKeyGenerated: 'New Master Key generated and synced with database.',
      masterKeyCopied: 'Master Key copied to clipboard.',
      founderPhotoUploaded: 'Center cell photo uploaded.',
      imageUploadFailed: 'Could not load image. Please choose JPG, PNG, or WEBP.',
      founderNameRequired: 'Please enter a name for center cell #0.',
      founderUpdated: 'Center cell #0 updated.',
      invalidCellId: (maxId) => `Enter a valid cell ID from 0 to ${maxId}.`,
      founderCannotDelete: 'Center cell #0 cannot be cleared — it can only be edited.',
      cellCleared: (id) => `Cell #${id} cleared and is now free.`,
      cellAlreadyFree: (id) => `Cell #${id} is already free.`,
      cellIdRequiredForExtend: (maxId) => `Enter an occupied cell ID from 1 to ${maxId}.`,
      cellNotFoundForExtend: (id) => `Cell #${id} is free or not found.`,
      cellExtended: (id, daysAdded, nextDays) =>
        `Cell #${id} extended by +${daysAdded}d (${nextDays}d remaining).`,
      deletedCellsCount: (count) => `Deleted cells: ${count}`,
      subscribersRangeError: 'Enter a number between 7 and 10,000.',
      unlockedUpdated: (count) => `Unlocked cells: ${count}.`,
      moderationApproved: 'Placement approved and removed from queue.',
      moderationRejected: 'Submission rejected, cell cleared and free again.',
      selectOccupiedForDelete: 'Select an occupied cell to delete.',
      cellAlreadyOccupied: 'This cell is already occupied — choose a free one.',
      trialOnlyCyan: 'Free trial is only available for open cyan cells (#127+).',
      loginForTrial: 'Log in via Telegram for the free trial.',
      trialAlreadyUsed: 'Free trial has already been used for your Telegram ID.',
      claimedTrial: (cellId, days) =>
        `Cell #${cellId} claimed for ${days}d and sent for moderation.`,
      claimedCluster: (count) =>
        `Cluster of ${count} cells placed and sent for moderation.`,
      claimedSingle: (cellId) => `Cell #${cellId} placed and sent for moderation.`,
      changesSaved: 'Changes saved and sent for moderation.',
      loginFirstReferral: 'Please log in via Telegram and claim a cell first.',
      claimFirstReferral: 'Claim at least one cell on the map first to receive a bonus.',
      referralAdded: (days) => `Friend joined! Added +${days} days to your cells.`,
      referralLimitReached: (maxDays) => `Referral bonus limit reached (+${maxDays}d).`,
      loggedInAs: (username) => `Logged in as @${username} via Telegram.`,
      loggedOut: 'Logged out of Telegram.',
      resetDone: 'Map and profile reset to initial state.',
      referralCopied: 'Referral link copied! +10 days for every friend.',
      photoUpdated: 'Photo updated and sent for moderation.',
      loginForTrialAction: 'Log in via Telegram to claim a cell free for 10 days.',
      paymentNotConfirmed: (orderId) =>
        `Payment for order #${orderId} has not been confirmed by the bot yet. Complete payment in the Telegram bot and check again.`,
      paymentConfirmed: 'Payment confirmed! Your cells are placed on the map.',
    },
    validation: {
      nameRequired: 'Please enter a name or nickname',
      tgRequired: 'Enter a Telegram link (@username or https://t.me/...).',
      tgFormat:
        'Allowed links: Telegram, VK, OK, Dzen, Rutube, YouTube, Twitch, TikTok, Likee, MAX, Avito, and Drom.',
      externalUrl: (match) =>
        `External links and domains («${match}») are not allowed in title or description.`,
      profanity: 'Inappropriate language detected. Please edit your text before saving.',
      adTrigger: (label) =>
        `Advertising trigger «${label}» is not allowed by directory rules. Keep descriptions neutral.`,
      invalidImageFormat: 'Unsupported format. Please upload JPG, PNG, or WEBP.',
      imageTooLarge: 'File is too large. Maximum image size is 5 MB.',
    },
  },
};
