import pytest

from app.agent.yesno import classify


@pytest.mark.parametrize(
    "text",
    ["haan", "Haan.", "yes please", "ok", "ഹാ", "ഹാ, ചെയ്തോളൂ", "അതെ", "ಹೌದು", "हाँ", "हाँ जी", "ஆம்",
     "అవును", "হ্যাঁ", "હા", "ਹਾਂ", "ହଁ", "हो", "Yes, publish it"],
)  # fmt: skip
def test_yes(text):
    assert classify(text) == "yes"


@pytest.mark.parametrize(
    "text", ["no", "Nahi", "വേണ്ട", "ಬೇಡ", "नहीं", "வேண்டாம்", "వద్దు", "না", "ના", "ਨਹੀਂ", "ନା", "don't"]
)
def test_no(text):
    assert classify(text) == "no"


@pytest.mark.parametrize(
    "text",
    [
        "",
        "haan but make it 300 rupees",  # extra content → let the LLM decide
        "yes no",
        "Saturday ആറു മണിക്ക് show വേണം",
        "how many seats are sold",
        "ok so tell me the earnings for this week",
    ],
)
def test_unclear_goes_to_llm(text):
    assert classify(text) is None


@pytest.mark.parametrize(
    "text",
    ["ಹಾ, ಪಬ್ಲಿಷ್ ಮಾಡಿ.", "yeah you can", "haa madbidi", "ठीक है कर दीजिए", "ok go ahead publish it",
     "ಸರಿ ಮಾಡ್ಬಿಡಿ", "haan kar do", "ഹാ ചെയ്തോളൂ"],
)  # fmt: skip
def test_yes_with_do_it_words(text: str) -> None:
    assert classify(text) == "yes"


@pytest.mark.parametrize(
    "text", ["yes but change the price", "don't publish it", "price 400 maadi"]
)
def test_changes_and_negations_are_not_yes(text: str) -> None:
    assert classify(text) != "yes"
