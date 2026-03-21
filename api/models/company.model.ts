import mongoose from 'mongoose';

const companySchema = new mongoose.Schema({
  companyCert: {
    type: String,
    trim: true,
  },
  companyName: {
    type: String,
    min: 4,
    max: 40,
    trim: true,
    required: true
  },
  companyEmail: {
    type: String,
    min: 8,
    max: 30,
    trim: true,
    required: true
  },
  companyContact: {
    type: String,
    min: 10,
    required: true
  },
  companyGSTnumber: {
    type: String,
    min: 15,
    max: 15,
    required: true
  },
  companyType: {
    type: String,
    enum: ['Private Limited', 'Public Limited', 'Partnership', 'LLP', 'Other'],
    default: 'Private Limited',
    trim: true,
    min: 3,
    max: 20
  },
  companyAdmin: {
    type: String,
    unique: true,
    trim: true,
    required: true
  },
  website: {
    type: String,
    trim: true
  },
  workingHours: {
    start: {
      type: String,
      default: "09:00"
    },
    end: {
      type: String,
      default: "18:00"
    }
  },
  isOnboarded: {
    type: Boolean,
    default: false
  },
  // Keep this field consistently initialized to avoid undefined index entries.
  // (Some older databases may still have a stale unique index on `employees`.)
  employees: {
    type: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    }],
    default: []
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  isActive: {
    type: Boolean,
    default: false
  }
}, {timestamps: true});

const Company = mongoose.model('Company', companySchema);

export default Company;
