"""ALlowed values from API contract. Import these instead if retyping strings"""

DISABILITY_TYPES = ["physical", "visual", "hearing", "intellectual", "mental_health", "multiple"]
ALERT_TYPES = ["fire", "flood", "earthquake", "storm", "tsunami", "sound","manual","other"]
ALERT_SEVERITIES = ["Pending", "Confirmed", "Resolved"]
ASSISTANT_MDOES = ["chat", "image", "tts"]

def error(code, message):
    """Builds the contract's erorr body"""
    return {"error": {"code": code, "message": message}}