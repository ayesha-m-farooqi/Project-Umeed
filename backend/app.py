import os

from httpcore import URL

from flask import Flask, jsonify, send_from_directory 
from flask_cors import CORS

from config import Config
from routes.health import health_bp
from routes.users import users_bp
from routes.contacts import contacts_bp
from routes.hospitals import hospitals_bp
from routes.alerts import alerts_bp
from routes.courses import courses_bp


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)
    CORS(app)

    app.register_blueprint(health_bp, url_prefix="/api/v1")
    app.register_blueprint(users_bp, url_prefix="/api/v1")
    app.register_blueprint(contacts_bp, url_prefix="/api/v1")
    app.register_blueprint(hospitals_bp, url_prefix="/api/v1")
    app.register_blueprint(alerts_bp, url_prefix="/api/v1")
    app.register_blueprint(courses_bp, url_prefix="/api/v1")

    # Every error uses the shape from the API contract
    @app.errorhandler(404)
    def not_found(e):
        return jsonify({"error": {"code": "NOT_FOUND", "message": "Route not found"}}), 404

    @app.errorhandler(500)
    def server_error(e):
        return jsonify({"error": {"code": "SERVER_ERROR", "message": "Something went wrong"}}), 500

    os.makedirs(Config.TTS_DIR, exist_ok=True)
    @app.get("/media/tts/<path:filename>")
    def serve_tts(filename):
        return send_from_directory(Config.TTS_DIR, filename)
    @app.get("/")
    def index():
        return jsonify({"name": "Project Umeed API", "status": "ok", "health": "/api/v1/health"})

    return app

app = create_app()

if __name__ == "__main__":
    app.run(port=8000, debug=app.config["DEBUG"])