import mongoose from 'mongoose';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export function getDbStatus() {
  return READY_STATE_LABELS[mongoose.connection.readyState] || 'unknown';
}

export async function connectDB(uri) {
  if (!uri) {
    console.warn('[db] MONGODB_URI is not set. Skipping MongoDB connection.');
    return null;
  }

  mongoose.set('strictQuery', true);

  const connection = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
  });

  console.log(`[db] Connected to MongoDB: ${connection.connection.host}`);
  return connection;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

