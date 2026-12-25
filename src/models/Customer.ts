import mongoose, { Schema, Document } from 'mongoose';

export interface ICustomerDocument extends Document {
  name: string;
  phone: string;
  alternatePhone?: string;
  address?: string;
  idProofNumber?: string;
  createdAt: Date;
  updatedAt: Date;
}

const CustomerSchema: Schema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    alternatePhone: { type: String, default: '' },
    address: { type: String, default: '' },
    idProofNumber: { type: String, default: '' },
  },
  { timestamps: true }
);

export default mongoose.models.Customer ||
  mongoose.model<ICustomerDocument>('Customer', CustomerSchema);
