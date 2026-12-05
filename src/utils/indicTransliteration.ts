/**
 * Pure multilingual script helpers & deterministic Roman-to-Gujarati / Hindi
 * phonetic transliteration engine. Works 100% offline on any QWERTY keyboard.
 */

export type IndicPhoneticTarget = 'gu' | 'hi';

export function isIndicChar(ch: string): boolean {
  return /[\u0900-\u0DFF\u0600-\u06FF]/.test(ch);
}

/**
 * Splits Unicode text into true grapheme clusters so Indic vowel signs (matras)
 * and virama conjuncts (e.g. કિ, હું, શ્રી, प्र) stay grouped together cleanly
 * when wrapped or painted on HTML5 Canvas.
 */
export function segmentGraphemes(text: string): string[] {
  if (!text) return [];
  const raw: string[] = [];
  if (typeof Intl !== 'undefined' && typeof (Intl as { Segmenter?: unknown }).Segmenter === 'function') {
    const SegmenterCtor = (Intl as unknown as {
      Segmenter: new (locale?: string, opts?: { granularity: string }) => {
        segment: (s: string) => Iterable<{ segment: string }>;
      };
    }).Segmenter;
    const seg = new SegmenterCtor(undefined, { granularity: 'grapheme' });
    for (const part of seg.segment(text)) {
      raw.push(part.segment);
    }
  } else {
    // Fallback codepoint combiner for runtimes without Intl.Segmenter
    const chars = Array.from(text);
    for (const ch of chars) {
      const cp = ch.codePointAt(0) || 0;
      const isCombining =
        (cp >= 0x0300 && cp <= 0x036f) ||
        (cp >= 0x0900 && cp <= 0x0903) ||
        (cp >= 0x093a && cp <= 0x094f) ||
        (cp >= 0x0962 && cp <= 0x0963) ||
        (cp >= 0x0a81 && cp <= 0x0a83) ||
        (cp >= 0x0abc && cp <= 0x0acd) ||
        (cp >= 0x0ae2 && cp <= 0x0ae3) ||
        cp === 0x200d;
      if (isCombining && raw.length > 0) {
        raw[raw.length - 1] += ch;
      } else {
        raw.push(ch);
      }
    }
  }

  // Merge trailing Indic virama + next consonant so conjuncts like ક્ષ, પ્ર, શ્રી stay unbroken
  const merged: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const cur = raw[i];
    if (merged.length > 0 && /[\u094D\u0ACD]$/.test(merged[merged.length - 1])) {
      merged[merged.length - 1] += cur;
    } else {
      merged.push(cur);
    }
  }
  return merged;
}

interface IndicScriptConfig {
  independentVowels: Array<[string, string]>;
  matras: Array<[string, string]>;
  consonants: Array<[string, string]>;
  virama: string;
  anusvara: string;
  commonWords: Record<string, string>;
}

const GUJARATI_CONFIG: IndicScriptConfig = {
  independentVowels: [
    ['au', 'ઔ'],
    ['ou', 'ઔ'],
    ['ai', 'ઐ'],
    ['ae', 'ઍ'],
    ['aa', 'આ'],
    ['ee', 'ઈ'],
    ['ii', 'ઈ'],
    ['oo', 'ઊ'],
    ['uu', 'ઊ'],
    ['ri', 'ઋ'],
    ['a', 'અ'],
    ['i', 'ઇ'],
    ['u', 'ઉ'],
    ['e', 'એ'],
    ['o', 'ઓ'],
  ],
  matras: [
    ['au', 'ૌ'],
    ['ou', 'ૌ'],
    ['ai', 'ૈ'],
    ['ae', 'ૅ'],
    ['aa', 'ા'],
    ['ee', 'ી'],
    ['ii', 'ી'],
    ['oo', 'ૂ'],
    ['uu', 'ૂ'],
    ['ri', 'ૃ'],
    ['i', 'િ'],
    ['u', 'ુ'],
    ['e', 'ે'],
    ['o', 'ો'],
    ['a', ''],
  ],
  consonants: [
    ['ksh', 'ક્ષ'],
    ['shr', 'શ્ર'],
    ['gny', 'જ્ઞ'],
    ['chh', 'છ'],
    ['dny', 'જ્ઞ'],
    ['kh', 'ખ'],
    ['gh', 'ઘ'],
    ['ch', 'ચ'],
    ['jh', 'ઝ'],
    ['th', 'થ'],
    ['dh', 'ધ'],
    ['ph', 'ફ'],
    ['bh', 'ભ'],
    ['sh', 'શ'],
    ['k', 'ક'],
    ['g', 'ગ'],
    ['j', 'જ'],
    ['t', 'ત'],
    ['d', 'દ'],
    ['n', 'ન'],
    ['p', 'પ'],
    ['f', 'ફ'],
    ['b', 'બ'],
    ['m', 'મ'],
    ['y', 'ય'],
    ['r', 'ર'],
    ['l', 'લ'],
    ['v', 'વ'],
    ['w', 'વ'],
    ['s', 'સ'],
    ['h', 'હ'],
    ['c', 'ક'],
    ['z', 'ઝ'],
    ['q', 'ક'],
    ['x', 'ક્સ'],
  ],
  virama: '્',
  anusvara: 'ં',
  commonWords: {
    hu: 'હું',
    hoon: 'હું',
    tu: 'તું',
    tame: 'તમે',
    tamaru: 'તમારું',
    tamaro: 'તમારો',
    tamari: 'તમારી',
    maro: 'મારો',
    mari: 'મારી',
    maru: 'મારું',
    mare: 'મારે',
    mane: 'મને',
    apne: 'આપણે',
    apnu: 'આપણું',
    aaj: 'આજ',
    aaje: 'આજે',
    aajno: 'આજનો',
    aajni: 'આજની',
    aajnu: 'આજનું',
    kal: 'કાલ',
    kale: 'કાલે',
    kaale: 'કાલે',
    savare: 'સવારે',
    bapore: 'બપોરે',
    sanje: 'સાંજે',
    ratre: 'રાત્રે',
    raat: 'રાત',
    divas: 'દિવસ',
    saras: 'સરસ',
    bahu: 'બહુ',
    khub: 'ખૂબ',
    che: 'છે',
    chhe: 'છે',
    hato: 'હતો',
    hati: 'હती'.replace('ती', 'તી'),
    hatu: 'હતું',
    hata: 'હતા',
    nathi: 'નથી',
    ha: 'હા',
    na: 'ના',
    no: 'નો',
    ni: 'ની',
    nu: 'નું',
    ne: 'ને',
    ma: 'માં',
    par: 'પર',
    thi: 'થી',
    su: 'શું',
    kem: 'કેમ',
    kyare: 'ક્યારે',
    ketla: 'કેટલા',
    vage: 'વાગે',
    vaage: 'વાગે',
    pani: 'પાણી',
    paani: 'પાણી',
    pivu: 'પીવું',
    piva: 'પીવા',
    kaam: 'કામ',
    kam: 'કામ',
    kaamkaj: 'કામકાજ',
    diary: 'ડાયરી',
    dayri: 'ડાયરી',
    lakhvu: 'લખવું',
    lakhyu: 'લખ્યું',
    lakhye: 'લખીએ',
    lakhavu: 'લખાવું',
    uthyo: 'ઉઠ્યો',
    uthi: 'ઉઠી',
    suto: 'સૂતો',
    gyo: 'ગયો',
    gayo: 'ગયો',
    aavyo: 'આવ્યો',
    aavya: 'આવ્યા',
    karvu: 'કરવું',
    karva: 'કરવા',
    karyu: 'કર્યું',
    kari: 'કરી',
    karo: 'કરો',
    khush: 'ખુશ',
    shanti: 'શાંતિ',
    dost: 'દોસ્ત',
    bhai: 'ભાઈ',
    ghare: 'ઘરે',
    ghar: 'घर'.replace('घर', 'ઘર'),
    office: 'ઓફિસ',
    study: 'અભ્યાસ',
    abhyas: 'અભ્યાસ',
    jamvanu: 'જમવાનું',
    jamyo: 'જમ્યો',
    namaste: 'નમસ્તે',
    dhanyavad: 'ધન્યવાદ',
    aabhar: 'આભાર',
    gujarati: 'ગુજરાતી',
    gujrati: 'ગુજરાતી',
    hindi: 'હિન્દી',
    bhasha: 'ભાષા',
    bahsa: 'ભાષા',
    joy: 'જોઈએ',
    joiye: 'જોઈએ',
    hoy: 'હોય',
    pan: 'પણ',
    pn: 'પણ',
    ane: 'અને',
    to: 'તો',
    te: 'તે',
    badhu: 'બધું',
    navu: 'નવું',
    best: 'બેસ્ટ',
    alarm: 'એલાર્મ',
    time: 'ટાઈમ',
    iphone: 'આઈફોન',
    set: 'સેટ',
    pachi: 'પછી',
    pachhi: 'પછી',
    pela: 'પહેલા',
    pahela: 'પહેલા',
    hamna: 'હમણાં',
    aavti: 'આવતી',
    madad: 'મદદ',
    prarthna: 'પ્રાર્થના',
    vandan: 'વંદન',
    shri: 'શ્રી',
  },
};

const HINDI_CONFIG: IndicScriptConfig = {
  independentVowels: [
    ['au', 'औ'],
    ['ou', 'औ'],
    ['ai', 'ऐ'],
    ['aa', 'आ'],
    ['ee', 'ई'],
    ['ii', 'ई'],
    ['oo', 'ऊ'],
    ['uu', 'ऊ'],
    ['ri', 'ऋ'],
    ['a', 'अ'],
    ['i', 'इ'],
    ['u', 'उ'],
    ['e', 'ए'],
    ['o', 'ओ'],
  ],
  matras: [
    ['au', 'ौ'],
    ['ou', 'ौ'],
    ['ai', 'ै'],
    ['aa', 'ा'],
    ['ee', 'ी'],
    ['ii', 'ी'],
    ['oo', 'ू'],
    ['uu', 'ू'],
    ['ri', 'ृ'],
    ['i', 'ि'],
    ['u', 'ु'],
    ['e', 'े'],
    ['o', 'ो'],
    ['a', ''],
  ],
  consonants: [
    ['ksh', 'क्ष'],
    ['shr', 'श्र'],
    ['gny', 'ज्ञ'],
    ['chh', 'छ'],
    ['dny', 'ज्ञ'],
    ['kh', 'ख'],
    ['gh', 'घ'],
    ['ch', 'च'],
    ['jh', 'झ'],
    ['th', 'थ'],
    ['dh', 'ध'],
    ['ph', 'फ'],
    ['bh', 'भ'],
    ['sh', 'श'],
    ['k', 'क'],
    ['g', 'ग'],
    ['j', 'ज'],
    ['t', 'त'],
    ['d', 'द'],
    ['n', 'न'],
    ['p', 'प'],
    ['f', 'फ'],
    ['b', 'ब'],
    ['m', 'म'],
    ['y', 'य'],
    ['r', 'र'],
    ['l', 'ल'],
    ['v', 'व'],
    ['w', 'व'],
    ['s', 'स'],
    ['h', 'ह'],
    ['c', 'क'],
    ['z', 'ज़'],
    ['q', 'क'],
    ['x', 'क्स'],
  ],
  virama: '्',
  anusvara: 'ं',
  commonWords: {
    main: 'मैं',
    mein: 'में',
    hum: 'हम',
    tum: 'तुम',
    aap: 'आप',
    aaj: 'आज',
    kal: 'कल',
    subah: 'सुबह',
    shaam: 'शाम',
    raat: 'रात',
    din: 'दिन',
    pani: 'पानी',
    paani: 'पानी',
    kaam: 'काम',
    kam: 'काम',
    diary: 'डायरी',
    likhna: 'लिखना',
    likha: 'लिखा',
    hai: 'है',
    hain: 'हैं',
    hoon: 'हूँ',
    tha: 'था',
    thi: 'थी',
    the: 'थे',
    nahi: 'नहीं',
    nahin: 'नहीं',
    bahut: 'बहुत',
    accha: 'अच्छा',
    achha: 'अच्छा',
    acchi: 'अच्छी',
    badiya: 'बढ़िया',
    khush: 'खुश',
    shanti: 'शांति',
    namaste: 'नमस्ते',
    dhanyavad: 'धन्यवाद',
    kya: 'क्या',
    kaise: 'कैसे',
    kab: 'कब',
    kahan: 'कहाँ',
    kyon: 'क्यों',
    aur: 'और',
    bhi: 'भी',
    ko: 'को',
    ki: 'की',
    ka: 'का',
    ke: 'के',
    se: 'से',
    par: 'पर',
    hindi: 'हिन्दी',
    gujarati: 'गुजराती',
    bhasha: 'भाषा',
    ghar: 'घर',
    dost: 'दोस्त',
    madad: 'मदद',
    bharat: 'भारत',
    shri: 'श्री',
  },
};

function transliterateWordWithConfig(rawWord: string, cfg: IndicScriptConfig): string {
  if (!rawWord || !/[a-zA-Z]/.test(rawWord)) return rawWord;
  // Preserve URLs, emails, hashtags with symbols, or words already containing non-Latin scripts
  if (/^(https?:|www\.|[^a-zA-Z]*[0-9]+$)/.test(rawWord)) return rawWord;

  const lower = rawWord.toLowerCase();
  if (cfg.commonWords[lower]) {
    return cfg.commonWords[lower];
  }

  let out = '';
  let i = 0;
  let lastWasConsonant = false;

  while (i < lower.length) {
    const rest = lower.slice(i);

    if (lastWasConsonant) {
      // Check trailing nasalization shortcut inside/end of syllable: n/m followed by consonant or end when preceded by vowel handled in next pass; first match vowel matra
      const matraMatch = cfg.matras.find(([pat]) => rest.startsWith(pat));
      if (matraMatch) {
        out += matraMatch[1];
        i += matraMatch[0].length;
        lastWasConsonant = false;
        continue;
      }
      // Two consonants in a row -> insert virama (or anusvara for n/m before stop consonant)
      const nextCons = cfg.consonants.find(([pat]) => rest.startsWith(pat));
      if (nextCons) {
        if ((nextCons[0] === 'n' || nextCons[0] === 'm') && i + 1 < lower.length) {
          const afterNasal = lower.slice(i + 1);
          const followingCons = cfg.consonants.find(([pat]) => afterNasal.startsWith(pat));
          if (followingCons) {
            out += cfg.anusvara;
            i += 1;
            lastWasConsonant = false;
            continue;
          }
        }
        out += cfg.virama + nextCons[1];
        i += nextCons[0].length;
        lastWasConsonant = true;
        continue;
      }
      lastWasConsonant = false;
      continue;
    }

    const consMatch = cfg.consonants.find(([pat]) => rest.startsWith(pat));
    if (consMatch) {
      out += consMatch[1];
      i += consMatch[0].length;
      lastWasConsonant = true;
      continue;
    }

    const vowelMatch = cfg.independentVowels.find(([pat]) => rest.startsWith(pat));
    if (vowelMatch) {
      out += vowelMatch[1];
      i += vowelMatch[0].length;
      lastWasConsonant = false;
      continue;
    }

    out += lower[i];
    i += 1;
    lastWasConsonant = false;
  }

  return out;
}

export function transliterateRomanText(text: string, target: IndicPhoneticTarget): string {
  if (!text) return text;
  const cfg = target === 'hi' ? HINDI_CONFIG : GUJARATI_CONFIG;
  return text.replace(/(https?:\/\/\S+|www\.\S+|[\w.+-]+@[\w-]+\.[\w.-]+)|([a-zA-Z]+)/g, (_full, protectedToken, word) => {
    if (protectedToken) return protectedToken;
    return transliterateWordWithConfig(word, cfg);
  });
}

export function transliterateRomanToGujarati(text: string): string {
  return transliterateRomanText(text, 'gu');
}

export function transliterateRomanToHindi(text: string): string {
  return transliterateRomanText(text, 'hi');
}

/**
 * Live phonetic keyboard hook: when a change ends at whitespace (single keystroke
 * OR fast burst / pasted phrase), transliterates every completed Roman word in
 * the newly inserted region while leaving earlier text intact.
 */
export function transliterateCompletedWordOnSpace(
  prevValue: string,
  nextValue: string,
  target: IndicPhoneticTarget
): string {
  if (!nextValue || nextValue.length <= prevValue.length) return nextValue;
  const lastChar = nextValue[nextValue.length - 1];
  if (lastChar !== ' ' && lastChar !== '\n') return nextValue;

  let commonPrefix = 0;
  const minLen = Math.min(prevValue.length, nextValue.length);
  while (commonPrefix < minLen && prevValue[commonPrefix] === nextValue[commonPrefix]) {
    commonPrefix++;
  }
  while (commonPrefix > 0 && !/\s/.test(nextValue[commonPrefix - 1])) {
    commonPrefix--;
  }

  const stableHead = nextValue.slice(0, commonPrefix);
  const editedTail = nextValue.slice(commonPrefix);
  if (!/[a-zA-Z]/.test(editedTail)) return nextValue;

  const convertedTail = transliterateRomanText(editedTail, target);
  return `${stableHead}${convertedTail}`;
}
