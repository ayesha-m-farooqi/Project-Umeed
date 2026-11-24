from flask import Flask, jsonify
from flask_cors import CORS

from config import Config
from routes.health import health_bp
from routes.users import users_bp
from routes.contacts import contacts_bp
from routes.hospitals import hospitals_bp


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)
    CORS(app)

    app.register_blueprint(health_bp, url_prefix="/api/v1")
    app.register_blueprint(users_bp, url_prefix="/api/v1")
    app.register_blueprint(contacts_bp, url_prefix="/api/v1")
    app.register_blueprint(hospitals_bp, url_prefix="/api/v1")
    # Every error uses the shape from the API contract
    @app.errorhandler(404)
    def not_found(e):
        return jsonify({"error": {"code": "NOT_FOUND", "message": "Route not found"}}), 404

    @app.errorhandler(500)
    def server_error(e):
        return jsonify({"error": {"code": "SERVER_ERROR", "message": "Something went wrong"}}), 500

    return app

app = create_app()

if __name__ == "__main__":
    app.run(port=8000, debug=app.config["DEBUG"])