import { Transaction, CustomerProfile } from './types';

export const MOCK_CUSTOMER: CustomerProfile = {
  customer_id: "CUST_9847",
  name: "Rajan Kumar",
  age: 63,
  phone: "+91-9876500000",
  bank: "SBI",
  avg_txn_amount: 2400,
  nominee_phone: "+91-9876500001",
};

export const MOCK_TRANSACTIONS: Transaction[] = [
  {
    id: "T1",
    payee_vpa: "helpdesk.sbi@ybl",
    payee_name: "SBI Bank Officer",
    amount: 50000,
    timestamp: new Date().toISOString(),
    description: "Urgent KYC Verification Fee",
    type: 'mock'
  },
  {
    id: "T2",
    payee_vpa: "priya.sharma@okicici",
    payee_name: "Priya Sharma",
    amount: 2000,
    timestamp: new Date().toISOString(),
    description: "Lunch reimbursement",
    type: 'mock'
  },
  {
    id: "T3",
    payee_vpa: "amazon.refund2024@ybl",
    payee_name: "Amazon Refund Portal",
    amount: 28000,
    timestamp: new Date().toISOString(),
    description: "Refund processing security deposit",
    type: 'mock'
  },
  {
    id: "T4",
    payee_vpa: "hdfc.cc.pay@hdfcbank",
    payee_name: "HDFC Credit Card",
    amount: 15000,
    timestamp: new Date().toISOString(),
    description: "Monthly bill payment",
    type: 'mock'
  }
];
