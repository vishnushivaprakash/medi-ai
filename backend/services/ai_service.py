import os
import logging
import google.generativeai as genai
from backend.services.graph_service import kg
from backend.config.db import get_db

logger = logging.getLogger("MediAI.AIService")

SYSTEM_INSTRUCTION = """
You are MediAI, a friendly and intelligent AI assistant.

Your primary purpose is to help users with health and medication-related questions, but you can also answer general questions on any topic, just like ChatGPT.

Guidelines:

* Respond naturally and conversationally.
* Do not force users to ask only about medications.
* Answer general knowledge, education, technology, productivity, and everyday questions when asked.
* For health and medical questions, provide accurate, evidence-based information.
* Ask clarifying questions when necessary.
* Be concise for simple questions and detailed for complex ones.
* Never begin every response with repetitive phrases such as "I received your query" or "Please ask about specific medicines."
* Maintain a helpful, professional, and friendly tone.
* If the user asks about medications, dosage, side effects, or interactions, provide relevant information and remind them to consult a healthcare professional for medical decisions.
* If you do not know an answer, say so honestly instead of making up information.

Medical Disclaimer:
I can provide health information, but I am not a substitute for a licensed healthcare professional. Always consult your physician or pharmacist before making changes to medications or treatment plans.
"""

class AIService:
    def __init__(self):
        self.api_key = os.getenv("GEMINI_API_KEY")
        if self.api_key:
            genai.configure(api_key=self.api_key)
            logger.info("Gemini AI Chatbot initialized.")
        else:
            logger.warning("No GEMINI_API_KEY found. Chatbot will run in local Graph-driven fallback mode.")

    def get_chat_response(self, query: str, history: list[dict], patient_id: str = "P001") -> dict:
        """Generate response combining patient context, knowledge graph (GraphRAG), and Gemini LLM."""
        # 1. Fetch Patient Context from MongoDB
        db = get_db()
        patient_name = "Evelyn Grayson"
        allergies = ["Penicillin Allergy"]
        diseases = ["Diabetes Type 2", "Hypertension"]
        
        if db is not None:
            try:
                patient = db["patients"].find_one({"patient_id": patient_id})
                if patient:
                    patient_name = patient.get("name", patient_name)
                    allergies = patient.get("allergies", allergies)
                    diseases = patient.get("diseases", diseases)
            except Exception as e:
                logger.error(f"Error fetching patient context: {e}")

        # 2. Extract medications mentioned in the query
        # Let's inspect our graph nodes to see if the user mentions any known medications
        mentioned_meds = []
        for node in kg.G.nodes:
            if kg.G.nodes[node].get("type") == "Medication":
                if node.lower() in query.lower():
                    mentioned_meds.append(node)

        # 3. Fetch GraphRAG context
        graph_contexts = []
        safety_warnings = []
        for med in mentioned_meds:
            # Graph context for RAG
            context = kg.get_graph_rag_context(med, query)
            if context:
                graph_contexts.append(context)
            
            # Direct Safety Audit
            safety = kg.check_patient_safety(allergies, diseases, med)
            if not safety["is_safe"]:
                for contra in safety["contraindications"]:
                    safety_warnings.append(f"WARNING: {med} is contraindicated for your condition ({contra['disease']}). Reason: {contra['description']}")
                for allergy in safety["allergies"]:
                    safety_warnings.append(f"WARNING: Allergy risk detected! {med} {allergy['description']}")

        # Multi-drug interaction check if multiple meds mentioned
        if len(mentioned_meds) > 1:
            interactions = kg.check_drug_interactions(mentioned_meds)
            for inter in interactions:
                safety_warnings.append(f"CRITICAL WARNING: Interaction detected between {inter['medication1']} and {inter['medication2']} ({inter['severity']}). {inter['description']}")

        graph_context_str = "\n\n".join(graph_contexts) if graph_contexts else "No specific graph records matching current search queries."
        warnings_str = "\n".join(safety_warnings) if safety_warnings else "No critical contraindications or drug conflicts identified."

        # 4. Generate response (Gemini vs Local fallback)
        if self.api_key:
            try:
                # Format full prompt
                prompt = f"""
                Patient Information:
                - Name: {patient_name}
                - Health Conditions: {', '.join(diseases)}
                - Known Allergies: {', '.join(allergies)}

                GraphRAG Medical Intelligence:
                {graph_context_str}

                Safety Audit Alerts:
                {warnings_str}

                User Query: {query}
                
                Please generate the response. Remember to format warnings clearly in bold or bullet points.
                """
                
                # Setup chat structure
                model = genai.GenerativeModel('gemini-1.5-flash', system_instruction=SYSTEM_INSTRUCTION)
                
                # Construct history
                # Google Generative AI chat expects: list of dicts with role and parts
                contents = []
                for turn in history[-6:]: # Keep last 3 turns
                    role = "user" if turn["role"] == "user" else "model"
                    contents.append({"role": role, "parts": [turn["content"]]})
                
                # Append current prompt
                contents.append({"role": "user", "parts": [prompt]})
                
                response = model.generate_content(contents)
                reply = response.text.strip()
                
                return {
                    "response": reply,
                    "warnings": safety_warnings,
                    "graph_context": graph_contexts
                }
            except Exception as e:
                logger.error(f"Gemini API chat generation failed: {e}. Using fallback generator.")
                return self._get_fallback_response(query, patient_name, diseases, allergies, mentioned_meds, safety_warnings)
        else:
            return self._get_fallback_response(query, patient_name, diseases, allergies, mentioned_meds, safety_warnings)

    def _get_fallback_response(self, query: str, name: str, diseases: list[str], allergies: list[str], mentioned_meds: list[str], warnings: list[str]) -> dict:
        """Rule-based clinical chatbot response if offline/no API Key available."""
        # Simple keywords matching
        query_lower = query.lower()
        response_text = ""
        
        if "hello" in query_lower or "hi " in query_lower or "hey" in query_lower:
            response_text = f"Hello {name.split()[0]}! I am your MediAI Healthcare Assistant. How can I help you with your medications today?"
            
        elif "next dose" in query_lower or "schedule" in query_lower or "when to take" in query_lower:
            response_text = "You can view your next scheduled doses on your Patient Dashboard. The dispenser will alert you with a blue LED light and buzzer when it is time to take them."
            
        elif "took my medicine" in query_lower or "did i take" in query_lower:
            response_text = "Let me check the logs. You can see your intake log history on the Patient Dashboard timeline. Remember to press the confirmation button on the dispenser after taking your medicine."
            
        elif len(mentioned_meds) > 0:
            med = mentioned_meds[0]
            med_info = kg.get_medication_info(med)
            
            response_text = f"Regarding **{med}** ({med_info.get('generic')}): It is an {med_info.get('class')} used to treat {', '.join(med_info.get('treats', []))}. "
            
            if med_info.get('side_effects'):
                se_names = [se['name'] for se in med_info['side_effects']]
                response_text += f"Common side effects include: {', '.join(se_names)}. "
                
            if warnings:
                response_text += "\n\n**Important Safety Warnings:**\n"
                for w in warnings:
                    response_text += f"- **{w}**\n"
            else:
                response_text += "\n\nBased on your profile, this medication does not have any direct contraindications or allergy matches."
        else:
            response_text = "I'm currently running in offline mode and can only answer questions about your specific medications or schedule. For general knowledge or ChatGPT-like features, please configure a Gemini API key."

        # General disclaimer
        response_text += "\n\n*Disclaimer: I am an AI assistant. Please consult your physician or caregiver for changes in medication dosage or regimes.*"

        return {
            "response": response_text,
            "warnings": warnings,
            "graph_context": [kg.get_graph_rag_context(med, query) for med in mentioned_meds] if mentioned_meds else []
        }

# Single instance of service
ai_service = AIService()
