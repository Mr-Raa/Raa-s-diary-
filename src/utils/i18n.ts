import type { AppLanguageCode, NavModule } from '../types';

export type VoiceLangCode =
  | 'gu-IN'
  | 'hi-IN'
  | 'en-IN'
  | 'en-US'
  | 'mr-IN'
  | 'ta-IN'
  | 'te-IN'
  | 'kn-IN'
  | 'bn-IN'
  | 'pa-IN'
  | 'es-ES'
  | 'fr-FR'
  | 'ar-SA';

export interface AppLanguageOption {
  value: AppLanguageCode;
  label: string;
  shortLabel: string;
  defaultVoiceLang: VoiceLangCode;
  rtl?: boolean;
}

export const SUPPORTED_APP_LANGUAGES: AppLanguageOption[] = [
  { value: 'en', label: 'English (App UI in English · Write any language in Diary)', shortLabel: 'EN', defaultVoiceLang: 'en-IN' },
  { value: 'gu-en', label: 'English App UI + ગુજરાતી Diary & AI Mix (Recommended)', shortLabel: 'GU-EN', defaultVoiceLang: 'gu-IN' },
  { value: 'gu', label: 'સંપૂર્ણ ગુજરાતી એપ (Full App in Gujarati)', shortLabel: 'ગુજ', defaultVoiceLang: 'gu-IN' },
  { value: 'hi', label: 'हिन्दी (Full App in Hindi)', shortLabel: 'हिं', defaultVoiceLang: 'hi-IN' },
  { value: 'mr', label: 'मराठी (Marathi)', shortLabel: 'मरा', defaultVoiceLang: 'mr-IN' },
  { value: 'ta', label: 'தமிழ் (Tamil)', shortLabel: 'தமிழ்', defaultVoiceLang: 'ta-IN' },
  { value: 'bn', label: 'বাংলা (Bengali)', shortLabel: 'বাং', defaultVoiceLang: 'bn-IN' },
  { value: 'es', label: 'Español (Spanish)', shortLabel: 'ES', defaultVoiceLang: 'es-ES' },
  { value: 'fr', label: 'Français (French)', shortLabel: 'FR', defaultVoiceLang: 'fr-FR' },
  { value: 'ar', label: 'العربية (Arabic)', shortLabel: 'AR', defaultVoiceLang: 'ar-SA', rtl: true },
];

export interface VoiceLanguageOption {
  code: VoiceLangCode;
  label: string;
  shortLabel: string;
  phoneticScript: 'gu' | 'hi' | 'none';
}

export const VOICE_LANGUAGES: VoiceLanguageOption[] = [
  { code: 'gu-IN', label: 'ગુજરાતી (Gujarati)', shortLabel: 'ગુજરાતી', phoneticScript: 'gu' },
  { code: 'hi-IN', label: 'हिन्दी (Hindi)', shortLabel: 'हिन्दी', phoneticScript: 'hi' },
  { code: 'en-IN', label: 'English (India)', shortLabel: 'EN-IN', phoneticScript: 'none' },
  { code: 'en-US', label: 'English (US)', shortLabel: 'EN-US', phoneticScript: 'none' },
  { code: 'mr-IN', label: 'मराठी (Marathi)', shortLabel: 'मराठी', phoneticScript: 'hi' },
  { code: 'ta-IN', label: 'தமிழ் (Tamil)', shortLabel: 'தமிழ்', phoneticScript: 'none' },
  { code: 'te-IN', label: 'తెలుగు (Telugu)', shortLabel: 'తెలుగు', phoneticScript: 'none' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ (Kannada)', shortLabel: 'ಕನ್ನಡ', phoneticScript: 'none' },
  { code: 'bn-IN', label: 'বাংলা (Bengali)', shortLabel: 'বাংলা', phoneticScript: 'none' },
  { code: 'pa-IN', label: 'ਪੰਜਾਬੀ (Punjabi)', shortLabel: 'ਪੰਜਾਬੀ', phoneticScript: 'none' },
  { code: 'es-ES', label: 'Español', shortLabel: 'ES', phoneticScript: 'none' },
  { code: 'fr-FR', label: 'Français', shortLabel: 'FR', phoneticScript: 'none' },
  { code: 'ar-SA', label: 'العربية', shortLabel: 'AR', phoneticScript: 'none' },
];

export function isRtlLanguage(lang?: string): boolean {
  return lang === 'ar';
}

export function getDefaultVoiceLang(appLang?: string): VoiceLangCode {
  const found = SUPPORTED_APP_LANGUAGES.find((l) => l.value === appLang);
  return found?.defaultVoiceLang || 'en-IN';
}

type NavTranslationMap = Record<NavModule, { full: string; mobile: string }>;

const NAV_EN: NavTranslationMap = {
  dashboard: { full: 'Home', mobile: 'Home' },
  routine: { full: 'Daily Routine', mobile: 'Routine' },
  tasks: { full: 'Tasks', mobile: 'Tasks' },
  alarms: { full: 'Alarms & Water', mobile: 'Alarms' },
  notes: { full: 'Diary & Notes', mobile: 'Diary' },
  calendar: { full: 'Calendar', mobile: 'Calendar' },
  trackers: { full: 'Water & Food', mobile: 'Water' },
  goals: { full: 'Goals & Habits', mobile: 'Goals' },
  study: { full: 'Study', mobile: 'Study' },
  work: { full: 'Work', mobile: 'Work' },
  focus: { full: 'Focus Timer', mobile: 'Focus' },
  analytics: { full: 'Reviews & Analytics', mobile: 'Analytics' },
  history: { full: 'History', mobile: 'History' },
  ai: { full: 'AURAA Assistant', mobile: 'AURAA' },
  settings: { full: 'Settings', mobile: 'Settings' },
};

const NAV_TRANSLATIONS: Partial<Record<AppLanguageCode, NavTranslationMap>> = {
  en: NAV_EN,
  'gu-en': NAV_EN,
  gu: {
    dashboard: { full: 'હોમ (Home)', mobile: 'હોમ' },
    routine: { full: 'દૈનિક રૂટિન', mobile: 'રૂટિન' },
    tasks: { full: 'કામ / ટાસ્ક', mobile: 'કામ' },
    alarms: { full: 'એલાર્મ અને પાણી', mobile: 'એલાર્મ' },
    notes: { full: 'ડાયરી અને નોટ્સ', mobile: 'ડાયરી' },
    calendar: { full: 'કેલેન્ડર', mobile: 'કેલેન્ડર' },
    trackers: { full: 'પાણી અને ખોરાક', mobile: 'પાણી' },
    goals: { full: 'લક્ષ્ય અને ટેવો', mobile: 'લક્ષ્ય' },
    study: { full: 'અભ્યાસ', mobile: 'અભ્યાસ' },
    work: { full: 'કામકાજ (Work)', mobile: 'કામ' },
    focus: { full: 'ફોકસ ટાઈમર', mobile: 'ફોકસ' },
    analytics: { full: 'રિવ્યુ અને રિપોર્ટ', mobile: 'રિપોર્ટ' },
    history: { full: 'ઇતિહાસ', mobile: 'ઇતિહાસ' },
    ai: { full: 'AURAA આસિસ્ટન્ટ', mobile: 'AURAA' },
    settings: { full: 'સેટિંગ્સ', mobile: 'સેટિંગ્સ' },
  },
  hi: {
    dashboard: { full: 'होम (Home)', mobile: 'होम' },
    routine: { full: 'दैनिक रूटीन', mobile: 'रूटीन' },
    tasks: { full: 'कार्य / टास्क', mobile: 'कार्य' },
    alarms: { full: 'अलार्म और पानी', mobile: 'अलार्म' },
    notes: { full: 'डायरी और नोट्स', mobile: 'डायरी' },
    calendar: { full: 'कैलेंडर', mobile: 'कैलेंडर' },
    trackers: { full: 'पानी और आहार', mobile: 'पानी' },
    goals: { full: 'लक्ष्य और आदतें', mobile: 'लक्ष्य' },
    study: { full: 'पढ़ाई', mobile: 'पढ़ाई' },
    work: { full: 'काम (Work)', mobile: 'काम' },
    focus: { full: 'फोकस टाइमर', mobile: 'फोकस' },
    analytics: { full: 'समीक्षा और रिपोर्ट', mobile: 'रिपोर्ट' },
    history: { full: 'इतिहास', mobile: 'इतिहास' },
    ai: { full: 'AURAA असिस्टेंट', mobile: 'AURAA' },
    settings: { full: 'सेटिंग्स', mobile: 'सेटिंग्स' },
  },
  mr: {
    dashboard: { full: 'मुख्यपृष्ठ', mobile: 'मुख्य' },
    routine: { full: 'दैनिक वेळापत्रक', mobile: 'दिनक्रम' },
    tasks: { full: 'कामे / टास्क', mobile: 'कामे' },
    alarms: { full: 'अलार्म आणि पाणी', mobile: 'अलार्म' },
    notes: { full: 'डायरी आणि नोंदी', mobile: 'डायरी' },
    calendar: { full: 'दिनदर्शिका', mobile: 'कॅलेंडर' },
    trackers: { full: 'पाणी आणि आहार', mobile: 'पाणी' },
    goals: { full: 'ध्येये आणि सवयी', mobile: 'ध्येये' },
    study: { full: 'अभ्यास', mobile: 'अभ्यास' },
    work: { full: 'काम (Work)', mobile: 'काम' },
    focus: { full: 'फोकस टायमर', mobile: 'फोकस' },
    analytics: { full: 'विश्लेषण', mobile: 'अहवाल' },
    history: { full: 'इतिहास', mobile: 'इतिहास' },
    ai: { full: 'AURAA सहाय्यक', mobile: 'AURAA' },
    settings: { full: 'सेटिंग्ज', mobile: 'सेटिंग्ज' },
  },
  ta: {
    dashboard: { full: 'முகப்பு', mobile: 'முகப்பு' },
    routine: { full: 'தினசரி அட்டவணை', mobile: 'அட்டவணை' },
    tasks: { full: 'பணிகள்', mobile: 'பணிகள்' },
    alarms: { full: 'அலாரம் & நீர்', mobile: 'அலாரம்' },
    notes: { full: 'நாட்குறிப்பு & குறிப்புகள்', mobile: 'நாட்குறிப்பு' },
    calendar: { full: 'நாட்காட்டி', mobile: 'நாட்காட்டி' },
    trackers: { full: 'தண்ணீர் & உணவு', mobile: 'தண்ணீர்' },
    goals: { full: 'இலக்குகள் & பழக்கங்கள்', mobile: 'இலக்குகள்' },
    study: { full: 'படிப்பு', mobile: 'படிப்பு' },
    work: { full: 'வேலை', mobile: 'வேலை' },
    focus: { full: 'கவன நேரம்', mobile: 'கவனம்' },
    analytics: { full: 'பகுப்பாய்வு', mobile: 'அறிக்கை' },
    history: { full: 'வரலாறு', mobile: 'வரலாறு' },
    ai: { full: 'AURAA உதவியாளர்', mobile: 'AURAA' },
    settings: { full: 'அமைப்புகள்', mobile: 'அமைப்பு' },
  },
  bn: {
    dashboard: { full: 'হোম', mobile: 'হোম' },
    routine: { full: 'দৈনিক রুটিন', mobile: 'রুটিন' },
    tasks: { full: 'কাজ / টাস্ক', mobile: 'কাজ' },
    alarms: { full: 'অ্যালার্ম ও পানি', mobile: 'অ্যালার্ম' },
    notes: { full: 'ডায়েরি ও নোট', mobile: 'ডায়েরি' },
    calendar: { full: 'ক্যালেন্ডার', mobile: 'ক্যালেন্ডার' },
    trackers: { full: 'পানি ও খাবার', mobile: 'পানি' },
    goals: { full: 'লক্ষ্য ও অভ্যাস', mobile: 'লক্ষ্য' },
    study: { full: 'পড়াশোনা', mobile: 'পড়া' },
    work: { full: 'কাজ (Work)', mobile: 'কাজ' },
    focus: { full: 'ফোকাস টাইমার', mobile: 'ফোকাস' },
    analytics: { full: 'পর্যালোচনা', mobile: 'রিপোর্ট' },
    history: { full: 'ইতিহাস', mobile: 'ইতিহাস' },
    ai: { full: 'AURAA সহায়ক', mobile: 'AURAA' },
    settings: { full: 'সেটিংস', mobile: 'সেটিংস' },
  },
  es: {
    dashboard: { full: 'Inicio', mobile: 'Inicio' },
    routine: { full: 'Rutina Diaria', mobile: 'Rutina' },
    tasks: { full: 'Tareas', mobile: 'Tareas' },
    alarms: { full: 'Alarmas y Agua', mobile: 'Alarmas' },
    notes: { full: 'Diario y Notas', mobile: 'Diario' },
    calendar: { full: 'Calendario', mobile: 'Calendario' },
    trackers: { full: 'Agua y Comida', mobile: 'Agua' },
    goals: { full: 'Metas y Hábitos', mobile: 'Metas' },
    study: { full: 'Estudio', mobile: 'Estudio' },
    work: { full: 'Trabajo', mobile: 'Trabajo' },
    focus: { full: 'Temporizador', mobile: 'Enfoque' },
    analytics: { full: 'Análisis y Resúmenes', mobile: 'Análisis' },
    history: { full: 'Historial', mobile: 'Historial' },
    ai: { full: 'Asistente AURAA', mobile: 'AURAA' },
    settings: { full: 'Ajustes', mobile: 'Ajustes' },
  },
  fr: {
    dashboard: { full: 'Accueil', mobile: 'Accueil' },
    routine: { full: 'Routine Quotidienne', mobile: 'Routine' },
    tasks: { full: 'Tâches', mobile: 'Tâches' },
    alarms: { full: 'Alarmes & Eau', mobile: 'Alarmes' },
    notes: { full: 'Journal & Notes', mobile: 'Journal' },
    calendar: { full: 'Calendrier', mobile: 'Calendrier' },
    trackers: { full: 'Eau & Repas', mobile: 'Eau' },
    goals: { full: 'Objectifs & Habitudes', mobile: 'Objectifs' },
    study: { full: 'Études', mobile: 'Études' },
    work: { full: 'Travail', mobile: 'Travail' },
    focus: { full: 'Minuteur Focus', mobile: 'Focus' },
    analytics: { full: 'Bilans & Analyses', mobile: 'Analyses' },
    history: { full: 'Historique', mobile: 'Historique' },
    ai: { full: 'Assistant AURAA', mobile: 'AURAA' },
    settings: { full: 'Paramètres', mobile: 'Réglages' },
  },
  ar: {
    dashboard: { full: 'الرئيسية', mobile: 'الرئيسية' },
    routine: { full: 'الروتين اليومي', mobile: 'الروتين' },
    tasks: { full: 'المهام', mobile: 'المهام' },
    alarms: { full: 'المنبهات والماء', mobile: 'المنبهات' },
    notes: { full: 'المذكرات والملاحظات', mobile: 'المذكرات' },
    calendar: { full: 'التقويم', mobile: 'التقويم' },
    trackers: { full: 'الماء والطعام', mobile: 'الماء' },
    goals: { full: 'الأهداف والعادات', mobile: 'الأهداف' },
    study: { full: 'الدراسة', mobile: 'الدراسة' },
    work: { full: 'العمل', mobile: 'العمل' },
    focus: { full: 'مؤقت التركيز', mobile: 'التركيز' },
    analytics: { full: 'المراجعة والتحليلات', mobile: 'التحليلات' },
    history: { full: 'السجل', mobile: 'السجل' },
    ai: { full: 'مساعد AURAA', mobile: 'AURAA' },
    settings: { full: 'الإعدادات', mobile: 'الإعدادات' },
  },
};

export function getNavLabel(
  moduleId: NavModule,
  lang?: string,
  variant: 'full' | 'mobile' = 'full'
): string {
  const dict = NAV_TRANSLATIONS[(lang as AppLanguageCode) || 'en'] || NAV_EN;
  return dict[moduleId]?.[variant] || NAV_EN[moduleId][variant];
}

export function getGreetingText(hour: number, userName: string, lang?: string): string {
  const safeName = userName || 'Raa';
  if (lang === 'gu') {
    if (hour < 12) return `શુભ સવાર, ${safeName}`;
    if (hour < 17) return `શુભ બપોર, ${safeName}`;
    return `શુભ સાંજ, ${safeName}`;
  }
  if (lang === 'hi') {
    if (hour < 12) return `सुप्रभात, ${safeName}`;
    if (hour < 17) return `शुभ दोपहर, ${safeName}`;
    return `शुभ संध्या, ${safeName}`;
  }
  if (lang === 'mr') {
    if (hour < 12) return `सुप्रभात, ${safeName}`;
    if (hour < 17) return `शुभ दुपार, ${safeName}`;
    return `शुभ संध्या, ${safeName}`;
  }
  if (lang === 'ta') {
    if (hour < 12) return `காலை வணக்கம், ${safeName}`;
    if (hour < 17) return `மதிய வணக்கம், ${safeName}`;
    return `மாலை வணக்கம், ${safeName}`;
  }
  if (lang === 'bn') {
    if (hour < 12) return `সুপ্রভাত, ${safeName}`;
    if (hour < 17) return `শুভ দুপুর, ${safeName}`;
    return `শুভ সন্ধ্যা, ${safeName}`;
  }
  if (lang === 'es') {
    if (hour < 12) return `Buenos días, ${safeName}`;
    if (hour < 19) return `Buenas tardes, ${safeName}`;
    return `Buenas noches, ${safeName}`;
  }
  if (lang === 'fr') {
    if (hour < 12) return `Bonjour, ${safeName}`;
    if (hour < 18) return `Bon après-midi, ${safeName}`;
    return `Bonsoir, ${safeName}`;
  }
  if (lang === 'ar') {
    if (hour < 12) return `صباح الخير، ${safeName}`;
    if (hour < 17) return `مساء النور، ${safeName}`;
    return `مساء الخير، ${safeName}`;
  }
  if (hour < 12) return `Good Morning, ${safeName}`;
  if (hour < 17) return `Good Afternoon, ${safeName}`;
  return `Good Evening, ${safeName}`;
}

export type UiTextKey =
  | 'workspaceTools'
  | 'searchShort'
  | 'notifications'
  | 'markAllRead'
  | 'allCaughtUp'
  | 'more'
  | 'hydration'
  | 'water'
  | 'task'
  | 'aiPlan'
  | 'masterBrain'
  | 'dailyAffirmation'
  | 'saveDailyDiary'
  | 'savingDiary'
  | 'diaryPlaceholder'
  | 'appLanguageLabel'
  | 'appLanguageHelp'
  | 'phoneticModeOff'
  | 'phoneticModeGu'
  | 'phoneticModeHi'
  | 'convertToGu'
  | 'convertToHi'
  | 'askAuraaPlaceholder'
  | 'listeningSpeakNow'
  | 'alarmsHeader'
  | 'alarmsSub'
  | 'addWaterAlarm';

const UI_EN: Record<UiTextKey, string> = {
  workspaceTools: 'Workspace & Tools',
  searchShort: 'Search',
  notifications: 'Notifications',
  markAllRead: 'Mark all read',
  allCaughtUp: 'All caught up!',
  more: 'More',
  hydration: 'Hydration',
  water: 'Water',
  task: 'Task',
  aiPlan: 'AI Plan',
  masterBrain: 'Master Brain',
  dailyAffirmation: 'Daily Affirmation & Reflection',
  saveDailyDiary: 'Save Daily Diary',
  savingDiary: 'Saving Diary...',
  diaryPlaceholder: 'Speak via the Mic button, type in English with અ ગુજરાતી ફોનેટિક ON, or paste any language...',
  appLanguageLabel: 'App, Keyboard & AI Language',
  appLanguageHelp: 'Changes interface labels, default voice input language, and AURAA AI responses.',
  phoneticModeOff: 'ABC Keyboard',
  phoneticModeGu: 'અ ગુજરાતી ફોનેટિક',
  phoneticModeHi: 'अ हिन्दी फोनेटिक',
  convertToGu: 'Roman → ગુજરાતી',
  convertToHi: 'Roman → हिन्दी',
  askAuraaPlaceholder: 'Ask AURAA in Gujarati, Hindi, English, or any language...',
  listeningSpeakNow: 'Listening... Speak now',
  alarmsHeader: 'Alarms & Reminders',
  alarmsSub: 'Morning wake-up alarms, water drinking schedules, and iPhone automatic alarm sync.',
  addWaterAlarm: '+ Water Reminder',
};

const UI_TRANSLATIONS: Partial<Record<AppLanguageCode, Partial<Record<UiTextKey, string>>>> = {
  en: UI_EN,
  'gu-en': {
    ...UI_EN,
    diaryPlaceholder: 'બોલીને અથવા અ ગુજરાતી ફોનેટિકથી Gujarati / English બંનેમાં લખો...',
    askAuraaPlaceholder: 'AURAA ને ગુજરાતી કે English માં કંઈ પણ પૂછો...',
  },
  gu: {
    workspaceTools: 'વર્કસ્પેસ અને ટૂલ્સ',
    searchShort: 'શોધો',
    notifications: 'સૂચનાઓ',
    markAllRead: 'બધું વંચાયેલું કરો',
    allCaughtUp: 'બધું અપડેટ છે!',
    more: 'વધુ',
    hydration: 'પાણી (Hydration)',
    water: 'પાણી',
    task: 'કામ',
    aiPlan: 'AI પ્લાન',
    masterBrain: 'માસ્ટર બ્રેઈન',
    dailyAffirmation: 'આજનો સુવિચાર અને પ્રેરણા',
    saveDailyDiary: 'આજની ડાયરી સેવ કરો',
    savingDiary: 'ડાયરી સેવ થાય છે...',
    diaryPlaceholder: 'માઈકથી બોલીને, અથવા અંગ્રેજી કીબોર્ડમાં "અ ગુજરાતી ફોનેટિક" ચાલુ કરીને ગુજરાતીમાં લખો...',
    appLanguageLabel: 'એપ, કીબોર્ડ અને AI ભાષા',
    appLanguageHelp: 'આખા એપના મેનૂ, ડિફૉલ્ટ વોઈસ અને AURAA AI ની ભાષા અહીંથી બદલાય છે.',
    phoneticModeOff: 'ABC કીબોર્ડ',
    phoneticModeGu: 'અ ગુજરાતી ફોનેટિક',
    phoneticModeHi: 'अ हिन्दी फोनेटिक',
    convertToGu: 'લખાણ → ગુજરાતી',
    convertToHi: 'લખાણ → हिन्दी',
    askAuraaPlaceholder: 'AURAA ને ગુજરાતી, હિન્દી કે અંગ્રેજીમાં પૂછો...',
    listeningSpeakNow: 'સાંભળી રહ્યો છું... બોલો',
    alarmsHeader: 'એલાર્મ અને પાણીના રિમાઇન્ડર',
    alarmsSub: 'સવારના એલાર્મ, પાણી પીવાનો ટાઈમ અને iPhone ઓટો એલાર્મ સિંક.',
    addWaterAlarm: '+ પાણીનો એલાર્મ',
  },
  hi: {
    workspaceTools: 'वर्कस्पेस और टूल्स',
    searchShort: 'खोजें',
    notifications: 'सूचनाएं',
    markAllRead: 'सभी पढ़ें',
    allCaughtUp: 'सब अपडेट है!',
    more: 'अधिक',
    hydration: 'पानी (Hydration)',
    water: 'पानी',
    task: 'कार्य',
    aiPlan: 'AI प्लान',
    masterBrain: 'मास्टर ब्रेन',
    dailyAffirmation: 'आज का सुविचार',
    saveDailyDiary: 'दैनिक डायरी सेव करें',
    savingDiary: 'सेव हो रहा है...',
    diaryPlaceholder: 'माइक से बोलें, या "अ हिन्दी फोनेटिक" चालू करके आसानी से हिन्दी/English में लिखें...',
    appLanguageLabel: 'ऐप, कीबोर्ड और AI भाषा',
    appLanguageHelp: 'यहाँ से ऐप के मेनू, वॉइस इनपुट और AURAA AI की भाषा बदलें।',
    phoneticModeOff: 'ABC कीबोर्ड',
    phoneticModeGu: 'અ ગુજરાતી ફોનેટिक',
    phoneticModeHi: 'अ हिन्दी फोनेटिक',
    convertToGu: 'टेक्स्ट → ગુજરાતી',
    convertToHi: 'टेक्स्ट → हिन्दी',
    askAuraaPlaceholder: 'AURAA से हिन्दी, गुजराती या English में पूछें...',
    listeningSpeakNow: 'सुन रहा हूँ... बोलिए',
    alarmsHeader: 'अलार्म और रिमाइंडर',
    alarmsSub: 'सुबह का अलार्म, पानी पीने का समय और iPhone ऑटो अलार्म सिंक।',
    addWaterAlarm: '+ पानी रिमाइंडर',
  },
  mr: {
    workspaceTools: 'वर्कस्पेस आणि साधने',
    searchShort: 'शोधा',
    notifications: 'सूचना',
    more: 'अधिक',
    hydration: 'पाणी',
    water: 'पाणी',
    task: 'काम',
    saveDailyDiary: 'दैनिक डायरी सेव्ह करा',
    appLanguageLabel: 'अ‍ॅप आणि AI भाषा',
    askAuraaPlaceholder: 'AURAA ला मराठी, गुजराती किंवा English मध्ये विचारा...',
  },
  ta: {
    workspaceTools: 'பணியிடம் & கருவிகள்',
    searchShort: 'தேடு',
    notifications: 'அறிவிப்புகள்',
    more: 'மேலும்',
    hydration: 'தண்ணீர்',
    water: 'தண்ணீர்',
    task: 'பணி',
    saveDailyDiary: 'நாட்குறிப்பை சேமி',
    appLanguageLabel: 'ஆப் & AI மொழி',
    askAuraaPlaceholder: 'AURAA-விடம் தமிழ் அல்லது ஆங்கிலத்தில் கேளுங்கள்...',
  },
  bn: {
    workspaceTools: 'ওয়ার্কস্পেস ও টুলস',
    searchShort: 'খুঁজুন',
    notifications: 'নোটিফিকেশন',
    more: 'আরও',
    hydration: 'পানি',
    water: 'পানি',
    task: 'কাজ',
    saveDailyDiary: 'ডায়েরি সংরক্ষণ করুন',
    appLanguageLabel: 'অ্যাপ ও AI ভাষা',
    askAuraaPlaceholder: 'AURAA-কে বাংলা বা ইংরেজিতে জিজ্ঞাসা করুন...',
  },
  es: {
    workspaceTools: 'Espacio y Herramientas',
    searchShort: 'Buscar',
    notifications: 'Notificaciones',
    markAllRead: 'Marcar leídas',
    allCaughtUp: '¡Todo al día!',
    more: 'Más',
    hydration: 'Hidratación',
    water: 'Agua',
    task: 'Tarea',
    aiPlan: 'Plan IA',
    saveDailyDiary: 'Guardar Diario',
    appLanguageLabel: 'Idioma de App e IA',
    askAuraaPlaceholder: 'Pregunta a AURAA en español o en cualquier idioma...',
  },
  fr: {
    workspaceTools: 'Espace & Outils',
    searchShort: 'Rechercher',
    notifications: 'Notifications',
    markAllRead: 'Tout marquer lu',
    allCaughtUp: 'Tout est à jour !',
    more: 'Plus',
    hydration: 'Hydratation',
    water: 'Eau',
    task: 'Tâche',
    aiPlan: 'Plan IA',
    saveDailyDiary: 'Enregistrer le Journal',
    appLanguageLabel: "Langue de l'App et IA",
    askAuraaPlaceholder: 'Demandez à AURAA en français ou dans toute autre langue...',
  },
  ar: {
    workspaceTools: 'مساحة العمل والأدوات',
    searchShort: 'بحث',
    notifications: 'الإشعارات',
    markAllRead: 'تحديد الكل كمقروء',
    allCaughtUp: 'لا توجد إشعارات جديدة!',
    more: 'المزيد',
    hydration: 'الترطيب',
    water: 'ماء',
    task: 'مهمة',
    aiPlan: 'خطة الذكاء',
    saveDailyDiary: 'حفظ اليوميات',
    appLanguageLabel: 'لغة التطبيق والذكاء الاصطناعي',
    askAuraaPlaceholder: 'اسأل AURAA بالعربية أو بأي لغة...',
  },
};

export function t(lang: string | undefined, key: UiTextKey): string {
  const dict = UI_TRANSLATIONS[(lang as AppLanguageCode) || 'en'];
  return dict?.[key] || UI_EN[key];
}
