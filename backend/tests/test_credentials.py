"""Credential HTTP contracts, ownership and ciphertext-only storage."""
import unittest
import asyncio
import json as json_module
from urllib.parse import urlsplit
from types import SimpleNamespace
from uuid import uuid4
from fastapi import FastAPI
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from app.db.base import Base
from app.db.models.user import User
from app.db.models.project import Project
from app.db.models.credentials import Credential
from app.core.deps import get_current_user, get_db
from app.routers.credential import router


class ASGIClient:
    """Exercise FastAPI routing and validation without an extra test dependency."""
    def __init__(self, app): self.app = app
    def close(self): pass
    def request(self, method, path, json=None):
        parts = urlsplit(path)
        body = json_module.dumps(json).encode() if json is not None else b""
        messages = []
        async def run():
            delivered = False
            async def receive():
                nonlocal delivered
                if not delivered:
                    delivered = True
                    return {"type": "http.request", "body": body, "more_body": False}
                await asyncio.Future()
            async def send(message): messages.append(message)
            await self.app({"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1", "method": method, "scheme": "http", "path": parts.path, "raw_path": parts.path.encode(), "query_string": parts.query.encode(), "root_path": "", "headers": [(b"content-type", b"application/json")], "server": ("test", 80), "client": ("test", 123)}, receive, send)
        asyncio.run(run())
        data = b"".join(message.get("body", b"") for message in messages)
        return SimpleNamespace(status_code=messages[0]["status"], json=lambda: json_module.loads(data))
    def get(self, path): return self.request("GET", path)
    def post(self, path, json=None): return self.request("POST", path, json)
    def patch(self, path, json=None): return self.request("PATCH", path, json)
    def delete(self, path): return self.request("DELETE", path)


class CredentialTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.user = User(name="Owner", email="owner@example.com", password_digest="unused", vault_version=1)
        self.other = User(name="Other", email="other@example.com", password_digest="unused", vault_version=1)
        self.db.add_all([self.user, self.other]); self.db.commit()
        self.actor = self.user
        app = FastAPI(); app.include_router(router)
        app.dependency_overrides[get_current_user] = lambda: self.actor
        app.dependency_overrides[get_db] = lambda: self.db
        self.client = ASGIClient(app)

    def tearDown(self):
        self.client.close(); self.db.close(); self.engine.dispose()

    def create(self, **changes):
        return self.client.post("/credentials/create", json={"owner_id": self.user.id, "crypto_id": str(uuid4()), "payload": "A"*100, "encryption_version": 1, **changes})

    def test_create_retry_update_conflict_reveal_and_delete(self):
        identity = str(uuid4())
        response = self.create(crypto_id=identity); self.assertEqual(response.status_code, 201)
        item = response.json(); self.assertEqual(item["revision"], 1)
        self.assertEqual(set(item), {"id", "user_id", "crypto_id", "payload", "encryption_version", "revision", "project_id", "last_revealed_at", "created_at", "updated_at"})
        self.assertEqual(self.create(crypto_id=identity).status_code, 200)
        url = f'/credentials/{item["id"]}'
        update = {"owner_id": self.user.id, "payload": "B"*100, "expected_revision": 1}
        updated = self.client.patch(url, json=update); self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["revision"], 2)
        self.assertEqual(self.client.patch(url, json=update).status_code, 409)
        revealed = self.client.post(url+"/reveal"); self.assertEqual(revealed.status_code, 200)
        self.assertIsNotNone(revealed.json()["last_revealed_at"])
        after = self.client.get(url).json()
        self.assertEqual(after["revision"], 2); self.assertEqual(after["updated_at"], updated.json()["updated_at"])
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.client.get(url).status_code, 404)

    def test_ownership_vault_and_project_rules(self):
        item = self.create().json(); url = f'/credentials/{item["id"]}'
        project = Project(user_id=self.other.id, name="Other project")
        self.db.add(project); self.db.commit()
        self.assertEqual(self.create(project_id=project.id).status_code, 404)
        self.db.rollback()
        self.assertEqual(self.create(owner_id=self.other.id).status_code, 403)
        self.actor = self.other
        for method, path, data in [("GET", url, None), ("DELETE", url, None), ("POST", url+"/reveal", None), ("PATCH", url, {"owner_id": self.other.id, "payload": "B"*100, "expected_revision": 1})]:
            self.assertEqual(self.client.request(method, path, json=data).status_code, 404)
        self.assertEqual(self.client.get("/credentials/").json(), [])
        self.actor.vault_version = 0
        self.assertEqual(self.client.get("/credentials/").status_code, 409)
        self.assertEqual(self.client.post(url+"/reveal").status_code, 409)

    def test_project_filter_update_omission_and_explicit_unlink(self):
        project = Project(user_id=self.user.id, name="Project")
        self.db.add(project); self.db.commit()
        scoped = self.create(project_id=project.id).json(); self.create()
        url = f'/credentials/{scoped["id"]}'
        self.assertEqual(len(self.client.get(f"/credentials/?project_id={project.id}").json()), 1)
        self.assertEqual(len(self.client.get("/credentials/?free=true").json()), 1)
        self.assertEqual(self.client.get(f"/credentials/?project_id={project.id}&free=true").status_code, 400)
        body = {"owner_id": self.user.id, "payload": "B"*100, "expected_revision": 1}
        self.assertEqual(self.client.patch(url, json=body).json()["project_id"], project.id)
        body.update(expected_revision=2, project_id=None)
        self.assertIsNone(self.client.patch(url, json=body).json()["project_id"])
        self.assertEqual(self.client.get("/credentials/?limit=0").status_code, 422)
        self.assertEqual(len(self.db.scalars(select(Credential)).all()), 2)

    def test_invalid_and_plaintext_fields_rejected(self):
        for changes in [{"payload": "A"*54}, {"payload": "A"*90001}, {"crypto_id": str(uuid4()).upper()}, {"name": "plaintext"}, {"secret": "plaintext"}, {"owner_id": -1}, {"project_id": 0}]:
            self.assertEqual(self.create(**changes).status_code, 422)


if __name__ == "__main__": unittest.main()
