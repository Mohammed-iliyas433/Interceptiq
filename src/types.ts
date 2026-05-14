export interface Transaction {
  id: string;
  payee_vpa: string;
  payee_name: string;
  amount: number;
  timestamp: string;
  description?: string;
  type: 'mock' | 'real';
}

export interface CustomerProfile {
  customer_id: string;
  name: string;
  age: number;
  phone: string;
  bank: string;
  avg_txn_amount: number;
  nominee_phone: string;
}

export interface AnalysisResult {
  risk_score: number;
  decision: 'CLEAR' | 'HOLD' | 'BLOCK';
  reasoning: string;
  pattern_match: string | null;
  extracted_data: {
    payee_analysis: {
      upi_id: string;
      name: string;
      is_merchant: boolean;
    };
    amount_analysis: {
      amount: number;
      urgency_detected: boolean;
      pressure_language: boolean;
    };
    anomaly_flags: string[];
  };
  alert_message: string;
  timestamp: string;
  steps?: {
    agent: string;
    output: string;
  }[];
}
