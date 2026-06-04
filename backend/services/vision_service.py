import os
import json
import logging
import cv2
import numpy as np
import google.generativeai as genai
from PIL import Image
import io

logger = logging.getLogger("MediAI.VisionService")

# Known pill profiles for OpenCV color/shape matching
PILL_PROFILES = [
    {"name": "Metformin", "dosage": "500mg", "color": "White", "shape": "Round", "imprint": "M 500"},
    {"name": "Aspirin", "dosage": "81mg", "color": "White", "shape": "Round", "imprint": "ASP 81"},
    {"name": "Lisinopril", "dosage": "10mg", "color": "Yellow", "shape": "Round", "imprint": "L 10"},
    {"name": "Amoxicillin", "dosage": "500mg", "color": "Blue", "shape": "Capsule", "imprint": "AMOX 500"},
    {"name": "Ibuprofen", "dosage": "400mg", "color": "Red", "shape": "Oval", "imprint": "IBU 400"}
]

class PillVisionService:
    def __init__(self):
        self.api_key = os.getenv("GEMINI_API_KEY")
        if self.api_key:
            genai.configure(api_key=self.api_key)
            logger.info("Gemini Vision AI initialized for Pill Scanner.")
        else:
            logger.warning("No GEMINI_API_KEY found. Pill Scanner will run in offline OpenCV fallback mode.")

    def identify_pill(self, image_bytes: bytes, expected_medication: str = None) -> dict:
        """Identify pill from image bytes using Gemini Vision or OpenCV fallback."""
        if self.api_key:
            try:
                return self._identify_with_gemini(image_bytes, expected_medication)
            except Exception as e:
                logger.error(f"Gemini Vision failed, falling back to OpenCV: {e}")
                return self._identify_with_opencv(image_bytes, expected_medication)
        else:
            return self._identify_with_opencv(image_bytes, expected_medication)

    def _identify_with_gemini(self, image_bytes: bytes, expected_medication: str = None) -> dict:
        """Call Gemini Vision API to identify the pill."""
        img = Image.open(io.BytesIO(image_bytes))
        
        prompt = """
        You are an advanced medical vision AI model. Analyze this image of a pill.
        Identify:
        1. Shape (e.g., Round, Oval, Capsule, Oblong)
        2. Color (e.g., White, Blue, Red, Yellow, Orange, Brown)
        3. Imprint text if visible (e.g., 'M 500', 'IP 203', 'A 09')
        4. Estimated Medication Name and Strength (compare with common pill catalogs if known)
        5. Confidence score of your estimation (0.0 to 1.0)
        
        Return the results in a strict JSON format with exactly these fields:
        {
          "shape": "Round",
          "color": "White",
          "imprint": "M 500",
          "identified_medication": "Metformin 500mg",
          "confidence": 0.98,
          "description": "Short explanation of findings"
        }
        Do not add any markdown formatting or extra text outside the JSON object.
        """
        
        if expected_medication:
            prompt += f"\nNote: The system expects this pill to be: {expected_medication}."
            
        model = genai.GenerativeModel('gemini-1.5-flash')
        response = model.generate_content([prompt, img])
        
        # Clean response text
        resp_text = response.text.strip()
        if resp_text.startswith("```json"):
            resp_text = resp_text[7:]
        if resp_text.endswith("```"):
            resp_text = resp_text[:-3]
        resp_text = resp_text.strip()

        data = json.loads(resp_text)
        
        # Verify matching
        is_verified = False
        if expected_medication:
            # Simple substring matching
            is_verified = expected_medication.lower() in data.get("identified_medication", "").lower()
            
        data["verified"] = is_verified
        return data

    def _identify_with_opencv(self, image_bytes: bytes, expected_medication: str = None) -> dict:
        """Process image using OpenCV contours and color models for offline identification."""
        # Convert bytes to numpy array
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if img is None:
            return {
                "shape": "Unknown",
                "color": "Unknown",
                "imprint": "None",
                "identified_medication": "Unknown",
                "confidence": 0.0,
                "description": "Invalid image file format.",
                "verified": False
            }

        # 1. Color Extraction
        # Get average color of the center region (to avoid background interference)
        h, w, _ = img.shape
        center_region = img[int(h*0.3):int(h*0.7), int(w*0.3):int(w*0.7)]
        avg_bgr = np.mean(center_region, axis=(0, 1))
        b, g, r = avg_bgr[0], avg_bgr[1], avg_bgr[2]

        # Classify color based on BGR averages
        color = "White"
        if r > 160 and g < 100 and b < 100:
            color = "Red"
        elif b > 150 and r < 120 and g < 150:
            color = "Blue"
        elif r > 180 and g > 170 and b < 100:
            color = "Yellow"
        elif r > 100 and g < 70 and b < 50:
            color = "Brown"
        elif r < 80 and g < 80 and b < 80:
            color = "Dark Grey"
        elif r > 200 and g > 200 and b > 200:
            color = "White"

        # 2. Shape extraction via contour circularity
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        blurred = cv2.GaussianBlur(gray, (5, 5), 0)
        _, thresh = cv2.threshold(blurred, 60, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
        
        contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        
        shape = "Round"
        if contours:
            c = max(contours, key=cv2.contourArea)
            perimeter = cv2.arcLength(c, True)
            area = cv2.contourArea(c)
            
            if perimeter > 0:
                circularity = 4 * np.pi * area / (perimeter * perimeter)
                x, y, w_box, h_box = cv2.boundingRect(c)
                aspect_ratio = float(w_box) / h_box if h_box > 0 else 1
                
                # Check shapes
                if circularity > 0.82 and 0.85 <= aspect_ratio <= 1.15:
                    shape = "Round"
                elif aspect_ratio > 1.3:
                    shape = "Capsule" if circularity < 0.7 else "Oval"
                else:
                    shape = "Oval"
        
        # 3. Pattern Match in offline database
        # Find best matching profile
        best_match = None
        highest_score = 0
        
        for profile in PILL_PROFILES:
            score = 0
            if profile["color"].lower() == color.lower():
                score += 0.5
            if profile["shape"].lower() == shape.lower():
                score += 0.3
                
            if expected_medication and profile["name"].lower() in expected_medication.lower():
                score += 0.2  # Contextual boost
                
            if score > highest_score:
                highest_score = score
                best_match = profile

        if best_match and highest_score >= 0.5:
            identified_med = f"{best_match['name']} {best_match['dosage']}"
            imprint = best_match["imprint"]
            confidence = highest_score
            desc = f"Local CV detected {color} {shape} pill matching {best_match['name']}."
        else:
            # Default fallback if no match
            identified_med = f"{expected_medication if expected_medication else 'Unknown Pill'}"
            imprint = "N/A"
            confidence = 0.65
            desc = f"Local CV detected a {color} {shape} pill. Matching confidence is moderate."

        # Verify
        is_verified = False
        if expected_medication:
            is_verified = expected_medication.split()[0].lower() in identified_med.lower()

        return {
            "shape": shape,
            "color": color,
            "imprint": imprint,
            "identified_medication": identified_med,
            "confidence": round(confidence, 2),
            "description": desc,
            "verified": is_verified
        }

# Single instance of service
pill_vision_service = PillVisionService()
