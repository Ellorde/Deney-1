"""
MetinAnaliz Lab — İsteğe Bağlı Güvenli Backend Referans Örneği (Python)

Kurulum:
    pip install -U google-genai fastapi uvicorn pydantic

Çalıştırma (GEMINI_API_KEY ortam değişkeni tanımlı olmalıdır):
    uvicorn gemini_backend_example:app --reload

Bu dosya, tarayıcı uygulamasını genel kullanıma açmak istediğinizde API anahtarını
istemcide tutmak yerine sunucu tarafında güvenli biçimde çalıştırmanız için hazırlanmıştır.
"""

from __future__ import annotations

import math
from typing import Literal
from pydantic import BaseModel, Field
from google import genai


# ---------------------------------------------------------------------------
# Pydantic Şemaları (Structured Output için)
# ---------------------------------------------------------------------------

class SensoryFindings(BaseModel):
    gorme: list[str] = Field(default_factory=list)
    isitme: list[str] = Field(default_factory=list)
    koklama: list[str] = Field(default_factory=list)
    dokunma: list[str] = Field(default_factory=list)
    tatma: list[str] = Field(default_factory=list)


class FigureOfSpeech(BaseModel):
    tur: str
    alinti: str
    aciklama: str


class SignalItem(BaseModel):
    yon: Literal["ai", "human"]
    etiket: str


class TurkishLinguisticReport(BaseModel):
    isim: int
    fiil: int
    sifat: int
    zarf: int
    deyim_ve_kaliplar: list[str]
    cumle_yapisi_ozeti: str
    baglaclar: list[str]
    tekrarlanan_kaliplar: list[str]
    betimleyici_ifadeler: list[str]
    duyusal_unsurlar: SensoryFindings
    duygu_kelimeleri: list[str]
    soz_sanatlari: list[FigureOfSpeech]
    anlatim_cesitliligi_puani: int = Field(ge=0, le=100)
    anlatim_cesitliligi_yorumu: str
    gostergeler: list[SignalItem]
    otomatik_ozet: str
    yuzde_gerekce_paragrafi: str


# ---------------------------------------------------------------------------
# Gemini API Çağrıları
# ---------------------------------------------------------------------------

def classify_human_vs_ai(text: str) -> dict:
    """
    Modül 5: gemini-decision-2 (Decisions API, v1beta, 0 output tokens)
    ile kalibre edilmiş olasılık, sınıf ve özgünlük/doğallık rubrik puanları döndürür.
    """
    client_beta = genai.Client(http_options={"api_version": "v1beta"})
    result = client_beta.decisions.create(
        model="gemini-decision-2",
        input=f"Aşağıdaki Türkçe metni yazarlık kaynağı açısından değerlendir:\n\n{text}",
        questions={
            "ai_generated_prob": {
                "type": "noul",
                "instructions": "Is this Turkish text primarily generated or heavily drafted by an AI language model?",
            },
            "source_class": {
                "type": "choice",
                "instructions": "Select the most likely authorship category for this Turkish text.",
                "criteria": {
                    "human_written": "Organic human voice, varied rhythm, personal or sensory nuance.",
                    "ai_generated": "Uniform polished rhythm, formulaic transitions, abstract phrasing.",
                    "human_ai_hybrid": "Blend of authentic human phrasing and AI-structured passages.",
                    "template_academic": "Standardized formal/academic style where authorship is ambiguous.",
                },
            },
            "originality_score": {
                "type": "score",
                "instructions": "Rate the stylistic originality and concrete human voice.",
                "criteria": [
                    "Generic or formulaic with minimal personal voice.",
                    "Mostly standard with occasional distinctive choices.",
                    "Original phrasing and varied structure.",
                    "Rich, deeply personal, and stylistically distinctive.",
                ],
            },
        },
    )

    ai_ans = result.answers["ai_generated_prob"]
    cls_ans = result.answers["source_class"]
    orig_ans = result.answers["originality_score"]
    return {
        "ai_probability": round(ai_ans.noul * 100),
        "human_probability": round((1 - ai_ans.noul) * 100),
        "confidence": round(ai_ans.confidence * 100),
        "source_class": cls_ans.choice,
        "originality_rubric": round(orig_ans.score, 2),
    }


def analyze_turkish_text(text: str, user_prediction: int, user_reasoning: str) -> dict:
    """
    Modül 2, 3, 4 ve 8: gemini-4-hydrogen (Interactions API, Structured Output)
    ile Türkçe dilbilimsel inceleme ve ekstra gerekçe paragrafı üretir.
    """
    classification = classify_human_vs_ai(text)
    client = genai.Client()  # Stable v1 Interactions API

    prompt = (
        f"Türkçe dilbilim uzmanı olarak aşağıdaki metni incele.\n"
        f"Kalibre edilmiş sınıflandırma sonucu: %{classification['ai_probability']} YZ / "
        f"%{classification['human_probability']} insan (güven: %{classification['confidence']}).\n"
        f"Kullanıcı tahmini: %{user_prediction}, gerekçe: {user_reasoning!r}.\n"
        f"yuzde_gerekce_paragrafi alanında bu %{classification['ai_probability']} oranını "
        f"neden verdiğini açıkla ve kullanıcı tahminiyle karşılaştır.\n\n"
        f"METİN:\n{text}"
    )

    interaction = client.interactions.create(
        model="gemini-4-hydrogen",
        input=prompt,
        response_format={
            "type": "text",
            "mime_type": "application/json",
            "schema": TurkishLinguisticReport.model_json_schema(),
        },
    )
    report = TurkishLinguisticReport.model_validate_json(interaction.output_text)
    return {"classification": classification, "report": report.model_dump()}


def compute_semantic_similarity(text_a: str, text_b: str) -> float:
    """
    Modül 6: gemini-embedding-001 ile iki metin arası kosinüs benzerliği (%).
    """
    client = genai.Client()
    res_a = client.models.embed_content(model="gemini-embedding-001", contents=text_a)
    res_b = client.models.embed_content(model="gemini-embedding-001", contents=text_b)
    va = res_a.embeddings[0].values
    vb = res_b.embeddings[0].values
    dot = sum(x * y for x, y in zip(va, vb))
    mag = math.sqrt(sum(x * x for x in va)) * math.sqrt(sum(y * y for y in vb))
    return round((dot / mag) * 100, 1) if mag else 0.0
