export const CRITERIA = { C1: "Conservative therapy", C2: "Leg pain with exam finding", C3: "Recent lumbar X-ray", C4: "Signed order" } as const;
export const STATUS_LABEL = { supported: "Supported", unclear: "Unclear", missing: "Missing", not_met: "Not met", waived: "Waived" } as const;
export const RISK_LABEL = "Rule estimate, not a measured probability";
export const EMERGENCY_TEXT = "Call 911 or go to the nearest emergency department now";
export const PERSONA = { coordinator: "maria", doctor: "raman", administrator: "angela" } as const;
export const ROLE_NAME = { coordinator: "Coordinator", doctor: "Doctor", administrator: "Administrator" } as const;
