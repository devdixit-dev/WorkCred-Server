import 'dotenv/config';
import mongoose from "mongoose";
import Company from '../models/company.model';

const cleanupLegacyCompanyIndexes = async () => {
  try {
    const indexes = await Company.collection.indexes();
    const legacyEmployeesUniqueIndex = indexes.find((index: any) => {
      const key = index?.key || {};
      return key.employees === 1 && index.unique === true;
    });

    if (!legacyEmployeesUniqueIndex) return;

    const indexName = legacyEmployeesUniqueIndex.name;
    if (!indexName) return;

    await Company.collection.dropIndex(indexName);
    console.log(`Dropped legacy unique index: ${indexName}`);
  } catch (error) {
    console.warn(`Skipping legacy index cleanup: ${error}`);
  }
};

const connectDatabase = async () => {
  try{
    await mongoose.connect(String(process.env.DB_URL), { dbName: process.env.DB_NAME });
    await cleanupLegacyCompanyIndexes();
    console.log('Database connected');
  }
  catch(error) {
    console.error(`Error connecting database: ${error}`);
    process.exit(1);
  }
}

export default connectDatabase;
