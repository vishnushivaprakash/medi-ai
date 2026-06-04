import networkx as nx
import logging

logger = logging.getLogger("MediAI.GraphService")

class MedicalKnowledgeGraph:
    def __init__(self):
        self.G = nx.DiGraph()
        self._seed_graph()

    def _seed_graph(self):
        # 1. Add Medication Nodes (Attributes: type, description, stock)
        meds = {
            "Metformin": {"type": "Medication", "generic": "Metformin Hydrochloride", "class": "Antidiabetic", "desc": "Oral medication used to control blood sugar levels in type 2 diabetes."},
            "Aspirin": {"type": "Medication", "generic": "Acetylsalicylic Acid", "class": "NSAID / Antiplatelet", "desc": "Analgesic used to reduce pain, fever, or inflammation, and as blood thinner."},
            "Warfarin": {"type": "Medication", "generic": "Warfarin Sodium", "class": "Anticoagulant", "desc": "Blood thinner used to prevent and treat blood clots."},
            "Ibuprofen": {"type": "Medication", "generic": "Ibuprofen", "class": "NSAID", "desc": "Nonsteroidal anti-inflammatory drug used to treat pain, fever, and inflammation."},
            "Lisinopril": {"type": "Medication", "generic": "Lisinopril", "class": "ACE Inhibitor", "desc": "Medication used to treat high blood pressure and heart failure."},
            "Amoxicillin": {"type": "Medication", "generic": "Amoxicillin", "class": "Antibiotic", "desc": "Penicillin-type antibiotic used to treat bacterial infections."},
            "Simvastatin": {"type": "Medication", "generic": "Simvastatin", "class": "Statin", "desc": "Lipid-lowering medication used to reduce cardiovascular disease risk."},
            "Cetirizine": {"type": "Medication", "generic": "Cetirizine Hydrochloride", "class": "Antihistamine", "desc": "Medication used to treat allergic rhinitis (hay fever) and allergies."},
            "Cold Medicine": {"type": "Medication", "generic": "Acetaminophen / Pseudoephedrine", "class": "Decongestant", "desc": "Medication used to relieve symptoms of the common cold."}
        }
        for med, attrs in meds.items():
            self.G.add_node(med, **attrs)

        # 2. Add Ingredient Nodes
        ingredients = {
            "Metformin HCl": {"type": "Ingredient", "desc": "Active ingredient for diabetes management"},
            "Acetylsalicylic Acid": {"type": "Ingredient", "desc": "Salicylate NSAID compound"},
            "Warfarin Sodium": {"type": "Ingredient", "desc": "Coumarin anticoagulant compound"},
            "Ibuprofen compound": {"type": "Ingredient", "desc": "Propionic acid derivative"},
            "Lisinopril dihydrate": {"type": "Ingredient", "desc": "ACE inhibitor compound"},
            "Amoxicillin trihydrate": {"type": "Ingredient", "desc": "Beta-lactam ring structure"},
            "Simvastatin compound": {"type": "Ingredient", "desc": "HMG-CoA reductase inhibitor"}
        }
        for ing, attrs in ingredients.items():
            self.G.add_node(ing, **attrs)

        # Connect Meds to Ingredients
        self.G.add_edge("Metformin", "Metformin HCl", relation="CONTAINS")
        self.G.add_edge("Aspirin", "Acetylsalicylic Acid", relation="CONTAINS")
        self.G.add_edge("Warfarin", "Warfarin Sodium", relation="CONTAINS")
        self.G.add_edge("Ibuprofen", "Ibuprofen compound", relation="CONTAINS")
        self.G.add_edge("Lisinopril", "Lisinopril dihydrate", relation="CONTAINS")
        self.G.add_edge("Amoxicillin", "Amoxicillin trihydrate", relation="CONTAINS")
        self.G.add_edge("Simvastatin", "Simvastatin compound", relation="CONTAINS")

        # 3. Add Disease Nodes
        diseases = {
            "Diabetes Type 2": {"type": "Disease", "desc": "Chronic metabolic disease characterized by high blood sugar."},
            "Hypertension": {"type": "Disease", "desc": "Chronic high blood pressure condition."},
            "Cardiovascular Disease": {"type": "Disease", "desc": "Conditions affecting heart or blood vessels."},
            "Bacterial Infection": {"type": "Disease", "desc": "Infection caused by harmful bacteria."},
            "Osteoarthritis": {"type": "Disease", "desc": "Degenerative joint disease causing pain and stiffness."},
            "Kidney Disease": {"type": "Disease", "desc": "Gradual loss of kidney function over time."},
            "Active Peptic Ulcer": {"type": "Disease", "desc": "Sores that develop on the lining of the stomach or duodenum."}
        }
        for disease, attrs in diseases.items():
            self.G.add_node(disease, **attrs)

        # Connect Meds to Diseases (TREATS)
        self.G.add_edge("Metformin", "Diabetes Type 2", relation="TREATS")
        self.G.add_edge("Lisinopril", "Hypertension", relation="TREATS")
        self.G.add_edge("Aspirin", "Cardiovascular Disease", relation="TREATS")
        self.G.add_edge("Warfarin", "Cardiovascular Disease", relation="TREATS")
        self.G.add_edge("Simvastatin", "Cardiovascular Disease", relation="TREATS")
        self.G.add_edge("Amoxicillin", "Bacterial Infection", relation="TREATS")
        self.G.add_edge("Ibuprofen", "Osteoarthritis", relation="TREATS")
        
        # Add new diseases
        self.G.add_node("Allergies", type="Disease", desc="Immune system reaction to foreign substances.")
        self.G.add_node("Common Cold", type="Disease", desc="Viral infection of your nose and throat.")
        self.G.add_edge("Cetirizine", "Allergies", relation="TREATS")
        self.G.add_edge("Cold Medicine", "Common Cold", relation="TREATS")

        # 4. Add Side Effects
        side_effects = {
            "Lactic Acidosis": {"type": "SideEffect", "desc": "Rare but serious buildup of lactic acid in the bloodstream."},
            "GI Bleeding": {"type": "SideEffect", "desc": "Gastrointestinal bleeding, showing as dark stools or vomiting blood."},
            "Bruising": {"type": "SideEffect", "desc": "Easy bleeding or hematomas under the skin."},
            "Dry Cough": {"type": "SideEffect", "desc": "Persistent dry, tickly cough common with ACE inhibitors."},
            "Muscle Pain": {"type": "SideEffect", "desc": "Myalgia or muscle weakness associated with statins."},
            "Diarrhea": {"type": "SideEffect", "desc": "Loose, watery stools common with antibiotics."}
        }
        for se, attrs in side_effects.items():
            self.G.add_node(se, **attrs)

        # Connect Meds to Side Effects
        self.G.add_edge("Metformin", "Lactic Acidosis", relation="HAS_SIDE_EFFECT")
        self.G.add_edge("Aspirin", "GI Bleeding", relation="HAS_SIDE_EFFECT")
        self.G.add_edge("Ibuprofen", "GI Bleeding", relation="HAS_SIDE_EFFECT")
        self.G.add_edge("Warfarin", "Bruising", relation="HAS_SIDE_EFFECT")
        self.G.add_edge("Lisinopril", "Dry Cough", relation="HAS_SIDE_EFFECT")
        self.G.add_edge("Simvastatin", "Muscle Pain", relation="HAS_SIDE_EFFECT")
        self.G.add_edge("Amoxicillin", "Diarrhea", relation="HAS_SIDE_EFFECT")

        # 5. Add Allergy Groups / Allergens
        allergens = {
            "Penicillin Allergy": {"type": "AllergyGroup", "desc": "Hypersensitivity reaction to penicillin-like compounds."},
            "Salicylate Allergy": {"type": "AllergyGroup", "desc": "Hypersensitivity to acetylsalicylic acid/salicylates."},
            "Peanut Allergy": {"type": "AllergyGroup", "desc": "Severe anaphylactic reaction triggered by peanut proteins."}
        }
        for alg, attrs in allergens.items():
            self.G.add_node(alg, **attrs)

        # Connect Meds/Ingredients to Allergens
        self.G.add_edge("Amoxicillin trihydrate", "Penicillin Allergy", relation="HAS_ALLERGEN")
        self.G.add_edge("Acetylsalicylic Acid", "Salicylate Allergy", relation="HAS_ALLERGEN")

        # 6. Contraindications (Medication -> Disease)
        self.G.add_edge("Metformin", "Kidney Disease", relation="CONTRAINDICATED_FOR", severity="HIGH", desc="Increased risk of lactic acidosis in renal impairment.")
        self.G.add_edge("Ibuprofen", "Active Peptic Ulcer", relation="CONTRAINDICATED_FOR", severity="HIGH", desc="Increases risk of stomach ulcer perforation and severe bleeding.")
        self.G.add_edge("Aspirin", "Active Peptic Ulcer", relation="CONTRAINDICATED_FOR", severity="HIGH", desc="Increases risk of gastric mucosal bleeding.")

        # 7. Drug-Drug Interactions (Medication -> Medication)
        # Note: Add bidirectional edges for interaction checks
        interactions = [
            ("Warfarin", "Aspirin", "HIGH", "Co-administration increases the risk of serious bleeding events significantly."),
            ("Warfarin", "Ibuprofen", "HIGH", "NSAIDs displace warfarin from binding sites and increase risk of severe bleeding."),
            ("Aspirin", "Ibuprofen", "MEDIUM", "Ibuprofen may interfere with the cardioprotective antiplatelet effect of low-dose aspirin."),
            ("Cetirizine", "Cold Medicine", "MEDIUM", "Using antihistamines with some cold medicines may increase drowsiness and sedation.")
        ]
        for m1, m2, sev, desc in interactions:
            self.G.add_edge(m1, m2, relation="INTERACTS_WITH", severity=sev, desc=desc)
            self.G.add_edge(m2, m1, relation="INTERACTS_WITH", severity=sev, desc=desc)

    def check_drug_interactions(self, med_list: list[str]) -> list[dict]:
        """Check for known interactions among a list of medications."""
        found_interactions = []
        n = len(med_list)
        for i in range(n):
            for j in range(i + 1, n):
                m1, m2 = med_list[i], med_list[j]
                if self.G.has_edge(m1, m2):
                    edge_data = self.G.get_edge_data(m1, m2)
                    if edge_data.get("relation") == "INTERACTS_WITH":
                        found_interactions.append({
                            "medication1": m1,
                            "medication2": m2,
                            "severity": edge_data.get("severity"),
                            "description": edge_data.get("desc")
                        })
        return found_interactions

    def check_patient_safety(self, patient_allergies: list[str], patient_diseases: list[str], med_name: str) -> dict:
        """Check if a medication is safe for a patient based on allergies and diseases."""
        safety_issues = {
            "is_safe": True,
            "contraindications": [],
            "allergies": []
        }

        if not self.G.has_node(med_name):
            return safety_issues

        # Check Contraindications
        for neighbor in self.G.neighbors(med_name):
            edge_data = self.G.get_edge_data(med_name, neighbor)
            if edge_data.get("relation") == "CONTRAINDICATED_FOR":
                if neighbor in patient_diseases:
                    safety_issues["is_safe"] = False
                    safety_issues["contraindications"].append({
                        "disease": neighbor,
                        "severity": edge_data.get("severity"),
                        "description": edge_data.get("desc")
                    })

        # Check Allergies (via ingredients/containment relationships)
        # Find active ingredients of the medication
        ingredients = []
        for neighbor in self.G.neighbors(med_name):
            edge_data = self.G.get_edge_data(med_name, neighbor)
            if edge_data.get("relation") == "CONTAINS":
                ingredients.append(neighbor)

        # Check if ingredients have links to allergy groups the patient matches
        for ing in ingredients:
            for neighbor in self.G.neighbors(ing):
                edge_data = self.G.get_edge_data(ing, neighbor)
                if edge_data.get("relation") == "HAS_ALLERGEN":
                    if neighbor in patient_allergies:
                        safety_issues["is_safe"] = False
                        safety_issues["allergies"].append({
                            "ingredient": ing,
                            "allergen": neighbor,
                            "description": f"Contains {ing} which triggers {neighbor}."
                        })

        return safety_issues

    def get_medication_info(self, med_name: str) -> dict:
        """Extract structured profile for a specific medication from the graph."""
        if not self.G.has_node(med_name) or self.G.nodes[med_name].get("type") != "Medication":
            return {}

        info = {
            "name": med_name,
            "description": self.G.nodes[med_name].get("desc"),
            "class": self.G.nodes[med_name].get("class"),
            "generic": self.G.nodes[med_name].get("generic"),
            "treats": [],
            "side_effects": [],
            "interactions": []
        }

        for neighbor in self.G.neighbors(med_name):
            edge_data = self.G.get_edge_data(med_name, neighbor)
            rel = edge_data.get("relation")
            if rel == "TREATS":
                info["treats"].append(neighbor)
            elif rel == "HAS_SIDE_EFFECT":
                info["side_effects"].append({
                    "name": neighbor,
                    "description": self.G.nodes[neighbor].get("desc")
                })
            elif rel == "INTERACTS_WITH":
                info["interactions"].append({
                    "interacts_with": neighbor,
                    "severity": edge_data.get("severity"),
                    "description": edge_data.get("desc")
                })

        return info

    def get_graph_rag_context(self, med_name: str, query: str = "") -> str:
        """Retrieve localized knowledge graph context for LLM prompt augmentation."""
        if not self.G.has_node(med_name):
            return f"No knowledge graph records found for medication: {med_name}."

        med_info = self.get_medication_info(med_name)
        if not med_info:
            return ""

        context_lines = [
            f"Knowledge Graph Context for {med_name}:",
            f"- Class: {med_info['class']}",
            f"- Generic Name: {med_info['generic']}",
            f"- Clinical Purpose: Treats {', '.join(med_info['treats'])}.",
            f"- Potential Side Effects: {', '.join([se['name'] for se in med_info['side_effects']])}."
        ]

        if med_info['interactions']:
            context_lines.append("- Known Drug Interactions:")
            for inter in med_info['interactions']:
                context_lines.append(f"  * Conflict with {inter['interacts_with']} (Severity: {inter['severity']}): {inter['description']}")

        # Check if query mentions other drugs in our graph to append interaction contexts
        mentioned_meds = [node for node in self.G.nodes if self.G.nodes[node].get("type") == "Medication" and node != med_name]
        for other_med in mentioned_meds:
            if other_med.lower() in query.lower():
                if self.G.has_edge(med_name, other_med):
                    edge_data = self.G.get_edge_data(med_name, other_med)
                    context_lines.append(f"- Warning: User is inquiring about {med_name} and {other_med} concurrent use. Graph warns: Severity {edge_data.get('severity')} - {edge_data.get('desc')}")

        return "\n".join(context_lines)

    def get_full_graph_data(self) -> dict:
        """Export full graph structure for D3.js interactive dashboard rendering."""
        nodes = []
        links = []
        for node, data in self.G.nodes(data=True):
            nodes.append({
                "id": node,
                "type": data.get("type", "Unknown"),
                "desc": data.get("desc", ""),
                "class": data.get("class", ""),
                "generic": data.get("generic", "")
            })
        for u, v, data in self.G.edges(data=True):
            links.append({
                "source": u,
                "target": v,
                "relation": data.get("relation", ""),
                "severity": data.get("severity", ""),
                "desc": data.get("desc", "")
            })
        return {"nodes": nodes, "links": links}

# Single instance of the knowledge graph
kg = MedicalKnowledgeGraph()
