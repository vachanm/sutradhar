"""Deterministic yes/no for approvals (no LLM in the loop for money decisions).

A short utterance with a yes-word and otherwise only fillers / "do it" words
("ಹಾ ಮಾಡ್ಬಿಡಿ", "yeah you can", "haan kar do", "ഹാ ചെയ്തോളൂ") approves; only no-words
rejects. Anything else goes to the LLM judge in loop.py, which is told to say
"other" for anything that asks for a change.
"""

import re
from typing import Literal

YES = {
    # English / Hinglish
    "yes", "yeah", "yea", "ya", "yah", "yep", "yup", "ok", "okay", "sure", "alright",
    "absolutely", "definitely", "fine", "chalega", "bilkul", "theek", "thik", "sari", "howdu", "houdu",
    "haan", "han", "haa", "ha", "haanji", "hanji",
    "ji", "done", "go", "ahead", "approve", "approved", "publish", "confirm", "correct", "right",
    # Hindi / Marathi
    "हाँ", "हां", "हा", "जी", "ठीक", "हो", "होय", "बरोबर", "हाँजी", "चलेगा", "बिल्कुल", "चालेल", "ओके",
    # Bengali
    "হ্যাঁ", "হাঁ", "ঠিক", "আচ্ছা",
    # Tamil
    "ஆம்", "ஆமா", "ஆமாம்", "சரி", "ஓகே",
    # Telugu
    "అవును", "సరే", "ఔను", "ఓకే",
    # Kannada
    "ಹೌದು", "ಸರಿ", "ಹೂಂ", "ಹೂ", "ಹಾ", "ಹಾಂ", "ಓಕೆ", "ಆಯ್ತು",
    # Malayalam
    "ഹാ", "ആ", "ഉം", "അതെ", "ശരി", "ആം", "ചെയ്തോളൂ", "ചെയ്യൂ", "ഓക്കെ",
    # Gujarati
    "હા", "બરાબર", "ઠીક",
    # Punjabi
    "ਹਾਂ", "ਠੀਕ", "ਜੀ",
    # Odia
    "ହଁ", "ଠିକ୍", "ହଉ",
}  # fmt: skip

NO = {
    "no", "nope", "nah", "don't", "dont", "cancel", "stop", "nahi", "nahin", "na", "reject", "wait",
    "नहीं", "नही", "ना", "मत", "रुको", "नको", "नाही",
    "না", "নাহ",
    "வேண்டாம்", "இல்லை",
    "వద్దు", "లేదు",
    "ಬೇಡ", "ಇಲ್ಲ",
    "വേണ്ട", "ഇല്ല", "വേണ്ടാ", "നിർത്തൂ",
    "ના", "નહીં",
    "ਨਹੀਂ", "ਨਾ",
    "ନା", "ନାହିଁ",
}  # fmt: skip

FILLER = {
    # "please / go ahead / you can / do it / publish it" in each language
    "please", "it", "do", "is", "that", "this", "good", "thanks", "thank", "you", "can", "now",
    "let's", "lets", "proceed", "carry", "on", "of", "course", "all", "put", "live", "that's",
    "kar", "karo", "kardo", "karde", "dijiye", "kijiye", "chalo", "hai", "ji", "de", "madbidi", "maadbidi", "madi", "maadi", "madu", "maadu", "haaki", "bidi", "aaythu", "aaytu",
    "है", "करो", "कर", "दो", "दीजिए", "कीजिए", "करिए", "चलो", "पब्लिश", "करा", "टाका",
    "ಪಬ್ಲಿಷ್", "ಮಾಡಿ", "ಮಾಡಿಬಿಡಿ", "ಮಾಡ್ಬಿಡಿ", "ಮಾಡು", "ಹಾಕಿ", "ಬಿಡಿ", "ಮುಂದುವರಿಸಿ", "ಈಗ",
    "പബ്ലിഷ്", "ചെയ്യ്", "ചെയ്തോ", "ആക്കൂ", "ചെയ്തേക്കൂ", "ഇപ്പോൾ",
    "பப்ளிஷ்", "பண்ணுங்க", "பண்ணு", "செய்யுங்கள்", "போடுங்க",
    "పబ్లిష్", "చేయండి", "చెయ్యి", "చేసేయ్",
    "করো", "করুন", "দাও", "পাবলিশ",
    "કરો", "કરી", "દો", "પબ્લિશ",
    "ਕਰੋ", "ਕਰ", "ਦਿਓ", "ਪਬਲਿਸ਼",
    "କର", "କରନ୍ତୁ", "ପବ୍ଲିସ୍",
}  # fmt: skip

_PUNCT = re.compile(r"[\s,.!?।॥\"“”‘\-–—:;()]+")


def classify(text: str | None) -> Literal["yes", "no"] | None:
    if not text:
        return None
    words = [w.strip("'’") for w in _PUNCT.split(text.lower().replace("’", "'")) if w.strip("'’")]
    if not words or len(words) > 7:
        return None
    yes = sum(w in YES for w in words)
    no = sum(w in NO for w in words)
    other = sum(w not in YES and w not in NO and w not in FILLER for w in words)
    if other:
        return None
    if yes and not no:
        return "yes"
    if no and not yes:
        return "no"
    return None
