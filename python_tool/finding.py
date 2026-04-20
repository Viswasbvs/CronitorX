with open("__init__.py", "rb") as f:
    cleaned = f.read().replace(b'\x00', b'')

with open("__init__.py", "wb") as f:
    f.write(cleaned)

print(" Null bytes removed from __init__.py")
