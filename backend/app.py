from flask import Flask, jsonify
from flask_cors import CORS
from config import Config
from routes.health import health_bp

def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)
    CORS(app)

    # Register blueprints
    app.register_blueprint(health_bp, url_prefix="/api/v1")

    @app.errorhandler(404)
    def not_found(error):
        return jsonify({"error": "Not found"}), 404
    @app.errorhandler(500)
    def internal_error(error):
        return jsonify({"error": "Internal server error"}), 500

    return app

app = create_app()

if __name__ == "__main__":
    app.run(port= 8000, debug=app.config["DEBUG"])
