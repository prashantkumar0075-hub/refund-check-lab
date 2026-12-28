def positive_cents(value):
    return isinstance(value, int) and not isinstance(value, bool) and value > 0

def currency_code(value):
    return isinstance(value, str) and len(value) == 3 and all(c.isupper() for c in value)

def record_id(value):
    return isinstance(value, str) and len(value) > 0 and value.strip() == value