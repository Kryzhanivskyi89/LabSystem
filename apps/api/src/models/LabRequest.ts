import mongoose, { Schema } from 'mongoose';
import { statuses, units, packagingTypes } from '@lab/contracts';
import type { RequestForm, Status } from '@lab/contracts';
export interface Event {
  type: 'created' | 'updated' | 'statusChanged';
  actor: string;
  at: Date;
  version: number;
  fields: string[];
  previousStatus?: Status;
  newStatus?: Status;
}
export interface StoredRequest {
  formVersion: string;
  catalogVersion: string;
  form: RequestForm;
  status: Status;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
  events: Event[];
  idempotencyKey: string;
  creationHash: string;
}
const sub = { _id: false, strict: 'throw' as const, minimize: false };
const mark = new Schema(
  {
    indicatorId: { type: String, required: true },
    selected: { type: Boolean, default: null },
    inScope: { type: Boolean, default: null },
    outOfScope: { type: Boolean, default: null },
  },
  sub,
);
const text = { type: String, required: true };
const boolean = { type: Boolean, required: true };
const form = new Schema<RequestForm>(
  {
    customer: {
      name: text,
      address: { type: String, default: null },
      phoneFax: { type: String, default: null, maxlength: 100 },
      email: { type: String, default: null, maxlength: 254 },
    },
    sampleList: text,
    quantity: {
      value: { type: Number, required: true },
      unit: { type: String, enum: [...units], required: true },
    },
    acceptanceAct: { number: { type: Number, default: null }, date: text },
    packaging: {
      sealed: boolean,
      type: { type: String, enum: [...packagingTypes], required: true },
    },
    purpose: text,
    objectsText: text,
    sampleCode: text,
    indicators: {
      type: [mark],
      required: true,
      validate: {
        validator: (a: unknown[]) => a.length === 38,
        message: 'Потрібні всі 38 показників',
      },
    },
    review: {
      equipmentAvailable: boolean,
      resourcesAvailable: boolean,
      includeUncertainty: boolean,
      outsideScopeRequired: boolean,
      decisionRule: boolean,
      testingDate: { type: String, default: null },
      resultsDueDate: { type: String, default: null },
      agreedWithCustomer: boolean,
    },
    warnings: {
      w1: { ...boolean, default: true },
      w2: boolean,
      w3: { ...boolean, default: true },
      w4: { ...boolean, default: true },
      w5: boolean,
      other: { type: String, default: null },
    },
    requestDate: text,
  },
  sub,
);
const eventSchema = new Schema<Event>(
  {
    type: {
      type: String,
      enum: ['created', 'updated', 'statusChanged'],
      required: true,
    },
    actor: { type: String, required: true },
    at: { type: Date, required: true },
    version: { type: Number, required: true },
    fields: { type: [String], required: true, default: [] },
    previousStatus: { type: String, enum: [...statuses] },
    newStatus: { type: String, enum: [...statuses] },
  },
  sub,
);

const schema = new Schema<StoredRequest>(
  {
    formVersion: { type: String, required: true },
    catalogVersion: { type: String, required: true },
    form: { type: form, required: true },
    status: { type: String, enum: [...statuses], required: true },
    version: { type: Number, required: true },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
    events: { type: [eventSchema], default: [] },
    idempotencyKey: { type: String, required: true },
    creationHash: { type: String, required: true },
  },
  { timestamps: true, strict: 'throw', minimize: false },
);
schema.index({ createdBy: 1, idempotencyKey: 1 }, { unique: true });
schema.index({ createdAt: -1, _id: -1 });
export const LabRequest = mongoose.model<StoredRequest>('LabRequest', schema);
