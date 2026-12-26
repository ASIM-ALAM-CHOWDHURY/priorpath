"use client";
import { Deck } from "@/components/deck";
export default function P() { return <Deck title="Presentation" slides={[
  { t: "A missing date can cost a patient their scan", b: <><p>Maria is the only prior authorization coordinator for four doctors in Houston. A request leaves without therapy dates. The payer denies it. The patient finds out on scan day.</p><p>Assumption: 40 requests a week × 45 minutes = 30 staff hours.</p></> },
  { t: "Notes are messy, and rules cannot read them", b: <><p>“PT 10/19 to 12/14, naproxen not touching it, no bowel/bladder sx”</p><p>This proves eight weeks of failed therapy and no emergency. Fixed rules miss that. AI can find it and show the exact words.</p></> },
  { t: "PriorPath checks proof before the payer does", b: <ul><li>Four criteria, each with its evidence</li><li>Coverage checked at reading and at sending</li><li>Denial risk from a formula anyone can check</li></ul> },
  { t: "AI finds, code calculates, a person approves", b: <p>AI cannot decide a criterion, send a request or clear an emergency. Only Dr. Raman adds clinical facts. Maria approves every send.</p> },
  { t: "No payer clock passes unseen", b: <p>At 24 hours before a decision is due, Maria gets a call task. After the due time, Angela gets a complaint, ready to send.</p> },
  { t: "It works when AI does not", b: <p>If live AI is slow, wrong or off, an offline reader takes over in English and Spanish. The product tests its own AI with 12 messages, and switches itself offline if it fails.</p> },
  { t: "What is real today", b: <><p>The workflow, rules, live AI, roles and audit trail work. Payer connections are simulated and all data is fictional. There are no customers yet.</p><p><a className="lnk" href="/audit">See the test results</a></p></> },
  { t: "Next step: a five-practice pilot in Houston", b: <p>Measure preparation time and complete first submissions. Targets: from 45 to 15 minutes, and from 75% to 90%. Continue only if 60% of trials are active in week 4.</p> },
]} />; }
