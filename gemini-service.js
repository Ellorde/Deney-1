/**
 * MetinAnaliz Lab — Gemini API Servis Modülü
 *
 * Kullanılan Güncel Gemini Modelleri & Yüzeyleri:
 * 1. gemini-4-hydrogen  -> Interactions API (/v1/interactions) + Structured Output (response_format JSON Schema)
 *    - Türkçe sözcük türü (POS) analizi, deyim/atasözü tespiti
 *    - Cümle yapısı çeşitliliği, bağlaçlar, tekrarlanan anlatım kalıpları
 *    - Betimlemeler, 5 duyu unsuru, duygu bildiren kelimeler, söz sanatları
 *    - Otomatik rapor + "Neden bu yüzde verildi?" ekstra gerekçe paragrafı
 *    - Karşılaştırmalı stil & içerik raporu (Modül 6)
 *    - PDF belge metin çıkarımı (multimodal document input)
 * 2. gemini-decision-2  -> Decisions API (/v1beta/decisions, 0 output tokens)
 *    - Kalibre edilmiş olasılıksal İnsan-Yapay Zekâ sınıflandırması (noul, choice, score)
 * 3. gemini-embedding-001 -> Embeddings (/v1beta/models/gemini-embedding-001:embedContent)
 *    - İki metin arası anlamsal (kosinüs) benzerlik skoru
 *
 * GÜVENLİK NOTU: Bu tek dosyalı tarayıcı uygulamasında API anahtarı yalnızca kullanıcının
 * kendi tarayıcısında tutulur. Genel kullanıma açık üretim ortamlarında anahtarı istemciye
 * koymak yerine birlikte verilen `gemini_backend_example.py` sunucu örneğini kullanın.
 */

window.GeminiService = (function () {
  const BASE = "https://generativelanguage.googleapis.com";
  const STORAGE_KEY = "metinanaliz_gemini_key";
  const MODEL_STORAGE_KEY = "metinanaliz_gemini_model";

  const ALLOWED_MODELS = [
    { id: "gemini-4-hydrogen", label: "gemini-4-hydrogen (Önerilen — Hızlı & Dengeli)" },
    { id: "gemini-4-neon", label: "gemini-4-neon (Yüksek Doğruluk)" },
    { id: "gemini-4-carbon", label: "gemini-4-carbon (En Derin Muhakeme)" },
    { id: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite (Ekonomik & Çok Hızlı)" }
  ];

  function getApiKey() {
    try {
      return (localStorage.getItem(STORAGE_KEY) || "").trim();
    } catch {
      return "";
    }
  }

  function setApiKey(key, remember = true) {
    try {
      if (remember && key.trim()) {
        localStorage.setItem(STORAGE_KEY, key.trim());
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      /* ignore storage errors */
    }
  }

  function getModel() {
    try {
      const saved = localStorage.getItem(MODEL_STORAGE_KEY);
      if (saved && ALLOWED_MODELS.some((m) => m.id === saved)) return saved;
    } catch {
      /* ignore */
    }
    return "gemini-4-hydrogen";
  }

  function setModel(modelId) {
    try {
      localStorage.setItem(MODEL_STORAGE_KEY, modelId);
    } catch {
      /* ignore */
    }
  }

  function isConfigured() {
    return getApiKey().length > 10;
  }

  /**
   * REST /interactions yanıtındaki `steps` dizisinden son `model_output` metnini çıkarır.
   * (output_text yalnızca SDK kolaylık alanıdır.)
   */
  function extractOutputTextFromInteraction(data) {
    if (typeof data?.output_text === "string" && data.output_text.trim()) {
      return data.output_text;
    }
    const steps = Array.isArray(data?.steps) ? data.steps : [];
    const collected = [];
    for (let i = steps.length - 1; i >= 0; i--) {
      const step = steps[i];
      if (step?.type === "model_output") {
        const parts = Array.isArray(step.content) ? step.content : [];
        const stepText = parts
          .filter((p) => p?.type === "text" && typeof p.text === "string")
          .map((p) => p.text)
          .join("");
        collected.unshift(stepText);
      } else if (collected.length > 0) {
        break;
      }
    }
    return collected.join("");
  }

  async function callInteractions(payload, apiKey) {
    const key = apiKey || getApiKey();
    if (!key) throw new Error("Gemini API anahtarı tanımlı değil.");

    const res = await fetch(`${BASE}/v1/interactions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": key
      },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errJson = await res.json();
        detail = errJson?.error?.message || detail;
      } catch {
        /* ignore */
      }
      throw new Error(`Gemini Interactions API hatası: ${detail}`);
    }
    return res.json();
  }

  /**
   * Decisions API (v1beta) — gemini-decision-2
   * Calibrated probabilities, 0 output tokens.
   */
  async function classifyWithDecisionsAPI(text, localMetrics, apiKey) {
    const key = apiKey || getApiKey();
    if (!key) throw new Error("Gemini API anahtarı tanımlı değil.");

    const inputContext =
      `Aşağıdaki Türkçe metnin insan tarafından mı yoksa yapay zekâ tarafından mı üretildiğini ` +
      `dilsel örüntüler, ritim değişkenliği, özgünlük ve kalıp ifade yoğunluğuna göre değerlendir.\n\n` +
      `Ön istatistikler: ${localMetrics.lexical.totalWords} kelime, ${localMetrics.sentence.totalSentences} cümle, ` +
      `TTR %${localMetrics.lexical.ttr}, ort. cümle uzunluğu ${localMetrics.sentence.avgLength}, ` +
      `ritim SS ${localMetrics.sentence.burstiness}.\n\nMETİN:\n"""\n${text}\n"""`;

    const res = await fetch(`${BASE}/v1beta/decisions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": key
      },
      body: JSON.stringify({
        model: "gemini-decision-2",
        input: inputContext,
        questions: {
          ai_generated_prob: {
            type: "noul",
            instructions:
              "Is this Turkish text primarily generated or heavily drafted by an AI language model rather than organically written by a human?"
          },
          source_class: {
            type: "choice",
            instructions:
              "Which authorship category best matches the stylistic and linguistic signals of this Turkish text?",
            criteria: {
              human_written: "Organic human voice, varied sentence rhythm, personal perspective, concrete sensory or idiomatic phrasing.",
              ai_generated: "Uniform polished rhythm, generic transitions, balanced abstract phrasing, low idiosyncratic voice.",
              human_ai_hybrid: "Blend of authentic human phrasing and AI-like structured or formulaic segments.",
              template_academic: "Standardized formal/academic structure with neutral vocabulary where authorship is ambiguous."
            }
          },
          originality_score: {
            type: "score",
            instructions: "Rate the stylistic originality and concrete human voice of the text.",
            criteria: [
              "Highly generic, repetitive, or formulaic phrasing with almost no personal voice.",
              "Mostly standard expression with occasional concrete or distinctive choices.",
              "Noticeably original phrasing, varied structure, or vivid imagery.",
              "Rich, deeply personal, idiosyncratic, and stylistically distinctive voice."
            ]
          },
          naturalness_score: {
            type: "score",
            instructions: "Rate how natural and idiomatic the Turkish phrasing and rhythm feel.",
            criteria: [
              "Stiff, mechanical, or translation-like phrasing.",
              "Grammatically correct but overly uniform or predictable.",
              "Smooth and natural with mild polish.",
              "Effortlessly natural, expressive, and idiomatic Turkish."
            ]
          }
        }
      })
    });

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errJson = await res.json();
        detail = errJson?.error?.message || detail;
      } catch {
        /* ignore */
      }
      throw new Error(`Decisions API hatası: ${detail}`);
    }

    const data = await res.json();
    const answers = data?.answers || {};
    const noulAns = answers.ai_generated_prob;
    const choiceAns = answers.source_class;
    const origAns = answers.originality_score;
    const natAns = answers.naturalness_score;

    const aiProb = typeof noulAns?.noul === "number" ? Math.round(noulAns.noul * 100) : null;
    if (aiProb === null) {
      throw new Error("Decisions API yanıtında beklenen olasılık alanı bulunamadı.");
    }

    const confValues = [noulAns?.confidence, choiceAns?.confidence].filter((v) => typeof v === "number");
    const confidence = confValues.length
      ? Math.round((confValues.reduce((a, b) => a + b, 0) / confValues.length) * 100)
      : Math.round(Math.max(aiProb, 100 - aiProb));

    const labelMap = {
      human_written: "İnsan Yazımına Daha Yakın",
      ai_generated: "Yapay Zekâ Üretimine Daha Yakın",
      human_ai_hybrid: "Karma (İnsan + YZ İzleri)",
      template_academic: "Şablon / Akademik-Nötr Üslup"
    };

    return {
      aiProbability: aiProb,
      humanProbability: 100 - aiProb,
      confidence,
      sourceClass: choiceAns?.choice || "human_ai_hybrid",
      sourceLabel: labelMap[choiceAns?.choice] || "Belirsiz / Karma",
      choiceProbabilities: choiceAns?.probabilities || null,
      originalityRubric: typeof origAns?.score === "number" ? Number(origAns.score.toFixed(2)) : 1.5,
      naturalnessRubric: typeof natAns?.score === "number" ? Number(natAns.score.toFixed(2)) : 1.5,
      engine: "Gemini Decisions API (gemini-decision-2)"
    };
  }

  /**
   * Derin Türkçe dilbilimsel analiz (Structured Output)
   */
  const ANALYSIS_SCHEMA = {
    type: "object",
    properties: {
      pos: {
        type: "object",
        properties: {
          isim: { type: "integer" },
          fiil: { type: "integer" },
          sifat: { type: "integer" },
          zarf: { type: "integer" },
          ornekIsimler: { type: "array", items: { type: "string" } },
          ornekFiiller: { type: "array", items: { type: "string" } },
          ornekSifatlar: { type: "array", items: { type: "string" } },
          ornekZarflar: { type: "array", items: { type: "string" } }
        },
        required: ["isim", "fiil", "sifat", "zarf", "ornekIsimler", "ornekFiiller", "ornekSifatlar", "ornekZarflar"]
      },
      idioms: {
        type: "array",
        items: {
          type: "object",
          properties: {
            ifade: { type: "string" },
            tur: { type: "string" },
            aciklama: { type: "string" }
          },
          required: ["ifade", "tur", "aciklama"]
        }
      },
      sentenceInsights: {
        type: "object",
        properties: {
          structureDiversity: { type: "string" },
          basitCount: { type: "integer" },
          bilesikCount: { type: "integer" },
          soruUnlemCount: { type: "integer" },
          connectors: {
            type: "array",
            items: {
              type: "object",
              properties: {
                ifade: { type: "string" },
                sayi: { type: "integer" }
              },
              required: ["ifade", "sayi"]
            }
          },
          repeatedPatterns: {
            type: "array",
            items: {
              type: "object",
              properties: {
                kalip: { type: "string" },
                sayi: { type: "integer" }
              },
              required: ["kalip", "sayi"]
            }
          }
        },
        required: ["structureDiversity", "basitCount", "bilesikCount", "soruUnlemCount", "connectors", "repeatedPatterns"]
      },
      expression: {
        type: "object",
        properties: {
          descriptive: {
            type: "array",
            items: {
              type: "object",
              properties: {
                ifade: { type: "string" },
                not: { type: "string" }
              },
              required: ["ifade", "not"]
            }
          },
          sensory: {
            type: "object",
            properties: {
              gorme: { type: "array", items: { type: "string" } },
              isitme: { type: "array", items: { type: "string" } },
              koklama: { type: "array", items: { type: "string" } },
              dokunma: { type: "array", items: { type: "string" } },
              tatma: { type: "array", items: { type: "string" } }
            },
            required: ["gorme", "isitme", "koklama", "dokunma", "tatma"]
          },
          emotions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                kelime: { type: "string" },
                sayi: { type: "integer" }
              },
              required: ["kelime", "sayi"]
            }
          },
          figuresOfSpeech: {
            type: "array",
            items: {
              type: "object",
              properties: {
                tur: { type: "string" },
                alinti: { type: "string" },
                aciklama: { type: "string" }
              },
              required: ["tur", "alinti", "aciklama"]
            }
          },
          varietyScore: { type: "integer" },
          varietyAssessment: { type: "string" }
        },
        required: ["descriptive", "sensory", "emotions", "figuresOfSpeech", "varietyScore", "varietyAssessment"]
      },
      fallbackClassification: {
        type: "object",
        properties: {
          aiProbability: { type: "integer" },
          confidence: { type: "integer" },
          sourceClass: { type: "string" },
          sourceLabel: { type: "string" },
          originalityRubric: { type: "number" },
          naturalnessRubric: { type: "number" }
        },
        required: ["aiProbability", "confidence", "sourceClass", "sourceLabel", "originalityRubric", "naturalnessRubric"]
      },
      signals: {
        type: "array",
        items: {
          type: "object",
          properties: {
            yon: { type: "string" },
            etiket: { type: "string" }
          },
          required: ["yon", "etiket"]
        }
      },
      autoSummary: { type: "string" },
      rationaleParagraph: { type: "string" },
      topic: { type: "string" }
    },
    required: [
      "pos", "idioms", "sentenceInsights", "expression",
      "fallbackClassification", "signals", "autoSummary", "rationaleParagraph", "topic"
    ]
  };

  async function analyzeFullText(text, userPrediction, userReasoning, onProgress) {
    const apiKey = getApiKey();
    const model = getModel();
    const baseLocal = window.TurkishNLP.analyzeOffline(text, userPrediction, userReasoning);

    if (!apiKey) {
      return { result: baseLocal, usedGemini: false, warnings: [] };
    }

    const warnings = [];
    let decisionResult = null;

    // 1. Calibrated Classification via Decisions API (gemini-decision-2)
    if (onProgress) onProgress("Gemini Decisions API (gemini-decision-2) ile kalibre edilmiş sınıflandırma yapılıyor...");
    try {
      decisionResult = await classifyWithDecisionsAPI(text, baseLocal, apiKey);
    } catch (err) {
      warnings.push(`Decisions API kullanılamadı (${err.message}); sınıflandırma ${model} ile tahmin edildi.`);
    }

    // 2. Deep Turkish NLP + Structured Report via Interactions API (gemini-4-hydrogen)
    if (onProgress) onProgress(`${model} ile Türkçe sözcük, cümle, duyusal anlatım ve gerekçe raporu oluşturuluyor...`);

    const classificationHint = decisionResult
      ? `Kalibre edilmiş Decisions API sınıflandırma sonucu: %${decisionResult.aiProbability} yapay zekâ / %${decisionResult.humanProbability} insan (güven: %${decisionResult.confidence}, sınıf: ${decisionResult.sourceLabel}). ` +
        `Gerekçe paragrafını (` + "`rationaleParagraph`" + `) mutlaka BU %${decisionResult.aiProbability} oranını açıklayacak şekilde yaz!`
      : `Decisions API erişilemediği için olasılıksal bir aiProbability (0-100) ve confidence (0-100) üret ve rationaleParagraph içinde bu yüzdeyi neden verdiğini ayrıntılı açıkla.`;

    const prompt =
      `Sen deneyimli bir Türkçe dilbilimci ve hesaplamalı dilbilim uzmanısın. ` +
      `Aşağıdaki Türkçe metni akademik titizlikle incele ve istenen JSON şemasına eksiksiz uy.\n\n` +
      `KESİN İSTATİSTİKLER (bunları dikkate al):\n` +
      `- Toplam kelime: ${baseLocal.lexical.totalWords}\n` +
      `- Farklı kelime: ${baseLocal.lexical.uniqueWords} (TTR: %${baseLocal.lexical.ttr})\n` +
      `- Toplam cümle: ${baseLocal.sentence.totalSentences}\n` +
      `- Ortalama cümle uzunluğu: ${baseLocal.sentence.avgLength} kelime\n` +
      `- Cümle uzunluğu standart sapması (burstiness): ${baseLocal.sentence.burstiness}\n\n` +
      `KULLANICININ ÖN TAHMİNİ:\n` +
      `- Kullanıcının yapay zekâ tahmini: %${userPrediction}\n` +
      `- Kullanıcının gerekçesi: "${userReasoning || "(Belirtilmedi)"}"\n\n` +
      `SINIFLANDIRMA TALİMATI:\n${classificationHint}\n\n` +
      `KURALLAR:\n` +
      `1. Tüm metin alanlarını doğal ve akademik Türkçe ile yaz.\n` +
      `2. Sadece metinde gerçekten geçen örnekleri alıntıla; uydurma örnek yazma.\n` +
      `3. 'expression.sensory' alanlarını 5 duyu için (gorme, isitme, koklama, dokunma, tatma) metinden çıkarılan sözcük/ifadelerle doldur (yoksa boş dizi).\n` +
      `4. 'expression.figuresOfSpeech' içinde benzetme, kişileştirme ve mecaz örneklerini alıntıyla birlikte ver.\n` +
      `5. 'signals' dizisinde 'yon' alanı sadece "ai" veya "human" olsun.\n` +
      `6. 'rationaleParagraph' alanında verilen yüzdeyi neden verdiğini anlatan güçlü ve akademik BİR EKSTRA PARAGRAF yaz; mutlaka kullanıcının %${userPrediction} tahmini ve gerekçesi ile karşılaştır ve kesin hüküm olmadığını vurgula.\n` +
      `7. 'topic' alanında metnin ana konusunu şu kategorilerden en uygun olan biriyle belirt: "Eğitim ve Öğrenme", "Teknoloji ve Yapay Zekâ", "Edebiyat ve Sanat", "Bilim ve Sağlık", "Çevre ve Doğa", "Toplum ve Kültür", "Tarih ve Felsefe", "Ekonomi ve İş Dünyası" veya "Genel / Günlük Yaşam".\n\n` +
      `ANALİZ EDİLECEK METİN:\n"""\n${text}\n"""`;

    const interactionData = await callInteractions({
      model,
      system_instruction:
        "Türkçe dilbilimsel analiz, söz sanatları, duyusal anlatım ve olasılıksal yazarlık değerlendirmesi yapan bir uzmansın. Yalnızca istenen JSON şemasını üret.",
      input: prompt,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: ANALYSIS_SCHEMA
      }
    }, apiKey);

    const rawText = extractOutputTextFromInteraction(interactionData);
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error("Gemini yapılandırılmış JSON çıktısı ayrıştırılamadı.");
      parsed = JSON.parse(jsonMatch[0]);
    }

    // Merge deterministic local stats with Gemini semantic linguistics
    const cls = decisionResult || {
      aiProbability: Math.max(1, Math.min(99, Math.round(parsed.fallbackClassification.aiProbability))),
      humanProbability: 100 - Math.max(1, Math.min(99, Math.round(parsed.fallbackClassification.aiProbability))),
      confidence: Math.max(10, Math.min(99, Math.round(parsed.fallbackClassification.confidence))),
      sourceClass: parsed.fallbackClassification.sourceClass || "human_ai_hybrid",
      sourceLabel: parsed.fallbackClassification.sourceLabel || "Karma / Tahmini",
      originalityRubric: Number((parsed.fallbackClassification.originalityRubric ?? 1.5).toFixed(2)),
      naturalnessRubric: Number((parsed.fallbackClassification.naturalnessRubric ?? 1.5).toFixed(2)),
      engine: `Gemini Interactions API (${model})`
    };

    const sensoryObj = parsed.expression?.sensory || {
      gorme: [], isitme: [], koklama: [], dokunma: [], tatma: []
    };

    const merged = {
      ...baseLocal,
      meta: {
        ...baseLocal.meta,
        mode: "gemini",
        modelLabel: decisionResult ? `${model} + gemini-decision-2` : model,
        topic: parsed.topic || baseLocal.meta.topic
      },
      lexical: {
        ...baseLocal.lexical,
        pos: {
          isim: parsed.pos?.isim ?? baseLocal.lexical.pos.isim,
          fiil: parsed.pos?.fiil ?? baseLocal.lexical.pos.fiil,
          sifat: parsed.pos?.sifat ?? baseLocal.lexical.pos.sifat,
          zarf: parsed.pos?.zarf ?? baseLocal.lexical.pos.zarf,
          diger: Math.max(
            0,
            baseLocal.lexical.totalWords -
              ((parsed.pos?.isim || 0) + (parsed.pos?.fiil || 0) + (parsed.pos?.sifat || 0) + (parsed.pos?.zarf || 0))
          ),
          examples: {
            isim: parsed.pos?.ornekIsimler || [],
            fiil: parsed.pos?.ornekFiiller || [],
            sifat: parsed.pos?.ornekSifatlar || [],
            zarf: parsed.pos?.ornekZarflar || []
          },
          source: "gemini"
        },
        idioms: Array.isArray(parsed.idioms)
          ? parsed.idioms.map((x) => ({ ifade: x.ifade, tur: x.tur || "Deyim / Kalıp", sayi: 1, aciklama: x.aciklama || "" }))
          : baseLocal.lexical.idioms
      },
      sentence: {
        ...baseLocal.sentence,
        structureDiversity: parsed.sentenceInsights?.structureDiversity || baseLocal.sentence.structureDiversity,
        structureCounts: {
          basit: parsed.sentenceInsights?.basitCount ?? baseLocal.sentence.structureCounts.basit,
          bilesik: parsed.sentenceInsights?.bilesikCount ?? baseLocal.sentence.structureCounts.bilesik,
          soruUnlem: parsed.sentenceInsights?.soruUnlemCount ?? baseLocal.sentence.structureCounts.soruUnlem
        },
        connectors: Array.isArray(parsed.sentenceInsights?.connectors) && parsed.sentenceInsights.connectors.length
          ? parsed.sentenceInsights.connectors
          : baseLocal.sentence.connectors,
        connectorTotal: Array.isArray(parsed.sentenceInsights?.connectors)
          ? parsed.sentenceInsights.connectors.reduce((s, c) => s + (c.sayi || 1), 0)
          : baseLocal.sentence.connectorTotal,
        repeatedPatterns: Array.isArray(parsed.sentenceInsights?.repeatedPatterns) && parsed.sentenceInsights.repeatedPatterns.length
          ? parsed.sentenceInsights.repeatedPatterns
          : baseLocal.sentence.repeatedPatterns
      },
      expression: {
        descriptive: Array.isArray(parsed.expression?.descriptive) ? parsed.expression.descriptive : baseLocal.expression.descriptive,
        sensory: {
          gorme: sensoryObj.gorme || [],
          isitme: sensoryObj.isitme || [],
          koklama: sensoryObj.koklama || [],
          dokunma: sensoryObj.dokunma || [],
          tatma: sensoryObj.tatma || []
        },
        sensoryCounts: {
          gorme: (sensoryObj.gorme || []).length,
          isitme: (sensoryObj.isitme || []).length,
          koklama: (sensoryObj.koklama || []).length,
          dokunma: (sensoryObj.dokunma || []).length,
          tatma: (sensoryObj.tatma || []).length
        },
        emotions: Array.isArray(parsed.expression?.emotions) ? parsed.expression.emotions : baseLocal.expression.emotions,
        figuresOfSpeech: Array.isArray(parsed.expression?.figuresOfSpeech) ? parsed.expression.figuresOfSpeech : baseLocal.expression.figuresOfSpeech,
        varietyScore: Math.max(0, Math.min(100, parsed.expression?.varietyScore ?? baseLocal.expression.varietyScore)),
        varietyAssessment: parsed.expression?.varietyAssessment || baseLocal.expression.varietyAssessment
      },
      classification: {
        ...baseLocal.classification,
        ...cls,
        signals: Array.isArray(parsed.signals) && parsed.signals.length ? parsed.signals : baseLocal.classification.signals
      },
      report: {
        autoSummary: parsed.autoSummary || baseLocal.report.autoSummary,
        rationaleParagraph: parsed.rationaleParagraph || baseLocal.report.rationaleParagraph
      }
    };

    return { result: merged, usedGemini: true, warnings };
  }

  /**
   * Gemini Embedding API ile iki metin arası anlamsal kosinüs benzerliği
   */
  async function computeSemanticSimilarity(textA, textB) {
    const key = getApiKey();
    if (!key) return null;

    const embed = async (txt) => {
      const res = await fetch(`${BASE}/v1beta/models/gemini-embedding-001:embedContent`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": key
        },
        body: JSON.stringify({
          model: "models/gemini-embedding-001",
          content: { parts: [{ text: txt.slice(0, 6000) }] }
        })
      });
      if (!res.ok) throw new Error(`Embedding HTTP ${res.status}`);
      const json = await res.json();
      return json?.embedding?.values || null;
    };

    const [vecA, vecB] = await Promise.all([embed(textA), embed(textB)]);
    if (!vecA || !vecB || vecA.length !== vecB.length) return null;

    let dot = 0;
    let magA = 0;
    let magB = 0;
    for (let i = 0; i < vecA.length; i++) {
      dot += vecA[i] * vecB[i];
      magA += vecA[i] * vecA[i];
      magB += vecB[i] * vecB[i];
    }
    if (!magA || !magB) return null;
    return Number(((dot / (Math.sqrt(magA) * Math.sqrt(magB))) * 100).toFixed(1));
  }

  /**
   * Karşılaştırmalı Analiz Raporu (Gemini Structured Output)
   */
  async function compareTextsWithGemini(analysisA, analysisB, semanticSim) {
    const key = getApiKey();
    if (!key) return null;

    const schema = {
      type: "object",
      properties: {
        ozet: { type: "string" },
        benzerlikler: { type: "array", items: { type: "string" } },
        farkliliklar: { type: "array", items: { type: "string" } },
        uslupYorumu: { type: "string" }
      },
      required: ["ozet", "benzerlikler", "farkliliklar", "uslupYorumu"]
    };

    const prompt =
      `Aşağıdaki iki Türkçe metni dilsel özellikler, kelime çeşitliliği, cümle yapısı ve insan/yapay zekâ ` +
      `üslup özellikleri açısından karşılaştır.\n\n` +
      `METİN A (${analysisA.lexical.totalWords} kelime, TTR %${analysisA.lexical.ttr}, Ort. Cümle ${analysisA.sentence.avgLength}, YZ Olasılığı %${analysisA.classification.aiProbability}):\n"""\n${analysisA.rawText.slice(0, 3500)}\n"""\n\n` +
      `METİN B (${analysisB.lexical.totalWords} kelime, TTR %${analysisB.lexical.ttr}, Ort. Cümle ${analysisB.sentence.avgLength}, YZ Olasılığı %${analysisB.classification.aiProbability}):\n"""\n${analysisB.rawText.slice(0, 3500)}\n"""\n\n` +
      `${semanticSim !== null ? `Anlamsal embedding benzerliği: %${semanticSim}.\n` : ""}` +
      `Türkçe, kısa ama akademik bir karşılaştırma özeti, benzerlikler, farklılıklar ve üslup yorumu üret.`;

    const data = await callInteractions({
      model: getModel(),
      input: prompt,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema
      }
    }, key);

    const text = extractOutputTextFromInteraction(data);
    return JSON.parse(text);
  }

  /**
   * PDF yüklemelerini Gemini multimodal input ile düz metne dönüştürür
   */
  async function extractTextFromPDF(base64Data) {
    const key = getApiKey();
    if (!key) {
      throw new Error("PDF dosyalarını otomatik okumak için önce Gemini API anahtarınızı ayarlayın.");
    }
    const data = await callInteractions({
      model: getModel(),
      input: [
        { type: "document", mime_type: "application/pdf", data: base64Data },
        { type: "text", text: "Bu PDF belgesindeki tüm Türkçe/asıl metni paragrafları koruyarak eksiksiz ve yorum eklemeden çıkar." }
      ]
    }, key);
    return extractOutputTextFromInteraction(data).trim();
  }

  async function testConnection(apiKeyInput) {
    const key = (apiKeyInput || getApiKey()).trim();
    if (!key) throw new Error("Lütfen önce bir API anahtarı girin.");
    const data = await callInteractions({
      model: getModel(),
      input: "Sadece 'Bağlantı başarılı' yaz."
    }, key);
    const out = extractOutputTextFromInteraction(data);
    return out || "Bağlantı başarılı";
  }

  return {
    ALLOWED_MODELS,
    getApiKey,
    setApiKey,
    getModel,
    setModel,
    isConfigured,
    analyzeFullText,
    classifyWithDecisionsAPI,
    computeSemanticSimilarity,
    compareTextsWithGemini,
    extractTextFromPDF,
    testConnection
  };
})();
