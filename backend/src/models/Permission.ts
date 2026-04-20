import mongoose from "mongoose";

const permissionSchema = new mongoose.Schema({
  action: { type: String, required: true, unique: true },
  description: String,
  category: String // monitor | user | apikey | org | rerun | log
});

export default mongoose.model('Permission', permissionSchema, 'Permission');
