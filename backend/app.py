from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS
from config import Config
from routes.health import health_bp
from routes.assistant import bp as assistant_bp
from services.tts import MEDIA_DIR


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)
    CORS(app)

    # Register blueprints
    app.register_blueprint(health_bp, url_prefix="/api/v1")
    app.register_blueprint(assistant_bp)

    @app.get("/media/tts/<path:filename>")
    def tts_file(filename):
        return send_from_directory(MEDIA_DIR, filename)

    @app.errorhandler(404)
    def not_found(error):
        return jsonify({"error": {"code": "NOT_FOUND", "message": "Not found"}}), 404

    @app.errorhandler(500)
    def internal_error(error):
        return jsonify({"error": {"code": "INTERNAL_ERROR", "message": "Internal server error"}}), 500

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000, debug=True)
