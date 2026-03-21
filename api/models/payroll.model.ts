import mongoose from 'mongoose';

const payrollSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true
    },
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    month: {
      type: String,
      required: true
    },
    year: {
      type: Number,
      required: true
    },
    basicSalary: {
      type: Number,
      required: true
    },
    hra: {
      type: Number,
      default: 0
    },
    da: {
      type: Number,
      default: 0
    },
    allowances: {
      type: Number,
      default: 0
    },
    grossSalary: {
      type: Number,
      required: true
    },
    pf: {
      type: Number,
      default: 0
    },
    tax: {
      type: Number,
      default: 0
    },
    otherDeductions: {
      type: Number,
      default: 0
    },
    totalDeductions: {
      type: Number,
      default: 0
    },
    netSalary: {
      type: Number,
      required: true
    },
    status: {
      type: String,
      enum: ['draft', 'processed', 'paid'],
      default: 'processed'
    },
    processedOn: {
      type: String,
      default: ''
    }
  },
  { timestamps: true }
);

payrollSchema.index({ company: 1, employee: 1, month: 1, year: 1 }, { unique: true });

const Payroll = mongoose.model('Payroll', payrollSchema);
export default Payroll;
