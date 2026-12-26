export type LanguageId = 'sk' | 'uk' | 'en';

export const DEFAULT_LANGUAGE: LanguageId = 'sk';
const STORAGE_KEY = 'molodetska_farm_lang_v1';

export function loadSavedLanguage(): LanguageId {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    if (v === 'sk' || v === 'uk' || v === 'en') return v;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LANGUAGE;
}

export function saveLanguage(lang: LanguageId): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
}

export const LANGUAGE_OPTIONS: readonly { id: LanguageId; label: string; flag: string }[] = [
  { id: 'sk', label: 'Slovenčina', flag: 'SK' },
  { id: 'uk', label: 'Українська', flag: 'UA' },
  { id: 'en', label: 'English', flag: 'EN' },
];

export interface UiTranslations {
  // Title Screen
  titleLine1: string;
  titleLine2: string;
  titleDesc: string;
  startGame: string;
  settings: string;
  titleFooterHint: string;

  // Landscape Orientation Guard (Mobile)
  rotateTitle: string;
  rotateDesc: string;
  rotateButton: string;

  // Settings Modal
  settingsTitle: string;
  settingsSubtitle: string;
  close: string;
  languageLabel: string;
  elevatorMarketTitle: string;
  elevatorMarketHint: string;
  refreshPrices: string;
  allElevators: string;
  gpsRouteActive: string;
  gpsRouteOff: string;
  plotRouteTo: string;
  bestPriceNet: string;
  gameTime: string;
  timeSpeed: string;
  speedPause: string;
  speedNormal: string;
  morning: string;
  day: string;
  sunset: string;
  night: string;
  vehicleColor: string;
  cameraLabel: string;
  thirdPerson: string;
  firstPerson: string;
  audioLabel: string;
  soundOn: string;
  soundOff: string;

  // Top-right HUD & Quick Actions
  expandMenu: string;
  collapseMenu: string;
  switchAuto: string;
  toShop: string;
  shop: string;
  zoo: string;
  train: string;
  elevators: string;
  trips: string;

  // Bottom Control Panel
  controlPanel: string;
  closePanel: string;
  enter: string;
  exit: string;
  cam3rd: string;
  cam1st: string;
  timeAndColor: string;
  lights: string;
  hazards: string;
  horn: string;
  doors: string;
  hood: string;
  cab: string;
  trunk: string;
  bed: string;
  allParts: string;
  gpsOn: string;
  gpsOff: string;
  hireWorker: string;
  fireWorker: string;
  workerActiveTag: string;

  // Combine Bar
  bunker: string;
  headerOn: string;
  headerOff: string;
  augerOpen: string;
  augerClose: string;
  transferStart: string;
  transferStop: string;

  // Implement & Forestry Controls
  hitch: string;
  unhitch: string;
  dropStart: string;
  liftStop: string;
  forestryLabel: string;
  cutTree: string;
  loadTimber: string;
  unloadTimber: string;

  // Speedometer & Status
  kmh: string;
  cargoLabel: string;
  fuel: string;
  cleanliness: string;
  onFootMode: string;
  map3x: string;
  byRoad: string;
  cargoEmpty: string;

  // Cargo Names
  cargoNames: Record<string, string>;

  // Pause Modal
  pausedTitle: string;
  resume: string;
  resetToBase: string;
  exitToTitle: string;

  // Dynamic Contextual Prompts & On-Foot Hints
  onFootHint: string;
  shopPrompt: string;
  zooPrompt: string;
  washPrompt: string;
  fuelPrompt: string;
  baleDepotSell: string;
  baleDepotInfo: string;
  trainLoadPrompt: string;
  trainSellPrompt: string;
  trainBoardPrompt: string;
  stationAction: string;
  waterPrompt: string;
  dairyPrompt: string;
  manurePrompt: string;
  livestockFeedPrompt: string;
  siloStoreBtn: string;
  siloTitle: string;
  buyFieldPrompt: string;
  boardPrompt: string;
  hijackPrompt: string;
  saveGameBtn: string;
  resetSaveBtn: string;
  resetDefaultVehiclesBtn: string;
  craneBtn: string;
  craneCutBtn: string;
  craneGrabBtn: string;
  craneFoldBtn: string;
  craneHint: string;
  controlsGuideTitle: string;
  controlsSecDrive: string;
  controlsDriveText: string;
  controlsSecFarm: string;
  controlsFarmText: string;
  controlsSecCrane: string;
  controlsCraneText: string;
  controlsSecOther: string;
  controlsOtherText: string;
  savedBanner: string;
  saveSectionTitle: string;
  implementLabel: string;
  unloadTrailerBtn: string;
  lowerBodyBtn: string;
  rampOpenBtn: string;
  rampCloseBtn: string;
  valveOpenBtn: string;
  valveCloseBtn: string;
  baleUnloadBtn: string;
  timberActionBtn: string;
  plowAction: string;
  cultivateAction: string;
  seedAction: string;
  baleWheatAction: string;
  baleSilageAction: string;
  collectBalesAction: string;
  lowerHeaderAction: string;
  hatchOpenBtn: string;
  hatchCloseBtn: string;
  seedsLabel: string;
  trailerFullTag: string;
  trailerFullBanner: string;

  // City Start, Minimap, Shop Categories & Hijacked Tab
  startWhereLabel: string;
  startFarmBtn: string;
  startCityBtn: string;
  startInCityBtn: string;
  cityMapLabel: string;
  shopGroupLabels: Record<string, string>;
  hijackedTabLabel: string;
  hijackedSellBtn: string;
  hijackedTypeVehicle: string;
  hijackedTypeImplement: string;
  hijackedSoldPrefix: string;
  trainSwitchLabel: string;
  trainLeft: string;
  trainStraight: string;
  trainRight: string;
  cityJobBtn: string;

  // On-Foot Tree Planting, Watering, Fertilizing & Harvesting
  plantTreeBtn: string;
  waterTreeBtn: string;
  fertilizeTreeBtn: string;
  harvestTreeBtn: string;
  treeGrowingLabel: string;
  treeReadyLabel: string;
  greatForestMapLabel: string;

  // Title, HUD & WebGL Fallback
  titleMultiplayerBtn: string;
  mpTitle: string;
  mpPlayerDefault: string;
  soundBtnTitle: string;
  soundEnableAria: string;
  soundDisableAria: string;
  pauseBtnTitle: string;
  webglErrorPrefix: string;
  webglContextLost: string;
  reloadGame: string;

  // Multiplayer Modal
  mpFirebaseConnected: string;
  mpOfflineDemo: string;
  mpNotConfiguredTitle: string;
  mpNotConfiguredBody: string;
  mpSigningIn: string;
  mpSignInGoogle: string;
  mpSignInDemo: string;
  mpOrByName: string;
  mpNamePlaceholder: string;
  mpEnterBtn: string;
  mpLocalProfile: string;
  mpSignOutBtn: string;
  mpCreating: string;
  mpCreateNewMap: string;
  mpCreateRoom: string;
  mpRoomCodePlaceholder: string;
  mpConnecting: string;
  mpJoinMap: string;
  mpSavedMaps: string;
  mpDeleteMapPrompt: string;
  mpYes: string;
  mpNo: string;
  mpHost: string;
  mpGuest: string;
  mpMapMenuAria: string;
  mpDeleteBtn: string;
  mpRoomCodeLabel: string;
  mpCycleTimeTitle: string;
  mpCopied: string;
  mpCopy: string;
  mpPlayers: string;
  mpDriving: string;
  mpOnFoot: string;
  mpNewRoom: string;
  mpLeaveRoom: string;

  // Player Skin Customizer
  mpPlayerSkin: string;
  mpSkinCollapse: string;
  mpSkinCustomize: string;
  mpSkinPreviewAria: string;
  mpSkinModels: string;
  mpSkinHatStyle: string;
  mpSkinHatColor: string;
  mpSkinShirt: string;
  mpSkinOveralls: string;
  mpSkinTone: string;
  mpSkinBoots: string;

  // Chat Widget
  chatTitle: string;
  chatCollapseAria: string;
  chatOpenAria: string;
  chatEmpty: string;
  chatTabFaces: string;
  chatTabFarm: string;
  chatTabHands: string;
  chatTabNature: string;
  chatEmojiLibrary: string;
  chatInputPlaceholder: string;
  chatSignInToChat: string;
  chatSendAria: string;
  chatBtnTooltip: string;
  fullscreenEnter: string;
  fullscreenExit: string;
}

export const TRANSLATIONS: Record<LanguageId, UiTranslations> = {
  sk: {
    titleLine1: 'MLÁDENECKÁ',
    titleLine2: 'FARMA',
    titleDesc:
      'Preskúmajte rozsiahlu 3D farmu, riaďte traktory, kombajny, kamióny a vlak: orte a sejte polia, žnite pšenicu, lisujte balíky, starajte sa o zvieratá a rozvíjajte svoje hospodárstvo.',
    startGame: 'ZAČAŤ HRU',
    settings: 'NASTAVENIA',
    titleFooterHint:
      'WASD — pohyb / jazda · Shift — beh · Myš — rozhľad · E — nastúpiť / vystúpiť · F — zmeniť stroj · Y — najatý pracovník · G — príves · V — žacia lišta / práca · O — vysýpací šnek · X — presyp',

    rotateTitle: 'Otočte telefón na šírku',
    rotateDesc: 'Pre pohodlné ovládanie strojov sa hra zobrazuje v horizontálnom režime.',
    rotateButton: 'Prepnúť na celú obrazovku (na šírku)',

    settingsTitle: 'Nastavenia a trh elevátorov',
    settingsSubtitle: 'Jazyk, ceny elevátorov a GPS trasa, čas dňa, farba stroja, kamera a zvuk',
    close: 'Zavrieť',
    languageLabel: 'Jazyk hry',
    elevatorMarketTitle: 'Trh elevátorov a GPS trasa',
    elevatorMarketHint: 'Kliknite na elevátor pre naplánovanie trasy po cestách na mape',
    refreshPrices: 'Obnoviť ceny',
    allElevators: 'Všetky elevátory [Tab]',
    gpsRouteActive: 'GPS zapnuté',
    gpsRouteOff: 'GPS vypnuté',
    plotRouteTo: 'Trasa po ceste',
    bestPriceNet: 'v čistom',
    gameTime: 'Herný čas',
    timeSpeed: 'Rýchlosť času:',
    speedPause: 'Pauza',
    speedNormal: '1× (3 min/h)',
    morning: 'Ráno',
    day: 'Deň',
    sunset: 'Západ',
    night: 'Noc',
    vehicleColor: 'Farba aktuálneho stroja',
    cameraLabel: 'Kamera [C]',
    thirdPerson: '3. osoba',
    firstPerson: '1. osoba',
    audioLabel: 'Zvuk [M]',
    soundOn: 'Zapnutý',
    soundOff: 'Vypnutý',

    expandMenu: 'Rozbaliť ponuku funkcií',
    collapseMenu: 'Zbaliť ponuku',
    switchAuto: 'Stroj [F]',
    toShop: 'K obchodu [T]',
    shop: 'Obchod [B]',
    zoo: 'Zoo [Z]',
    train: 'Vlak [J]',
    elevators: 'Elevátory [Tab]',
    trips: 'Jázd',

    controlPanel: 'Ovládanie [H]',
    closePanel: 'Zavrieť [H]',
    enter: 'Nastúpiť [E]',
    exit: 'Vystúpiť [E]',
    cam3rd: '3. osoba 360°',
    cam1st: '1. osoba [C]',
    timeAndColor: 'Nastavenia',
    lights: 'Svetlá [L]',
    hazards: 'Výstražné',
    horn: 'Klaksón [K]',
    doors: 'Dvere',
    hood: 'Kapota',
    cab: 'Kabína',
    trunk: 'Kufor',
    bed: 'Korba',
    allParts: 'Všetko [O]',
    gpsOn: 'GPS: ZAP [N]',
    gpsOff: 'GPS: VYP [N]',
    hireWorker: 'Pracovník [Y]',
    fireWorker: 'Zrušiť pracovníka [Y]',
    workerActiveTag: 'AI Pracovník aktívny',

    bunker: 'Zásobník:',
    headerOn: 'Zapnúť lištu [V]',
    headerOff: 'Vypnúť lištu [V]',
    augerOpen: 'Otvoriť šnek [O]',
    augerClose: 'Zložiť šnek [O]',
    transferStart: 'Spustiť presyp [X]',
    transferStop: 'Zastaviť presyp [X]',

    hitch: 'Pripojiť [G]',
    unhitch: 'Odpojiť [G]',
    dropStart: 'Spustiť / Štart [V]',
    liftStop: 'Zdvihnúť / Stop [V]',
    forestryLabel: 'Lesníctvo:',
    cutTree: 'Spíliť strom (+480 ₴) [V]',
    loadTimber: 'Naložiť guľatinu v lese [X]',
    unloadTimber: 'Vyložiť drevo na píle [X]',

    kmh: 'km/h',
    cargoLabel: 'Náklad:',
    fuel: 'Palivo:',
    cleanliness: 'Čistota:',
    onFootMode: 'Pešo',
    map3x: 'Mapa 3×',
    byRoad: 'po ceste',
    cargoEmpty: 'Prázdny (ceny: Pšenica)',

    cargoNames: {
      none: 'Prázdny',
      grain: 'Obilie (Pšenica)',
      corn: 'Kukurica',
      sunflower: 'Slnečnica',
      barley: 'Jačmeň',
      rapeseed: 'Repka',
      soybeans: 'Sója',
      hay: 'Balíky sena',
      silage: 'Silážne balíky',
      straw_bales: 'Balíky slamy',
      timber: 'Drevo (Guľatina)',
      water: 'Čistá voda',
      manure: 'Hnoj / Kompost',
      milk: 'Biele mlieko',
      livestock_cows: 'Kravy (v prívese)',
      livestock_sheep: 'Ovce (v prívese)',
      livestock_pigs: 'Ošípané (v prívese)',
    },

    pausedTitle: 'HRA POZASTAVENÁ',
    resume: 'Pokračovať',
    resetToBase: 'Vrátiť stroje na farmu',
    exitToTitle: 'Hlavné menu',

    onFootHint: 'WASD — chôdza · Shift — beh · Myš — rozhľad 360° · [E] — nastúpiť · [F] — zmeniť stroj · [T] — obchod',
    shopPrompt: 'Lokalita: Obchod so strojmi · Otvoriť katalóg',
    zooPrompt: 'Zoo obchod · Kúpiť kravy, ovce alebo ošípané',
    washPrompt: 'Umyť stroj · 40 ₴',
    fuelPrompt: 'Natankovať palivo (ČS)',
    baleDepotSell: 'Odovzdať balíky na príjem',
    baleDepotInfo: 'Príjem balíkov sena, slamy a siláže · Privezte balíky!',
    trainLoadPrompt: 'Naložiť 3 vagóny obilím',
    trainSellPrompt: 'Vyložiť a predať vlak obilia',
    trainBoardPrompt: 'Nastúpiť do kabíny nákladného vlaku (ТЕП70)',
    stationAction: 'Stanica',
    waterPrompt: 'Vodojem · Naplniť cisternu vodou',
    dairyPrompt: 'Mliekareň · Odovzdať biele mlieko',
    manurePrompt: 'Kompostáreň · Odovzdať hnoj',
    livestockFeedPrompt: 'Nakŕmiť / napojiť zvieratá',
    siloStoreBtn: 'Vysypať do vlastného sila',
    siloTitle: 'Vlastné obilné silo',
    buyFieldPrompt: 'Kúpiť pole',
    boardPrompt: 'Nastúpiť za volant',
    hijackPrompt: 'Obsadiť stroj za jazdy',
    saveGameBtn: 'Uložiť hru',
    resetSaveBtn: '↺ Nová hra',
    resetDefaultVehiclesBtn: 'Vrátiť predvolenú techniku na začiatok',
    craneBtn: 'Manipulátor',
    craneCutBtn: 'Píliť / Rezať [B]',
    craneGrabBtn: 'Chytiť / Naložiť [B]',
    craneFoldBtn: 'Zložiť [R]',
    craneHint: 'Žeriav: Q/Z otočenie · 7/8 rameno · 9/0 kĺb · B rezať/chytiť · R zložiť',
    controlsGuideTitle: 'Ovládanie (PC)',
    controlsSecDrive: 'Jazda a kamera',
    controlsDriveText: 'WASD / šípky — jazda · Space — brzda · E — nastúpiť/vystúpiť · F — prepnúť stroj · C — kamera · L — svetlá · K — klaksón',
    controlsSecFarm: 'Farma a stroje',
    controlsFarmText: 'G — pripojiť/odpojiť · V — práca / lišta · X — vysypať / preložiť · O — dvere / závitovka · Y — pomocník · N — GPS',
    controlsSecCrane: 'Manipulátor (Harvester / Forwarder)',
    controlsCraneText: 'Q/Z (Num 4/6) — otočenie · 7/8 (Num 8/2) — rameno · 9/0 (Num 7/9) — kĺb · B (Num 5) — rezať/chytiť · R (Num 0) — zložiť',
    controlsSecOther: 'Ostatné',
    controlsOtherText: 'T — obchod · U — kúpiť pole · J — vlak · M — zvuk · P / Esc — pauza',
    savedBanner: 'Hra bola uložená!',
    saveSectionTitle: 'Uloženie postupu (automatické + ručné)',
    implementLabel: 'NÁRADIE:',
    unloadTrailerBtn: 'Vysypať vlečku [X]',
    lowerBodyBtn: 'Spustiť korbu [X]',
    rampOpenBtn: 'Spustiť rampu [X]',
    rampCloseBtn: 'Zavrieť rampu [X]',
    valveOpenBtn: 'Ventil / Čerpať [X]',
    valveCloseBtn: 'Zavrieť ventil [X]',
    baleUnloadBtn: 'Vyložiť balíky [X]',
    timberActionBtn: 'Naložiť / Vyložiť drevo [X]',
    plowAction: 'Orať pole',
    cultivateAction: 'Kultivovať',
    seedAction: 'Siať',
    baleWheatAction: 'Lisovať slamu',
    baleSilageAction: 'Lisovať siláž',
    collectBalesAction: 'Zbierať balíky',
    lowerHeaderAction: 'Spustiť žaciu lištu',
    hatchOpenBtn: 'Veko zásobníka [N]',
    hatchCloseBtn: 'Zavrieť veko [N]',
    seedsLabel: 'Osivo:',
    trailerFullTag: 'PLNÝ',
    trailerFullBanner: 'Vlečka je PLNÁ (100%) — odvezte obilie na elevátor!',

    startWhereLabel: 'Kde začať hru:',
    startFarmBtn: 'Farma',
    startCityBtn: 'Mesto',
    startInCityBtn: 'ZAČAŤ V MESTE',
    cityMapLabel: 'MESTO',
    shopGroupLabels: {
      усе: 'Všetko',
      позашляховики: 'Autá a 4×4',
      автобуси: 'Autobusy',
      вантажівки: 'Kamióny a ťahače',
      трактори: 'Traktory',
      комбайни: 'Kombajny',
      лісозаготівля: 'Lesníctvo',
      агрегати: 'Prívesy a náradie',
      угнані: 'Ukradnuté',
    },
    hijackedTabLabel: 'Ukradnuté',
    hijackedSellBtn: 'Predať',
    hijackedTypeVehicle: 'Auto / Traktor',
    hijackedTypeImplement: 'Náradie',
    hijackedSoldPrefix: 'Predané',
    trainSwitchLabel: 'Výhybka [Q]:',
    trainLeft: '↰ Doľava',
    trainStraight: '↑ Rovno',
    trainRight: '↱ Doprava',
    cityJobBtn: 'Práca v meste',
    plantTreeBtn: 'Zasadiť strom (-40 ₴)',
    waterTreeBtn: 'Poliať (+35%)',
    fertilizeTreeBtn: 'Hnojivo (+45%)',
    harvestTreeBtn: 'Spíliť strom (+480 ₴)',
    treeGrowingLabel: 'Strom rastie:',
    treeReadyLabel: 'Zrelý strom (100%)',
    greatForestMapLabel: 'LES',
    titleMultiplayerBtn: 'Multiplayer (Spoločná mapa)',
    mpTitle: 'Multiplayer',
    mpPlayerDefault: 'Hráč',
    soundBtnTitle: 'Zvuk [M]',
    soundEnableAria: 'Zapnúť zvuk [M]',
    soundDisableAria: 'Vypnúť zvuk [M]',
    pauseBtnTitle: 'Pauza [P]',
    webglErrorPrefix: 'Chyba spustenia 3D scény:',
    webglContextLost: 'Kontext WebGL sa stratil. Kliknite na tlačidlo nižšie pre obnovenie 3D scény.',
    reloadGame: 'Znova načítať hru',
    mpFirebaseConnected: 'Firebase pripojený',
    mpOfflineDemo: 'Offline / demo režim',
    mpNotConfiguredTitle: 'Firebase ešte nie je nastavený',
    mpNotConfiguredBody: 'Beží bezpečný demo režim. Pre online miestnosti pridajte premenné do súboru .env:',
    mpSigningIn: 'Prihlasovanie...',
    mpSignInGoogle: 'Prihlásiť sa cez Google',
    mpSignInDemo: 'Prihlásiť sa (demo profil)',
    mpOrByName: 'alebo rýchlo podľa mena',
    mpNamePlaceholder: 'Vaše meno (napr. Peter)',
    mpEnterBtn: 'Vstúpiť',
    mpLocalProfile: 'Lokálny profil',
    mpSignOutBtn: 'Odhlásiť sa',
    mpCreating: 'Vytváranie...',
    mpCreateNewMap: 'Vytvoriť novú mapu',
    mpCreateRoom: 'Vytvoriť miestnosť',
    mpRoomCodePlaceholder: 'KÓD MIESTNOSTI',
    mpConnecting: 'Pripájanie...',
    mpJoinMap: 'Pripojiť sa k mape',
    mpSavedMaps: 'Uložené mapy',
    mpDeleteMapPrompt: 'Odstrániť mapu',
    mpYes: 'Áno',
    mpNo: 'Nie',
    mpHost: 'Hostiteľ',
    mpGuest: 'Hosť',
    mpMapMenuAria: 'Menu mapy',
    mpDeleteBtn: 'Odstrániť',
    mpRoomCodeLabel: 'Kód miestnosti',
    mpCycleTimeTitle: 'Prepnúť synchronizovaný čas dňa',
    mpCopied: 'Skopírované',
    mpCopy: 'Kopírovať',
    mpPlayers: 'Hráči',
    mpDriving: 'Šoféruje:',
    mpOnFoot: 'Pešo',
    mpNewRoom: 'Nová miestnosť',
    mpLeaveRoom: 'Opustiť miestnosť',
    mpPlayerSkin: 'Vzhľad hráča',
    mpSkinCollapse: 'Zbaliť ▲',
    mpSkinCustomize: 'Upraviť ▼',
    mpSkinPreviewAria: 'Náhľad postavy',
    mpSkinModels: 'Modely',
    mpSkinHatStyle: 'Pokrývka hlavy',
    mpSkinHatColor: 'Farba čiapky',
    mpSkinShirt: 'Košeľa',
    mpSkinOveralls: 'Montérky',
    mpSkinTone: 'Odtieň pokožky',
    mpSkinBoots: 'Čižmy',
    chatTitle: 'Čet',
    chatCollapseAria: 'Zbaliť čet',
    chatOpenAria: 'Otvoriť čet',
    chatEmpty: 'Zatiaľ žiadne správy. Pošlite pozdrav alebo emóciu!',
    chatTabFaces: 'Emócie',
    chatTabFarm: 'Farma',
    chatTabHands: 'Gestá',
    chatTabNature: 'Príroda',
    chatEmojiLibrary: 'Knižnica emoji',
    chatInputPlaceholder: 'Napísať správu...',
    chatSignInToChat: 'Prihláste sa do multiplayeru',
    chatSendAria: 'Odoslať',
    chatBtnTooltip: 'Klik — otvoriť čet · Podržať — presunúť',
    fullscreenEnter: 'Na celú obrazovku',
    fullscreenExit: 'Ukončiť celú obrazovku',
  },

  uk: {
    titleLine1: 'МОЛОДЕЦЬКА',
    titleLine2: 'ФЕРМА',
    titleDesc:
      'Досліджуйте простору 3D-ферму, керуйте автопарком і працюйте на землі: оріть та засівайте поля, збирайте врожай, тюкуйте солому, доглядайте худобу й купуйте нову техніку.',
    startGame: 'ПОЧАТИ ГРУ',
    settings: 'НАЛАШТУВАННЯ',
    titleFooterHint:
      'WASD — рух / їзда · Shift — біг · Миша — огляд · E — сісти / вийти · F — змінити авто · Y — найманець · G — агрегат · V — жатка/робота · O — шнек · X — пересип',

    rotateTitle: 'Поверніть телефон горизонтально',
    rotateDesc: 'Для зручного керування технікою гра працює в альбомній орієнтації.',
    rotateButton: 'На весь екран (горизонтально)',

    settingsTitle: 'Налаштування та ринок елеваторів',
    settingsSubtitle: 'Мова гри, ціни елеваторів і GPS-маршрут, час доби, колір, камера та звук',
    close: 'Закрити',
    languageLabel: 'Мова гри',
    elevatorMarketTitle: 'Ринок елеваторів та маршрут GPS',
    elevatorMarketHint: 'Натисніть на елеватор, щоб прокласти маршрут по дорогах на карті',
    refreshPrices: 'Оновити ціни',
    allElevators: 'Усі елеватори [Tab]',
    gpsRouteActive: 'GPS увімкнено',
    gpsRouteOff: 'GPS вимкнено',
    plotRouteTo: 'По дорозі',
    bestPriceNet: 'чистими',
    gameTime: 'Ігровий час',
    timeSpeed: 'Швидкість часу:',
    speedPause: 'Пауза',
    speedNormal: '1× (3 хв/год)',
    morning: 'Ранок',
    day: 'День',
    sunset: 'Захід',
    night: 'Ніч',
    vehicleColor: 'Колір поточної техніки',
    cameraLabel: 'Камера [C]',
    thirdPerson: '3-тє лице',
    firstPerson: '1-ше лице',
    audioLabel: 'Звук [M]',
    soundOn: 'Увімкнено',
    soundOff: 'Вимкнено',

    expandMenu: 'Розгорнути меню функцій в рядок',
    collapseMenu: 'Згорнути меню функцій',
    switchAuto: 'Авто [F]',
    toShop: 'До магазину [T]',
    shop: 'Магазин [B]',
    zoo: 'Зоо [Z]',
    train: 'Поїзд [J]',
    elevators: 'Елеватори [Tab]',
    trips: 'Рейсів',

    controlPanel: 'Панель керування [H]',
    closePanel: 'Закрити [H]',
    enter: 'Сісти [E]',
    exit: 'Вийти [E]',
    cam3rd: '3-тє лице 360°',
    cam1st: 'Від 1-го лиця [C]',
    timeAndColor: 'Налаштування',
    lights: 'Фари [L]',
    hazards: 'Аварійка',
    horn: 'Сигнал [K]',
    doors: 'Двері',
    hood: 'Капот',
    cab: 'Кабіна',
    trunk: 'Багажник',
    bed: 'Кузов',
    allParts: 'Все [O]',
    gpsOn: 'Навігатор: УВІМК [N]',
    gpsOff: 'Навігатор: ВИМК [N]',
    hireWorker: 'Найманець [Y]',
    fireWorker: 'Звільнити найманця [Y]',
    workerActiveTag: 'Найманець працює',

    bunker: 'Бункер:',
    headerOn: 'Увімкнути жатку [V]',
    headerOff: 'Вимкнути жатку [V]',
    augerOpen: 'Відкрити шнек [O]',
    augerClose: 'Скласти шнек [O]',
    transferStart: 'Запустити пересип [X]',
    transferStop: 'Зупинити пересип [X]',

    hitch: 'Причепити [G]',
    unhitch: 'Відчепити [G]',
    dropStart: 'Опустити / Старт [V]',
    liftStop: 'Підняти / Стоп [V]',
    forestryLabel: 'Лісозаготівля:',
    cutTree: 'Зрізати дерево (+480 ₴) [V]',
    loadTimber: 'Завантажити колоди в лісі [X]',
    unloadTimber: 'Вивантажити ліс на Пилорамі [X]',

    kmh: 'км/год',
    cargoLabel: 'Вантаж:',
    fuel: 'Пальне:',
    cleanliness: 'Чистота:',
    onFootMode: 'Пішки',
    map3x: 'Мапа 3×',
    byRoad: 'по дорозі',
    cargoEmpty: 'Порожній (ціни: Пшениця)',

    cargoNames: {
      none: 'Порожній',
      grain: 'Зерно (Пшениця)',
      corn: 'Кукурудза',
      sunflower: 'Соняшник',
      barley: 'Ячмінь',
      rapeseed: 'Ріпак',
      soybeans: 'Соя',
      hay: 'Тюки сіна',
      silage: 'Тюки силосу',
      straw_bales: 'Тюки соломи',
      timber: 'Деревина (Колоди)',
      water: 'Чиста вода (бочка)',
      manure: 'Перегній / Гній',
      milk: 'Біле молоко (цистерна)',
      livestock_cows: 'Корови (у скотовозі)',
      livestock_sheep: 'Вівці (у скотовозі)',
      livestock_pigs: 'Свині (у скотовозі)',
    },

    pausedTitle: 'ГРУ ПРИЗУПИНЕНО',
    resume: 'Продовжити',
    resetToBase: 'Повернути техніку на базу',
    exitToTitle: 'Головне меню',

    onFootHint: 'WASD — ходити · Shift — біг · Миша — огляд 360° · [E] — сісти · [F] — перемкнути авто · [T] — магазин',
    shopPrompt: 'Локація: Магазин сільгосптехніки · Відкрити каталог',
    zooPrompt: 'Зоомагазин · Купити корів, овець або свиней',
    washPrompt: 'Помити техніку · 40 ₴',
    fuelPrompt: 'Заправити пальне (АЗС)',
    baleDepotSell: 'Здати тюки на прийом',
    baleDepotInfo: 'Прийом тюків сіна, соломи й силосу · Привезіть тюки!',
    trainLoadPrompt: 'Завантажити 3 вагони зерном',
    trainSellPrompt: 'Вивантажити та продати ешелон зерна',
    trainBoardPrompt: 'Сісти в кабіну вантажного поїзда (ТЕП70)',
    stationAction: 'Станція',
    waterPrompt: 'Водонапірна башта · Набрати воду в бочку',
    dairyPrompt: 'Молокозавод · Здати біле молоко',
    manurePrompt: 'Переробка гною · Здати перегній',
    livestockFeedPrompt: 'Нагодувати / напоїти тварин',
    siloStoreBtn: 'Висипати у власне сховище',
    siloTitle: 'Власне зерносховище',
    buyFieldPrompt: 'Купити поле',
    boardPrompt: 'Сісти за кермо',
    hijackPrompt: 'Перехопити авто на ходу',
    saveGameBtn: 'Зберегти гру',
    resetSaveBtn: '↺ Нова гра',
    resetDefaultVehiclesBtn: 'Повернути дефолтну техніку на початок',
    craneBtn: 'Маніпулятор',
    craneCutBtn: 'Різати дерево [B]',
    craneGrabBtn: 'Захват / Колода [B]',
    craneFoldBtn: 'Скласти [R]',
    craneHint: 'Маніпулятор: Q/Z поворот · 7/8 стріла · 9/0 рукоять · B різати/захват · R скласти',
    controlsGuideTitle: 'Керування (ПК)',
    controlsSecDrive: 'Рух і камера',
    controlsDriveText: 'WASD / стрілки — рух · Space — гальмо · E — сісти/вийти · F — змінити авто · C — камера · L — фари · K — сигнал',
    controlsSecFarm: 'Ферма і техніка',
    controlsFarmText: 'G — агрегат · V — жатка/робота · X — висипати/пересип · O — двері/шнек · Y — найманець · N — GPS',
    controlsSecCrane: 'Маніпулятор (Харвестер / Форвардер)',
    controlsCraneText: 'Q/Z (Num 4/6) — поворот · 7/8 (Num 8/2) — стріла · 9/0 (Num 7/9) — рукоять · B (Num 5) — різати/захват · R (Num 0) — скласти',
    controlsSecOther: 'Інше',
    controlsOtherText: 'T — магазин · U — купити поле · J — поїзд · M — звук · P / Esc — пауза',
    savedBanner: 'Гру збережено!',
    saveSectionTitle: 'Збереження прогресу (авто + вручну)',
    implementLabel: 'АГРЕГАТ:',
    unloadTrailerBtn: 'Висипати причіп [X]',
    lowerBodyBtn: 'Опустити кузов [X]',
    rampOpenBtn: 'Опустити трап [X]',
    rampCloseBtn: 'Закрити трап [X]',
    valveOpenBtn: 'Клапан / Накачати [X]',
    valveCloseBtn: 'Закрити клапан [X]',
    baleUnloadBtn: 'Вивантажити тюки [X]',
    timberActionBtn: 'Завантажити / Здати ліс [X]',
    plowAction: 'Орати поле',
    cultivateAction: 'Культивувати',
    seedAction: 'Сіяти',
    baleWheatAction: 'Тюкувати пшеницю',
    baleSilageAction: 'Тюкувати силос',
    collectBalesAction: 'Збирати тюки',
    lowerHeaderAction: 'Опустити жатку',
    hatchOpenBtn: 'Люк бункера [N]',
    hatchCloseBtn: 'Закрити люк [N]',
    seedsLabel: 'Насіння:',
    trailerFullTag: 'ПОВНИЙ',
    trailerFullBanner: 'Причіп ПОВНИЙ (100%) — відвезіть зерно на елеватор!',

    startWhereLabel: 'Де почати гру:',
    startFarmBtn: 'Ферма',
    startCityBtn: 'Місто',
    startInCityBtn: 'ПОЧАТИ В МІСТІ',
    cityMapLabel: 'МІСТО',
    shopGroupLabels: {
      усе: 'Усе',
      позашляховики: 'Легкові та 4×4',
      автобуси: 'Автобуси',
      вантажівки: 'Вантажівки й тягачі',
      трактори: 'Трактори',
      комбайни: 'Комбайни',
      лісозаготівля: 'Лісозаготівля',
      агрегати: 'Агрегати',
      угнані: 'Угнані',
    },
    hijackedTabLabel: 'Угнані',
    hijackedSellBtn: 'Продати',
    hijackedTypeVehicle: 'Авто / Трактор',
    hijackedTypeImplement: 'Агрегат',
    hijackedSoldPrefix: 'Продано',
    trainSwitchLabel: 'Стрілка [Q]:',
    trainLeft: '↰ Наліво',
    trainStraight: '↑ Прямо',
    trainRight: '↱ Направо',
    cityJobBtn: 'Робота в Місті',
    plantTreeBtn: 'Посадити дерево (-40 ₴)',
    waterTreeBtn: 'Полити (+35%)',
    fertilizeTreeBtn: 'Добриво (+45%)',
    harvestTreeBtn: 'Зрубати дерево (+480 ₴)',
    treeGrowingLabel: 'Дерево росте:',
    treeReadyLabel: 'Дозріле дерево (100%)',
    greatForestMapLabel: 'ЛІС',
    titleMultiplayerBtn: 'Мультиплеєр (Спільна карта)',
    mpTitle: 'Мультиплеєр',
    mpPlayerDefault: 'Гравець',
    soundBtnTitle: 'Звук [M]',
    soundEnableAria: 'Увімкнути звук [M]',
    soundDisableAria: 'Вимкнути звук [M]',
    pauseBtnTitle: 'Пауза [P]',
    webglErrorPrefix: 'Помилка запуску 3D-сцени:',
    webglContextLost: 'Втрачено контекст WebGL. Натисніть кнопку нижче для відновлення 3D-сцени.',
    reloadGame: 'Перезавантажити гру',
    mpFirebaseConnected: 'Firebase підключено',
    mpOfflineDemo: 'Офлайн / демо-режим',
    mpNotConfiguredTitle: 'Firebase ще не налаштовано',
    mpNotConfiguredBody: 'Працює безпечний демо-режим. Щоб увімкнути онлайн-кімнати, додайте у .env змінні:',
    mpSigningIn: 'Вхід...',
    mpSignInGoogle: 'Увійти через Google',
    mpSignInDemo: 'Увійти (демо-профіль)',
    mpOrByName: 'або швидко за імʼям',
    mpNamePlaceholder: 'Ваше імʼя (напр. Олександр)',
    mpEnterBtn: 'Увійти',
    mpLocalProfile: 'Локальний профіль',
    mpSignOutBtn: 'Вийти',
    mpCreating: 'Створення...',
    mpCreateNewMap: 'Створити нову карту',
    mpCreateRoom: 'Створити кімнату',
    mpRoomCodePlaceholder: 'КОД КІМНАТИ',
    mpConnecting: 'Підключення...',
    mpJoinMap: 'Приєднатися до карти',
    mpSavedMaps: 'Збережені карти',
    mpDeleteMapPrompt: 'Видалити карту',
    mpYes: 'Так',
    mpNo: 'Ні',
    mpHost: 'Хост',
    mpGuest: 'Гість',
    mpMapMenuAria: 'Меню карти',
    mpDeleteBtn: 'Видалити',
    mpRoomCodeLabel: 'Код кімнати',
    mpCycleTimeTitle: 'Перемкнути синхронізований час доби',
    mpCopied: 'Скопійовано',
    mpCopy: 'Копіювати',
    mpPlayers: 'Гравці',
    mpDriving: 'За кермом:',
    mpOnFoot: 'Пішки',
    mpNewRoom: 'Нова кімната',
    mpLeaveRoom: 'Покинути кімнату',
    mpPlayerSkin: 'Скін гравця',
    mpSkinCollapse: 'Згорнути ▲',
    mpSkinCustomize: 'Налаштувати ▼',
    mpSkinPreviewAria: 'Попередній перегляд скіна',
    mpSkinModels: 'Моделі',
    mpSkinHatStyle: 'Головний убір',
    mpSkinHatColor: 'Колір шапки',
    mpSkinShirt: 'Сорочка',
    mpSkinOveralls: 'Комбінезон',
    mpSkinTone: 'Тон шкіри',
    mpSkinBoots: 'Чоботи',
    chatTitle: 'Чат',
    chatCollapseAria: 'Згорнути чат',
    chatOpenAria: 'Відкрити чат',
    chatEmpty: 'Повідомлень поки немає. Надішліть привіт або емоцію!',
    chatTabFaces: 'Емоції',
    chatTabFarm: 'Ферма',
    chatTabHands: 'Жести',
    chatTabNature: 'Природа',
    chatEmojiLibrary: 'Бібліотека емодзі',
    chatInputPlaceholder: 'Написати повідомлення...',
    chatSignInToChat: 'Увійдіть у мультиплеєр',
    chatSendAria: 'Надіслати',
    chatBtnTooltip: 'Натисніть — відкрити чат · Затисніть — перетягнути',
    fullscreenEnter: 'На весь екран',
    fullscreenExit: 'Згорнути екран',
  },

  en: {
    titleLine1: 'MOLODETSKA',
    titleLine2: 'FARM',
    titleDesc:
      'Explore a vast 3D countryside farm, drive tractors, combines, semi-trucks, and freight trains: plow, sow, harvest wheat, bale straw, care for livestock, and grow your fleet.',
    startGame: 'START GAME',
    settings: 'SETTINGS',
    titleFooterHint:
      'WASD — move / drive · Shift — sprint · Mouse — look · E — enter / exit · F — switch vehicle · Y — AI worker · G — hitch · V — header / work · O — auger · X — unload',

    rotateTitle: 'Rotate Phone to Landscape',
    rotateDesc: 'For the best driving controls, this 3D simulator runs in horizontal landscape mode.',
    rotateButton: 'Enter Fullscreen Landscape',

    settingsTitle: 'Settings & Elevator Market',
    settingsSubtitle: 'Language, elevator prices & GPS route, time of day, vehicle color, camera & audio',
    close: 'Close',
    languageLabel: 'Game Language',
    elevatorMarketTitle: 'Elevator Market & GPS Route',
    elevatorMarketHint: 'Click an elevator to plot a road-following route on the map',
    refreshPrices: 'Refresh Prices',
    allElevators: 'All Elevators [Tab]',
    gpsRouteActive: 'GPS Active',
    gpsRouteOff: 'GPS Off',
    plotRouteTo: 'Road route',
    bestPriceNet: 'net payout',
    gameTime: 'In-Game Time',
    timeSpeed: 'Time Speed:',
    speedPause: 'Pause',
    speedNormal: '1× (3m/hr)',
    morning: 'Morning',
    day: 'Noon',
    sunset: 'Sunset',
    night: 'Night',
    vehicleColor: 'Current Vehicle Paint',
    cameraLabel: 'Camera [C]',
    thirdPerson: '3rd Person',
    firstPerson: '1st Person',
    audioLabel: 'Audio [M]',
    soundOn: 'Sound On',
    soundOff: 'Muted',

    expandMenu: 'Expand quick actions row',
    collapseMenu: 'Collapse quick actions',
    switchAuto: 'Switch [F]',
    toShop: 'Go to Shop [T]',
    shop: 'Shop [B]',
    zoo: 'Zoo [Z]',
    train: 'Train [J]',
    elevators: 'Elevators [Tab]',
    trips: 'Trips',

    controlPanel: 'Controls [H]',
    closePanel: 'Close [H]',
    enter: 'Enter [E]',
    exit: 'Exit [E]',
    cam3rd: '3rd Person 360°',
    cam1st: '1st Person [C]',
    timeAndColor: 'Settings',
    lights: 'Lights [L]',
    hazards: 'Hazards',
    horn: 'Horn [K]',
    doors: 'Doors',
    hood: 'Hood',
    cab: 'Cab',
    trunk: 'Trunk',
    bed: 'Bed',
    allParts: 'All [O]',
    gpsOn: 'GPS: ON [N]',
    gpsOff: 'GPS: OFF [N]',
    hireWorker: 'AI Worker [Y]',
    fireWorker: 'Stop Worker [Y]',
    workerActiveTag: 'AI Worker Active',

    bunker: 'Tank:',
    headerOn: 'Header ON [V]',
    headerOff: 'Header OFF [V]',
    augerOpen: 'Open Auger [O]',
    augerClose: 'Fold Auger [O]',
    transferStart: 'Start Unload [X]',
    transferStop: 'Stop Unload [X]',

    hitch: 'Hitch [G]',
    unhitch: 'Unhitch [G]',
    dropStart: 'Lower / Start [V]',
    liftStop: 'Raise / Stop [V]',
    forestryLabel: 'Forestry:',
    cutTree: 'Fell Tree (+480 ₴) [V]',
    loadTimber: 'Load Logs in Forest [X]',
    unloadTimber: 'Unload Timber at Sawmill [X]',

    kmh: 'km/h',
    cargoLabel: 'Cargo:',
    fuel: 'Fuel:',
    cleanliness: 'Clean:',
    onFootMode: 'On Foot',
    map3x: 'Map 3×',
    byRoad: 'by road',
    cargoEmpty: 'Empty (prices: Wheat)',

    cargoNames: {
      none: 'Empty',
      grain: 'Grain (Wheat)',
      corn: 'Corn',
      sunflower: 'Sunflower',
      barley: 'Barley',
      rapeseed: 'Rapeseed',
      soybeans: 'Soybeans',
      hay: 'Hay Bales',
      silage: 'Silage Bales',
      straw_bales: 'Straw Bales',
      timber: 'Timber Logs',
      water: 'Fresh Water',
      manure: 'Manure / Slurry',
      milk: 'Fresh Milk',
      livestock_cows: 'Cows (Trailer)',
      livestock_sheep: 'Sheep (Trailer)',
      livestock_pigs: 'Pigs (Trailer)',
    },

    pausedTitle: 'GAME PAUSED',
    resume: 'Resume',
    resetToBase: 'Reset Vehicles to Farm',
    exitToTitle: 'Main Menu',

    onFootHint: 'WASD — walk · Shift — sprint · Mouse — 360° look · [E] — enter · [F] — switch vehicle · [T] — shop',
    shopPrompt: 'Location: Machinery Dealership · Open Catalog',
    zooPrompt: 'Livestock Market · Buy cows, sheep, or pigs',
    washPrompt: 'Wash Vehicle · 40 ₴',
    fuelPrompt: 'Refuel Vehicle (Gas Station)',
    baleDepotSell: 'Sell Bales at Depot',
    baleDepotInfo: 'Bale & Silage Intake Depot · Bring bales here!',
    trainLoadPrompt: 'Load 3 Grain Hoppers',
    trainSellPrompt: 'Unload & Sell Grain Train',
    trainBoardPrompt: 'Board Freight Train Cab (TEP70)',
    stationAction: 'Station',
    waterPrompt: 'Water Tower · Fill Water Tanker',
    dairyPrompt: 'Dairy Plant · Sell Fresh Milk',
    manurePrompt: 'Manure Depot · Sell Slurry/Manure',
    livestockFeedPrompt: 'Feed / Water Livestock',
    siloStoreBtn: 'Store Grain in Own Silo',
    siloTitle: 'Own Grain Silo',
    buyFieldPrompt: 'Buy Field',
    boardPrompt: 'Enter Vehicle',
    hijackPrompt: 'Hijack Moving Vehicle',
    saveGameBtn: 'Save Game',
    resetSaveBtn: '↺ New Game',
    resetDefaultVehiclesBtn: 'Reset Default Vehicles to Start',
    craneBtn: 'Crane',
    craneCutBtn: 'Cut Tree [B]',
    craneGrabBtn: 'Grab / Load [B]',
    craneFoldBtn: 'Fold [R]',
    craneHint: 'Crane: Q/Z swing · 7/8 boom · 9/0 stick · B cut/grab · R fold',
    controlsGuideTitle: 'Controls (PC)',
    controlsSecDrive: 'Driving & Camera',
    controlsDriveText: 'WASD / Arrows — drive · Space — brake · E — enter/exit · F — switch vehicle · C — camera · L — lights · K — horn',
    controlsSecFarm: 'Farming & Implements',
    controlsFarmText: 'G — hitch · V — work / header · X — unload · O — doors / auger · Y — worker · N — GPS',
    controlsSecCrane: 'Crane (Harvester / Forwarder)',
    controlsCraneText: 'Q/Z (Num 4/6) — swing · 7/8 (Num 8/2) — boom · 9/0 (Num 7/9) — stick · B (Num 5) — cut/grab · R (Num 0) — fold',
    controlsSecOther: 'Other',
    controlsOtherText: 'T — shop · U — buy field · J — train · M — mute · P / Esc — pause',
    savedBanner: 'Game saved!',
    saveSectionTitle: 'Save Progress (auto + manual)',
    implementLabel: 'IMPLEMENT:',
    unloadTrailerBtn: 'Dump Trailer [X]',
    lowerBodyBtn: 'Lower Bed [X]',
    rampOpenBtn: 'Lower Ramp [X]',
    rampCloseBtn: 'Close Ramp [X]',
    valveOpenBtn: 'Valve / Pump [X]',
    valveCloseBtn: 'Close Valve [X]',
    baleUnloadBtn: 'Unload Bales [X]',
    timberActionBtn: 'Load / Sell Timber [X]',
    plowAction: 'Plow Field',
    cultivateAction: 'Cultivate',
    seedAction: 'Sow Field',
    baleWheatAction: 'Bale Wheat Straw',
    baleSilageAction: 'Bale Silage',
    collectBalesAction: 'Collect Bales',
    lowerHeaderAction: 'Lower Header',
    hatchOpenBtn: 'Hopper Lid [N]',
    hatchCloseBtn: 'Close Lid [N]',
    seedsLabel: 'Seeds:',
    trailerFullTag: 'FULL',
    trailerFullBanner: 'Trailer is FULL (100%) — deliver grain to an elevator!',

    startWhereLabel: 'Where to start:',
    startFarmBtn: 'Farm',
    startCityBtn: 'City',
    startInCityBtn: 'START IN CITY',
    cityMapLabel: 'CITY',
    shopGroupLabels: {
      усе: 'All',
      позашляховики: 'Cars & 4×4',
      автобуси: 'Buses',
      вантажівки: 'Trucks & Semis',
      трактори: 'Tractors',
      комбайни: 'Combines',
      лісозаготівля: 'Forestry',
      агрегати: 'Implements',
      угнані: 'Hijacked',
    },
    hijackedTabLabel: 'Hijacked',
    hijackedSellBtn: 'Sell',
    hijackedTypeVehicle: 'Vehicle',
    hijackedTypeImplement: 'Implement',
    hijackedSoldPrefix: 'Sold',
    trainSwitchLabel: 'Switch [Q]:',
    trainLeft: '↰ Left',
    trainStraight: '↑ Straight',
    trainRight: '↱ Right',
    cityJobBtn: 'City Job',
    plantTreeBtn: 'Plant Tree (-40 ₴)',
    waterTreeBtn: 'Water (+35%)',
    fertilizeTreeBtn: 'Fertilize (+45%)',
    harvestTreeBtn: 'Harvest Tree (+480 ₴)',
    treeGrowingLabel: 'Tree growing:',
    treeReadyLabel: 'Mature tree (100%)',
    greatForestMapLabel: 'FOREST',
    titleMultiplayerBtn: 'Multiplayer (Shared Map)',
    mpTitle: 'Multiplayer',
    mpPlayerDefault: 'Player',
    soundBtnTitle: 'Sound [M]',
    soundEnableAria: 'Unmute sound [M]',
    soundDisableAria: 'Mute sound [M]',
    pauseBtnTitle: 'Pause [P]',
    webglErrorPrefix: '3D scene startup error:',
    webglContextLost: 'WebGL context was lost. Click below to reload the 3D scene.',
    reloadGame: 'Reload Game',
    mpFirebaseConnected: 'Firebase connected',
    mpOfflineDemo: 'Offline / demo mode',
    mpNotConfiguredTitle: 'Firebase is not configured yet',
    mpNotConfiguredBody: 'Running in safe demo mode. To enable online rooms, add these variables to .env:',
    mpSigningIn: 'Signing in...',
    mpSignInGoogle: 'Sign in with Google',
    mpSignInDemo: 'Sign in (demo profile)',
    mpOrByName: 'or quick join by name',
    mpNamePlaceholder: 'Your name (e.g. Alex)',
    mpEnterBtn: 'Enter',
    mpLocalProfile: 'Local profile',
    mpSignOutBtn: 'Sign out',
    mpCreating: 'Creating...',
    mpCreateNewMap: 'Create New Map',
    mpCreateRoom: 'Create Room',
    mpRoomCodePlaceholder: 'ROOM CODE',
    mpConnecting: 'Connecting...',
    mpJoinMap: 'Join Map',
    mpSavedMaps: 'Saved Maps',
    mpDeleteMapPrompt: 'Delete map',
    mpYes: 'Yes',
    mpNo: 'No',
    mpHost: 'Host',
    mpGuest: 'Guest',
    mpMapMenuAria: 'Map menu',
    mpDeleteBtn: 'Delete',
    mpRoomCodeLabel: 'Room code',
    mpCycleTimeTitle: 'Switch synced time of day',
    mpCopied: 'Copied',
    mpCopy: 'Copy',
    mpPlayers: 'Players',
    mpDriving: 'Driving:',
    mpOnFoot: 'On foot',
    mpNewRoom: 'New Room',
    mpLeaveRoom: 'Leave Room',
    mpPlayerSkin: 'Player Skin',
    mpSkinCollapse: 'Collapse ▲',
    mpSkinCustomize: 'Customize ▼',
    mpSkinPreviewAria: 'Skin preview',
    mpSkinModels: 'Presets',
    mpSkinHatStyle: 'Headwear',
    mpSkinHatColor: 'Hat color',
    mpSkinShirt: 'Shirt',
    mpSkinOveralls: 'Overalls',
    mpSkinTone: 'Skin tone',
    mpSkinBoots: 'Boots',
    chatTitle: 'Chat',
    chatCollapseAria: 'Collapse chat',
    chatOpenAria: 'Open chat',
    chatEmpty: 'No messages yet. Send a hello or reaction!',
    chatTabFaces: 'Faces',
    chatTabFarm: 'Farm',
    chatTabHands: 'Hands',
    chatTabNature: 'Nature',
    chatEmojiLibrary: 'Emoji library',
    chatInputPlaceholder: 'Type a message...',
    chatSignInToChat: 'Sign in to multiplayer',
    chatSendAria: 'Send',
    chatBtnTooltip: 'Tap — open chat · Hold — drag',
    fullscreenEnter: 'Fullscreen',
    fullscreenExit: 'Exit Fullscreen',
  },
};

const ENTITY_REPLACEMENTS: Record<Exclude<LanguageId, 'uk'>, [string, string][]> = {
  sk: [
    ['Трактор ЮМЗ-6АКЛ', 'Traktor JUMZ-6AKL'],
    ['Трактор Т-25А', 'Traktor T-25A'],
    ['Трактор ХТЗ Т-150К', 'Traktor ChTZ T-150K'],
    ['ХТЗ Т-150К', 'ChTZ T-150K'],
    ['МТЗ-82 «Беларус»', 'MTZ-82 Belarus'],
    ['Кіровець К-700А', 'Kirovec K-700A'],
    ['Комбайн John Deere S780', 'Kombajn John Deere S780'],
    ['Комбайн', 'Kombajn'],
    ['Трактор', 'Traktor'],
    ['Причіп 2ПТС-4 (Самоскид)', 'Vlečka 2PTS-4 (Sklápač)'],
    ['Причіп 2ПТС-4', 'Vlečka 2PTS-4'],
    ['Напівпричіп', 'Náves'],
    ['Причіп', 'Vlečka'],
    ['Самоскид КАМАЗ-53215', 'Sklápač KAMAZ-53215'],
    ['КАМАЗ-53215', 'KAMAZ-53215'],
    ['Вантажівка ЗІЛ-130', 'Nákladné auto ZIL-130'],
    ['ЗІЛ-130 Водовоз / Молоковоз', 'ZIL-130 Cisterna na vodu / mlieko'],
    ['ЗІЛ-130 Водовоз', 'ZIL-130 Cisterna na vodu'],
    ['ЗІЛ-130', 'ZIL-130'],
    ['УАЗ-452 «Буханка»', 'UAZ-452 Buchanka'],
    ['Автобус Богдан А092', 'Autobus Bohdan A092'],
      ['ЛАЗ-695Н «Львівський»', 'LAZ-695N Ľvovský'],
    ['ЛАЗ-695Н', 'LAZ-695N'],
    ['ПАЗ-3205 «Пазік»', 'PAZ-3205 Pazik'],
    ['ПАЗ-3205', 'PAZ-3205'],
    ['ВАЗ-2101 «Копійка»', 'VAZ-2101 Kopejka'],
    ['ВАЗ-2101', 'VAZ-2101'],
    ['ВАЗ-2105 «Пʼятірка»', 'VAZ-2105 Päťka'],
    ['ВАЗ-2105', 'VAZ-2105'],
    ['ВАЗ-2106 «Шістка»', 'VAZ-2106 Šestka'],
    ['ВАЗ-2106', 'VAZ-2106'],
    ['ВАЗ-2107 «Сімка»', 'VAZ-2107 Sedmička'],
    ['ВАЗ-2107', 'VAZ-2107'],
    ['ВІС-2345 Пікап', 'VIS-2345 Pikap'],
    ['ВІС-2345', 'VIS-2345'],
    ['УАЗ-469 (4×4)', 'UAZ-469 (4×4)'],
    ['УАЗ-469', 'UAZ-469'],
    ['ВАЗ-2121 «Нива»', 'VAZ-2121 Niva'],
    ['Лада Нива 2121', 'Lada Niva 2121'],
    ['Нива', 'Niva'],
    ['МТЗ-1221 «Беларус»', 'MTZ-1221 Belarus'],
    ['МТЗ-1221', 'MTZ-1221'],
    ['БЕЛАРУС', 'BELARUS'],
    ['ХТЗ Т-150К (4×4)', 'ChTZ T-150K (4×4)'],
    ['Комбайн John Deere CTS', 'Kombajn John Deere CTS'],
    ['ВАЗ-2104 «Жигулі»', 'VAZ-2104 Žiguli'],
    ['ВАЗ-2104 Універсал', 'VAZ-2104 Kombi'],
    ['ВАЗ-2104', 'VAZ-2104'],
    ['ВАЗ-2103 «Трійка» Універсал', 'VAZ-2103 Kombi'],
    ['ВАЗ-2103 Універсал', 'VAZ-2103 Kombi'],
    ['ВАЗ-2103', 'VAZ-2103'],
    ['ЛуАЗ-969М «Волинянка»', 'LuAZ-969M Volyňanka'],
    ['ЛуАЗ-969М', 'LuAZ-969M'],
    ['КрАЗ-255Б «Лаптьожник»', 'KrAZ-255B Lapťožnik'],
    ['КрАЗ-255Б', 'KrAZ-255B'],
    ['ГАЗ-66 «Шишига» КУНГ (Будка)', 'GAZ-66 Šišiga KUNG (Skriňa)'],
    ['ГАЗ-66 «Шишига» Бортова (Без тенту)', 'GAZ-66 Šišiga Valník'],
    ['ГАЗ-66 «Шишига» Бортова', 'GAZ-66 Šišiga Valník'],
    ['ГАЗ-66 «Шишига» (Тент · 4×4)', 'GAZ-66 Šišiga (Plachta · 4×4)'],
    ['ГАЗ-66 «Шишига» КУНГ', 'GAZ-66 Šišiga KUNG'],
    ['ГАЗ-66 «Шишига»', 'GAZ-66 Šišiga'],
    ['ГАЗ-66', 'GAZ-66'],
    ['ГАЗ-52 (Біло-синій)', 'GAZ-52 (Bielo-modrý)'],
    ['ГАЗ-52', 'GAZ-52'],
    ['МАЗ-500А Бортовий («Лобастий»)', 'MAZ-500A Valník'],
    ['МАЗ-500А Бортовий', 'MAZ-500A Valník'],
    ['МАЗ-503А Самоскид (Ковшовий)', 'MAZ-503A Sklápač'],
    ['МАЗ-503А Самоскид', 'MAZ-503A Sklápač'],
    ['МАЗ-504В Сідельний тягач (V8)', 'MAZ-504V Ťahač (V8)'],
    ['МАЗ-504В Тягач', 'MAZ-504V Ťahač'],
    ['Урал-44202 Сідельний тягач', 'Ural-44202 Ťahač'],
    ['Урал-44202 Тягач', 'Ural-44202 Ťahač'],
  ['Урал-4320 Самоскид', 'Ural-4320 Sklápač'],
    ['ЗІЛ-131В Сідельний тягач', 'ZIL-131V Ťahač'],
    ['ЗІЛ-131В Тягач', 'ZIL-131V Ťahač'],
    ['КамАЗ-5410 Сідельний тягач', 'KAMAZ-5410 Ťahač'],
    ['КамАЗ-5410 Тягач', 'KAMAZ-5410 Ťahač'],
    ['ЗІЛ-131 АТЗ-4 Бензовоз', 'ZIL-131 ATZ-4 Cisterna paliva'],
    ['ЗІЛ-131 Бензовоз', 'ZIL-131 Cisterna paliva'],
    ['ЗІЛ-131', 'ZIL-131'],
    ['ЗІЛ-130 Водовоз / Молоковоз', 'ZIL-130 Cisterna na vodu / mlieko'],
    ['ЗІЛ-130 Водовоз', 'ZIL-130 Cisterna na vodu'],
    ['(Місто)', '(Mesto)'],
    ['(Хлібозавод)', '(Pekáreň)'],
    ['(Зерновоз)', '(Obilie)'],
    ['(Автовокзал)', '(Autobusová stanica)'],
    ['(Молокозавод)', '(Mliekareň)'],
    ['Молокозавод Міста', 'Mestská mliekareň'],
    ['Будівництво Міста', 'Mestská stavba'],
    ['Хлібозавод №1', 'Pekáreň č. 1'],
    ['Автовокзал Міста', 'Mestská autobusová stanica'],
    ['Центральний Парк', 'Centrálny park'],
    ['Супермаркет «Продукти»', 'Supermarket Potraviny'],
    ['Південний Мікрорайон', 'Južná štvrť'],
    ['Західний Проспект', 'Západná trieda'],
    ['Плуг оборотний', 'Obratný pluh'],
    ['Культиватор', 'Kultivátor'],
    ['Сівалка СЗ-3.6', 'Sejačka SZ-3.6'],
    ['Сівалка', 'Sejačka'],
    ['Цистерна', 'Cisterna'],
    ['Бочка', 'Cisterna'],
    ['Тюкувач', 'Lis na balíky'],
    ['Тюкопідбирач', 'Zberač balíkov'],
    ['Косарка для трави Kuhn GMD 400', 'Kosačka na trávu Kuhn GMD 400'],
    ['Косарку Kuhn GMD 400', 'Kosačku Kuhn GMD 400'],
    ['Косарка для трави', 'Kosačka na trávu'],
    ['Косарка', 'Kosačka'],
    ['Жатка', 'Žacia lišta'],
    ['Лісозаготівельний харвестер', 'Lesný harvestor'],
    ['Форвардер-лісовоз', 'Lesný vývozný traktor'],
    ['(Поле NPC)', '(Pole NPC)'],
    ['(Перехоплено)', '(Prebraté)'],
    ['(Трофей)', '(NPC)'],
    ['(Траса)', '(Cesta)'],
    ['(Поле)', '(Pole)'],
    ['Бортова', 'Valník'],
    ['Бортовий', 'Valník'],
    ['Самоскид', 'Sklápač'],
    ['Тягач', 'Ťahač'],
    ['Великий Ліс', 'Veľký les'],
  ],
  en: [
    ['Трактор ЮМЗ-6АКЛ', 'Tractor YuMZ-6AKL'],
    ['Трактор Т-25А', 'Tractor T-25A'],
    ['Трактор ХТЗ Т-150К', 'Tractor KhTZ T-150K'],
    ['ХТЗ Т-150К', 'KhTZ T-150K'],
    ['МТЗ-82 «Беларус»', 'MTZ-82 Belarus'],
    ['Кіровець К-700А', 'Kirovets K-700A'],
    ['Комбайн John Deere S780', 'Combine John Deere S780'],
    ['Комбайн', 'Combine'],
    ['Трактор', 'Tractor'],
    ['Причіп 2ПТС-4 (Самоскид)', 'Trailer 2PTS-4 (Tipper)'],
    ['Причіп 2ПТС-4', 'Trailer 2PTS-4'],
    ['Напівпричіп', 'Semi-Trailer'],
    ['Причіп', 'Trailer'],
    ['Самоскид КАМАЗ-53215', 'Dump Truck KAMAZ-53215'],
    ['КАМАЗ-53215', 'KAMAZ-53215'],
    ['Вантажівка ЗІЛ-130', 'Truck ZIL-130'],
    ['ЗІЛ-130 Водовоз / Молоковоз', 'ZIL-130 Water / Milk Tanker'],
    ['ЗІЛ-130 Водовоз', 'ZIL-130 Water Tanker'],
    ['ЗІЛ-130', 'ZIL-130'],
    ['УАЗ-452 «Буханка»', 'UAZ-452 Van'],
    ['Автобус Богдан А092', 'Bogdan A092 City Bus'],
      ['ЛАЗ-695Н «Львівський»', 'LAZ-695N Lviv Bus'],
    ['ЛАЗ-695Н', 'LAZ-695N Bus'],
    ['ПАЗ-3205 «Пазік»', 'PAZ-3205 Bus'],
    ['ПАЗ-3205', 'PAZ-3205 Bus'],
    ['ВАЗ-2101 «Копійка»', 'VAZ-2101 Zhiguli'],
    ['ВАЗ-2101', 'VAZ-2101'],
    ['ВАЗ-2105 «Пʼятірка»', 'VAZ-2105 Lada'],
    ['ВАЗ-2105', 'VAZ-2105'],
    ['ВАЗ-2106 «Шістка»', 'VAZ-2106 Lada'],
    ['ВАЗ-2106', 'VAZ-2106'],
    ['ВАЗ-2107 «Сімка»', 'VAZ-2107 Lada'],
    ['ВАЗ-2107', 'VAZ-2107'],
    ['ВІС-2345 Пікап', 'VIS-2345 Pickup'],
    ['ВІС-2345', 'VIS-2345'],
    ['УАЗ-469 (4×4)', 'UAZ-469 (4×4)'],
    ['УАЗ-469', 'UAZ-469'],
    ['ВАЗ-2121 «Нива»', 'VAZ-2121 Niva'],
    ['Лада Нива 2121', 'Lada Niva 2121'],
    ['Нива', 'Niva'],
    ['МТЗ-1221 «Беларус»', 'MTZ-1221 Belarus'],
    ['МТЗ-1221', 'MTZ-1221'],
    ['БЕЛАРУС', 'BELARUS'],
    ['ХТЗ Т-150К (4×4)', 'KhTZ T-150K (4×4)'],
    ['Комбайн John Deere CTS', 'Combine John Deere CTS'],
    ['ВАЗ-2104 «Жигулі»', 'VAZ-2104 Lada'],
    ['ВАЗ-2104 Універсал', 'VAZ-2104 Estate'],
    ['ВАЗ-2104', 'VAZ-2104'],
    ['ВАЗ-2103 «Трійка» Універсал', 'VAZ-2103 Estate'],
    ['ВАЗ-2103 Універсал', 'VAZ-2103 Estate'],
    ['ВАЗ-2103', 'VAZ-2103'],
    ['ЛуАЗ-969М «Волинянка»', 'LuAZ-969M 4x4'],
    ['ЛуАЗ-969М', 'LuAZ-969M'],
    ['КрАЗ-255Б «Лаптьожник»', 'KrAZ-255B 6x6'],
    ['КрАЗ-255Б', 'KrAZ-255B'],
    ['ГАЗ-66 «Шишига» КУНГ (Будка)', 'GAZ-66 KUNG Box Van'],
    ['ГАЗ-66 «Шишига» Бортова (Без тенту)', 'GAZ-66 Open Flatbed'],
    ['ГАЗ-66 «Шишига» Бортова', 'GAZ-66 Open Flatbed'],
    ['ГАЗ-66 «Шишига» (Тент · 4×4)', 'GAZ-66 Tent 4×4'],
    ['ГАЗ-66 «Шишига» КУНГ', 'GAZ-66 KUNG'],
    ['ГАЗ-66 «Шишига»', 'GAZ-66 4x4'],
    ['ГАЗ-66', 'GAZ-66'],
    ['ГАЗ-52 (Біло-синій)', 'GAZ-52 (Blue & White)'],
    ['ГАЗ-52', 'GAZ-52'],
    ['МАЗ-500А Бортовий («Лобастий»)', 'MAZ-500A Flatbed'],
    ['МАЗ-500А Бортовий', 'MAZ-500A Flatbed'],
    ['МАЗ-503А Самоскид (Ковшовий)', 'MAZ-503A Dump Truck'],
    ['МАЗ-503А Самоскид', 'MAZ-503A Dump Truck'],
    ['МАЗ-504В Сідельний тягач (V8)', 'MAZ-504V Semi-Tractor (V8)'],
    ['МАЗ-504В Тягач', 'MAZ-504V Semi-Tractor'],
    ['Урал-44202 Сідельний тягач', 'Ural-44202 Semi-Tractor'],
    ['Урал-44202 Тягач', 'Ural-44202 Semi-Tractor'],
  ['Урал-4320 Самоскид', 'Ural-4320 Dump Truck'],
    ['ЗІЛ-131В Сідельний тягач', 'ZIL-131V Semi-Tractor'],
    ['ЗІЛ-131В Тягач', 'ZIL-131V Semi-Tractor'],
    ['КамАЗ-5410 Сідельний тягач', 'KAMAZ-5410 Semi-Tractor'],
    ['КамАЗ-5410 Тягач', 'KAMAZ-5410 Semi-Tractor'],
    ['ЗІЛ-131 АТЗ-4 Бензовоз', 'ZIL-131 ATZ-4 Fuel Tanker'],
    ['ЗІЛ-131 Бензовоз', 'ZIL-131 Fuel Tanker'],
    ['ЗІЛ-131', 'ZIL-131'],
    ['ЗІЛ-130 Водовоз / Молоковоз', 'ZIL-130 Water / Milk Tanker'],
    ['ЗІЛ-130 Водовоз', 'ZIL-130 Water Tanker'],
    ['(Місто)', '(City)'],
    ['(Хлібозавод)', '(Bread Factory)'],
    ['(Зерновоз)', '(Grain)'],
    ['(Автовокзал)', '(Bus Station)'],
    ['(Молокозавод)', '(Dairy Plant)'],
    ['Молокозавод Міста', 'City Dairy Plant'],
    ['Будівництво Міста', 'City Construction Site'],
    ['Хлібозавод №1', 'Bread Factory #1'],
    ['Автовокзал Міста', 'City Bus Station'],
    ['Центральний Парк', 'Central Park'],
    ['Супермаркет «Продукти»', 'City Supermarket'],
    ['Південний Мікрорайон', 'South District'],
    ['Західний Проспект', 'West Avenue'],
    ['Плуг оборотний', 'Reversible Plow'],
    ['Культиватор', 'Cultivator'],
    ['Сівалка СЗ-3.6', 'Seeder SZ-3.6'],
    ['Сівалка', 'Seeder'],
    ['Цистерна', 'Tanker'],
    ['Бочка', 'Tanker'],
    ['Тюкувач', 'Baler'],
    ['Тюкопідбирач', 'Bale Collector'],
    ['Косарка для трави Kuhn GMD 400', 'Grass Mower Kuhn GMD 400'],
    ['Косарку Kuhn GMD 400', 'Mower Kuhn GMD 400'],
    ['Косарка для трави', 'Grass Mower'],
    ['Косарка', 'Mower'],
    ['Жатка', 'Header'],
    ['Лісозаготівельний харвестер', 'Forestry Harvester'],
    ['Форвардер-лісовоз', 'Timber Forwarder'],
    ['(Поле NPC)', '(NPC Field)'],
    ['(Перехоплено)', '(Hijacked)'],
    ['(Трофей)', '(NPC)'],
    ['(Траса)', '(Highway)'],
    ['(Поле)', '(Field)'],
    ['Бортова', 'Flatbed'],
    ['Бортовий', 'Flatbed'],
    ['Самоскид', 'Dump Truck'],
    ['Тягач', 'Semi-Tractor'],
    ['Великий Ліс', 'Great Forest'],
  ],
};

export function localizeEntityName(raw: string, lang: LanguageId): string {
  if (!raw || lang === 'uk') return raw;
  let out = raw;
  for (const [src, dst] of ENTITY_REPLACEMENTS[lang]) {
    if (out.includes(src)) {
      out = out.split(src).join(dst);
    }
  }
  return out;
}

const BANNER_REPLACEMENTS: Record<Exclude<LanguageId, 'uk'>, [string, string][]> = {
  sk: [
    [
      'Ви у великому Місті! Купуйте міську техніку в Магазині [P] або перехоплюйте живий трафік [E]!',
      'Ste vo veľkom Meste! Kupujte mestskú techniku v Obchode [B] alebo preberajte živú premávku [E]!',
    ],
    ['Саджанець посаджено (-40 ₴)! Полийте його та додайте добриво, щоб швидше виріс!', 'Sadenica zasadená (-40 ₴)! Polejte ju a pridajte hnojivo pre rýchlejší rast!'],
    ['Садити дерева можна лише на землі / траві (поза асфальтом)!', 'Stromy možno sadiť len na zemi / tráve (mimo asfaltu)!'],
    ['Поруч уже росте саджанець — відійдіть трохи далі!', 'Blízko už rastie stromček — poodíďte trochu ďalej!'],
    ['Дерево полито! Ріст:', 'Strom poliaty! Rast:'],
    ['Добриво внесено (-25 ₴)! Ріст дерева:', 'Hnojivo pridané (-25 ₴)! Rast stromu:'],
    ['Вирощене дерево зрубано та продано на деревину! +480 ₴', 'Vyrastený strom spílený a predaný na drevo! +480 ₴'],
    ['Стрілку переведено:', 'Výhybka prepnutá:'],
    ['Наліво (Зріз)', 'Doľava'],
    ['Направо (Зріз)', 'Doprava'],
    ['Прямо', 'Rovno'],
    ['Маршрутка №42: Автовокзал → Південний мкрн', 'Linka č. 42: Autobusová stanica → Južná štvrť'],
    ['Міське Таксі: Центральний Парк → Супермаркет', 'Mestské Taxi: Centrálny park → Supermarket'],
    ['Інтерсіті-рейс: Місто → Ферма', 'InterCity spoj: Mesto → Farma'],
    ['Доставка продуктів: Ферма → Міський Супермаркет', 'Rozvoz potravín: Farma → Mestský supermarket'],
    ['Кільцевий рейс: Західний Проспект → Парк', 'Okružná linka: Západná trieda → Park'],
    ['Хлібозавод: Елеватор → Хлібозавод №1 (Зерно)', 'Pekáreň: Elevátor → Pekáreň č. 1 (Obilie)'],
    ['Бензовоз: АЗС → Хлібозавод №1', 'Cisterna: ČS → Pekáreň č. 1'],
    ['Свіжий хліб: Хлібозавод №1 → Супермаркет Міста', 'Čerstvý chlieb: Pekáreň č. 1 → Supermarket'],
    ['Комунальний рейс (ГАЗ-52 / Шишига): Хлібозавод → Західний Проспект', 'Komunálna jazda (GAZ-52 / Šišiga): Pekáreň → Západná trieda'],
    ['Заберіть пасажирів на Автовокзалі Міста та довезіть до Південного Мікрорайону', 'Vyzdvihnite pasažierov na stanici a odvezte ich do Južnej štvrte'],
    ['Підберіть пасажира біля Центрального Парку та швидко доставте до Супермаркету', 'Vyzdvihnite pasažiera pri Centrálnom parku a odvezte ho k Supermarketu'],
    ['Заберіть зерно з елеватора на фермі та привезіть тягачем на міський Хлібозавод №1', 'Naložte obilie na elevátore a dovezte ho ťahačom do Pekárne č. 1'],
    ['Заправте цистерну на АЗС «Захід» та доставте пальне/воду на міський Хлібозавод №1', 'Naplňte cisternu na ČS a dovezte palivo/vodu do Pekárne č. 1'],
    ['Завантажте свіжий хліб на Хлібозаводі №1 та розвезіть у Супермаркет Міста', 'Naložte čerstvý chlieb v Pekárni č. 1 a rozvezte ho do Supermarketu'],
    ['Заберіть міський вантаж на Хлібозаводі №1 та доставте на Західний Проспект', 'Naložte mestský náklad v Pekárni č. 1 a dovezte ho na Západnú triedu'],
    ['Молоковоз: Ферма (Корівник) → Молокозавод Міста', 'Cisterna na mlieko: Farma (Kravín) → Mestská mliekareň'],
    ['Заберіть свіже молоко від корів на Фермі та доставте ЗІЛ-130 Молоковозом на Молокозавод Міста', 'Naložte čerstvé mlieko v kravíne na Farme a dovezte ho ZIL-130 do Mestskej mliekarne'],
    ['Самоскид: Карʼєр / Елеватор → Будівництво Міста', 'Sklápač: Elevátor → Mestská stavba'],
    ['Привезіть пісок/щебінь самоскидом МАЗ-503 / КамАЗ на Будівництво Міста', 'Dovezte piesok/štrk sklápačom MAZ-503 / KAMAZ na Mestskú stavbu'],
    ['Перехоплено:', 'Prebraté:'],
    ['Перемикання техніки:', 'Prepnutie techniky:'],
    ['Локація: Магазин техніки — натисніть [B], щоб відкрити каталог', 'Poloha: Obchod s technikou — stlačte [B] pre otvorenie katalógu'],
    ['ЗІЛ-130 Молоковоз наповнено чистою водою! Везіть напувати тварин у звіринці [X]', 'ZIL-130 cisterna naplnená čistou vodou! Zavezte ju zvieratám [X]'],
    ['Завантажено свіже біле молоко! Везіть на Молокозавод Міста (+4 600 ₴) або Ферми [X]!', 'Naložené čerstvé mlieko! Zavezte ho do Mestskej mliekarne (+4 600 ₴) alebo na Farmu [X]!'],
    ['Біле молоко здано на Молокозавод Міста:', 'Mlieko odovzdané do Mestskej mliekarne:'],
    ['На Молокозавод везіть біле молоко корів і овець у ЗІЛ-130 Молоковозі або Бочці-молоковозі!', 'Do mliekarne vozte čerstvé mlieko v cisterne ZIL-130 alebo prívesnej cisterne!'],
    ['Відчеплено:', 'Odpojené:'],
    ['Причеплено:', 'Pripojené:'],
    ['Продано угнану техніку', 'Predaná prebratá technika'],
    ['Продано тварину:', 'Predané zviera:'],
    ['У загоні немає тварин для продажу', 'Vo výbehu nie sú žiadne zvieratá na predaj'],
    ['Продано угнаний агрегат', 'Predaný prebratý stroj'],
    ['Недостатньо коштів! Потрібно', 'Nedostatok peňazí! Potrebujete'],
    ['Потрібно 40 ₴ на саджанець дерева!', 'Potrebujete 40 ₴ na sadenicu stromu!'],
    ['Потрібно 25 ₴ на добриво!', 'Potrebujete 25 ₴ na hnojivo!'],
    ['Ви вийшли з вантажного поїзда на землю', 'Vystúpili ste z nákladného vlaku na zem'],
    ['Перехід на Колію №', 'Prechod na koľaj č. '],
    ['(з 4 колій)', '(zo 4 koľají)'],
    ['Ешелон зерна продано на', 'Vlak obilia predaný na'],
    ['Біле молоко здано на Молокозавод:', 'Mlieko odovzdané do mliekarne:'],
    ['Міське завдання виконано:', 'Mestská úloha splnená:'],
    ['Зорано ділянку', 'Zoraný úsek'],
    ['Культивація', 'Kultivácia'],
    ['Посів', 'Sejba'],
    ['Чуже поле', 'Cudzie pole'],
    ['купіть за', 'kúpte za'],
  ],
  en: [
    [
      'Ви у великому Місті! Купуйте міську техніку в Магазині [P] або перехоплюйте живий трафік [E]!',
      'Welcome to the City! Buy city vehicles in the Shop [B] or hijack live traffic [E]!',
    ],
    ['Саджанець посаджено (-40 ₴)! Полийте його та додайте добриво, щоб швидше виріс!', 'Sapling planted (-40 ₴)! Water and fertilize it to grow faster!'],
    ['Садити дерева можна лише на землі / траві (поза асфальтом)!', 'Trees can only be planted on soil / grass (off asphalt)!'],
    ['Поруч уже росте саджанець — відійдіть трохи далі!', 'A sapling is already growing nearby — step a bit further!'],
    ['Дерево полито! Ріст:', 'Tree watered! Growth:'],
    ['Добриво внесено (-25 ₴)! Ріст дерева:', 'Fertilizer applied (-25 ₴)! Tree growth:'],
    ['Вирощене дерево зрубано та продано на деревину! +480 ₴', 'Mature tree harvested and sold for timber! +480 ₴'],
    ['Стрілку переведено:', 'Rail switch set:'],
    ['Наліво (Зріз)', 'Left'],
    ['Направо (Зріз)', 'Right'],
    ['Прямо', 'Straight'],
    ['Маршрутка №42: Автовокзал → Південний мкрн', 'Bus Route #42: Bus Station → South District'],
    ['Міське Таксі: Центральний Парк → Супермаркет', 'City Taxi: Central Park → Supermarket'],
    ['Інтерсіті-рейс: Місто → Ферма', 'InterCity Express: City → Farm'],
    ['Доставка продуктів: Ферма → Міський Супермаркет', 'Produce Delivery: Farm → City Supermarket'],
    ['Кільцевий рейс: Західний Проспект → Парк', 'City Loop: West Avenue → Central Park'],
    ['Хлібозавод: Елеватор → Хлібозавод №1 (Зерно)', 'Bread Factory: Elevator → Bread Factory #1 (Grain)'],
    ['Бензовоз: АЗС → Хлібозавод №1', 'Fuel Tanker: Gas Station → Bread Factory #1'],
    ['Свіжий хліб: Хлібозавод №1 → Супермаркет Міста', 'Fresh Bread: Bread Factory #1 → City Supermarket'],
    ['Комунальний рейс (ГАЗ-52 / Шишига): Хлібозавод → Західний Проспект', 'Municipal Run (GAZ-52 / GAZ-66): Bread Factory → West Avenue'],
    ['Заберіть пасажирів на Автовокзалі Міста та довезіть до Південного Мікрорайону', 'Pick up passengers at City Bus Station and drive to South District'],
    ['Підберіть пасажира біля Центрального Парку та швидко доставте до Супермаркету', 'Pick up a passenger at Central Park and rush to City Supermarket'],
    ['Заберіть зерно з елеватора на фермі та привезіть тягачем на міський Хлібозавод №1', 'Haul grain from the Farm Elevator to City Bread Factory #1'],
    ['Заправте цистерну на АЗС «Захід» та доставте пальне/воду на міський Хлібозавод №1', 'Fill your tanker at West Gas Station and deliver to Bread Factory #1'],
    ['Завантажте свіжий хліб на Хлібозаводі №1 та розвезіть у Супермаркет Міста', 'Load fresh bread at Bread Factory #1 and deliver to City Supermarket'],
    ['Заберіть міський вантаж на Хлібозаводі №1 та доставте на Західний Проспект', 'Pick up municipal cargo at Bread Factory #1 and deliver to West Avenue'],
    ['Молоковоз: Ферма (Корівник) → Молокозавод Міста', 'Milk Tanker: Farm (Cow Barn) → City Dairy Plant'],
    ['Заберіть свіже молоко від корів на Фермі та доставте ЗІЛ-130 Молоковозом на Молокозавод Міста', 'Pick up fresh milk from the Cow Barn and haul it with ZIL-130 Tanker to the City Dairy Plant'],
    ['Самоскид: Карʼєр / Елеватор → Будівництво Міста', 'Dump Truck: Elevator → City Construction Site'],
    ['Привезіть пісок/щебінь самоскидом МАЗ-503 / КамАЗ на Будівництво Міста', 'Haul sand/gravel by MAZ-503 / KAMAZ dump truck to the City Construction Site'],
    ['Перехоплено:', 'Hijacked:'],
    ['Перемикання техніки:', 'Switched vehicle:'],
    ['Локація: Магазин техніки — натисніть [B], щоб відкрити каталог', 'Location: Vehicle Dealership — press [B] to open catalog'],
    ['ЗІЛ-130 Молоковоз наповнено чистою водою! Везіть напувати тварин у звіринці [X]', 'ZIL-130 Tanker filled with fresh water! Deliver to livestock barns [X]'],
    ['Завантажено свіже біле молоко! Везіть на Молокозавод Міста (+4 600 ₴) або Ферми [X]!', 'Fresh milk loaded! Deliver to City Dairy Plant (+4,600 ₴) or Farm Dairy [X]!'],
    ['Біле молоко здано на Молокозавод Міста:', 'Fresh milk delivered to City Dairy Plant:'],
    ['На Молокозавод везіть біле молоко корів і овець у ЗІЛ-130 Молоковозі або Бочці-молоковозі!', 'Haul fresh cow/sheep milk in the ZIL-130 Milk Tanker or towed milk trailer!'],
    ['Відчеплено:', 'Detached:'],
    ['Причеплено:', 'Attached:'],
    ['Продано угнану техніку', 'Sold hijacked vehicle'],
    ['Продано тварину:', 'Sold animal:'],
    ['У загоні немає тварин для продажу', 'No animals in pen to sell'],
    ['Продано угнаний агрегат', 'Sold hijacked implement'],
    ['Недостатньо коштів! Потрібно', 'Not enough money! Need'],
    ['Потрібно 40 ₴ на саджанець дерева!', 'Need 40 ₴ for a tree sapling!'],
    ['Потрібно 25 ₴ на добриво!', 'Need 25 ₴ for fertilizer!'],
    ['Ви вийшли з вантажного поїзда на землю', 'Exited freight train onto the ground'],
    ['Перехід на Колію №', 'Switched to Track #'],
    ['(з 4 колій)', '(of 4 tracks)'],
    ['Ешелон зерна продано на', 'Grain train sold at'],
    ['Біле молоко здано на Молокозавод:', 'Fresh milk delivered to Dairy Plant:'],
    ['Міське завдання виконано:', 'City job completed:'],
    ['Зорано ділянку', 'Plowed section'],
    ['Культивація', 'Cultivated'],
    ['Посів', 'Seeded'],
    ['Чуже поле', 'Unowned field'],
    ['купіть за', 'buy for'],
  ],
};

export function localizeBanner(raw: string, lang: LanguageId): string {
  if (!raw || lang === 'uk') return raw;
  let out = localizeEntityName(raw, lang);
  for (const [src, dst] of BANNER_REPLACEMENTS[lang]) {
    if (out.includes(src)) {
      out = out.split(src).join(dst);
    }
  }
  return out;
}

const SKIN_PRESET_LABELS: Record<Exclude<LanguageId, 'uk'>, Record<string, string>> = {
  sk: {
    classic_farmer: 'Klasický farmár',
    tractor_mechanic: 'Mechanik-traktorista',
    pro_agronomist: 'Agronóm-profík',
  },
  en: {
    classic_farmer: 'Classic Farmer',
    tractor_mechanic: 'Tractor Mechanic',
    pro_agronomist: 'Pro Agronomist',
  },
};

const HAT_STYLE_LABELS: Record<Exclude<LanguageId, 'uk'>, Record<string, string>> = {
  sk: {
    straw: 'Slamený',
    cap: 'Šiltovka',
    helmet: 'Prilba',
    none: 'Bez čiapky',
  },
  en: {
    straw: 'Straw Hat',
    cap: 'Cap',
    helmet: 'Helmet',
    none: 'No Hat',
  },
};

export function localizeSkinPreset(id: string, fallback: string, lang: LanguageId): string {
  if (lang === 'uk') return fallback;
  return SKIN_PRESET_LABELS[lang][id] ?? fallback;
}

export function localizeHatStyle(id: string, fallback: string, lang: LanguageId): string {
  if (lang === 'uk') return fallback;
  return HAT_STYLE_LABELS[lang][id] ?? fallback;
}

const MP_REPLACEMENTS: Record<Exclude<LanguageId, 'uk'>, [string, string][]> = {
  sk: [
    ['Клас!', 'Super!'],
    ['Ха-ха!', 'Haha!'],
    ['Поїхали!', 'Poďme!'],
    ['Вогонь!', 'Pecka!'],
    ['Привіт!', 'Ahoj!'],
    ['Дякую!', 'Vďaka!'],
    ['Система', 'Systém'],
    ['Фермер', 'Farmár'],
    ['створив(ла) кімнату', 'vytvoril(a) miestnosť'],
    ['приєднався(лася) до кімнати.', 'sa pripojil(a) do miestnosti.'],
    ['покинув(ла) кімнату.', 'opustil(a) miestnosť.'],
    ['створено (офлайн-режим).', 'vytvorená (offline režim).'],
    ['Ви приєдналися до кімнати', 'Pripojili ste sa do miestnosti'],
    ['(офлайн-режим).', '(offline režim).'],
    ['не знайдено.', 'sa nenašla.'],
    ['Кімнату', 'Miestnosť'],
    ['Введіть коректний 6-символьний код кімнати.', 'Zadajte platný 6-znakový kód miestnosti.'],
    ['Сервер не відповідає. Перевірте інтернет і спробуйте ще раз.', 'Server neodpovedá. Skontrolujte internet a skúste znova.'],
    ['Сервер авторизації не відповідає.', 'Overovací server neodpovedá.'],
    ['Сервер бази даних тимчасово недоступний. Перевірте підключення до інтернету.', 'Databázový server je dočasne nedostupný. Skontrolujte pripojenie.'],
    ['Не вдалося зареєструвати гравця у кімнаті.', 'Nepodarilo sa zaregistrovať hráča v miestnosti.'],
    ['Не вдалося зберегти імʼя профілю.', 'Nepodarilo sa uložiť meno profilu.'],
    ['Вхід через Google скасовано.', 'Prihlásenie cez Google bolo zrušené.'],
    ['Вхід через Google скасовано', 'Prihlásenie cez Google bolo zrušené'],
    ['Час очікування Google-входу вичерпано. Спробуйте швидкий вхід за імʼям.', 'Čas prihlásenia cez Google vypršal. Skúste rýchle prihlásenie menom.'],
    ['Браузер заблокував вікно входу. Дозвольте спливаючі вікна або увійдіть за імʼям.', 'Prehliadač zablokoval okno prihlásenia. Povoľte vyskakovacie okná alebo použite meno.'],
    ['Цей домен не дозволено в Firebase Auth. Увійдіть швидко за імʼям.', 'Táto doména nie je povolená vo Firebase Auth. Prihláste sa menom.'],
    ['Немає зʼєднання з мережею. Перевірте інтернет.', 'Žiadne sieťové pripojenie. Skontrolujte internet.'],
    ['Цей спосіб входу вимкнено у Firebase Console.', 'Tento spôsob prihlásenia je vo Firebase vypnutý.'],
    ['Немає доступу до бази даних кімнат. Перевірте правила безпеки Firestore.', 'Prístup k databáze miestností bol zamietnutý.'],
  ],
  en: [
    ['Клас!', 'Nice!'],
    ['Ха-ха!', 'Haha!'],
    ['Поїхали!', 'Let’s go!'],
    ['Вогонь!', 'Fire!'],
    ['Привіт!', 'Hello!'],
    ['Дякую!', 'Thanks!'],
    ['Система', 'System'],
    ['Фермер', 'Farmer'],
    ['створив(ла) кімнату', 'created room'],
    ['приєднався(лася) до кімнати.', 'joined the room.'],
    ['покинув(ла) кімнату.', 'left the room.'],
    ['створено (офлайн-режим).', 'created (offline mode).'],
    ['Ви приєдналися до кімнати', 'You joined room'],
    ['(офлайн-режим).', '(offline mode).'],
    ['не знайдено.', 'not found.'],
    ['Кімнату', 'Room'],
    ['Введіть коректний 6-символьний код кімнати.', 'Enter a valid 6-character room code.'],
    ['Сервер не відповідає. Перевірте інтернет і спробуйте ще раз.', 'Server is not responding. Check your internet and try again.'],
    ['Сервер авторизації не відповідає.', 'Auth server is not responding.'],
    ['Сервер бази даних тимчасово недоступний. Перевірте підключення до інтернету.', 'Database server is temporarily unavailable. Check your connection.'],
    ['Не вдалося зареєструвати гравця у кімнаті.', 'Could not register player in room.'],
    ['Не вдалося зберегти імʼя профілю.', 'Could not save profile name.'],
    ['Вхід через Google скасовано.', 'Google sign-in was cancelled.'],
    ['Вхід через Google скасовано', 'Google sign-in was cancelled'],
    ['Час очікування Google-входу вичерпано. Спробуйте швидкий вхід за імʼям.', 'Google sign-in timed out. Try quick sign-in by name.'],
    ['Браузер заблокував вікно входу. Дозвольте спливаючі вікна або увійдіть за імʼям.', 'Browser blocked the sign-in popup. Allow popups or sign in by name.'],
    ['Цей домен не дозволено в Firebase Auth. Увійдіть швидко за імʼям.', 'This domain is not authorized in Firebase Auth. Sign in by name.'],
    ['Немає зʼєднання з мережею. Перевірте інтернет.', 'No network connection. Check your internet.'],
    ['Цей спосіб входу вимкнено у Firebase Console.', 'This sign-in method is disabled in Firebase Console.'],
    ['Немає доступу до бази даних кімнат. Перевірте правила безпеки Firestore.', 'Permission denied for room database.'],
  ],
};

export function localizeMultiplayerText(raw: string, lang: LanguageId): string {
  if (!raw || lang === 'uk') return raw;
  let out = raw;
  for (const [src, dst] of MP_REPLACEMENTS[lang]) {
    if (out.includes(src)) {
      out = out.split(src).join(dst);
    }
  }
  return out;
}
