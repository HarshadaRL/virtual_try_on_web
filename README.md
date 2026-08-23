# Real Garment Capture & Virtual Try-On System

A real-time, browser-based **Real Garment Virtual Try-On System** featuring a **Dual-Camera Architecture**:

1. **Camera 1 — Customer Camera**: Tracks customer body pose landmarks using MediaPipe Pose Web SDK and dynamically scales, rotates, translates, and fits the actual captured garment onto their body frame in real time with body arm occlusion rendering.
2. **Camera 2 — Shopkeeper / Mannequin Camera**: Captures physical clothing items shown by a shopkeeper (or on a mannequin), extracts the garment texture, color, pattern, sleeves, and collar, removes the background, and sets the extracted item as the **Primary Authoritative Garment**.

---

## Core Concept & Dual-Camera Workflow

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ SHOPKEEPER / MANNEQUIN CAMERA (Camera 2)                                    │
│  - Shopkeeper shows physical garment / mannequin to Camera 2                 │
│  - User clicks [CAPTURE GARMENT]                                             │
│       │                                                                     │
│       ▼                                                                     │
│  Browser-Side Garment Extraction & Background Removal                       │
│  - Interactive bounding box selection box                                   │
│  - Color-distance thresholding isolates actual texture, pattern & collar     │
│  - Creates transparent RGBA mask                                             │
│       │                                                                     │
│       ▼                                                                     │
│  Extracted Garment Preview Window                                           │
│  - Shows isolated garment with transparency checkerboard background          │
│  - User clicks [APPLY TO CUSTOMER]                                          │
└─────────────────────────────────────────────────────────────────────────────┘
                                       │
                                       ▼ (Sets Authoritative Garment)
┌─────────────────────────────────────────────────────────────────────────────┐
│ CUSTOMER CAMERA (Camera 1)                                                  │
│  - MediaPipe Pose tracks Shoulders (#11, #12), Hips (#23, #24), Arms        │
│  - Calculates Shoulder Width, Mid-Shoulder Collar Center, Shoulder Tilt      │
│       │                                                                     │
│       ▼                                                                     │
│  HTML5 Canvas Compositing Engine                                            │
│  - Fits ACTUAL captured garment onto customer frame (60 FPS)                 │
│  - Applies Arm Layer Occlusion (customer arms render over garment)           │
│  - Customer sees themselves wearing the EXACT garment shown to Camera 2      │
└─────────────────────────────────────────────────────────────────────────────┘
```

> **Primary Authoritative Garment Source**: The physical garment shown to Camera 2 is captured and extracted. Generic predefined T-shirts are located inside a collapsible drawer only as offline demo fallbacks.

---

## Mathematical Formulation for Garment Fitting

### 1. MediaPipe Coordinate Normalization
MediaPipe returns normalized coordinates $(x, y) \in [0.0, 1.0]$. Frame coordinates are mirrored horizontally for natural mirror behavior:
$$X_{\text{px}} = (1.0 - x_{\text{landmark}}) \times \text{canvas.width}$$
$$Y_{\text{px}} = y_{\text{landmark}} \times \text{canvas.height}$$

Key Landmarks Tracked:
- Left Shoulder (#11)
- Right Shoulder (#12)
- Left Hip (#23)
- Right Hip (#24)
- Left/Right Elbows (#13, #14) & Wrists (#15, #16)

### 2. Shoulder Width & Mid-Shoulder Collar Anchor
$$W_{\text{shoulder}} = \sqrt{(X_{R_s} - X_{L_s})^2 + (Y_{R_s} - Y_{L_s})^2}$$
$$P_{\text{mid}} = \left( \frac{X_{L_s} + X_{R_s}}{2}, \frac{Y_{L_s} + Y_{R_s}}{2} \right)$$

### 3. Aspect Ratio Preserved Sizing
$$W_{\text{garment}} = W_{\text{shoulder}} \times S_{\text{scale\_factor}} \quad (S_{\text{scale\_factor}} \approx 1.65)$$
$$H_{\text{garment}} = W_{\text{garment}} \times \left( \frac{\text{Extracted Garment Image Height}}{\text{Extracted Garment Image Width}} \right)$$

### 4. Collar Placement & Affine Rotation
Collar Anchor Y:
$$Y_{\text{collar}} = P_{\text{mid}, y} - (H_{\text{garment}} \times 0.12)$$

Shoulder Tilt Angle:
$$\theta = \arctan2(Y_{R_s} - Y_{L_s}, X_{R_s} - X_{L_s})$$

Canvas Transformation:
```javascript
ctx.save();
ctx.translate(midShoulderX, collarY);
ctx.rotate(tiltAngle);
ctx.drawImage(extractedGarmentImg, -garmentWidth / 2, 0, garmentWidth, garmentHeight);
ctx.restore();
```

---

## Project Structure

```text
virtual_try_on_web/
├── app.py                    # Flask server serving web dashboard & API endpoints
├── requirements.txt           # Python dependencies (Flask, Pillow, numpy)
├── generate_assets.py        # Demo transparent PNG asset generator
├── README.md                  # Detailed documentation & mathematical breakdown
│
├── templates/
│   └── index.html            # Two-panel dual-camera HTML dashboard
│
├── static/
│   ├── css/
│   │   └── style.css          # Glassmorphism UI & checkerboard preview styling
│   ├── js/
│   │   └── app.js             # Real garment extraction, MediaPipe pose & canvas engine
│   └── clothes/               # Predefined demo assets (fallback drawer)
│
└── captures/                  # Saved try-on snapshot photos directory
```

---

## Installation & Setup

### 1. Open Terminal & Navigate to Project
```powershell
cd C:\Users\ADMIN\.gemini\antigravity\scratch\virtual_try_on_web
```

### 2. Create & Activate Virtual Environment
- **PowerShell**:
  ```powershell
  python -m venv venv
  .\venv\Scripts\Activate.ps1
  ```
- **CMD**:
  ```cmd
  python -m venv venv
  venv\Scripts\activate.bat
  ```

### 3. Install Dependencies
```bash
pip install -r requirements.txt
```

---

## Running the Web Application

Start the Flask application:

```bash
python app.py
```

Open your browser and navigate to:
```text
http://127.0.0.1:5000/
```

---

## Testing Guide for Real Garment Capture

1. **Grant Camera Access**: Allow browser camera permissions when prompted.
2. **Start Camera 2 (Shopkeeper Camera)**: Click `Start Shopkeeper Cam` on the right panel.
3. **Show Physical Garment**: Hold up a physical shirt/jacket or position a mannequin in front of Camera 2.
4. **Capture Garment**: Click `[CAPTURE GARMENT]`. The system extracts the garment, removes the background, and displays it in the **Captured Garment Preview** box.
5. **Adjust Selection (Optional)**: Click `[ADJUST SELECTION]` and drag a box directly on Camera 2 to refine the garment selection area if needed.
6. **Apply to Customer**: Click `[APPLY TO CUSTOMER]`.
7. **Start Camera 1 (Customer Camera)**: Click `Start Customer Cam` on the left panel. Stand in view of Camera 1.
8. **Verify Dynamic Fitting**:
   - The EXACT garment captured from Camera 2 appears fitted on your body.
   - Move left/right, lean closer/further, or tilt your shoulders — the garment follows, scales, and rotates dynamically.
   - Cross your arms over your chest — the Arm Occlusion layer keeps your arms visible in front of the garment.
9. **Capture Snapshot**: Click `Capture Snapshot` to save your try-on photo into the `captures/` folder.

---

## Known Limitations & Future AI Roadmap

### Version 1 Limitations
- **Background Removal**: Uses color-distance and edge thresholding. Extreme background clutter with colors matching the garment may leave minor background artifacts.
- **2D Rigid Affine Transformation**: Garments scale, translate, and rotate in 2D, but do not non-rigidly deform around 3D body contours when turning 90 degrees sideways.

### Future Architecture Roadmap
The codebase is structured to easily integrate next-generation AI models:
1. **Segment Anything Model (SAM / SAM2)**: Deep learning instance segmentation for automatic zero-shot background removal of arbitrary garments.
2. **Thin Plate Spline (TPS) Warping**: Non-rigid mesh deformation mapping key garment anchor points (neckline, shoulders, waist) to body pose points.
3. **DensePose & 3D Body Mesh**: Surface coordinate mapping to wrap cloth textures accurately around 3D human body meshes.
4. **Pose-Guided Diffusion VTO**: Deep generative Virtual Try-On models (VITON-HD / TryOnDiffusion) for photorealistic lighting and fabric fold synthesis.
