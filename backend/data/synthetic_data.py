import numpy as np
import pandas as pd
from datetime import datetime, timedelta
import random
import logging

logger = logging.getLogger("MediAI.SyntheticData")

def generate_ml_training_data(n_samples=800):
    """
    Generate synthetic data for training the Adherence Predictor model.
    Features:
    - age: 18 to 90
    - num_medications: 1 to 8
    - historical_adherence: 0.30 to 1.00 (percentage)
    - missed_doses_last_month: 0 to 15
    - intake_time_of_day: 0 (Morning), 1 (Afternoon), 2 (Evening), 3 (Night)
    - daily_routine_index: 0.0 to 1.0 (how consistent is their sleep/wake schedule)
    - age_factor: binary risk indicator (elderly vs young)
    Target:
    - will_miss: 1 (likely to miss dose), 0 (likely to take dose)
    """
    np.random.seed(42)
    random.seed(42)

    ages = np.random.randint(18, 92, n_samples)
    num_medications = np.random.randint(1, 8, n_samples)
    
    historical_adherence = []
    missed_doses_last_month = []
    intake_time_of_day = np.random.randint(0, 4, n_samples)
    daily_routine_index = np.random.uniform(0.1, 1.0, n_samples)
    
    will_miss = []
    
    for i in range(n_samples):
        age = ages[i]
        num_meds = num_medications[i]
        routine = daily_routine_index[i]
        time_day = intake_time_of_day[i]
        
        # Determine baseline compliance based on age and routines
        if age > 75:
            base_compliance = random.uniform(0.50, 0.85)  # Elderly forgetfulness
        elif age < 30:
            base_compliance = random.uniform(0.60, 0.90)  # Busy young adults
        else:
            base_compliance = random.uniform(0.75, 0.98)  # Mid-aged consistent
            
        # Routine index increases compliance
        base_compliance += (routine - 0.5) * 0.15
        # More medications reduces compliance (regimen fatigue)
        base_compliance -= (num_meds - 1) * 0.03
        
        base_compliance = max(0.2, min(1.0, base_compliance))
        historical_adherence.append(base_compliance)
        
        # Missed doses proportional to adherence rate
        missed = int((1.0 - base_compliance) * 30 + random.randint(-2, 2))
        missed_doses_last_month.append(max(0, missed))
        
        # Probability of missing the next dose
        # Let's say evening (2) and night (3) doses are missed more frequently
        time_factor = 0.08 if time_day >= 2 else 0.0
        
        prob_miss = (1.0 - base_compliance) + time_factor
        # If historical adherence is very low, they are highly likely to miss
        # If routine is very poor (low index), they are likely to miss
        if routine < 0.3:
            prob_miss += 0.15
            
        prob_miss = max(0.01, min(0.99, prob_miss))
        
        # Target decision
        will_miss.append(1 if random.random() < prob_miss else 0)
        
    df = pd.DataFrame({
        "age": ages,
        "num_medications": num_medications,
        "historical_adherence": historical_adherence,
        "missed_doses_last_month": missed_doses_last_month,
        "intake_time_of_day": intake_time_of_day,
        "daily_routine_index": daily_routine_index,
        "will_miss": will_miss
    })
    
    return df

def seed_database_collections(db):
    """Seed medications, patients, and initial schedules into MongoDB Atlas."""
    # 1. Seed Medications
    medications_col = db["medications"]
    if medications_col.count_documents({}) == 0:
        logger.info("Seeding medications collection...")
        meds_data = [
            {"name": "Metformin", "dosage": "500mg", "stock": 45, "compartment": 1, "active_ingredient": "Metformin HCl", "class": "Antidiabetic", "desc": "Oral blood sugar manager"},
            {"name": "Aspirin", "dosage": "81mg", "stock": 60, "compartment": 2, "active_ingredient": "Acetylsalicylic Acid", "class": "Blood Thinner", "desc": "Cardioprotection"},
            {"name": "Lisinopril", "dosage": "10mg", "stock": 30, "compartment": 3, "active_ingredient": "Lisinopril dihydrate", "class": "ACE Inhibitor", "desc": "High blood pressure treatment"},
            {"name": "Amoxicillin", "dosage": "500mg", "stock": 20, "compartment": 4, "active_ingredient": "Amoxicillin trihydrate", "class": "Antibiotic", "desc": "Bacterial infection fighter"},
            {"name": "Ibuprofen", "dosage": "400mg", "stock": 50, "compartment": 0, "active_ingredient": "Ibuprofen compound", "class": "NSAID", "desc": "Pain and swelling relief"}
        ]
        medications_col.insert_many(meds_data)

    # 2. Seed Patient profile
    patients_col = db["patients"]
    if patients_col.count_documents({}) == 0:
        logger.info("Seeding default patients...")
        patients_data = [
            {
                "patient_id": "P001",
                "name": "Evelyn Grayson",
                "age": 78,
                "allergies": ["Penicillin Allergy"],
                "diseases": ["Diabetes Type 2", "Hypertension"],
                "daily_routine_consistency": 0.85,
                "caregiver": {
                    "name": "Thomas Grayson",
                    "relation": "Son",
                    "phone": "+1 (555) 123-4567",
                    "email": "thomas.grayson@example.com"
                },
                "risk_profile": {
                    "adherence_score": 82.5,
                    "risk_level": "Medium",
                    "predicted_missed_doses": "Likely to miss evening medications"
                }
            },
            {
                "patient_id": "P002",
                "name": "Arthur Pendelton",
                "age": 82,
                "allergies": ["Salicylate Allergy"],
                "diseases": ["Cardiovascular Disease", "Kidney Disease"],
                "daily_routine_consistency": 0.45,
                "caregiver": {
                    "name": "Sarah Pendelton",
                    "relation": "Daughter",
                    "phone": "+1 (555) 987-6543",
                    "email": "sarah.p@example.com"
                },
                "risk_profile": {
                    "adherence_score": 61.2,
                    "risk_level": "High",
                    "predicted_missed_doses": "High frequency of missed morning and bedtime doses"
                }
            }
        ]
        patients_col.insert_many(patients_data)

    # 3. Seed Schedule records
    schedules_col = db["schedules"]
    if schedules_col.count_documents({}) == 0:
        logger.info("Seeding default schedules...")
        # Create schedules for Evelyn (P001)
        today = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
        schedules = []
        
        # Evelyn's medications: Metformin (comp 1) and Lisinopril (comp 3)
        # Seed schedules for the past 5 days and next 2 days
        for day_offset in range(-5, 3):
            date_ref = today + timedelta(days=day_offset)
            
            # Morning: Metformin & Lisinopril
            time_morn = date_ref.replace(hour=8, minute=0)
            status_morn = "TAKEN" if day_offset < 0 else ("PENDING" if day_offset == 0 and datetime.now().hour < 8 else "PENDING")
            
            # Evening: Metformin
            time_eve = date_ref.replace(hour=18, minute=0)
            # Simulate a historical missed dose for Evelyn on day -3 evening
            status_eve = "MISSED" if day_offset == -3 else ("TAKEN" if day_offset < 0 else "PENDING")

            schedules.append({
                "patient_id": "P001",
                "medication_name": "Metformin",
                "dosage": "500mg",
                "compartment": 1,
                "scheduled_time": time_morn,
                "status": status_morn,
                "dispensed_at": time_morn if status_morn == "TAKEN" else None
            })
            schedules.append({
                "patient_id": "P001",
                "medication_name": "Lisinopril",
                "dosage": "10mg",
                "compartment": 3,
                "scheduled_time": time_morn,
                "status": status_morn,
                "dispensed_at": time_morn if status_morn == "TAKEN" else None
            })
            schedules.append({
                "patient_id": "P001",
                "medication_name": "Metformin",
                "dosage": "500mg",
                "compartment": 1,
                "scheduled_time": time_eve,
                "status": status_eve,
                "dispensed_at": time_eve if status_eve == "TAKEN" else None
            })
            
        schedules_col.insert_many(schedules)

    # 4. Seed Dispense Log records
    logs_col = db["dispense_logs"]
    if logs_col.count_documents({}) == 0:
        logger.info("Seeding historical logs...")
        # Add a couple of sample log entries
        past_time = datetime.now() - timedelta(days=1)
        logs_col.insert_many([
            {
                "patient_id": "P001",
                "medication_name": "Metformin",
                "dosage": "500mg",
                "compartment": 1,
                "status": "DISPENSED",
                "timestamp": past_time - timedelta(hours=4),
                "verification_confidence": 0.98,
                "comments": "Automated verification success"
            },
            {
                "patient_id": "P001",
                "medication_name": "Lisinopril",
                "dosage": "10mg",
                "compartment": 3,
                "status": "DISPENSED",
                "timestamp": past_time - timedelta(hours=4),
                "verification_confidence": 0.95,
                "comments": "Automated verification success"
            }
        ])

    logger.info("Database seeding check complete.")
