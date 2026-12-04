import unittest
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

import auth
import main
from models import ApiToken, ApiTokenCreate, User


class ApiTokenTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        SQLModel.metadata.create_all(self.engine)
        self.session = Session(self.engine)
        self.user = User(id="user-1", email="one@example.com", name="One")
        self.other_user = User(id="user-2", email="two@example.com", name="Two")
        self.session.add_all([self.user, self.other_user])
        self.session.commit()

    def create(self, name: str = "Claude Desktop", days: int | None = 90, user=None):
        return main.create_api_token(
            ApiTokenCreate(name=name, expires_in_days=days),
            user=user or self.user,
            session=self.session,
        )

    def authenticate(self, token: str) -> User:
        return auth.get_current_user(
            HTTPAuthorizationCredentials(scheme="Bearer", credentials=token),
            self.session,
        )

    def test_creation_returns_the_token_once_and_lists_only_metadata(self):
        created = self.create(days=30)

        self.assertTrue(created.token.startswith("cut_"))
        self.assertEqual(created.prefix, created.token[:12])
        self.assertEqual(created.status, "active")
        self.assertEqual(created.name, "Claude Desktop")
        self.assertIsNotNone(created.expires_at)

        listed = main.list_api_tokens(user=self.user, session=self.session)
        self.assertEqual(len(listed), 1)
        self.assertNotIn("token", listed[0].model_dump())
        self.assertNotIn(created.token, str(listed[0].model_dump()))

    def test_a_token_never_expires_when_no_expiry_is_requested(self):
        created = self.create(days=None)
        self.assertIsNone(created.expires_at)
        self.assertEqual(self.authenticate(created.token).id, self.user.id)

    def test_token_authenticates_as_its_owner(self):
        created = self.create()
        self.assertEqual(self.authenticate(created.token).id, self.user.id)
        self.assertIsNotNone(
            self.session.get(ApiToken, created.id).last_used_at
        )

        other = self.create(user=self.other_user)
        self.assertEqual(self.authenticate(other.token).id, self.other_user.id)

    def test_revoked_token_is_rejected(self):
        created = self.create()
        main.revoke_api_token(created.id, user=self.user, session=self.session)

        with self.assertRaises(HTTPException) as raised:
            self.authenticate(created.token)
        self.assertEqual(raised.exception.status_code, 401)
        self.assertIn("revoked", raised.exception.detail)

    def test_expired_token_is_rejected(self):
        created = self.create(days=1)
        token = self.session.get(ApiToken, created.id)
        token.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        self.session.add(token)
        self.session.commit()

        with self.assertRaises(HTTPException) as raised:
            self.authenticate(created.token)
        self.assertEqual(raised.exception.status_code, 401)
        self.assertIn("expired", raised.exception.detail)

    def test_unknown_token_is_rejected_and_guest_routes_reject_api_tokens(self):
        with self.assertRaises(HTTPException) as raised:
            self.authenticate(auth.API_TOKEN_PREFIX + "not-a-real-token")
        self.assertEqual(raised.exception.status_code, 401)

        created = self.create()
        credentials = HTTPAuthorizationCredentials(
            scheme="Bearer", credentials=created.token
        )
        with self.assertRaises(HTTPException) as guest:
            auth.get_guest_share(credentials, self.session)
        self.assertEqual(guest.exception.status_code, 401)

    def test_users_can_only_revoke_their_own_tokens(self):
        created = self.create()
        with self.assertRaises(HTTPException) as raised:
            main.revoke_api_token(created.id, user=self.other_user, session=self.session)
        self.assertEqual(raised.exception.status_code, 404)
        self.assertEqual(self.authenticate(created.token).id, self.user.id)

    def test_blank_names_are_rejected(self):
        with self.assertRaises(ValueError):
            ApiTokenCreate(name="   ")


if __name__ == "__main__":
    unittest.main()
