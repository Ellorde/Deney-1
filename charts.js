/**
 * MetinAnaliz Lab — Sıfır Bağımlılıklı SVG Grafik Kütüphanesi
 * Çevrimdışı ortamda da eksiksiz ve keskin (vektörel) grafikler üretir.
 */

window.Charts = (function () {
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /**
   * Halka / Donut Gauge (İnsan vs Yapay Zekâ olasılığı)
   */
  function renderDonut(container, segments, centerTitle, centerSub) {
    if (!container) return;
    const size = 210;
    const cx = size / 2;
    const cy = size / 2;
    const r = 76;
    const stroke = 22;
    const circ = 2 * Math.PI * r;
    const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0) || 1;

    let offset = 0;
    const arcs = segments
      .map((seg) => {
        const val = Math.max(0, seg.value);
        const len = (val / total) * circ;
        const dash = `${len} ${circ - len}`;
        const el = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${seg.color}" stroke-width="${stroke}" stroke-dasharray="${dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})" />`;
        offset += len;
        return el;
      })
      .join("");

    container.innerHTML = `
      <svg viewBox="0 0 ${size} ${size}" style="max-width:210px;margin:0 auto;">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#eef2f6" stroke-width="${stroke}" />
        ${arcs}
        <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="28" font-weight="700" fill="#0f172a" font-family="Inter, sans-serif">${esc(centerTitle)}</text>
        <text x="${cx}" y="${cy + 18}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#64748b" font-family="Inter, sans-serif">${esc(centerSub)}</text>
      </svg>
    `;
  }

  /**
   * Yatay Çubuk Grafik (Tekrar eden kelimeler, POS dağılımı vb.)
   */
  function renderHorizontalBar(container, items, opts = {}) {
    if (!container) return;
    if (!items || items.length === 0) {
      container.innerHTML = `<div style="color:#64748b;font-size:13px;padding:24px;">Görüntülenecek veri bulunamadı.</div>`;
      return;
    }
    const rowH = opts.rowHeight || 30;
    const padTop = 8;
    const padLeft = opts.labelWidth || 112;
    const padRight = 56;
    const width = 460;
    const height = padTop * 2 + items.length * rowH;
    const barW = width - padLeft - padRight;
    const maxVal = Math.max(...items.map((x) => x.value), 1);

    const rows = items
      .map((item, i) => {
        const y = padTop + i * rowH;
        const w = Math.max(2, (item.value / maxVal) * barW);
        const label = item.label.length > 16 ? item.label.slice(0, 15) + "…" : item.label;
        const color = item.color || "#0f766e";
        const suffix = opts.suffix || "";
        return `
          <text x="${padLeft - 10}" y="${y + 18}" text-anchor="end" font-size="12" fill="#334155" font-weight="500">${esc(label)}</text>
          <rect x="${padLeft}" y="${y + 6}" width="${barW}" height="15" rx="4" fill="#f1f5f9" />
          <rect x="${padLeft}" y="${y + 6}" width="${w}" height="15" rx="4" fill="${color}" />
          <text x="${padLeft + barW + 8}" y="${y + 18}" font-size="11.5" fill="#0f172a" font-weight="700" font-family="JetBrains Mono, monospace">${esc(item.value)}${esc(suffix)}</text>
        `;
      })
      .join("");

    container.innerHTML = `<svg viewBox="0 0 ${width} ${height}">${rows}</svg>`;
  }

  /**
   * Dikey Çubuk Grafik (Cümle uzunluğu ritmi / Burstiness)
   */
  function renderSentenceRhythm(container, sentenceDetails) {
    if (!container) return;
    if (!sentenceDetails || sentenceDetails.length === 0) {
      container.innerHTML = `<div style="color:#64748b;font-size:13px;padding:24px;">Cümle verisi yok.</div>`;
      return;
    }
    const items = sentenceDetails.slice(0, 40);
    const width = 560;
    const height = 210;
    const padL = 36;
    const padR = 12;
    const padT = 18;
    const padB = 28;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const maxLen = Math.max(...items.map((s) => s.length), 10);
    const avg = items.reduce((s, x) => s + x.length, 0) / items.length;
    const step = plotW / items.length;
    const bw = Math.max(4, Math.min(28, step * 0.72));

    const avgY = padT + plotH - (avg / maxLen) * plotH;

    const grid = [0, 0.5, 1]
      .map((t) => {
        const y = padT + plotH - t * plotH;
        const val = Math.round(t * maxLen);
        return `
          <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#e2e8f0" stroke-width="1" />
          <text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10.5" fill="#64748b" font-family="JetBrains Mono, monospace">${val}</text>
        `;
      })
      .join("");

    const bars = items
      .map((s, i) => {
        const h = Math.max(2, (s.length / maxLen) * plotH);
        const x = padL + i * step + (step - bw) / 2;
        const y = padT + plotH - h;
        const color = s.category === "short" ? "#0f766e" : s.category === "long" ? "#b45309" : "#475569";
        const showLabel = items.length <= 20 || i % 2 === 0;
        return `
          <rect x="${x}" y="${y}" width="${bw}" height="${h}" rx="3" fill="${color}">
            <title>Cümle ${s.index}: ${s.length} kelime</title>
          </rect>
          ${showLabel ? `<text x="${x + bw / 2}" y="${height - 10}" text-anchor="middle" font-size="9.5" fill="#64748b">${s.index}</text>` : ""}
        `;
      })
      .join("");

    container.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}">
        ${grid}
        ${bars}
        <line x1="${padL}" y1="${avgY}" x2="${width - padR}" y2="${avgY}" stroke="#be123c" stroke-width="1.5" stroke-dasharray="4 4" />
        <text x="${width - padR}" y="${Math.max(12, avgY - 4)}" text-anchor="end" font-size="10" fill="#be123c" font-weight="700">Ort: ${avg.toFixed(1)} kel.</text>
      </svg>
    `;
  }

  /**
   * Radar / Örümcek Grafik (5 Duyu + Duygu + Söz Sanatları veya Karşılaştırma)
   */
  function renderRadar(container, labels, seriesList, maxOverride) {
    if (!container) return;
    const size = 290;
    const cx = size / 2;
    const cy = size / 2;
    const r = 98;
    const n = labels.length;
    const allVals = seriesList.flatMap((s) => s.values);
    const maxVal = maxOverride || Math.max(...allVals, 3);

    const pt = (angle, radius) => [
      cx + radius * Math.cos(angle),
      cy + radius * Math.sin(angle)
    ];

    const rings = [0.25, 0.5, 0.75, 1]
      .map((f) => {
        const pts = labels
          .map((_, i) => {
            const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
            return pt(a, r * f).join(",");
          })
          .join(" ");
        return `<polygon points="${pts}" fill="none" stroke="#e2e8f0" stroke-width="1" />`;
      })
      .join("");

    const axes = labels
      .map((label, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        const [x2, y2] = pt(a, r);
        const [lx, ly] = pt(a, r + 22);
        return `
          <line x1="${cx}" y1="${cy}" x2="${x2}" y2="${y2}" stroke="#cbd5e1" stroke-width="1" />
          <text x="${lx}" y="${ly + 4}" text-anchor="middle" font-size="11" font-weight="600" fill="#334155">${esc(label)}</text>
        `;
      })
      .join("");

    const polygons = seriesList
      .map((series) => {
        const pts = series.values
          .map((v, i) => {
            const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
            const norm = Math.min(1, Math.max(0, v / maxVal));
            return pt(a, r * norm).join(",");
          })
          .join(" ");
        const dots = series.values
          .map((v, i) => {
            const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
            const norm = Math.min(1, Math.max(0, v / maxVal));
            const [dx, dy] = pt(a, r * norm);
            return `<circle cx="${dx}" cy="${dy}" r="3.5" fill="${series.color}" />`;
          })
          .join("");
        return `
          <polygon points="${pts}" fill="${series.fill}" stroke="${series.color}" stroke-width="2" />
          ${dots}
        `;
      })
      .join("");

    container.innerHTML = `
      <svg viewBox="0 0 ${size} ${size}" style="max-width:300px;margin:0 auto;">
        ${rings}
        ${axes}
        ${polygons}
      </svg>
    `;
  }

  /**
   * Gruplu Çubuk Grafik (Metin A vs Metin B karşılaştırması)
   */
  function renderGroupedBar(container, categories, seriesA, seriesB, suffix = "") {
    if (!container) return;
    const width = 520;
    const height = 225;
    const padL = 42;
    const padR = 16;
    const padT = 18;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const maxVal = Math.max(...seriesA.values, ...seriesB.values, 1);

    const groupW = plotW / categories.length;
    const bw = Math.min(28, groupW * 0.34);

    const grid = [0, 0.5, 1]
      .map((f) => {
        const y = padT + plotH - f * plotH;
        const v = Math.round(f * maxVal);
        return `
          <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#e2e8f0" stroke-width="1" />
          <text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10.5" fill="#64748b" font-family="JetBrains Mono, monospace">${v}</text>
        `;
      })
      .join("");

    const groups = categories
      .map((cat, i) => {
        const gx = padL + i * groupW + groupW / 2;
        const hA = Math.max(2, (seriesA.values[i] / maxVal) * plotH);
        const hB = Math.max(2, (seriesB.values[i] / maxVal) * plotH);
        return `
          <rect x="${gx - bw - 3}" y="${padT + plotH - hA}" width="${bw}" height="${hA}" rx="3" fill="${seriesA.color}">
            <title>${esc(seriesA.name)}: ${seriesA.values[i]}${suffix}</title>
          </rect>
          <text x="${gx - bw / 2 - 3}" y="${padT + plotH - hA - 4}" text-anchor="middle" font-size="10" fill="${seriesA.color}" font-weight="700">${seriesA.values[i]}</text>
          <rect x="${gx + 3}" y="${padT + plotH - hB}" width="${bw}" height="${hB}" rx="3" fill="${seriesB.color}">
            <title>${esc(seriesB.name)}: ${seriesB.values[i]}${suffix}</title>
          </rect>
          <text x="${gx + bw / 2 + 3}" y="${padT + plotH - hB - 4}" text-anchor="middle" font-size="10" fill="${seriesB.color}" font-weight="700">${seriesB.values[i]}</text>
          <text x="${gx}" y="${height - 12}" text-anchor="middle" font-size="11" fill="#334155" font-weight="600">${esc(cat)}</text>
        `;
      })
      .join("");

    container.innerHTML = `<svg viewBox="0 0 ${width} ${height}">${grid}${groups}</svg>`;
  }

  /**
   * Yığılmış Likert Çubuk Grafik (Öğrenci Tutum Anketi)
   */
  function renderStackedLikert(container, rows) {
    if (!container) return;
    const colors = ["#be123c", "#f97316", "#94a3b8", "#0d9488", "#0f766e"];
    const width = 560;
    const rowH = 34;
    const padL = 175;
    const padR = 54;
    const height = 16 + rows.length * rowH;
    const barW = width - padL - padR;

    const svgRows = rows
      .map((row, idx) => {
        const y = 8 + idx * rowH;
        const total = row.counts.reduce((a, b) => a + b, 0) || 1;
        let x = padL;
        const rects = row.counts
          .map((cnt, k) => {
            const w = (cnt / total) * barW;
            const r = w > 0 ? `<rect x="${x}" y="${y + 5}" width="${w}" height="18" fill="${colors[k]}"><title>Puan ${k + 1}: ${cnt} kişi (%${Math.round((cnt / total) * 100)})</title></rect>` : "";
            x += w;
            return r;
          })
          .join("");
        const shortLabel = row.label.length > 26 ? row.label.slice(0, 25) + "…" : row.label;
        return `
          <text x="${padL - 10}" y="${y + 18}" text-anchor="end" font-size="11.5" fill="#334155" font-weight="500">${esc(shortLabel)}</text>
          ${rects}
          <text x="${padL + barW + 8}" y="${y + 18}" font-size="11.5" font-weight="700" fill="#0f172a" font-family="JetBrains Mono, monospace">${row.avg.toFixed(2)}</text>
        `;
      })
      .join("");

    container.innerHTML = `<svg viewBox="0 0 ${width} ${height}">${svgRows}</svg>`;
  }

  return {
    renderDonut,
    renderHorizontalBar,
    renderSentenceRhythm,
    renderRadar,
    renderGroupedBar,
    renderStackedLikert
  };
})();
