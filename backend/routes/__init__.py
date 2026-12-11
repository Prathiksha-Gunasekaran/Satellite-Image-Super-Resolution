from .auth_routes import auth_bp
from .dashboard_routes import dashboard_bp
from .image_routes import image_bp

ALL_BLUEPRINTS = (auth_bp, dashboard_bp, image_bp)
