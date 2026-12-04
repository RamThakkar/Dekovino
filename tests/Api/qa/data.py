"""Test data helpers: files the API accepts, unique values per run, business dates, payment signatures."""
import datetime as dt
import hashlib
import hmac
import random
import struct
import time
import uuid
import zlib

RUN = str(int(time.time()))[-6:]
UNKNOWN_ID = "00000000-0000-0000-0000-00000000dead"


def png():
    """A valid 1x1 PNG (the API checks the file signature)."""
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(b"\x00\xff\x00\x00")) + chunk(b"IEND", b""))


def pdf():
    return b"%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n"


def mobile(prefix="+9197"):
    """A mobile number no one else uses in this run."""
    return prefix + RUN + f"{random.randint(0, 99):02d}"


def pincode():
    """A 6-digit pincode that is not in the sample data (starts with 7)."""
    return "7" + f"{random.randint(0, 99999):05d}"


def new_id():
    return str(uuid.uuid4())


def today(offset_minutes):
    return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(minutes=offset_minutes)).date()


def iso(day):
    return day.isoformat()


def sign_payment(secret, gateway_order_id, gateway_payment_id):
    """What the fake gateway's checkout would return: HMAC-SHA256 of order|payment, lower-case hex."""
    return hmac.new(secret.encode(), f"{gateway_order_id}|{gateway_payment_id}".encode(), hashlib.sha256).hexdigest()


def plus(day, days):
    return day + dt.timedelta(days=days)
