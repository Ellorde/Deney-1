/**
 * MetinAnaliz Lab — Türkçe Dilbilimsel Ön Analiz ve Yerel Değerlendirme Motoru
 * Sıfır bağımlılıkla çalışır. Gemini API anahtarı eklendiğinde deterministik metrikler
 * (kelime sayısı, cümle uzunluğu, TTR, tekrar oranları vb.) doğrudan Gemini sonuçlarıyla
 * birleştirilerek hibrit ve yüksek doğruluklu bir analiz üretilir.
 */

window.TurkishNLP = (function () {
  const ABBREVIATIONS = [
    "dr", "prof", "doç", "yrd", "av", "vb", "vs", "ör", "örn",
    "bkz", "yy", "sf", "s", "no", "sn", "m", "cm", "km", "kg",
    "tc", "t", "c", "alb", "bnd", "hz", "mah", "cad", "sok"
  ];

  const STOPWORDS = new Set([
    "ve", "ile", "bir", "bu", "şu", "o", "de", "da", "ki", "mi", "mı", "mu", "mü",
    "için", "gibi", "kadar", "daha", "en", "çok", "az", "her", "bazı", "hiç", "ne",
    "ya", "veya", "hem", "ama", "fakat", "ancak", "lakin", "çünkü", "eğer", "ise",
    "olarak", "olan", "oldu", "olur", "olmak", "olduğu", "olan", "var", "yok",
    "ben", "sen", "biz", "siz", "onlar", "kendi", "bunu", "bunun", "buna", "bunda",
    "bundan", "bunlar", "onun", "ona", "onda", "ondan", "şu", "şunu", "şöyle", "böyle",
    "göre", "karşı", "sonra", "önce", "üzere", "rağmen", "dolayı", "ile", "beri",
    "diğer", "başka", "aynı", "tüm", "bütün", "şey", "kez", "bile", "sadece", "yalnız",
    "artık", "henüz", "zaten", "yine", "tekrar", "hep", "türlü", "nasıl", "neden", "niçin",
    "hangi", "kimin", "kime", "kimi", "nerede", "burada", "orada", "şurada", "mı", "mi",
    "dir", "dır", "dur", "dür", "tir", "tır", "tur", "tür", "idi", "imiş"
  ]);

  const CONNECTORS = [
    // Sıralama ve ekleme
    "ayrıca", "üstelik", "dahası", "bunun yanı sıra", "bununla birlikte", "ek olarak",
    "öncelikle", "ilk olarak", "ikinci olarak", "üçüncü olarak", "son olarak", "ardından",
    "hem", "ve", "ile", "aynı zamanda",
    // Karşıtlık
    "ancak", "fakat", "ama", "lakin", "ne var ki", "buna karşın", "buna rağmen",
    "öte yandan", "aksine", "tersine", "oysa", "halbuki", "yine de",
    // Neden-sonuç
    "dolayısıyla", "bu nedenle", "bu yüzden", "bunun sonucunda", "sonuç olarak",
    "özetle", "kısacası", "netice itibarıyla", "çünkü", "zira", "bundan dolayı",
    // Örnekleme ve açıklama
    "örneğin", "mesela", "özellikle", "bilhassa", "yani", "başka bir deyişle",
    "açıkçası", "kuşkusuz", "şüphesiz", "genel olarak", "önemli olan"
  ];

  const IDIOMS_AND_PROVERBS = [
    "göz kulak ol", "göz ardı et", "göz önünde bulundur", "altını çiz", "ele al",
    "ışık tut", "katkı sağla", "hayati önem taşı", "kritik rol oyna", "önemli bir yer tut",
    "dikkat çek", "göz doldur", "kafa yor", "dil dök", "kulak misafiri", "el at",
    "el ele ver", "ağır bas", "ayna tut", "yol aç", "yer al", "büyük bir hızla",
    "her geçen gün", "günümüzde", "modern dünyada", "sonuç olarak değerlendirildiğinde",
    "damlaya damlaya göl olur", "sakla samanı gelir zamanı", "acele işe şeytan karışır",
    "bir elin nesi var", "güneş girmeyen eve doktor girer", "ağaç yaşken eğilir",
    "can kulağıyla dinle", "gönül rahatlığıyla", "kaleminden çık", "yürek burk",
    "içi içine sığma", "etekleri zil çal", "burnunda tüt", "gözleri parılda", "dilinden düşürme",
    "sırtını dayamak", "ayağına dolan", "tadına doyulmaz", "su gibi ak", "taş üstünde taş"
  ];

  const SENSORY_LEXICON = {
    gorme: [
      "parlak", "soluk", "kızıl", "mavi", "yeşil", "sarı", "karanlık", "aydınlık", "gölge",
      "ışık", "renk", "rengârenk", "göz", "bakış", "manzara", "biçim", "bulanık", "berrak",
      "bembeyaz", "simsiyah", "mor", "turuncu", "gökyüzü", "yansıma", "parılda", "gösterişli",
      "sisl", "puslu", "ışıltı", "loş", "parıltı", "alaca"
    ],
    isitme: [
      "ses", "fısıltı", "gürültü", "çınla", "sessizlik", "uğultu", "müzik", "ezgi", "tıkırtı",
      "hışırtı", "çığlık", "kahkaha", "ağla", "şarkı", "söz", "konuş", "duy", "dinle",
      "yankı", "uğulda", "vızıltı", "homurtu", "melodi", "ritim", "inilti", "çatırtı"
    ],
    koklama: [
      "koku", "kokla", "mis", "burun", "parfüm", "esinti", "ferah", "bayat", "yanık",
      "toprak kokusu", "çiçek", "tütsü", "duman", "küf", "baharat", "kokulu", "sarımsak",
      "lavanta", "taze ekmek", "nane", "kekik", "reçine", "ıslak toprak"
    ],
    dokunma: [
      "yumuşak", "sert", "pürüzlü", "pürüzsüz", "soğuk", "sıcak", "ılık", "serin", "buz",
      "ıslak", "kuru", "nemli", "kadife", "keskin", "küt", "ağır", "hafif", "kaygan",
      "sürt", "dokun", "ürper", "titret", "sarılan", "kavur", "ayaz", "yakıcı", "yapışkan"
    ],
    tatma: [
      "tatlı", "acı", "ekşi", "tuzlu", "lezzet", "mayhoş", "buruk", "tat", "damak",
      "şekerli", "kekre", "baharatlı", "ferahlatıcı", "tatsız", "nefis", "leziz", "acımtırak"
    ]
  };

  const EMOTION_LEXICON = [
    "sevinç", "mutlu", "hüzün", "üzgün", "korku", "kaygı", "endişe", "umut", "özlem",
    "hasret", "öfke", "kızgın", "şaşkın", "hayran", "gurur", "utanç", "pişman", "yalnız",
    "huzur", "coşku", "heyecan", "kırgın", "merak", "sevgi", "aşk", "nefret", "şefkat",
    "minnet", "bıkkın", "tedirgin", "ferah", "bunal", "buruk", "duygu", "kalp", "yürek",
    "içten", "samimi", "sıcakkanlı", "karamsar", "iyimser", "tutku"
  ];

  const DESCRIPTIVE_ADJECTIVES = new Set([
    "eski", "yeni", "büyük", "küçük", "uzun", "kısa", "güzel", "çirkin", "geniş", "dar",
    "derin", "sığ", "sessiz", "gürültülü", "parlak", "soluk", "sıcak", "soğuk", "ılık",
    "serin", "yumuşak", "sert", "ağır", "hafif", "ince", "kalın", "yorgun", "dinç", "esrarengiz",
    "unutulmaz", "büyüleyici", "huzurlu", "karmaşık", "sade", "zengin", "fakir", "renkli",
    "kıymetli", "sıradan", "özgün", "yaratıcı", "etkili", "önemli", "kritik", "kapsamlı",
    "verimli", "modern", "geleneksel", "dijital", "sürdürülebilir", "bütünsel", "stratejik",
    "dinamik", "yenilikçi", "doğal", "yapay", "derinlemesine", "somut", "soyut", "tutarlı"
  ]);

  const ADVERBS_LEXICON = new Set([
    "çok", "daha", "en", "az", "biraz", "oldukça", "son derece", "gerçekten", "tamamen",
    "kısmen", "yavaşça", "hızlıca", "sessizce", "usulca", "aniden", "hemen", "şimdi", "bugün",
    "dün", "yarın", "bazen", "sık sık", "nadiren", "genellikle", "çoğunlukla", "her zaman",
    "asla", "kesinlikle", "muhtemelen", "belki", "açıkça", "doğrudan", "dolaylı", "kolayca",
    "zorlukla", "dikkatle", "titizlikle", "yine", "tekrar", "henüz", "hâlâ", "artık", "burada",
    "orada", "yukarı", "aşağı", "ileri", "geri", "güzelce", "iyice", "fazla"
  ]);

  // Typical AI Turkish cliché phrases for probabilistic local estimation
  const AI_CLICHE_PHRASES = [
    "günümüzde", "önemli bir rol oyna", "hayati önem taşı", "sonuç olarak", "bununla birlikte",
    "öte yandan", "dikkate alındığında", "sürdürülebilir", "bütünsel", "paradigma", "ekosistem",
    "kritik bir öneme sahip", "avantaj ve dezavantaj", "hem ... hem de", "optimize",
    "çeşitli faktör", "kapsamlı bir şekilde", "büyük bir potansiyel", "öncelikli olarak",
    "denge sağlamak", "bireylerin", "toplumların", "göz ardı edilmemeli", "etkin bir şekilde"
  ];

  function normalizeTr(str) {
    return (str || "").toLocaleLowerCase("tr-TR");
  }

  function tokenizeWords(text) {
    if (!text) return [];
    const matches = text.match(/[a-zA-ZçğıöşüÇĞİÖŞÜâîûÂÎÛ0-9]+(?:['’][a-zA-ZçğıöşüÇĞİÖŞÜ]+)?/g);
    return matches ? matches.filter((w) => !/^\d+$/.test(w)) : [];
  }

  function splitSentences(text) {
    if (!text || !text.trim()) return [];
    // Temporarily mask dots inside common Turkish abbreviations and decimals
    let masked = text.replace(/(\d)\.(\d)/g, "$1<DOT>$2");
    for (const abbr of ABBREVIATIONS) {
      const re = new RegExp(`\\b(${abbr})\\.`, "gi");
      masked = masked.replace(re, "$1<DOT>");
    }
    const raw = masked
      .split(/(?<=[.!?…])\s+|\n{2,}/)
      .map((s) => s.replace(/<DOT>/g, ".").trim())
      .filter((s) => tokenizeWords(s).length >= 1);
    return raw;
  }

  function countParagraphs(text) {
    if (!text || !text.trim()) return 0;
    return text.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length;
  }

  function quickStats(text) {
    const words = tokenizeWords(text);
    const sentences = splitSentences(text);
    const paragraphs = countParagraphs(text);
    const chars = (text || "").replace(/\s/g, "").length;
    return {
      words: words.length,
      sentences: sentences.length,
      paragraphs,
      chars,
      readingMin: Math.max(1, Math.round(words.length / 200))
    };
  }

  function estimatePOSOffline(words) {
    let isim = 0;
    let fiil = 0;
    let sifat = 0;
    let zarf = 0;
    let diger = 0;
    const examples = { isim: [], sifat: [], zarf: [], fiil: [] };
    const seenEx = { isim: new Set(), sifat: new Set(), zarf: new Set(), fiil: new Set() };

    const addEx = (cat, w) => {
      const key = normalizeTr(w);
      if (!seenEx[cat].has(key) && examples[cat].length < 8 && key.length > 2) {
        seenEx[cat].add(key);
        examples[cat].push(w);
      }
    };

    const verbSuffixRe = /(ıyor|iyor|uyor|üyor|malı|meli|acak|ecek|dı|di|du|dü|tı|ti|tu|tü|mış|miş|muş|müş|mak|mek|arız|eriz|abiliriz|ebiliriz|maktadır|mektedir|maktadırlar|mektedirler|abilir|ebilir|sın|sin|sun|sün|yordu|yorsa|rsa|rse|lamış|lemiş|lanmıştır|lenmiştir|edilir|yapılır|sağlanır|oluşturur|sunar)$/;
    const adjSuffixRe = /(lı|li|lu|lü|sız|siz|suz|süz|sal|sel|ımsı|imsi|cak|cek|kın|kin|gun|gün)$/;
    const advSuffixRe = /(ca|ce|ça|çe|arak|erek|ken|ınca|ince|unca|ünce|madan|meden|sızın|sizin|la|le)$/;

    for (const raw of words) {
      const w = normalizeTr(raw.replace(/['’].*$/, ""));
      if (STOPWORDS.has(w)) {
        diger++;
        continue;
      }
      if (ADVERBS_LEXICON.has(w) || (w.length > 4 && advSuffixRe.test(w) && /(arak|erek|ınca|ince|meden|madan|sızın|sizin|ken|çe|ca|ce)$/.test(w))) {
        zarf++;
        addEx("zarf", raw);
      } else if (DESCRIPTIVE_ADJECTIVES.has(w) || (w.length > 4 && adjSuffixRe.test(w))) {
        sifat++;
        addEx("sifat", raw);
      } else if (w.length > 3 && verbSuffixRe.test(w)) {
        fiil++;
        addEx("fiil", raw);
      } else {
        isim++;
        addEx("isim", raw);
      }
    }

    return {
      isim,
      fiil,
      sifat,
      zarf,
      diger,
      examples,
      source: "local"
    };
  }

  function findRepeatedNgrams(wordsLower, minCount = 2) {
    const counts = new Map();
    for (let n = 2; n <= 3; n++) {
      for (let i = 0; i <= wordsLower.length - n; i++) {
        const slice = wordsLower.slice(i, i + n);
        // Ignore pure stopword bigrams
        if (slice.every((w) => STOPWORDS.has(w))) continue;
        const phrase = slice.join(" ");
        counts.set(phrase, (counts.get(phrase) || 0) + 1);
      }
    }
    return [...counts.entries()]
      .filter(([, c]) => c >= minCount)
      .sort((a, b) => b[1] - a[1] || b[0].split(" ").length - a[0].split(" ").length)
      .slice(0, 12)
      .map(([kalip, sayi]) => ({ kalip, sayi }));
  }

  function findLexiconMatches(textLower, terms) {
    const found = [];
    for (const term of terms) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`(^|[^a-zçğıöşüâîû])${escaped}`, "gi");
      const matches = textLower.match(re);
      if (matches && matches.length > 0) {
        found.push({ ifade: term, sayi: matches.length });
      }
    }
    return found.sort((a, b) => b.sayi - a.sayi);
  }

  function detectFiguresOfSpeechOffline(sentences) {
    const items = [];
    for (const s of sentences) {
      const sl = normalizeTr(s);
      if (/\bgibi\b|\bsanki\b|\bandırıyor|\bandıran|\badeta\b|\btıpkı\b/.test(sl)) {
        items.push({
          tur: "Benzetme (Teşbih)",
          alinti: s,
          aciklama: "Benzetme edatı ('gibi', 'sanki', 'adeta', 'tıpkı' vb.) kullanımı tespit edildi."
        });
      }
      if (/(rüzgâr|rüzgar|gece|şehir|ağaç|deniz|zaman|sokak|güneş|ay|bulut|sessizlik|ev|kalp|dağ|nehir).{0,28}(fısılda|gülümse|ağla|konuş|nefes al|uyan|uyuy|kız|sarı|sarıl|koş|özle|bekle)/.test(sl)) {
        items.push({
          tur: "Kişileştirme (Teşhis)",
          alinti: s,
          aciklama: "İnsan dışı varlığa insana özgü eylem veya duygu yüklendiği gözlemlendi."
        });
      }
      if (/(yüreği|kalbi).{0,15}(taş|buz|ateş|yan|sızla|paramparça)|(hayat.{0,12}(yolculuk|sahne|deniz))|(sözleri.{0,12}(bıçak|ok|zehir|bal))/.test(sl)) {
        items.push({
          tur: "Mecaz / İstiare",
          alinti: s,
          aciklama: "Sözcüklerin gerçek anlamı dışında çağrışımsal kullanımı tespit edildi."
        });
      }
    }
    return items.slice(0, 10);
  }

  function stdDev(arr) {
    if (arr.length <= 1) return 0;
    const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
    const variance = arr.reduce((sum, x) => sum + Math.pow(x - mean, 2), 0) / arr.length;
    return Math.sqrt(variance);
  }

  // Konu sınıflandırma sözlüğü (Yönetici Paneli konu dağılımı için)
  const TOPIC_LEXICON = {
    "Eğitim ve Öğrenme": [
      "eğitim", "okul", "öğrenci", "öğretmen", "ders", "sınav", "ödev", "üniversite",
      "müfredat", "sınıf", "öğrenme", "kitap", "kütüphane", "akademik", "fakülte", "eğitimde", "başarı"
    ],
    "Teknoloji ve Yapay Zekâ": [
      "yapay zekâ", "yapay zeka", "teknoloji", "algoritma", "bilgisayar", "yazılım", "dijital",
      "internet", "veri", "robot", "otomasyon", "model", "uygulama", "ekosistem", "siber", "akıllı telefon"
    ],
    "Edebiyat ve Sanat": [
      "şiir", "roman", "hikâye", "hikaye", "edebiyat", "yazar", "sanat", "müzik", "resim",
      "sinema", "tiyatro", "anlatı", "imgesel", "estetik", "duygu", "mahalle", "çocukluk", "anı", "kokusu"
    ],
    "Bilim ve Sağlık": [
      "bilim", "sağlık", "hastalık", "tedavi", "araştırma", "deney", "tıp", "doktor", "hücre",
      "genetik", "psikoloji", "beyin", "beslenme", "spor", "egzersiz", "virüs", "aşı", "klinik"
    ],
    "Çevre ve Doğa": [
      "çevre", "doğa", "iklim", "küresel ısınma", "orman", "deniz", "toprak", "su", "enerji",
      "geri dönüşüm", "karbon", "sürdürülebilir", "hayvan", "bitki", "ekoloji", "kirlilik", "güneş"
    ],
    "Toplum ve Kültür": [
      "toplum", "kültür", "aile", "gelenek", "iletişim", "medya", "sosyal medya", "genç",
      "şehir", "kent", "yaşam", "etik", "ahlak", "hukuk", "hak", "demokrasi", "empati", "birey"
    ],
    "Tarih ve Felsefe": [
      "tarih", "geçmiş", "medeniyet", "savaş", "devlet", "imparatorluk", "cumhuriyet", "felsefe",
      "düşünce", "varlık", "anlam", "mantık", "hakikat", "özgürlük", "zaman", "yüzyıl", "antik"
    ],
    "Ekonomi ve İş Dünyası": [
      "ekonomi", "piyasa", "ticaret", "para", "yatırım", "şirket", "kariyer", "istihdam",
      "üretim", "tüketim", "enflasyon", "girişim", "pazarlama", "finans", "bütçe", "çalışma hayatı"
    ]
  };

  function classifyTopicOffline(text) {
    const lower = normalizeTr(text);
    const words = tokenizeWords(lower);
    let bestTopic = "Genel / Günlük Yaşam";
    let bestScore = 0;

    for (const [topic, keywords] of Object.entries(TOPIC_LEXICON)) {
      let score = 0;
      for (const kw of keywords) {
        if (kw.includes(" ")) {
          const matches = lower.split(kw).length - 1;
          score += matches * 2;
        } else {
          for (const w of words) {
            if (w.startsWith(kw)) score += 1;
          }
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestTopic = topic;
      }
    }
    return bestScore >= 2 ? bestTopic : "Genel / Günlük Yaşam";
  }

  function analyzeOffline(text, userPrediction = 50, userReasoning = "") {
    const cleanText = (text || "").trim();
    const words = tokenizeWords(cleanText);
    const wordsLower = words.map((w) => normalizeTr(w));
    const textLower = normalizeTr(cleanText);
    const sentences = splitSentences(cleanText);
    const paragraphs = countParagraphs(cleanText);

    // Lexical diversity & repeated words
    const freqAll = new Map();
    const freqContent = new Map();
    for (const w of wordsLower) {
      freqAll.set(w, (freqAll.get(w) || 0) + 1);
      if (!STOPWORDS.has(w) && w.length > 2) {
        freqContent.set(w, (freqContent.get(w) || 0) + 1);
      }
    }

    const uniqueCount = freqAll.size;
    const ttr = words.length ? (uniqueCount / words.length) * 100 : 0;
    const hapaxCount = [...freqAll.values()].filter((c) => c === 1).length;
    const avgWordLen = words.length
      ? words.reduce((s, w) => s + w.length, 0) / words.length
      : 0;

    const repeatedWords = [...freqContent.entries()]
      .filter(([, c]) => c >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([kelime, sayi]) => ({
        kelime,
        sayi,
        oran: Number(((sayi / Math.max(1, words.length)) * 100).toFixed(2))
      }));

    const pos = estimatePOSOffline(words);
    const idioms = findLexiconMatches(textLower, IDIOMS_AND_PROVERBS);

    // Sentence analysis
    const sentenceDetails = sentences.map((s, idx) => {
      const len = tokenizeWords(s).length;
      const category = len <= 8 ? "short" : len <= 19 ? "medium" : "long";
      return { index: idx + 1, text: s, length: len, category };
    });
    const lengths = sentenceDetails.map((s) => s.length);
    const avgSentLen = lengths.length ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 0;
    const burstiness = stdDev(lengths);
    const shortCount = sentenceDetails.filter((s) => s.category === "short").length;
    const mediumCount = sentenceDetails.filter((s) => s.category === "medium").length;
    const longCount = sentenceDetails.filter((s) => s.category === "long").length;

    const connectorsFound = findLexiconMatches(textLower, CONNECTORS);
    const connectorTotal = connectorsFound.reduce((s, x) => s + x.sayi, 0);
    const repeatedPatterns = findRepeatedNgrams(wordsLower, 2);

    // Sensory & Emotion
    const sensory = {};
    const sensoryCounts = { gorm: 0, isit: 0, koku: 0, doku: 0, tat: 0 };
    const senseMap = {
      gorme: "gorm",
      isitme: "isit",
      koklama: "koku",
      dokunma: "doku",
      tatma: "tat"
    };
    for (const [k, list] of Object.entries(SENSORY_LEXICON)) {
      const hits = findLexiconMatches(textLower, list);
      sensory[k] = hits.map((h) => h.ifade);
      sensoryCounts[senseMap[k]] = hits.reduce((s, h) => s + h.sayi, 0);
    }
    const sensoryTotal = Object.values(sensoryCounts).reduce((a, b) => a + b, 0);

    const emotionHits = findLexiconMatches(textLower, EMOTION_LEXICON);
    const emotionTotal = emotionHits.reduce((s, x) => s + x.sayi, 0);

    const figures = detectFiguresOfSpeechOffline(sentences);
    const descExamples = words.filter((w) => DESCRIPTIVE_ADJECTIVES.has(normalizeTr(w)));
    const uniqueDesc = [...new Set(descExamples.map((w) => normalizeTr(w)))].slice(0, 12);

    // Estimate sentence structure diversity
    const hasQuestions = sentences.some((s) => s.includes("?"));
    const hasExclamations = sentences.some((s) => s.includes("!"));
    const hasCommaComplex = sentences.filter((s) => (s.match(/,|;/g) || []).length >= 2).length;
    const varietyScore = Math.min(
      100,
      Math.round(
        (burstiness * 5) +
        (hasQuestions ? 12 : 0) +
        (hasExclamations ? 10 : 0) +
        (ttr * 0.45) +
        (figures.length * 6)
      )
    );

    // Local heuristic AI vs Human classification score (transparent, probabilistic)
    const aiClicheHits = findLexiconMatches(textLower, AI_CLICHE_PHRASES);
    const aiClicheCount = aiClicheHits.reduce((s, x) => s + x.sayi, 0);

    let aiScore = 46; // neutral starting point
    const signals = [];

    if (aiClicheCount >= 3) {
      aiScore += Math.min(26, aiClicheCount * 5);
      signals.push({ yon: "ai", etiket: `Kalıp/YZ geçiş ifadesi yoğun (${aiClicheCount} eşleşme)` });
    } else if (aiClicheCount === 0 && words.length > 40) {
      aiScore -= 12;
      signals.push({ yon: "human", etiket: "Yaygın YZ kalıp ifadeleri görülmedi" });
    }

    if (sentences.length >= 4) {
      if (burstiness < 4.5) {
        aiScore += 18;
        signals.push({ yon: "ai", etiket: `Cümle uzunlukları çok tekdüze (SS: ${burstiness.toFixed(1)})` });
      } else if (burstiness > 7.5) {
        aiScore -= 16;
        signals.push({ yon: "human", etiket: `Yüksek cümle ritmi / burstiness (SS: ${burstiness.toFixed(1)})` });
      }
    }

    if (ttr > 72 && words.length >= 60) {
      aiScore -= 10;
      signals.push({ yon: "human", etiket: `Yüksek kelime çeşitliliği (TTR: %${ttr.toFixed(1)})` });
    } else if (ttr < 52 && words.length >= 60) {
      aiScore += 12;
      signals.push({ yon: "ai", etiket: `Düşük farklı kelime oranı (TTR: %${ttr.toFixed(1)})` });
    }

    if (sensoryTotal >= 4 || emotionTotal >= 3 || figures.length >= 2) {
      aiScore -= 14;
      signals.push({ yon: "human", etiket: "Güçlü duyusal, duygusal ve mecazî anlatım izleri" });
    } else if (words.length >= 70 && sensoryTotal === 0 && figures.length === 0) {
      aiScore += 11;
      signals.push({ yon: "ai", etiket: "Duyusal ve sanatsal anlatım unsurları sınırlı" });
    }

    if (connectorTotal / Math.max(1, sentences.length) > 0.75) {
      aiScore += 10;
      signals.push({ yon: "ai", etiket: "Cümle başına bağlaç/geçiş yoğunluğu yüksek" });
    }

    if (hasQuestions || hasExclamations) {
      aiScore -= 7;
      signals.push({ yon: "human", etiket: "Soru/ünlem kullanımıyla canlı anlatım tonu" });
    }

    aiScore = Math.max(6, Math.min(94, Math.round(aiScore)));
    const humanScore = 100 - aiScore;

    // Confidence based on sample length & signal strength
    const lenFactor = Math.min(1, words.length / 180);
    const marginFactor = Math.abs(aiScore - 50) / 50;
    const confidence = Math.round((0.46 + lenFactor * 0.24 + marginFactor * 0.22) * 100);

    let sourceClass = "human_ai_hybrid";
    let sourceLabel = "Karma / Belirsiz (İnsan + YZ İzleri)";
    if (aiScore >= 68) {
      sourceClass = "ai_generated";
      sourceLabel = "Yapay Zekâ Üretimine Daha Yakın";
    } else if (aiScore <= 35) {
      sourceClass = "human_written";
      sourceLabel = "İnsan Yazımına Daha Yakın";
    } else if (aiScore >= 55 && aiClicheCount >= 2) {
      sourceClass = "template_academic";
      sourceLabel = "Şablon / Akademik-YZ Hibrit";
    }

    const diffFromUser = Math.abs(userPrediction - aiScore);
    const agreementText =
      diffFromUser <= 12
        ? "tahmininizle büyük ölçüde örtüşmektedir"
        : diffFromUser <= 28
          ? "tahmininize kısmen yakın olmakla birlikte belirgin bir fark taşımaktadır"
          : "tahmininizden önemli ölçüde ayrışmaktadır";

    const rationaleParagraph =
      `Bu metne %${aiScore} yapay zekâ (%${humanScore} insan) olasılığı verilmesinin temel nedeni, ` +
      `dilsel örüntülerin bir arada gösterdiği istatistiksel eğilimdir. Metinde ortalama cümle uzunluğu ` +
      `${avgSentLen.toFixed(1)} kelime olup cümle uzunluğu standart sapması (ritim değişkenliği) ` +
      `${burstiness.toFixed(1)} düzeyindedir; kelime çeşitliliği oranı (TTR) %${ttr.toFixed(1)} olarak hesaplanmıştır. ` +
      `${aiClicheCount > 0 ? `Yapay zekâ metinlerinde sık rastlanan ${aiClicheCount} kalıp/geçiş ifadesi tespit edilmiştir. ` : "Kalıplaşmış yapay zekâ geçiş ifadelerine belirgin biçimde rastlanmamıştır. "}` +
      `${sensoryTotal > 0 || figures.length > 0 ? `Bunun yanında ${sensoryTotal} duyusal unsur ve ${figures.length} söz sanatı adayı özgün anlatım lehine puanlanmıştır.` : "Duyusal ayrıntılar ve söz sanatları oldukça sınırlı kaldığından metin daha nötr ve şablon bir profil çizmiştir."} ` +
      `Sizin %${userPrediction} olarak belirttiğiniz tahminle karşılaştırıldığında sistemin %${aiScore} oranı ` +
      `${agreementText} (mutlak fark: ${diffFromUser} puan). ` +
      `Not: Bu sonuç kesin bir yargı değil, yerel ön analiz göstergelerine dayalı tahmini bir olasılıktır; derinlemesine anlamsal doğrulama için Gemini API bağlantısını etkinleştirmeniz önerilir.`;

    const autoSummary =
      `İncelenen metin toplam ${words.length} kelime, ${sentences.length} cümle ve ${paragraphs} paragraftan oluşmaktadır. ` +
      `Farklı kelime oranı %${ttr.toFixed(1)}, cümle başına ortalama kelime sayısı ${avgSentLen.toFixed(1)} düzeyindedir. ` +
      `Sınıflandırma sonucu metnin "%${aiScore} olasılıkla yapay zekâ, %${humanScore} olasılıkla insan" üretimine yakın ` +
      `olduğunu göstermektedir (güven düzeyi: %${confidence}).`;

    const detectedTopic = classifyTopicOffline(cleanText);

    return {
      meta: {
        mode: "local",
        modelLabel: "Yerel Dilbilimsel Ön Analiz (Demo)",
        analyzedAt: new Date().toISOString(),
        title: cleanText.slice(0, 48).replace(/\s+\S*$/, "") + (cleanText.length > 48 ? "…" : ""),
        topic: detectedTopic
      },
      rawText: cleanText,
      userInput: {
        prediction: userPrediction,
        reasoning: userReasoning
      },
      lexical: {
        totalWords: words.length,
        uniqueWords: uniqueCount,
        ttr: Number(ttr.toFixed(1)),
        hapaxCount,
        avgWordLen: Number(avgWordLen.toFixed(2)),
        repeatedWords,
        pos,
        idioms: idioms.map((x) => ({ ifade: x.ifade, tur: "Deyim / Kalıplaşmış İfade", sayi: x.sayi, aciklama: "Türkçe sözlük eşleşmesi" }))
      },
      sentence: {
        totalSentences: sentences.length,
        paragraphs,
        avgLength: Number(avgSentLen.toFixed(1)),
        minLength: lengths.length ? Math.min(...lengths) : 0,
        maxLength: lengths.length ? Math.max(...lengths) : 0,
        burstiness: Number(burstiness.toFixed(2)),
        shortCount,
        mediumCount,
        longCount,
        shortRatio: Number(((shortCount / Math.max(1, sentences.length)) * 100).toFixed(1)),
        mediumRatio: Number(((mediumCount / Math.max(1, sentences.length)) * 100).toFixed(1)),
        longRatio: Number(((longCount / Math.max(1, sentences.length)) * 100).toFixed(1)),
        structureDiversity: hasCommaComplex > 0
          ? `Metinde ${hasCommaComplex} adet virgüllü/bileşik yapıda cümle bulunmaktadır. ` +
            (hasQuestions || hasExclamations ? "Soru/ünlem kullanımı anlatım çeşitliliğini desteklemektedir." : "Ağırlıklı olarak kurallı bildirme cümleleri tercih edilmiştir.")
          : "Cümleler çoğunlukla basit ve tek yüklemli yapıdadır.",
        structureCounts: {
          basit: Math.max(0, sentences.length - hasCommaComplex - (hasQuestions ? 1 : 0)),
          bilesik: hasCommaComplex,
          soruUnlem: sentenceDetails.filter((s) => /[?!]/.test(s.text)).length
        },
        connectors: connectorsFound,
        connectorTotal,
        repeatedPatterns,
        details: sentenceDetails
      },
      expression: {
        descriptive: uniqueDesc.map((d) => ({ ifade: d, not: "Betimleyici sıfat adayı" })),
        sensory: {
          gorme: sensory.gorme,
          isitme: sensory.isitme,
          koklama: sensory.koklama,
          dokunma: sensory.dokunma,
          tatma: sensory.tatma
        },
        sensoryCounts: {
          gorme: sensoryCounts.gorm,
          isitme: sensoryCounts.isit,
          koklama: sensoryCounts.koku,
          dokunma: sensoryCounts.doku,
          tatma: sensoryCounts.tat
        },
        emotions: emotionHits.map((e) => ({ kelime: e.ifade, sayi: e.sayi })),
        figuresOfSpeech: figures,
        varietyScore,
        varietyAssessment:
          varietyScore >= 65
            ? "Anlatım çeşitliliği güçlüdür; ritim değişimleri, kelime seçimi ve duyusal unsurlar canlı bir üslup oluşturmaktadır."
            : varietyScore >= 40
              ? "Anlatım çeşitliliği orta düzeydedir; yer yer özgün ifadeler bulunsa da bazı bölümler standart bir akış izlemektedir."
              : "Anlatım çeşitliliği sınırlıdır; cümle ritmi ve sözcük örgüsü tekdüze bir eğilim göstermektedir."
      },
      classification: {
        aiProbability: aiScore,
        humanProbability: humanScore,
        confidence,
        sourceClass,
        sourceLabel,
        originalityRubric: Number(Math.max(0, Math.min(3, (varietyScore / 100) * 3)).toFixed(2)),
        naturalnessRubric: Number(Math.max(0, Math.min(3, ((humanScore * 0.65 + varietyScore * 0.35) / 100) * 3)).toFixed(2)),
        signals,
        engine: "Yerel Heuristik Sınıflandırıcı",
        disclaimer:
          "Bu değerlendirme kesin bir hüküm değildir; dilsel özellikler, ritim değişkenliği ve ifade örüntülerine dayalı olasılıksal bir tahmindir."
      },
      report: {
        autoSummary,
        rationaleParagraph
      }
    };
  }

  function computeLexicalSimilarity(textA, textB) {
    const wordsA = tokenizeWords(textA).map(normalizeTr).filter((w) => !STOPWORDS.has(w) && w.length > 2);
    const wordsB = tokenizeWords(textB).map(normalizeTr).filter((w) => !STOPWORDS.has(w) && w.length > 2);
    const setA = new Set(wordsA);
    const setB = new Set(wordsB);
    const intersection = [...setA].filter((w) => setB.has(w));
    const union = new Set([...setA, ...setB]);
    const jaccard = union.size ? (intersection.length / union.size) * 100 : 0;

    // Cosine similarity on term frequencies
    const freqA = new Map();
    const freqB = new Map();
    for (const w of wordsA) freqA.set(w, (freqA.get(w) || 0) + 1);
    for (const w of wordsB) freqB.set(w, (freqB.get(w) || 0) + 1);
    let dot = 0;
    let magA = 0;
    let magB = 0;
    for (const w of union) {
      const a = freqA.get(w) || 0;
      const b = freqB.get(w) || 0;
      dot += a * b;
      magA += a * a;
      magB += b * b;
    }
    const cosine = magA && magB ? (dot / (Math.sqrt(magA) * Math.sqrt(magB))) * 100 : 0;

    return {
      jaccard: Number(jaccard.toFixed(1)),
      cosine: Number(cosine.toFixed(1)),
      sharedWords: intersection.slice(0, 18)
    };
  }

  const SAMPLES = {
    human: {
      label: "Örnek 1: İnsan Yazımı (Edebi Deneme)",
      prediction: 15,
      reasoning: "Kişisel anı, duyusal detaylar, kısa-uzun cümle ritmi ve devrik/samimi ifadeler baskın görünüyor.",
      text: `Sabahın köründe mahalle fırınının önünden geçerken burnuma çarpan o taze ekmek kokusu, beni hiç düşünmeden çocukluğumun kışlarına götürdü. Sokak hâlâ yarı uykuluydu. Kaldırım kenarındaki ıslak yapraklar, sokak lambasının soluk sarı ışığında bakır gibi parıldıyordu. Elleri ceplerinde hızlıca yürüyen bir ihtiyar, beni görünce hafifçe gülümsedi; sanki ikimiz de bu soğuk ayazda aynı sıcaklığı arıyorduk.

İnsan yaş aldıkça bazı şehirlerin değil, bazı kokuların ve seslerin peşine düşüyor galiba. Çocukken annemin mutfaktan gelen çaydanlık tıngırtısı bana dünyanın en güvenli müziği gibi gelirdi. Şimdi o mutfak yok, o çaydanlık çoktan eskidi. Yine de buruk bir tebessümle hatırlıyorum; çünkü insanın yüreğinde sakladığı küçük anılar, zamanın acımasız rüzgârına karşı en sağlam sığınaktır. Acaba bugünün telaşlı çocukları yarın hangi sesleri özleyecek?`
    },
    ai: {
      label: "Örnek 2: Yapay Zekâ Tarzı (Bilgilendirici)",
      prediction: 85,
      reasoning: "Günümüzde, bununla birlikte, öte yandan, sonuç olarak gibi geçiş kalıpları çok düzenli ve cümle uzunlukları birbirine yakın.",
      text: `Günümüzde yapay zekâ teknolojileri eğitim ekosisteminde önemli bir rol oynamaktadır. Bu teknolojiler, öğrencilerin öğrenme süreçlerini kişiselleştirmelerine ve bilgiye daha hızlı ulaşmalarına katkı sağlamaktadır. Bununla birlikte, yapay zekâ araçlarının sunduğu avantajların yanı sıra çeşitli zorluklar da dikkate alınmalıdır.

Öte yandan, eğitimde yapay zekâ kullanımının etik boyutları göz ardı edilmemelidir. Öğrencilerin eleştirel düşünme becerilerini korumaları ve özgün içerik üretmeleri hayati önem taşımaktadır. Ayrıca, öğretmenlerin bu süreçte rehberlik rolünü etkin bir şekilde sürdürmeleri gerekmektedir.

Sonuç olarak değerlendirildiğinde, yapay zekânın eğitimde dengeli ve bilinçli bir biçimde kullanılması sürdürülebilir bir başarı sağlayacaktır. Doğru stratejiler benimsendiğinde, bireylerin akademik gelişimi ve toplumların dijital dönüşümü olumlu yönde desteklenebilir.`
    },
    hybrid: {
      label: "Örnek 3: Karma Öğrenci Metni",
      prediction: 50,
      reasoning: "Giriş kısmı daha kişisel ama gelişme ve sonuç paragrafları şablon bir ödev dili taşıyor.",
      text: `Sınav haftası kütüphanede sabahlarken arkadaşlarımla sık sık şunu tartışıyoruz: Yapay zekâ ödevlerimizi kolaylaştırıyor mu, yoksa bizi tembelleştiriyor mu? Açıkçası ben bazen bir konuyu anlamakta zorlandığımda ondan yardım alıyorum. Ancak yazdığım cümlelerin benim sesimi kaybetmesi beni biraz huzursuz ediyor.

Bununla birlikte, doğru kullanıldığında yapay zekâ önemli bir öğrenme desteği sunmaktadır. Özellikle karmaşık kavramları sadeleştirmek ve farklı bakış açıları kazanmak açısından faydalı sonuçlar verebilir. Yine de özgünlük ve yaratıcılık açısından insan düşüncesinin yerini tamamen alması mümkün görünmemektedir.

Kısacası, teknolojiyi reddetmek yerine onu bilinçli bir yardımcı olarak konumlandırmak en sağlıklı yaklaşım olacaktır.`
    }
  };

  // Sample survey data clearly labeled as sample classroom data (10 Likert + 1 open-ended)
  const SAMPLE_SURVEY_RESPONSES = [
    {
      id: "S-01",
      ad: "Zeynep",
      soyad: "Kaya",
      grup: "11. Sınıf",
      answers: [4, 2, 2, 2, 1, 2, 5, 4, 4, 4],
      openAnswer: "İnsan yazımı metinlerde kişisel anılar ve duygusal iniş çıkışlar daha belirgindir. Yapay zekâ metinleri ise dil bilgisi açısından hatasız olsa da sık sık aynı geçiş kalıplarını tekrarlar.",
      tarih: "2026-12-10",
      isSample: true
    },
    {
      id: "S-02",
      ad: "Emre",
      soyad: "Demir",
      grup: "11. Sınıf",
      answers: [5, 3, 3, 2, 2, 3, 4, 3, 4, 3],
      openAnswer: "Yapay zekâ çok düzgün ve resmi bir Türkçe kullanıyor ancak devrik cümle veya samimi deyimler neredeyse hiç geçmiyor.",
      tarih: "2026-12-10",
      isSample: true
    },
    {
      id: "S-03",
      ad: "Elif",
      soyad: "Yılmaz",
      grup: "12. Sınıf",
      answers: [4, 2, 2, 1, 1, 2, 5, 4, 5, 4],
      openAnswer: "Duygu aktarımı en büyük fark. İnsanlar bir olayı anlatırken benzetmeler ve duyusal ayrıntılarla okuru içine çeker; yapay zekâ daha genel ve ölçülü yazar.",
      tarih: "2026-12-11",
      isSample: true
    },
    {
      id: "S-04",
      ad: "Kerem",
      soyad: "Şahin",
      grup: "12. Sınıf",
      answers: [3, 2, 2, 2, 1, 2, 4, 3, 3, 3],
      openAnswer: "Yapay zekânın kurduğu cümlelerin uzunlukları birbirine çok benziyor; oysa insan yazar kısa vurucu cümlelerin ardından uzun cümleler kurabiliyor.",
      tarih: "2026-12-11",
      isSample: true
    },
    {
      id: "S-05",
      ad: "Ayşe",
      soyad: "Öztürk",
      grup: "Üniversite 1",
      answers: [4, 3, 3, 2, 2, 3, 5, 4, 4, 4],
      openAnswer: "Türkçedeki ince anlam nüansları, deyimlerin bağlama uygun kullanımı ve içtenlik açısından insan metinleri daha doğal hissediliyor.",
      tarih: "2026-12-12",
      isSample: true
    },
    {
      id: "S-06",
      ad: "Mert",
      soyad: "Arslan",
      grup: "Üniversite 1",
      answers: [5, 4, 3, 3, 2, 3, 4, 4, 4, 4],
      openAnswer: "Yapay zekâ metinleri hızlı bilgi veriyor ama çoğu zaman 'bununla birlikte', 'sonuç olarak' gibi kalıplarla mekanik bir akış oluşturuyor.",
      tarih: "2026-12-12",
      isSample: true
    }
  ];

  // Güncellenmiş 11 Soruluk Öğrenci Tutum Anketi (Yazım ve noktalama kurallarına uygun)
  const SURVEY_QUESTIONS = [
    { id: 1, type: "likert", dim: "guven", text: "Yapay zekâ tarafından oluşturulan metinleri faydalı bulurum." },
    { id: 2, type: "likert", dim: "guven", text: "Yapay zekâ tarafından oluşturulan metinlerdeki bilgilerin doğruluğuna güvenirim." },
    { id: 3, type: "likert", dim: "ozgunluk", text: "Yapay zekâ tarafından oluşturulan metinlerin özgün ve yaratıcı olduğunu düşünürüm." },
    { id: 4, type: "likert", dim: "ozgunluk", text: "Yapay zekâ tarafından oluşturulan metinlerin insan duygularını yeterince yansıtabildiğini düşünürüm." },
    { id: 5, type: "likert", dim: "ozgunluk", text: "Yapay zekâ tarafından oluşturulan metinleri, insan tarafından oluşturulan metinlere tercih ederim." },
    { id: 6, type: "likert", dim: "guven", text: "Yapay zekâ tarafından oluşturulan metinlerin akademik çalışmalarda kullanılmasını uygun bulurum." },
    { id: 7, type: "likert", dim: "farkindalik", text: "Yapay zekâ tarafından oluşturulan metinleri eleştirel bir bakış açısıyla değerlendiririm." },
    { id: 8, type: "likert", dim: "farkindalik", text: "Bir metni okurken onun yapay zekâ tarafından mı yoksa insan tarafından mı yazıldığını ayırt edebildiğimi düşünüyorum." },
    { id: 9, type: "likert", dim: "farkindalik", text: "Yapay zekâ ve insan tarafından oluşturulan metinler arasındaki duygu ve anlatım farklılıklarını fark edebilirim." },
    { id: 10, type: "likert", dim: "farkindalik", text: "Yapay zekâ tarafından oluşturulan metinleri; Türkçenin dil bilgisi kuralları, gramer yapısı ve dil kullanımı özelliklerinden yararlanarak insan tarafından yazılan metinlerden ayırt edebilirim." },
    { id: 11, type: "open", dim: "acik", text: "Yapay zekâ tarafından oluşturulan metinler ile insan tarafından yazılan metinleri karşılaştırdığınızda bu metinleri birbirinden ayıran özellikler nelerdir? Özellikle duygu aktarımı, anlatım biçimi, Türkçenin dil bilgisi kuralları, gramer yapısı ve dil kullanımı açısından değerlendiriniz." }
  ];

  return {
    normalizeTr,
    tokenizeWords,
    splitSentences,
    countParagraphs,
    quickStats,
    classifyTopicOffline,
    analyzeOffline,
    computeLexicalSimilarity,
    SAMPLES,
    SURVEY_QUESTIONS,
    SAMPLE_SURVEY_RESPONSES
  };
})();
