"""
Dual-Camera Real Garment Virtual Try-On Web Application - Flask Backend
Serves index template, static files, garment catalog, snapshot saving, and server-assisted garment extraction.
"""

import os
import re
import base64
from datetime import datetime
import numpy as np
from flask import Flask, render_template, jsonify, request, send_from_directory
from generate_assets import create_garment_assets

app = Flask(__name__)

# Base directory paths
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(BASE_DIR, "static")
CLOTHES_DIR = os.path.join(STATIC_DIR, "clothes")
CAPTURES_DIR = os.path.join(BASE_DIR, "captures")

# Ensure required directories exist and sample assets are present
os.makedirs(CLOTHES_DIR, exist_ok=True)
os.makedirs(CAPTURES_DIR, exist_ok=True)

if len(os.listdir(CLOTHES_DIR)) < 6:
    create_garment_assets(CLOTHES_DIR)

# Demo Garments Catalog (Fallback Demo Assets)
DEMO_GARMENTS_CATALOG = [
    {
        "id": "tshirt_black",
        "name": "Black T-Shirt",
        "category": "T-Shirt",
        "filename": "tshirt_black.png",
        "scale_factor": 1.65,
        "collar_offset": 0.12
    },
    {
        "id": "tshirt_white",
        "name": "White T-Shirt",
        "category": "T-Shirt",
        "filename": "tshirt_white.png",
        "scale_factor": 1.65,
        "collar_offset": 0.12
    },
    {
        "id": "tshirt_red",
        "name": "Red T-Shirt",
        "category": "T-Shirt",
        "filename": "tshirt_red.png",
        "scale_factor": 1.65,
        "collar_offset": 0.12
    },
    {
        "id": "polo_blue",
        "name": "Blue Polo",
        "category": "Polo",
        "filename": "polo_blue.png",
        "scale_factor": 1.70,
        "collar_offset": 0.15
    },
    {
        "id": "shirt_white",
        "name": "White Shirt",
        "category": "Dress Shirt",
        "filename": "shirt_white.png",
        "scale_factor": 1.75,
        "collar_offset": 0.18
    },
    {
        "id": "hoodie_black",
        "name": "Black Hoodie",
        "category": "Hoodie",
        "filename": "hoodie_black.png",
        "scale_factor": 1.85,
        "collar_offset": 0.20
    }
]


@app.route("/")
def index():
    """Renders the main dual-camera real garment virtual try-on dashboard."""
    return render_template("index.html")


@app.route("/api/garments", methods=["GET"])
def get_demo_garments():
    """Returns fallback demo garments catalog."""
    return jsonify({
        "status": "success",
        "garments": DEMO_GARMENTS_CATALOG
    })


@app.route("/api/save_capture", methods=["POST"])
def save_capture():
    """Saves base64 screenshot captured from Customer Try-On canvas."""
    try:
        data = request.get_json()
        image_data = data.get("image")
        garment_name = data.get("garment", "real_garment_tryon")

        if not image_data:
            return jsonify({"status": "error", "message": "No image data provided"}), 400

        # Strip header if present
        image_data = re.sub('^data:image/.+;base64,', '', image_data)
        binary_data = base64.b64decode(image_data)

        # Timestamped filename
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        safe_garment_name = re.sub(r'[^a-zA-Z0-9_]', '_', garment_name.lower())
        filename = f"capture_{safe_garment_name}_{timestamp}.png"
        filepath = os.path.join(CAPTURES_DIR, filename)

        with open(filepath, "wb") as f:
            f.write(binary_data)

        return jsonify({
            "status": "success",
            "message": "Snapshot saved successfully!",
            "filename": filename,
            "path": f"/captures/{filename}"
        })
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500


@app.route("/api/process_garment_capture", methods=["POST"])
def process_garment_capture():
    """
    Optional server-side GrabCut / background removal refinement helper endpoint.
    Receives shopkeeper image frame and bounding box [x, y, w, h], returns transparent RGBA PNG.
    """
    try:
        data = request.get_json()
        image_data = data.get("image")
        bbox = data.get("bbox")  # dict: {x, y, w, h}

        if not image_data or not bbox:
            return jsonify({"status": "error", "message": "Missing image or bounding box"}), 400

        # Decode base64 frame
        image_bytes = base64.b64decode(re.sub('^data:image/.+;base64,', '', image_data))
        np_arr = np.frombuffer(image_bytes, np.uint8)
        
        # Import OpenCV for server refinement if installed
        try:
            import cv2
            img_bgr = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
            h, w = img_bgr.shape[:2]

            bx, by, bw, bh = int(bbox['x']), int(bbox['y']), int(bbox['w']), int(bbox['h'])
            bx = max(0, min(w - 1, bx))
            by = max(0, min(h - 1, by))
            bw = max(10, min(w - bx, bw))
            bh = max(10, min(h - by, bh))

            # Run OpenCV GrabCut algorithm inside selected bounding box
            mask = np.zeros(img_bgr.shape[:2], np.uint8)
            bgdModel = np.zeros((1, 65), np.float64)
            fgdModel = np.zeros((1, 65), np.float64)
            rect = (bx, by, bw, bh)

            cv2.grabCut(img_bgr, mask, rect, bgdModel, fgdModel, 3, cv2.GC_INIT_WITH_RECT)
            mask2 = np.where((mask == 2) | (mask == 0), 0, 1).astype('uint8')

            # Create 4-channel BGRA image
            b, g, r = cv2.split(img_bgr)
            alpha = (mask2 * 255).astype(np.uint8)
            res_bgra = cv2.merge([b, g, r, alpha])

            # Crop to garment bounding box
            garment_crop = res_bgra[by:by+bh, bx:bx+bw]

            # Encode RGBA crop back to base64
            _, buffer = cv2.imencode('.png', garment_crop)
            garment_b64 = base64.b64encode(buffer).decode('utf-8')

            return jsonify({
                "status": "success",
                "garment_png": f"data:image/png;base64,{garment_b64}"
            })
        except ImportError:
            # Fallback if server OpenCV is not present
            return jsonify({"status": "fallback", "message": "Server OpenCV not available; client-side canvas segmentation used."})

    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500


@app.route("/captures/<filename>")
def serve_capture(filename):
    """Serves captured virtual try-on images."""
    return send_from_directory(CAPTURES_DIR, filename)


if __name__ == "__main__":
    print("=" * 60)
    print("   REAL GARMENT CAPTURE & VIRTUAL TRY-ON SYSTEM")
    print("   Customer Camera (Camera 1) + Shopkeeper Camera (Camera 2)")
    print("=" * 60)
    print("Running web server at http://127.0.0.1:5000/")
    app.run(host="0.0.0.0", port=5000, debug=True)
