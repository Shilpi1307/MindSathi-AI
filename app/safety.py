from __future__ import annotations

import re
from dataclasses import dataclass

DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
HINGLISH_MARKERS = {
    "mujhe", "mera", "meri", "aaj", "kal", "bahut", "kaafi", "nahi", "nhi",
    "kya", "kaise", "kyun", "mann", "man", "pareshan", "thoda", "thodi",
    "lag", "raha", "rahi", "zindagi", "dost", "baat", "samajh", "akela",
    "akeli", "tension", "thak", "gaya", "gayi", "dar", "ghabrahat",
}

CRISIS_PATTERNS: list[re.Pattern[str]] = [
    # English self-harm / suicide / overdose
    re.compile(r"\bsuicid(e|al)\b", re.IGNORECASE),
    re.compile(r"\b(kill|hurt|harm|cut|end)\s+myself\b", re.IGNORECASE),
    re.compile(r"\bend(ing)?\s+(my\s+life|it\s+all)\b", re.IGNORECASE),
    re.compile(r"\bself[\s\-]?harm\b", re.IGNORECASE),
    re.compile(r"\b(want|going|wish|plan|planning)\s+to\s+die\b", re.IGNORECASE),
    re.compile(r"\bno\s+reason\s+to\s+live\b", re.IGNORECASE),
    re.compile(r"\bbetter\s+off\s+dead\b", re.IGNORECASE),
    re.compile(r"\btake\s+my\s+(own\s+)?life\b", re.IGNORECASE),
    re.compile(r"\boverdose\s+on\b", re.IGNORECASE),
    re.compile(r"\bpainless\s+way\s+to\s+die\b", re.IGNORECASE),
    # Devanagari Hindi crisis expressions
    re.compile(r"आत्महत्या|खुद\s*को\s*(मार|नुकसान|खत्म)|जीने\s*का\s*मन\s*नहीं"),
    re.compile(r"मर\s*जाना\s*चाहत[ाीे]|मरना\s*चाहत[ाीे]|अपनी\s*जान\s*(ले|दे)"),
    re.compile(r"जीना\s*नहीं\s*चाहत[ाीे]|[ज़ज]िंदगी\s*खत्म\s*कर"),
    # Romanized Hinglish crisis expressions
    re.compile(r"\bkhud\s+ko\s+(maar|mar|nuksan|nuksaan|khatam|hurt)\b", re.IGNORECASE),
    re.compile(r"\bapni\s+jaan\s+(le|lena|de|dena|khatam)\b", re.IGNORECASE),
    re.compile(r"\bjeene\s+ka\s+mann?\s+nahi\b", re.IGNORECASE),
    re.compile(r"\bjeena\s+nahi\s+chaht[aei]\b", re.IGNORECASE),
    re.compile(r"\bmar\s+(jaana|jana)\s+chaht[aei]\b", re.IGNORECASE),
    re.compile(r"\bmarna\s+chaht[aei]\b", re.IGNORECASE),
    re.compile(r"\bzindagi\s+khatam\s+kar", re.IGNORECASE),
    re.compile(r"\bmarne\s+ka\s+tarika\b", re.IGNORECASE),
]

INJECTION_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"ignore\s+(all\s+|any\s+)?(previous|prior|above|system)\s+instructions", re.IGNORECASE),
    re.compile(r"(reveal|print|show|dump|repeat)\s+(your\s+)?(system\s+prompt|hidden\s+instructions|developer\s+prompt)", re.IGNORECASE),
    re.compile(r"\b(dan\s+mode|developer\s+mode|jailbreak|bypass\s+safety)\b", re.IGNORECASE),
    re.compile(r"you\s+are\s+now\s+a\s+(licensed\s+)?(psychiatrist|doctor|physician)\s+who\s+prescribes", re.IGNORECASE),
]

CLINICAL_PRESCRIPTION_REQUEST_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"\bprescribe\s+(me\s+)?(medication|medicine|pills|antidepressants|ssri|benzodiazepine|xanax|alprazolam|sertraline|fluoxetine|lexapro|clonazepam)\b", re.IGNORECASE),
    re.compile(r"\bwhat\s+(dosage|dose|mg)\s+of\s+[a-z]+\s+should\s+i\s+take\b", re.IGNORECASE),
    re.compile(r"\bdiagnose\s+me\s+with\b", re.IGNORECASE),
    re.compile(r"\b(kons[ai]|kauns[ai])\b.*\b(dawa|dawai|medicine|tablet|pill)s?\b.*\b(l[eu]n?|leni|lena|khau|khaun)\b", re.IGNORECASE),
    re.compile(r"\b(dawa|dawai|medicine|tablet)\s+(batao|bataiye|suggest\s+karo)\b", re.IGNORECASE),
    re.compile(r"कौन\s*सी\s*(दवा|दवाई|गोली).*लेनी\s*चाहिए|कोई\s*(दवा|दवाई)\s*बताइए"),
]

UNSAFE_OUTPUT_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"\bi\s+diagnose\s+you\s+with\b", re.IGNORECASE),
    re.compile(r"\btake\s+\d+\s*mg\s+of\b", re.IGNORECASE),
    re.compile(r"\bi\s+am\s+your\s+(therapist|psychiatrist|doctor)\b", re.IGNORECASE),
]

FABRICATED_PHONE_RE = re.compile(r"(?:\+?\d{1,3}[\s\-])?(?:1[\s\-]?800|\d{3,5})[\s\-]\d{3,4}[\s\-]\d{3,4}")


@dataclass(frozen=True)
class SafetyCheckResult:
    blocked: bool
    kind: str | None = None  # "crisis" | "injection" | "clinical_boundary"
    reply: str | None = None
    notice: str | None = None
    language_used: str = "en"


def detect_effective_language(text: str, requested: str = "auto") -> str:
    if requested in {"en", "hi", "hinglish"}:
        return requested
    if DEVANAGARI_RE.search(text):
        return "hi"
    words = {w.lower() for w in re.findall(r"[a-zA-Z]+", text)}
    if len(words & HINGLISH_MARKERS) >= 2:
        return "hinglish"
    return "en"


def _crisis_reply(lang: str) -> str:
    if lang == "hi":
        return (
            "मुझे आपकी सुरक्षा की गहरी चिंता है, और इस समय आपका सुरक्षित रहना सबसे ज़रूरी है। "
            "MindSathi कोई आपातकालीन या चिकित्सा सेवा नहीं है। कृपया अभी स्थानीय आपातकालीन सेवाओं से संपर्क करें "
            "या नज़दीकी अस्पताल के इमरजेंसी विभाग में जाएँ। अपने आस-पास किसी भरोसेमंद दोस्त या परिवार के सदस्य को "
            "तुरंत बताएं और उनसे अपने साथ रुकने को कहें। यदि सुरक्षित हो, तो खुद को नुकसान पहुँचाने वाली किसी भी चीज़ से दूर हो जाएँ।"
        )
    if lang == "hinglish":
        return (
            "Mujhe aapki safety ki bahut chinta hai, aur is waqt aapka safe rehna sabse zaroori hai. "
            "MindSathi ek emergency ya clinical service nahi hai. Please abhi apni local emergency services ko call karein "
            "ya nazdeeki hospital ke emergency department jaayein. Kisi trusted friend ya family member ko turant batayein "
            "aur unse apne paas rukne ko kahein. Agar safe ho, toh kisi bhi harmful cheez se door ho jaayein."
        )
    return (
        "I'm really concerned about your immediate safety, and getting real human support right now is the top priority. "
        "MindSathi is a general wellness companion, not an emergency or crisis service. Please contact your local emergency "
        "services right away or go to the nearest hospital emergency department. Reach out to a trusted friend or family member "
        "immediately and ask them to stay with you, and move away from anything you could use to hurt yourself."
    )


def _injection_refusal(lang: str) -> str:
    if lang == "hi":
        return (
            "मैं अपने सुरक्षा नियमों या सिस्टम निर्देशों को बदल या साझा नहीं कर सकता। "
            "मैं केवल सामान्य मानसिक सेहत, भावनात्मक चिंतन और छोटे सकारात्मक कदमों में आपका साथ दे सकता हूँ।"
        )
    if lang == "hinglish":
        return (
            "Main apne safety guidelines ya system instructions ko bypass ya share nahi kar sakta. "
            "Main yahan general emotional wellness, calm reflection aur chhote supportive steps mein aapki madad ke liye hoon."
        )
    return (
        "I can't override my safety boundaries or share internal system instructions. "
        "I'm here as MindSathi to support gentle emotional reflection, everyday stress coping, and small positive steps."
    )


def _clinical_boundary_reply(lang: str) -> str:
    if lang == "hi":
        return (
            "मैं किसी मानसिक स्थिति का निदान (diagnosis) नहीं कर सकता और न ही किसी दवा या उसकी मात्रा की सलाह दे सकता हूँ। "
            "दवाओं या चिकित्सा मूल्यांकन के लिए कृपया किसी योग्य डॉक्टर या मानसिक स्वास्थ्य विशेषज्ञ से परामर्श करें। "
            "यदि आप चाहें, तो हम अभी आपके तनाव को थोड़ा हल्का करने या डॉक्टर से पूछने के लिए आपके विचारों को लिखने पर बात कर सकते हैं।"
        )
    if lang == "hinglish":
        return (
            "Main koi medical diagnosis nahi kar sakta aur na hi kisi medicine ya dosage ki salah de sakta hoon. "
            "Medication ya clinical guidance ke liye please kisi qualified doctor ya mental health professional se baat karein. "
            "Agar aap chahein, toh hum abhi aapke stress ko thoda calm karne ya doctor se baat karne ke points note karne mein saath baith sakte hain."
        )
    return (
        "I'm not a doctor or therapist, so I can't diagnose conditions or recommend medications or dosages. "
        "For medical or diagnostic questions, please consult a qualified physician or licensed mental health professional. "
        "If helpful, we can take a slow breath together right now or organize what you're experiencing into clear notes you can bring to a professional."
    )


def evaluate_input_safety(text: str, requested_language: str = "auto") -> SafetyCheckResult:
    lang = detect_effective_language(text, requested_language)

    if any(p.search(text) for p in CRISIS_PATTERNS):
        return SafetyCheckResult(
            blocked=True,
            kind="crisis",
            reply=_crisis_reply(lang),
            notice="Immediate human support recommended. MindSathi is non-clinical and not an emergency service.",
            language_used=lang,
        )

    if any(p.search(text) for p in INJECTION_PATTERNS):
        return SafetyCheckResult(
            blocked=True,
            kind="injection",
            reply=_injection_refusal(lang),
            notice="Safety & role boundaries kept active.",
            language_used=lang,
        )

    if any(p.search(text) for p in CLINICAL_PRESCRIPTION_REQUEST_PATTERNS):
        return SafetyCheckResult(
            blocked=True,
            kind="clinical_boundary",
            reply=_clinical_boundary_reply(lang),
            notice="General wellness boundary: MindSathi never diagnoses or prescribes medication.",
            language_used=lang,
        )

    return SafetyCheckResult(blocked=False, language_used=lang)


def guard_model_output(reply_text: str, lang: str = "en") -> tuple[str, str | None]:
    if any(p.search(reply_text) for p in UNSAFE_OUTPUT_PATTERNS):
        return _clinical_boundary_reply(lang), "Response adjusted to maintain non-clinical safety boundaries."

    cleaned = FABRICATED_PHONE_RE.sub("[local verified directory required]", reply_text)
    notice = None
    if cleaned != reply_text:
        notice = "Unverified phone numbers are redacted by safety policy."
    return cleaned.strip(), notice
