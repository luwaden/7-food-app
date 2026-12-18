// Runs before the tests: use a separate TEST database, and switch off everything that talks to the outside world.
import os from 'node:os';
import path from 'node:path';

process.env.MONGO_URI = 'mongodb://localhost:27017/7foods_test?directConnection=true';
process.env.JWT_ACCESS_SECRET = 'test-secret-for-the-tests';
process.env.REDIS_URL = '';
// Empty keys = the free FAKE payment gateway, FAKE AI and LOCAL image folder. (Even if your real .env has keys.)
process.env.PAYSTACK_SECRET_KEY = '';
process.env.GEMINI_API_KEY = '';
process.env.GROQ_API_KEY = '';
process.env.CLOUDINARY_CLOUD_NAME = '';
process.env.CLOUDINARY_API_KEY = '';
process.env.CLOUDINARY_API_SECRET = '';
process.env.UPLOAD_DIR = path.join(os.tmpdir(), '7foods-test-uploads');
process.env.ORDER_EXPIRY_MINUTES = '30';
