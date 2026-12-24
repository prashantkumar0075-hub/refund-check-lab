"""Fail-closed validation helpers; money represented only as exact minor units."""
def positive_cents(value):
    return type(value) is int and 0 < value <= 10**12

def currency_code(value):
    return type(value) is str and len(value) == 3 and all("A" <= c <= "Z" for c in value)

def record_id(value):
    return type(value) is str and 0 < len(value) <= 128 and value.strip() == value and all(c.isprintable() for c in value)
