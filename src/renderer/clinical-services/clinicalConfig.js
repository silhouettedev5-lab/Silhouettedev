"use strict";

const CLINICAL_REFERRAL_SOURCES = Object.freeze({
  DOCTOR: "doctor",
  COMPANY: "company"
});

const DEFAULT_SPECIALISTS = Object.freeze([
  {
    id: "dr-ngabae",
    name: "Dr. Ngabae",
    status: "Active",
    services: [
      { id: "ngabae-consultation", name: "Consultation", category: "Clinical Services", price: 35000 },
      { id: "ngabae-echo", name: "Echo", category: "Clinical Services", price: 50000 },
      { id: "ngabae-ecg", name: "ECG", category: "Clinical Services", price: 10000 }
    ],
    commissionRules: {
      Consultation: {
        doctor: { doctorCommission: 30000, companyProfit: 5000 },
        company: { doctorCommission: 20000, companyProfit: 15000 }
      },
      Echo: {
        doctor: { doctorCommission: 30000, companyProfit: 20000 },
        company: { doctorCommission: 20000, companyProfit: 30000 }
      },
      ECG: {
        default: { doctorCommission: 2500, companyProfit: 7500 }
      }
    }
  }
]);

module.exports = {
  CLINICAL_REFERRAL_SOURCES,
  DEFAULT_SPECIALISTS
};
