import mongoose from 'mongoose';

const connectDB = async (): Promise<void> => {
  try {
    await mongoose.connect(process.env.DATABASE_URL as string);
    console.log('MongoDB connected');
  } catch (err: any) {
    console.error('MongoDB error:', err);
  }
};

export default connectDB;
