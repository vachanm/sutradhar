"""Text translation with Sarvam (mayura, colloquial), memoised per process."""

from app.voice import sarvam

_cache: dict[tuple[str, str], str] = {}


async def translate(text: str, target_lang: str, source_lang: str = "en") -> str:
    if not text or target_lang == source_lang:
        return text
    key = (text, target_lang)
    if key in _cache:
        return _cache[key]
    res = await sarvam.request(
        "/translate",
        json={
            "input": text[:1000],
            "source_language_code": sarvam.lang_code(source_lang),
            "target_language_code": sarvam.lang_code(target_lang),
            "model": "mayura:v1",
            "mode": "modern-colloquial",
            "numerals_format": "international",
        },
        timeout=20,
    )
    out = res.get("translated_text") or text
    if len(_cache) > 2000:
        _cache.clear()
    _cache[key] = out
    return out
