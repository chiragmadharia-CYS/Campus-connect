# Campus Connect API

Flask API backed by Supabase.

## Deploy to Render

Create a **Blueprint** using this folder as the repository root, or create a Python web service with:

- Build command: `pip install -r requirements.txt`
- Start command: `gunicorn app:app --bind 0.0.0.0:$PORT`

Set these environment variables in the Render service settings:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

The included `render.yaml` defines these values as required settings and does not store credentials. The local `.env` file is excluded by `.gitignore`; do not upload it or put its values in source control.

## Run locally

Install dependencies with `pip install -r requirements.txt`, copy `.env.example` to `.env`, fill in the Supabase values, then run `python app.py`.

## Routes

- `GET /api/events`
- `GET /api/events/<event_id>`
- `POST /api/registrations`
- `GET /api/me/registrations?user_id=<uuid>`
- `GET /api/events/<event_id>/registrations`
