import os
import pickle
import logging
from sklearn.ensemble import RandomForestClassifier
import pandas as pd
from backend.data.synthetic_data import generate_ml_training_data

logger = logging.getLogger("MediAI.AdherenceService")
MODEL_PATH = os.path.join(os.path.dirname(__file__), "adherence_model.pkl")

class AdherencePredictor:
    def __init__(self):
        self.model = None
        self._initialize_model()

    def _initialize_model(self):
        """Train or load the RandomForest adherence model."""
        if os.path.exists(MODEL_PATH):
            try:
                logger.info("Loading existing adherence model...")
                with open(MODEL_PATH, "rb") as f:
                    self.model = pickle.load(f)
                return
            except Exception as e:
                logger.warning(f"Error loading model, retraining: {e}")

        # Train model
        logger.info("Training new adherence prediction model...")
        df = generate_ml_training_data()
        
        # Split features and target
        X = df.drop(columns=["will_miss"])
        y = df["will_miss"]
        
        # Fit RandomForest
        rf = RandomForestClassifier(n_estimators=100, max_depth=6, random_state=42)
        rf.fit(X, y)
        
        self.model = rf
        
        # Save model
        try:
            with open(MODEL_PATH, "wb") as f:
                pickle.dump(self.model, f)
            logger.info("Adherence model trained and saved successfully!")
        except Exception as e:
            logger.error(f"Failed to save trained model: {e}")

    def predict(self, age: int, num_medications: int, historical_adherence: float, 
                missed_doses_last_month: int, intake_time_of_day: int, daily_routine_index: float) -> dict:
        """
        Predict compliance risk.
        intake_time_of_day: 0=Morning, 1=Afternoon, 2=Evening, 3=Night
        """
        if self.model is None:
            self._initialize_model()
            
        # Create single input dataframe
        input_data = pd.DataFrame([{
            "age": age,
            "num_medications": num_medications,
            "historical_adherence": historical_adherence,
            "missed_doses_last_month": missed_doses_last_month,
            "intake_time_of_day": intake_time_of_day,
            "daily_routine_index": daily_routine_index
        }])
        
        # Predict probability of missing the dose (class 1)
        try:
            probabilities = self.model.predict_proba(input_data)[0]
            prob_miss = float(probabilities[1])
        except Exception as e:
            logger.error(f"Inference error: {e}. Using fallback formula.")
            # Fallback mathematical rule
            prob_miss = (1.0 - historical_adherence) + (0.1 if intake_time_of_day >= 2 else 0)
            prob_miss = max(0.01, min(0.99, prob_miss))

        adherence_score = (1.0 - prob_miss) * 100
        
        # Determine risk level
        if prob_miss >= 0.50:
            risk_level = "High"
        elif prob_miss >= 0.20:
            risk_level = "Medium"
        else:
            risk_level = "Low"
            
        # Personalized recommendations
        recommendations = []
        if risk_level == "High":
            recommendations.append("Send SMS/Call reminders 30 minutes before the scheduled dose.")
            recommendations.append("Alert designated caregiver immediately if dose is missed by 15 minutes.")
            recommendations.append("Enable voice-guided instructions on the dispenser device.")
        elif risk_level == "Medium":
            recommendations.append("Send push notification reminder 15 minutes prior.")
            recommendations.append("Include visual flash alert on the physical dispenser.")
        else:
            recommendations.append("Continue standard schedule buzzer reminder.")
            
        if daily_routine_index < 0.5:
            recommendations.append("Suggest linking medication schedules to daily habits (e.g., taking medicine right after breakfast).")
        if num_medications > 4:
            recommendations.append("High prescription load. Verify potential duplication or seek pill consolidation.")

        time_names = ["Morning", "Afternoon", "Evening", "Night"]
        time_name = time_names[intake_time_of_day] if 0 <= intake_time_of_day < 4 else "scheduled"

        return {
            "adherence_score": round(adherence_score, 1),
            "risk_level": risk_level,
            "prediction": f"Patient is likely to {'miss' if risk_level in ['High', 'Medium'] else 'take'} tomorrow's {time_name.lower()} dose.",
            "recommendations": recommendations
        }

# Single instance of predictor
adherence_predictor = AdherencePredictor()
