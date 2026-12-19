/**
 * MetinAnaliz Lab — Çok Sayfalı Excel (.xls SpreadsheetML) ve CSV Dışa Aktarım Modülü
 * Sıfır bağımlılıkla çalışır, Türkçe karakterleri (ç, ğ, ı, İ, ö, ş, ü) UTF-8 olarak korur.
 */

window.ExportExcel = (function () {
  function xmlEsc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function cellXml(val, styleId = "") {
    const isNum = typeof val === "number" && Number.isFinite(val);
    const type = isNum ? "Number" : "String";
    const styleAttr = styleId ? ` ss:StyleID="${styleId}"` : "";
    return `<Cell${styleAttr}><Data ss:Type="${type}">${xmlEsc(val)}</Data></Cell>`;
  }

  function buildSheetXml(name, rows) {
    const safeName = xmlEsc(name.slice(0, 31));
    const xmlRows = rows
      .map((row, idx) => {
        const styleId = idx === 0 ? "Header" : "";
        const cells = row.map((cell) => cellXml(cell, styleId)).join("");
        return `<Row>${cells}</Row>`;
      })
      .join("\n");
    return `<Worksheet ss:Name="${safeName}"><Table>${xmlRows}</Table></Worksheet>`;
  }

  function exportResearchWorkbook(state) {
    const { currentAnalysis, history, comparison, comparisonHistory, surveyResponses, surveyQuestions, users, anonymize } = state;
    const sheets = [];

    // 1. Özet Rapor
    if (currentAnalysis) {
      const a = currentAnalysis;
      sheets.push(
        buildSheetXml("Ozet_Rapor", [
          ["Metrik", "Deger"],
          ["Analiz Tarihi", a.meta.analyzedAt],
          ["Analiz Motoru", a.meta.modelLabel],
          ["Siniflandirma Motoru", a.classification.engine],
          ["Kullanici YZ Tahmini (%)", a.userInput.prediction],
          ["Kullanici Gerekcesi", a.userInput.reasoning || "-"],
          ["Sistem YZ Olasiligi (%)", a.classification.aiProbability],
          ["Sistem Insan Olasiligi (%)", a.classification.humanProbability],
          ["Guven Duzeyi (%)", a.classification.confidence],
          ["Tahmin Farki (Mutlak Puan)", Math.abs(a.userInput.prediction - a.classification.aiProbability)],
          ["Tahmini Sinif", a.classification.sourceLabel],
          ["Ozgunluk Rubrik (0-3)", a.classification.originalityRubric],
          ["Dogallik Rubrik (0-3)", a.classification.naturalnessRubric],
          ["Toplam Kelime", a.lexical.totalWords],
          ["Farkli Kelime", a.lexical.uniqueWords],
          ["Farkli Kelime Orani (TTR %)", a.lexical.ttr],
          ["Toplam Cumle", a.sentence.totalSentences],
          ["Ortalama Cumle Uzunlugu", a.sentence.avgLength],
          ["Cumle Ritim SS (Burstiness)", a.sentence.burstiness],
          ["Kisa Cumle Orani (%)", a.sentence.shortRatio],
          ["Orta Cumle Orani (%)", a.sentence.mediumRatio],
          ["Uzun Cumle Orani (%)", a.sentence.longRatio],
          ["Anlatim Cesitliligi Puani", a.expression.varietyScore],
          ["Otomatik Rapor", a.report.autoSummary],
          ["Yuzde Gerekce Paragrafi", a.report.rationaleParagraph]
        ])
      );

      // 2. Sözcük Varlığı
      const lexRows = [
        ["Kategori", "Oge", "Sayi", "Oran / Not"],
        ["Sozcuk Turu", "Isim", a.lexical.pos.isim, (a.lexical.pos.examples.isim || []).join(", ")],
        ["Sozcuk Turu", "Fiil", a.lexical.pos.fiil, (a.lexical.pos.examples.fiil || []).join(", ")],
        ["Sozcuk Turu", "Sifat", a.lexical.pos.sifat, (a.lexical.pos.examples.sifat || []).join(", ")],
        ["Sozcuk Turu", "Zarf", a.lexical.pos.zarf, (a.lexical.pos.examples.zarf || []).join(", ")]
      ];
      a.lexical.repeatedWords.forEach((w) => {
        lexRows.push(["Tekrar Eden Kelime", w.kelime, w.sayi, `%${w.oran}`]);
      });
      a.lexical.idioms.forEach((id) => {
        lexRows.push(["Deyim / Kalip", id.ifade, id.sayi || 1, id.aciklama || id.tur]);
      });
      sheets.push(buildSheetXml("Sozcuk_Varligi", lexRows));

      // 3. Cümle Analizi
      const sentRows = [["Cumle No", "Kelime Sayisi", "Kategori", "Cumle Metni"]];
      a.sentence.details.forEach((s) => {
        const cat = s.category === "short" ? "Kisa" : s.category === "long" ? "Uzun" : "Orta";
        sentRows.push([s.index, s.length, cat, s.text]);
      });
      sheets.push(buildSheetXml("Cumle_Analizi", sentRows));

      // 4. Anlatım & Özgünlük
      const expRows = [["Tur", "Kategori", "Icerik", "Not / Aciklama"]];
      Object.entries(a.expression.sensory).forEach(([sense, list]) => {
        if (list.length > 0) {
          expRows.push(["Duyusal Unsur", sense, list.join(", "), `${list.length} oge`]);
        }
      });
      a.expression.emotions.forEach((e) => {
        expRows.push(["Duygu Kelimesi", "Duygu", e.kelime, `${e.sayi} kez`]);
      });
      a.expression.figuresOfSpeech.forEach((f) => {
        expRows.push(["Soz Sanati", f.tur, f.alinti, f.aciklama]);
      });
      sheets.push(buildSheetXml("Anlatim_Ozgunluk", expRows));
    }

    // 5. Karşılaştırma
    if (comparison && comparison.a && comparison.b) {
      sheets.push(
        buildSheetXml("Karsilastirma", [
          ["Metrik", "Metin A", "Metin B", "Fark (A - B)"],
          ["Kelime Sayisi", comparison.a.lexical.totalWords, comparison.b.lexical.totalWords, comparison.a.lexical.totalWords - comparison.b.lexical.totalWords],
          ["Farkli Kelime Orani (TTR %)", comparison.a.lexical.ttr, comparison.b.lexical.ttr, Number((comparison.a.lexical.ttr - comparison.b.lexical.ttr).toFixed(1))],
          ["Ortalama Cumle Uzunlugu", comparison.a.sentence.avgLength, comparison.b.sentence.avgLength, Number((comparison.a.sentence.avgLength - comparison.b.sentence.avgLength).toFixed(1))],
          ["Ritim SS (Burstiness)", comparison.a.sentence.burstiness, comparison.b.sentence.burstiness, Number((comparison.a.sentence.burstiness - comparison.b.sentence.burstiness).toFixed(2))],
          ["Anlatim Cesitliligi", comparison.a.expression.varietyScore, comparison.b.expression.varietyScore, comparison.a.expression.varietyScore - comparison.b.expression.varietyScore],
          ["YZ Olasiligi (%)", comparison.a.classification.aiProbability, comparison.b.classification.aiProbability, comparison.a.classification.aiProbability - comparison.b.classification.aiProbability],
          ["Sozcuksel Benzerlik (Jaccard %)", comparison.lexicalSim.jaccard, "-", "-"],
          ["Anlamsal Benzerlik (Embedding %)", comparison.semanticSim ?? "Hesaplanmadi", "-", "-"]
        ])
      );
    }

    // 6. Öğrenci Anketi (10 Likert + 1 Açık Uçlu)
    if (surveyResponses && surveyResponses.length > 0) {
      const likertQs = surveyQuestions.filter((q) => q.type !== "open");
      const header = anonymize
        ? ["Katilimci", "Sinif", "Tarih", ...likertQs.map((q) => `S${q.id}`), "S11 (Acik Uclu)"]
        : ["Katilimci Kodu", "Ad Soyad", "Sinif", "Tarih", ...likertQs.map((q) => `S${q.id}`), "S11 (Acik Uclu)"];
      const rows = [header];
      surveyResponses.forEach((r, idx) => {
        if (anonymize) {
          rows.push([`Anonim #${idx + 1}`, r.grup, r.tarih, ...r.answers, r.openAnswer || ""]);
        } else {
          const fullName = [r.ad, r.soyad].filter(Boolean).join(" ") || r.id;
          rows.push([r.id, fullName, r.grup, r.tarih, ...r.answers, r.openAnswer || ""]);
        }
      });
      sheets.push(buildSheetXml("Ogrenci_Anketi", rows));
    }

    // 7. Analiz Geçmişi (Başlık, Konu — anonim modda kimlik gizli)
    if (history && history.length > 0) {
      const histRows = [
        anonymize
          ? ["Tarih", "Sinif", "Konu", "Motor", "Kelime", "Cumle", "TTR %", "Ort Cumle", "Kullanici Tahmin %", "Sistem YZ %", "Guven %", "Siniflandirma"]
          : ["Tarih", "Baslik", "Kullanici", "Sinif", "Konu", "Motor", "Kelime", "Cumle", "TTR %", "Ort Cumle", "Kullanici Tahmin %", "Sistem YZ %", "Guven %", "Siniflandirma"]
      ];
      history.forEach((h) => {
        if (anonymize) {
          histRows.push([
            h.meta.analyzedAt,
            h.meta.userGrade || "-",
            h.meta.topic || "Genel / Günlük Yaşam",
            h.meta.modelLabel,
            h.lexical.totalWords,
            h.sentence.totalSentences,
            h.lexical.ttr,
            h.sentence.avgLength,
            h.userInput.prediction,
            h.classification.aiProbability,
            h.classification.confidence,
            h.classification.sourceLabel
          ]);
        } else {
          histRows.push([
            h.meta.analyzedAt,
            h.meta.title,
            h.meta.userName || "-",
            h.meta.userGrade || "-",
            h.meta.topic || "Genel / Günlük Yaşam",
            h.meta.modelLabel,
            h.lexical.totalWords,
            h.sentence.totalSentences,
            h.lexical.ttr,
            h.sentence.avgLength,
            h.userInput.prediction,
            h.classification.aiProbability,
            h.classification.confidence,
            h.classification.sourceLabel
          ]);
        }
      });
      sheets.push(buildSheetXml("Analiz_Gecmisi", histRows));
    }

    // 8. Karşılaştırma Geçmişi (anonim modda kimlik ve başlık gizli)
    if (comparisonHistory && comparisonHistory.length > 0) {
      const cmpRows = [
        anonymize
          ? ["Tarih", "Sinif", "Metin A Konu", "Metin B Konu", "Jaccard Benzerlik %", "Anlamsal Benzerlik %", "YZ Farki"]
          : ["Tarih", "Karsilastirma Basligi", "Kullanici", "Sinif", "Metin A Konu", "Metin B Konu", "Jaccard Benzerlik %", "Anlamsal Benzerlik %", "YZ Farki"]
      ];
      comparisonHistory.forEach((c) => {
        if (anonymize) {
          cmpRows.push([
            c.createdAt,
            c.userGrade || "-",
            c.a.meta.topic || "-",
            c.b.meta.topic || "-",
            c.lexicalSim.jaccard,
            c.semanticSim ?? "-",
            Math.abs(c.a.classification.aiProbability - c.b.classification.aiProbability)
          ]);
        } else {
          cmpRows.push([
            c.createdAt,
            c.title,
            c.userName || "-",
            c.userGrade || "-",
            c.a.meta.topic || "-",
            c.b.meta.topic || "-",
            c.lexicalSim.jaccard,
            c.semanticSim ?? "-",
            Math.abs(c.a.classification.aiProbability - c.b.classification.aiProbability)
          ]);
        }
      });
      sheets.push(buildSheetXml("Karsilastirma_Gecmisi", cmpRows));
    }

    // 9. İlgi Alanları / Konu Dağılımı Özeti
    if (history && history.length > 0) {
      const topicCounts = new Map();
      history.forEach((h) => {
        const t = h.meta.topic || "Genel / Günlük Yaşam";
        topicCounts.set(t, (topicCounts.get(t) || 0) + 1);
      });
      const topicRows = [["Ilgi Alani / Konu", "Metin Sayisi", "Oran (%)"]];
      [...topicCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .forEach(([topic, cnt]) => {
          topicRows.push([topic, cnt, Number(((cnt / history.length) * 100).toFixed(1))]);
        });
      sheets.push(buildSheetXml("Ilgi_Alanlari", topicRows));
    }

    // 10. Kullanıcı Özeti (anonim modda sınıf bazlı toplu özet; kimlik yok!)
    if (users && users.length > 0) {
      if (anonymize) {
        const gradeMap = new Map();
        users.forEach((u) => {
          const g = u.sinif || "Belirtilmemis";
          gradeMap.set(g, (gradeMap.get(g) || 0) + 1);
        });
        const gRows = [["Sinif / Duzey", "Katilimci Sayisi"]];
        gradeMap.forEach((cnt, g) => gRows.push([g, cnt]));
        sheets.push(buildSheetXml("Sinif_Ozeti", gRows));
      } else {
        const uRows = [["Ad Soyad", "Sinif", "Kayit Tarihi", "Analiz Sayisi", "Karsilastirma Sayisi", "Anket Tamam"]];
        users.forEach((u) => {
          const name = `${u.ad} ${u.soyad}`.trim();
          const aCnt = (history || []).filter((h) => h.meta.userId === u.id).length;
          const cCnt = (comparisonHistory || []).filter((c) => c.userId === u.id).length;
          const hasSurvey = (surveyResponses || []).some((r) => r.userId === u.id) ? "Evet" : "Hayir";
          uRows.push([name, u.sinif, u.createdAt || "-", aCnt, cCnt, hasSurvey]);
        });
        sheets.push(buildSheetXml("Kullanicilar", uRows));
      }
    }

    if (sheets.length === 0) {
      throw new Error("Dışa aktarılacak analiz veya anket verisi bulunamadı.");
    }

    const xml =
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<?mso-application progid="Excel.Sheet"?>\n` +
      `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" ` +
      `xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n` +
      `<Styles><Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0F766E" ss:Pattern="Solid"/></Style></Styles>\n` +
      sheets.join("\n") +
      `\n</Workbook>`;

    const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `MetinAnaliz_Arastirma_Raporu_${stamp}.xls`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportCSV(state) {
    const { history, currentAnalysis } = state;
    const records = history.length > 0 ? history : currentAnalysis ? [currentAnalysis] : [];
    if (records.length === 0) {
      throw new Error("Dışa aktarılacak kayıt bulunamadı.");
    }
    const headers = [
      "Tarih", "Baslik", "Motor", "Kelime", "Farkli_Kelime", "TTR_Yuzde",
      "Cumle", "Ort_Cumle_Uzunlugu", "Burstiness", "Anlatim_Cesitliligi",
      "Kullanici_YZ_Tahmini", "Sistem_YZ_Olasiligi", "Guven_Duzeyi", "Sinif"
    ];
    const escapeCsv = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [headers.join(";")];
    records.forEach((h) => {
      lines.push(
        [
          h.meta.analyzedAt,
          h.meta.title,
          h.meta.modelLabel,
          h.lexical.totalWords,
          h.lexical.uniqueWords,
          h.lexical.ttr,
          h.sentence.totalSentences,
          h.sentence.avgLength,
          h.sentence.burstiness,
          h.expression.varietyScore,
          h.userInput.prediction,
          h.classification.aiProbability,
          h.classification.confidence,
          h.classification.sourceLabel
        ]
          .map(escapeCsv)
          .join(";")
      );
    });
    const bom = "\uFEFF";
    const blob = new Blob([bom + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `MetinAnaliz_Verileri_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return {
    exportResearchWorkbook,
    exportCSV
  };
})();
