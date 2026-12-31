# Mergington High School Activities API

A super simple FastAPI application that allows students to view and sign up for extracurricular activities.

## Features

- View all available extracurricular activities
- Teacher login for signing up and unregistering students

## Getting Started

1. Install the dependencies:

   ```
   pip install fastapi uvicorn
   ```

2. Configure teacher login before starting the application:

   - Set `SESSION_SECRET` to a random value of at least 32 characters. Generate one with `python -c "import secrets; print(secrets.token_urlsafe(32))"`.
   - Create `src/teachers.json` with the format shown in `src/teachers.example.json`. The local credentials file is ignored by Git.
   - Add a teacher by running this script from the repository root. It prompts for the password without echoing it and writes only its salted hash:

     ```sh
     python - <<'PY'
     import getpass
     import hashlib
     import json
     import secrets
     from pathlib import Path

     path = Path("src/teachers.json")
     try:
         data = json.loads(path.read_text(encoding="utf-8"))
     except FileNotFoundError:
         data = {"teachers": {}}
     username = input("Teacher username: ").strip()
     password = getpass.getpass("Teacher password: ")
     if not username or not password:
         raise SystemExit("Username and password must not be empty.")
     salt = secrets.token_bytes(16)
     password_hash = hashlib.pbkdf2_hmac(
         "sha256", password.encode(), salt, 600_000
     ).hex()
     data["teachers"][username] = {
         "salt": salt.hex(),
         "password_hash": password_hash,
     }
     path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
     print(f"Saved teacher credentials to {path}.")
     PY
     ```

   - For an HTTPS deployment, set `COOKIE_SECURE=true`; leave it unset for local HTTP development.

   Keep the session secret and teacher credentials private. Do not commit `src/teachers.json`.

3. Run the application:

   ```
   python app.py
   ```

4. Open your browser and go to:
   - API documentation: http://localhost:8000/docs
   - Alternative documentation: http://localhost:8000/redoc

## API Endpoints

| Method | Endpoint                                                          | Description                                                          |
| ------ | ----------------------------------------------------------------- | -------------------------------------------------------------------- |
| GET    | `/activities`                                                        | Get all activities and participant lists                          |
| GET    | `/auth/status`                                                       | Check whether the current browser is logged in as a teacher        |
| POST   | `/auth/login`                                                         | Log in with a teacher username and password                        |
| POST   | `/auth/logout`                                                        | Log out the current teacher                                       |
| POST   | `/activities/{activity_name}/signup?email=student@mergington.edu`    | Sign up a student (teacher login required)                        |
| DELETE | `/activities/{activity_name}/unregister?email=student@mergington.edu` | Unregister a student (teacher login required)                     |

## Data Model

The application uses a simple data model with meaningful identifiers:

1. **Activities** - Uses activity name as identifier:

   - Description
   - Schedule
   - Maximum number of participants allowed
   - List of student emails who are signed up

2. **Students** - Uses email as identifier:
   - Name
   - Grade level

All data is stored in memory, which means data will be reset when the server restarts.
