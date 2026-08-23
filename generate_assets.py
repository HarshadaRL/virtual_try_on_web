"""
Garment Asset Generator Utility
Generates 6 realistic, transparent PNG garment assets:
1. tshirt_black.png (Black Crew-Neck T-Shirt)
2. tshirt_white.png (White Crew-Neck T-Shirt)
3. tshirt_red.png   (Red Graphic T-Shirt)
4. polo_blue.png    (Blue Polo Shirt with Collar & Buttons)
5. shirt_white.png  (White Button-Down Dress Shirt)
6. hoodie_black.png (Black Pullover Hoodie with Hood & Strings)
"""

import os
from PIL import Image, ImageDraw, ImageFont


def create_garment_assets(output_dir: str):
    """
    Generates 6 distinct, high-resolution transparent PNG garments.
    """
    os.makedirs(output_dir, exist_ok=True)
    w, h = 600, 750

    garments = [
        {
            "filename": "tshirt_black.png",
            "title": "Black T-Shirt",
            "type": "tshirt",
            "base_color": (25, 28, 36),
            "accent_color": (50, 56, 70),
            "line_color": (80, 88, 105)
        },
        {
            "filename": "tshirt_white.png",
            "title": "White T-Shirt",
            "type": "tshirt",
            "base_color": (245, 247, 250),
            "accent_color": (220, 225, 235),
            "line_color": (180, 190, 205)
        },
        {
            "filename": "tshirt_red.png",
            "title": "Red T-Shirt",
            "type": "tshirt",
            "base_color": (211, 47, 47),
            "accent_color": (180, 30, 30),
            "line_color": (255, 120, 120)
        },
        {
            "filename": "polo_blue.png",
            "title": "Blue Polo",
            "type": "polo",
            "base_color": (21, 101, 192),
            "accent_color": (13, 71, 161),
            "line_color": (100, 180, 255)
        },
        {
            "filename": "shirt_white.png",
            "title": "White Shirt",
            "type": "shirt",
            "base_color": (240, 244, 248),
            "accent_color": (215, 225, 235),
            "line_color": (160, 175, 195)
        },
        {
            "filename": "hoodie_black.png",
            "title": "Black Hoodie",
            "type": "hoodie",
            "base_color": (33, 37, 41),
            "accent_color": (52, 58, 64),
            "line_color": (108, 117, 125)
        }
    ]

    for item in garments:
        filepath = os.path.join(output_dir, item["filename"])
        
        img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        draw = ImageDraw.Draw(img)

        base_c = item["base_color"]
        acc_c = item["accent_color"]
        line_c = item["line_color"]
        gtype = item["type"]

        # Coordinates for shoulders, sleeves, torso
        neck_left = (230, 70)
        neck_right = (370, 70)
        neck_bottom = (300, 130)

        left_shoulder = (110, 120)
        right_shoulder = (490, 120)

        if gtype == "hoodie" or gtype == "shirt":
            # Long sleeves
            left_sleeve_end = (20, 480)
            left_armpit = (140, 320)
            right_sleeve_end = (580, 480)
            right_armpit = (460, 320)
        else:
            # Short sleeves
            left_sleeve_end = (30, 270)
            left_armpit = (140, 310)
            right_sleeve_end = (570, 270)
            right_armpit = (460, 310)

        left_bottom = (150, 710)
        right_bottom = (450, 710)

        # Draw main garment silhouette
        garment_poly = [
            neck_right, right_shoulder, right_sleeve_end, right_armpit,
            right_bottom, left_bottom, left_armpit, left_sleeve_end,
            left_shoulder, neck_left
        ]
        draw.polygon(garment_poly, fill=base_c + (255,))

        # Cutout neckline
        if gtype == "polo":
            # Folded collar & button placket
            collar_poly = [neck_left, (250, 130), (300, 170), (350, 130), neck_right, (300, 90)]
            draw.polygon(collar_poly, fill=acc_c + (255,))
            # Placket strip
            draw.rectangle([285, 150, 315, 310], fill=acc_c + (255,), outline=line_c + (200,), width=2)
            # Buttons
            draw.ellipse([295, 175, 305, 185], fill=(240, 240, 240, 255))
            draw.ellipse([295, 215, 305, 225], fill=(240, 240, 240, 255))
            draw.ellipse([295, 255, 305, 265], fill=(240, 240, 240, 255))
        elif gtype == "shirt":
            # Formal dress shirt collar & button front strip
            collar_left = [neck_left, (240, 160), (295, 185), (280, 95)]
            collar_right = [neck_right, (360, 160), (305, 185), (320, 95)]
            draw.polygon(collar_left, fill=acc_c + (255,))
            draw.polygon(collar_right, fill=acc_c + (255,))
            # Center button strip
            draw.rectangle([288, 185, 312, 700], fill=acc_c + (255,), outline=line_c + (200,), width=2)
            for y_btn in range(220, 680, 70):
                draw.ellipse([295, y_btn, 305, y_btn + 10], fill=(255, 255, 255, 255), outline=(150, 150, 150, 255))
            # Left chest pocket
            draw.rectangle([180, 260, 250, 340], outline=line_c + (220,), width=2)
        elif gtype == "hoodie":
            # Hood arch above shoulders
            hood_poly = [(220, 80), (300, 10), (380, 80), (350, 130), (300, 150), (250, 130)]
            draw.polygon(hood_poly, fill=acc_c + (255,))
            draw.ellipse([240, 40, 360, 130], fill=(0, 0, 0, 0))  # Hood inner opening
            # Drawstrings
            draw.line([(270, 130), (265, 260)], fill=(230, 230, 230, 255), width=4)
            draw.line([(330, 130), (335, 260)], fill=(230, 230, 230, 255), width=4)
            draw.ellipse([262, 258, 268, 266], fill=(180, 180, 180, 255))
            draw.ellipse([332, 258, 338, 266], fill=(180, 180, 180, 255))
            # Kangaroo pocket
            draw.polygon([(190, 520), (410, 520), (440, 650), (160, 650)], fill=acc_c + (255,), outline=line_c + (200,), width=2)
        else:
            # Standard Crew Neck T-Shirt
            collar_curve = [neck_left, (260, 120), neck_bottom, (340, 120), neck_right]
            draw.polygon(collar_curve, fill=(0, 0, 0, 0))
            draw.line([neck_left, (260, 120), neck_bottom, (340, 120), neck_right], fill=line_c + (220,), width=5)

        # Sleeve Seams & Hemlines
        draw.line([left_shoulder, left_armpit], fill=acc_c + (180,), width=3)
        draw.line([right_shoulder, right_armpit], fill=acc_c + (180,), width=3)
        draw.line([left_bottom, right_bottom], fill=line_c + (180,), width=4)

        # Save transparent PNG
        img.save(filepath, "PNG")
        print(f"Generated asset: {filepath}")


if __name__ == "__main__":
    import sys
    target = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "static", "clothes")
    create_garment_assets(target)
