import hashlib
import json
import os
import tempfile
import unittest
from http.cookies import SimpleCookie
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException
from starlette.requests import Request
from starlette.responses import Response

from src import app


class TeacherAuthorizationTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.credentials_file = Path(self.temp_dir.name) / "teachers.json"
        self.password = "test-teacher-password"
        self.salt = b"test-teacher-salt"
        password_hash = hashlib.pbkdf2_hmac(
            "sha256", self.password.encode(), self.salt, app.PASSWORD_HASH_ITERATIONS
        )
        self.credentials_file.write_text(
            json.dumps({
                "teachers": {
                    "teacher": {
                        "salt": self.salt.hex(),
                        "password_hash": password_hash.hex(),
                    }
                }
            }),
            encoding="utf-8",
        )
        self.credentials_patch = patch.object(
            app, "TEACHERS_FILE", self.credentials_file
        )
        self.credentials_patch.start()
        self.environment_patch = patch.dict(
            os.environ, {"SESSION_SECRET": "test-secret-with-more-than-32-characters"}
        )
        self.environment_patch.start()

    def tearDown(self):
        self.environment_patch.stop()
        self.credentials_patch.stop()
        self.temp_dir.cleanup()

    @staticmethod
    def request_with_cookie(cookie=""):
        headers = (
            [(b"cookie", f"{app.SESSION_COOKIE_NAME}={cookie}".encode())]
            if cookie
            else []
        )
        return Request({
            "type": "http",
            "method": "POST",
            "path": "/",
            "headers": headers,
        })

    def test_guest_cannot_signup_or_unregister(self):
        email = "authorization-test@mergington.edu"
        original_participants = list(app.activities["Chess Club"]["participants"])

        with self.assertRaises(HTTPException) as signup_error:
            app.signup_for_activity("Chess Club", email, self.request_with_cookie())
        with self.assertRaises(HTTPException) as unregister_error:
            app.unregister_from_activity(
                "Chess Club", original_participants[0], self.request_with_cookie()
            )

        self.assertEqual(signup_error.exception.status_code, 401)
        self.assertEqual(unregister_error.exception.status_code, 401)
        self.assertEqual(app.activities["Chess Club"]["participants"], original_participants)

    def test_teacher_login_allows_registration_management(self):
        response = Response()
        app.login(
            app.LoginRequest(username="teacher", password=self.password), response
        )
        cookie = SimpleCookie(response.headers["set-cookie"])
        self.assertEqual(cookie[app.SESSION_COOKIE_NAME]["httponly"], True)
        self.assertEqual(cookie[app.SESSION_COOKIE_NAME]["samesite"], "strict")
        request = self.request_with_cookie(cookie[app.SESSION_COOKIE_NAME].value)

        email = "authorization-test@mergington.edu"
        app.signup_for_activity("Chess Club", email, request)
        self.assertIn(email, app.activities["Chess Club"]["participants"])
        app.unregister_from_activity("Chess Club", email, request)
        self.assertNotIn(email, app.activities["Chess Club"]["participants"])

    def test_invalid_password_and_tampered_session_are_rejected(self):
        with self.assertRaises(HTTPException) as login_error:
            app.login(
                app.LoginRequest(username="teacher", password="incorrect"), Response()
            )
        self.assertEqual(login_error.exception.status_code, 401)

        response = Response()
        app.login(
            app.LoginRequest(username="teacher", password=self.password), response
        )
        cookie = SimpleCookie(response.headers["set-cookie"])[
            app.SESSION_COOKIE_NAME
        ].value
        tampered_cookie = cookie[:-1] + ("a" if cookie[-1] != "a" else "b")
        self.assertIsNone(app.authenticated_teacher(self.request_with_cookie(tampered_cookie)))


if __name__ == "__main__":
    unittest.main()
