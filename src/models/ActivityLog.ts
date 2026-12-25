import mongoose, { Schema, Document } from 'mongoose';

export type ActivityActionType =
  | 'BOOKING_CREATED'
  | 'BOOKING_UPDATED'
  | 'BOOKING_STATUS_CHANGED'
  | 'PAYMENT_CLEARED'
  | 'DEPOSIT_UPDATED'
  | 'BOOKING_DELETED'
  | 'CHOLI_STATUS_CHANGED'
  | 'CHOLI_UPDATED';

export interface IActivityLogDocument extends Document {
  actionType: ActivityActionType;
  title: string;
  description: string;
  choliId?: string;
  choliSku?: string;
  choliName?: string;
  choliImage?: string;
  choliCategory?: string;
  bookingId?: string;
  bookingNumber?: string;
  customerName?: string;
  customerPhone?: string;
  previousValue?: string;
  newValue?: string;
  performedBy: string;
  createdAt: Date;
}

const ActivityLogSchema: Schema = new Schema({
  actionType: { type: String, required: true },
  title: { type: String, required: true },
  description: { type: String, required: true },
  choliId: { type: String },
  choliSku: { type: String },
  choliName: { type: String },
  choliImage: { type: String },
  choliCategory: { type: String },
  bookingId: { type: String },
  bookingNumber: { type: String },
  customerName: { type: String },
  customerPhone: { type: String },
  previousValue: { type: String },
  newValue: { type: String },
  performedBy: { type: String, default: 'Staff' },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.models.ActivityLog ||
  mongoose.model<IActivityLogDocument>('ActivityLog', ActivityLogSchema);
