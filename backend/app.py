import os

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from postgrest import APIError
from supabase import Client, create_client

load_dotenv()

app = Flask(__name__)

supabase_url = os.environ.get("SUPABASE_URL")
supabase_key = os.environ.get("SUPABASE_PUBLISHABLE_KEY")
if not supabase_url or not supabase_key:
    raise RuntimeError("Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in the environment.")

supabase: Client = create_client(supabase_url, supabase_key)


@app.after_request
def add_cors_headers(response):
    """Allow browser clients from any origin to call this API."""
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return response


@app.get("/")
def index():
    return jsonify({"message": "Campus Connect API", "endpoints": [
        "/api/events", "/api/events/<id>", "/api/registrations",
        "/api/me/registrations?user_id=<uuid>",
        "/api/events/<id>/registrations",
    ]})


@app.get("/api/events")
def list_events():
    try:
        result = supabase.table("events").select("*").execute()
        return jsonify(result.data), 200
    except APIError as error:
        return jsonify({"error": error.message}), 500


@app.get("/api/events/<event_id>")
def get_event(event_id):
    try:
        result = supabase.table("events").select("*").eq("id", event_id).execute()
        if not result.data:
            return jsonify({"error": "Event not found"}), 404
        return jsonify(result.data[0]), 200
    except APIError as error:
        return jsonify({"error": error.message}), 500


@app.post("/api/registrations")
def create_registration():
    payload = request.get_json(silent=True) or {}
    user_id = payload.get("user_id")
    event_id = payload.get("event_id")
    if not user_id or not event_id:
        return jsonify({"error": "user_id and event_id are required"}), 400

    try:
        event_result = supabase.table("events").select("id, capacity, status").eq("id", event_id).execute()
        if not event_result.data:
            return jsonify({"error": "Event not found"}), 404

        existing = (supabase.table("registrations").select("id")
                    .eq("user_id", user_id).eq("event_id", event_id).execute())
        if existing.data:
            return jsonify({"error": "User is already registered for this event"}), 409

        event = event_result.data[0]
        registrations = supabase.table("registrations").select("id").eq("event_id", event_id).execute()
        if event.get("capacity") is not None and len(registrations.data) >= event["capacity"]:
            return jsonify({"error": "Event is at capacity"}), 409

        created = (supabase.table("registrations")
                   .insert({"user_id": user_id, "event_id": event_id}).execute())
        return jsonify(created.data[0] if created.data else {}), 201
    except APIError as error:
        # A unique constraint also protects against two simultaneous duplicate requests.
        if "duplicate" in error.message.lower() or "unique" in error.message.lower():
            return jsonify({"error": "User is already registered for this event"}), 409
        return jsonify({"error": error.message}), 500


@app.get("/api/me/registrations")
def list_user_registrations():
    user_id = request.args.get("user_id")
    if not user_id:
        return jsonify({"error": "user_id query parameter is required"}), 400
    try:
        result = (supabase.table("registrations").select("*, events(*)")
                  .eq("user_id", user_id).execute())
        return jsonify(result.data), 200
    except APIError as error:
        return jsonify({"error": error.message}), 500


@app.get("/api/events/<event_id>/registrations")
def list_event_registrations(event_id):
    try:
        event = supabase.table("events").select("id").eq("id", event_id).execute()
        if not event.data:
            return jsonify({"error": "Event not found"}), 404
        result = (supabase.table("registrations").select("*, users(id, email, role)")
                  .eq("event_id", event_id).execute())
        return jsonify(result.data), 200
    except APIError as error:
        return jsonify({"error": error.message}), 500


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "5000")), debug=False)
