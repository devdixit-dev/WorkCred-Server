import mongoose from 'mongoose';

const attendanceSchema = new mongoose.Schema(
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
    date: {
      type: String,
      required: true,
      index: true
    },
    status: {
      type: String,
      enum: ['present', 'absent', 'half-day', 'leave', 'weekend'],
      default: 'present'
    },
    checkIn: {
      type: String,
      default: ''
    },
    checkOut: {
      type: String,
      default: ''
    },
    workingHours: {
      type: Number,
      default: 0
    }
  },
  { timestamps: true }
);

attendanceSchema.index({ company: 1, employee: 1, date: 1 }, { unique: true });

const Attendance = mongoose.model('Attendance', attendanceSchema);
export default Attendance;
