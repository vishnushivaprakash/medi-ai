import os
import logging
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv()

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("MediAI.DB")

class MockCollection:
    def __init__(self, name):
        self.name = name
        self._data = []

    def find_one(self, filter_query=None):
        filter_query = filter_query or {}
        for item in self._data:
            if self._matches(item, filter_query):
                return item
        return None

    def find(self, filter_query=None):
        filter_query = filter_query or {}
        return [item for item in self._data if self._matches(item, filter_query)]

    def insert_one(self, doc):
        if "_id" not in doc:
            doc["_id"] = str(len(self._data) + 1)
        self._data.append(doc)
        return doc

    def insert_many(self, docs):
        for doc in docs:
            self.insert_one(doc)
        return docs

    def update_one(self, filter_query, update_cmd):
        doc = self.find_one(filter_query)
        if doc and "$set" in update_cmd:
            for k, v in update_cmd["$set"].items():
                doc[k] = v
        return doc

    def count_documents(self, filter_query=None):
        filter_query = filter_query or {}
        return len(self.find(filter_query))

    def _matches(self, item, query):
        for k, v in query.items():
            if k not in item or item[k] != v:
                return False
        return True

class MockDatabase:
    def __init__(self):
        self.collections = {}

    def __getitem__(self, name):
        if name not in self.collections:
            self.collections[name] = MockCollection(name)
        return self.collections[name]

MONGODB_URI = os.getenv("MONGODB_URI", "mongodb+srv://vishnu:vishnu007@cluster0.gxre5nj.mongodb.net/?appName=Cluster0")
DB_NAME = os.getenv("DB_NAME", "mediai")

mongo_client = None
db = None

def init_mongodb():
    global mongo_client, db
    try:
        logger.info(f"Connecting to MongoDB Atlas at {MONGODB_URI.split('@')[-1]}...")
        mongo_client = MongoClient(MONGODB_URI, serverSelectionTimeoutMS=5000)
        # Verify connection
        mongo_client.admin.command('ping')
        db = mongo_client[DB_NAME]
        logger.info("Successfully connected to MongoDB Atlas!")
        
        # Seed the database if it is empty
        from backend.data.synthetic_data import seed_database_collections
        seed_database_collections(db)
        
        return db
    except Exception as e:
        logger.error(f"Failed to connect to MongoDB Atlas: {e}")
        logger.warning("Attempting to run with an in-memory mock database driver...")
        db = MockDatabase()
        # Seed the mock database
        from backend.data.synthetic_data import seed_database_collections
        seed_database_collections(db)
        logger.info("In-memory mock database initialized and seeded!")
        return db

def get_db():
    global db
    if db is None:
        db = init_mongodb()
    return db

