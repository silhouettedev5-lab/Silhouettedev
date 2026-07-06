"use strict";

const CLINICAL_REFERRAL_SOURCES = Object.freeze({
  DOCTOR: "doctor",
  COMPANY: "company"
});

const CLINICAL_COMMISSION_TYPES = Object.freeze({
  FIXED: "fixed",
  PERCENTAGE: "percentage"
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
      "ngabae-consultation": {
        type: CLINICAL_COMMISSION_TYPES.FIXED,
        doctorCommission: 30000
      },
      "ngabae-echo": {
        type: CLINICAL_COMMISSION_TYPES.PERCENTAGE,
        companyReferral: { companyPercent: 60, doctorPercent: 40 },
        specialistReferral: { doctorPercent: 60, companyPercent: 40 }
      },
      "ngabae-ecg": {
        type: CLINICAL_COMMISSION_TYPES.FIXED,
        doctorCommission: 2500
      }
    }
  }
]);

module.exports = {
  CLINICAL_COMMISSION_TYPES,
  CLINICAL_REFERRAL_SOURCES,
  DEFAULT_SPECIALISTS
};