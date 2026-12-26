/** Removes identifiers before any AI call. "Redacted", not "de-identified": service dates stay. */
export function redact(text: string, names: string[] = []) {
  let t = text;
  for (const n of names) for (const part of [n, ...n.split(" ").filter((p) => p.length > 2)]) t = t.replace(new RegExp(`\\b${part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"), "[PATIENT]");
  return t
    .replace(/\[PATIENT\]( \[PATIENT\])+/g, "[PATIENT]")
    .replace(/\bBMA-\d+\b/gi, "[REFERENCE]")
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, "[EMAIL]")
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[ID]")
    .replace(/(\+?1[ .-]?)?\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/g, "[PHONE]")
    .replace(/\b(dob|born|date of birth)\b:? ?[\d/.-]+/gi, "[BIRTH DATE]")
    .replace(/\b(member|mrn|policy)( id| number| no\.?)?[:# ]+[a-z]*\d[\w-]*/gi, "[MEMBER ID]")
    .replace(/\b\d{1,5} [A-Z][a-z]+( [A-Z][a-z]+)? (St|Street|Ave|Avenue|Rd|Road|Blvd|Dr|Drive|Ln|Lane)\b\.?/g, "[ADDRESS]")
    .replace(/\b(Mr|Mrs|Ms|Miss|Sr|Sra)\.? [A-Z][\w'-]+( [A-Z][\w'-]+)?/g, "[PATIENT]")
    .replace(/\b([Pp]atient|[Pp]aciente|[Nn]ame|[Nn]ombre):? [A-Z][a-z'-]+ [A-Z][a-z'-]+/g, "[PATIENT]")
    .replace(/\b(Dr\.? )?([A-Z]\. )?[A-Z][a-z]+,? (MD|DO)\b/g, "[DOCTOR]")
    .replace(/\bDr\.? [A-Z][a-z]+( [A-Z][a-z]+)?/g, "[DOCTOR]")
    .replace(/\b\d{1,3} ?(M|F|yo|y\/o|year[- ]old)\b,?/g, "[PATIENT],")
    .replace(/\b\d{9,}\b/g, "[ID]");
}
