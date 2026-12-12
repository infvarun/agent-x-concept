"""Local AES-256-GCM token storage bound to the exact deployment mapping."""

import argparse
import base64
import getpass
import hashlib
import json
import os
from tempfile import NamedTemporaryFile

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from .config import ServiceNow, deployment, directory


class Vault:
    def __init__(self, team: str, app: str, mapping: ServiceNow):
        self.binding = json.dumps([team, app, mapping.instance, mapping.ci]).encode()
        self.path = directory() / (hashlib.sha256(self.binding).hexdigest() + ".vault")
        key = base64.b64decode(os.environ["OPS_VAULT_KEY"], validate=True)
        if len(key) != 32:
            raise ValueError("Expected 32-byte key")
        self.cipher = AESGCM(key)

    def read(self):
        data = self.path.read_bytes()
        return self.cipher.decrypt(data[:12], data[12:], self.binding).decode()

    def store(self, token: str):
        if not token or not token.isprintable():
            raise ValueError("Invalid token")
        nonce = os.urandom(12)
        ciphertext = self.cipher.encrypt(nonce, token.encode(), self.binding)
        with NamedTemporaryFile(dir=self.path.parent, delete=False) as temp:
            temp.write(nonce + ciphertext)
        os.replace(temp.name, self.path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Store the scoped ServiceNow bearer token"
    )
    parser.add_argument("team")
    parser.add_argument("app")
    args = parser.parse_args()
    target = deployment(args.team, args.app).servicenow
    if not target:
        parser.error("No ServiceNow mapping for that team/app")
    Vault(args.team, args.app, target).store(
        getpass.getpass("ServiceNow bearer token: ").strip()
    )
