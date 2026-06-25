import mongoose from 'mongoose';
import { connectWithFallback } from './db/connect.js';

export async function connectToDB() {
    try {
        const { connectedWith } = await connectWithFallback();
        console.log(`MongoDB connected using ${connectedWith}`);
    } catch (error) {
        console.error('MongoDB connection error:', error);
        process.exit(1);
    }
}

export async function disconnectFromDB() {
    try {
        await mongoose.connection.close();
        console.log('MongoDB connection closed');
    } catch (error) {
        console.error('Error closing MongoDB connection:', error);
    }
}